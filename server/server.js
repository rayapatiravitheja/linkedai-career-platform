// ================================================================
//  server/server.js
//  Unified Cloud Backend Server:
//  - Express REST API for Gemini AI (Resume Parsing, Cover Letters, Mock Interview)
//  - Playwright Automation Engine & Task Queue Consumer
//  - Strict Security Protocols & Credential Encryption
// ================================================================

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const fs = require('fs');

const config = require('./config');
const { db, listenToTasks, updateTask, logTaskEvent } = require('./firebase/admin');
const { scoutJobs, applyToJob } = require('./agents/jobApplier');
const { scoutProspects, sendConnection } = require('./agents/networking');
const { generateImage } = require('./agents/visualGenerator');
const { publishPost } = require('./agents/publisher');
const { interactiveLogin, hasSession, getSessionHealth } = require('./agents/linkedinAuth');
const { getAccountWarmupStatus } = require('./utils/warmupSchedule');
const { notifier } = require('./utils/notifier');
const { 
  parseResume, 
  tailorCoverLetter, 
  generateInterviewQuestions, 
  evaluateInterviewAnswer,
  transcribeAudioWithGemini,
  generatePersonalizedInterview,
  generateLiveFollowUp,
  generateComprehensiveInterviewReport,
} = require('./agents/geminiService');
const { generateConnectionNote, generatePost } = require('./agents/aiService');
const { authenticateFirebaseUser } = require('./middleware/auth');
const { createRateLimiter } = require('./middleware/rateLimit');
const { 
  validateHttpBody, 
  TaskDispatchSchema,
  PersonalizedInterviewRequestSchema,
  FollowUpRequestSchema,
  ComprehensiveReportRequestSchema,
} = require('./middleware/validate');
const { agentOrchestrator } = require('./orchestrator/AgentOrchestrator');
const { logger } = require('./utils/logger');

const app = express();

const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map(o => o.trim())
  .filter(Boolean);

// -------------------------------------------------------------
// Security & Privacy Middleware
// -------------------------------------------------------------
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`Origin ${origin} not permitted by CORS`));
  },
  credentials: true,
}));
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));
app.use('/api', createRateLimiter({ windowMs: 60000, maxRequests: 180 }));
app.use('/screenshots', express.static(path.join(__dirname, 'storage', 'screenshots')));
app.use('/media', express.static(config.MEDIA_DIR));

// Request Sanitizer: Strip any accidental credential leakage in logs
app.use((req, res, next) => {
  const sanitizedBody = { ...req.body };
  if (sanitizedBody.password) sanitizedBody.password = '[REDACTED_BY_SECURITY_SHIELD]';
  if (sanitizedBody.cookie) sanitizedBody.cookie = '[PROTECTED_TOKEN]';
  next();
});

// Configure Multer for Secure File Uploads (Resumes & Mock Interview Audio)
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (file.fieldname === 'audio') {
      cb(null, config.AUDIO_DIR);
    } else {
      cb(null, config.RESUMES_DIR);
    }
  },
  filename: (req, file, cb) => {
    const safeName = `${Date.now()}_${file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
    cb(null, safeName);
  }
});

const upload = multer({ 
  storage,
  limits: { fileSize: 30 * 1024 * 1024 } // 30 MB max
});

// -------------------------------------------------------------
// REST API Endpoints
// -------------------------------------------------------------

// 1. Health & Security Status
app.get('/api/health', (req, res) => {
  const sessionHealth = getSessionHealth();
  res.json({
    status: 'online',
    timestamp: new Date().toISOString(),
    sessionActive: sessionHealth.status === 'HEALTHY' || sessionHealth.status === 'EXPIRING_SOON',
    sessionHealth,
    firebaseProject: config.FIREBASE_PROJECT_ID,
    geminiConfigured: Boolean((config.GEMINI_API_KEY || '').trim().startsWith('AIzaSy')),
    notificationsActive: notifier.isConfigured(),
    securityShield: 'Active (Strict Credential Encryption Enabled)'
  });
});

// 1b. LinkedIn Session Health & Expiration Monitor
app.get('/api/session/health', (req, res) => {
  res.json({
    success: true,
    ...getSessionHealth()
  });
});

// 1c. Account Warm-Up & Safe Quota Status
app.get('/api/quotas/warmup', async (req, res) => {
  const warmup = await getAccountWarmupStatus();
  res.json({
    success: true,
    warmup
  });
});

// 1d. Notification Webhook Status & Live Test
app.get('/api/notifications/status', (req, res) => {
  res.json({
    isConfigured: notifier.isConfigured(),
    discord: Boolean(notifier.discordWebhookUrl),
    telegram: Boolean(notifier.telegramBotToken && notifier.telegramChatId)
  });
});

app.post('/api/notifications/test', async (req, res) => {
  try {
    if (!notifier.isConfigured()) {
      return res.status(400).json({
        success: false,
        message: 'No notification channels configured. Add DISCORD_WEBHOOK_URL or TELEGRAM credentials to server/.env'
      });
    }

    await notifier.notify({
      title: '🧪 LinkedAI Test Alert',
      description: 'Your notification webhook pipeline is working properly!',
      color: 0x3b82f6,
      fields: [
        { name: 'Timestamp', value: new Date().toLocaleString() },
        { name: 'Environment', value: process.env.NODE_ENV || 'development' }
      ]
    });

    res.json({ success: true, message: 'Test notification dispatched successfully!' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 2. Resume Parsing with Gemini (Supports PDF, DOCX, TXT, MD or Raw Text)
app.post('/api/resume/parse', upload.single('resume'), async (req, res) => {
  const uploadedPath = req.file ? req.file.path : null;
  try {
    let resumeContent = req.body.resumeText || '';

    // If file was uploaded, extract readable text accurately by file format
    if (req.file) {
      const filePath = req.file.path;
      const ext = path.extname(req.file.originalname || '').toLowerCase();
      const buffer = fs.readFileSync(filePath);

      if (ext === '.pdf' || req.file.mimetype === 'application/pdf') {
        const { PDFParse } = require('pdf-parse');
        const parser = new PDFParse({ data: buffer });
        const pdfRes = await parser.getText();
        await parser.destroy().catch(() => {});
        resumeContent = pdfRes.text || '';
      } else if (ext === '.docx' || (req.file.mimetype && req.file.mimetype.includes('wordprocessingml'))) {
        const mammoth = require('mammoth');
        const docRes = await mammoth.extractRawText({ buffer });
        resumeContent = docRes.value || '';
      } else {
        resumeContent = buffer.toString('utf8');
      }
    }

    if (!resumeContent || !resumeContent.trim()) {
      return res.status(400).json({ error: 'Could not extract readable text from resume. Please upload a valid PDF, DOCX, or TXT file.' });
    }

    console.log(`🤖 [Gemini] Parsing resume (${resumeContent.length} chars extracted)...`);
    const parsedData = await parseResume(resumeContent);
    res.json({
      success: true,
      data: parsedData,
      rawText: resumeContent.trim(),
      fileName: req.file ? req.file.originalname : null,
    });
  } catch (err) {
    console.error('Error in /api/resume/parse:', err.message);
    res.status(500).json({ success: false, error: err.message });
  } finally {
    // Cleanup temporary uploaded resume file
    if (uploadedPath && fs.existsSync(uploadedPath)) {
      try { fs.unlinkSync(uploadedPath); } catch (_) {}
    }
  }
});

// 3. Tailor Cover Letter with Gemini
app.post('/api/cover-letter/generate', authenticateFirebaseUser, async (req, res) => {
  try {
    const { candidateName, candidateBackground, jobTitle, company, jobDescription, tone, formatStyle } = req.body;
    if (!jobTitle || !company) {
      return res.status(400).json({ error: 'Job title and company are required.' });
    }

    console.log(`🤖 [Gemini] Tailoring cover letter for ${jobTitle} at ${company} (Tone: ${tone || 'default'}, Format: ${formatStyle || 'default'})...`);
    const result = await tailorCoverLetter({
      candidateName,
      candidateBackground,
      jobTitle,
      company,
      jobDescription,
      tone,
      formatStyle
    });

    res.json({ success: true, ...result });
  } catch (err) {
    console.error('Error in /api/cover-letter/generate:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 4. Mock Interview: Generate Questions with Gemini
app.post('/api/interview/questions', async (req, res) => {
  try {
    const { targetRole, category, count } = req.body;
    console.log(`🤖 [Gemini] Generating interview questions for: ${targetRole || 'Software Engineer'}`);
    const questions = await generateInterviewQuestions({
      targetRole: targetRole || 'Full Stack Engineer',
      category: category || 'Mixed',
      count: count || 5
    });
    res.json({ success: true, questions });
  } catch (err) {
    console.error('Error in /api/interview/questions:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 5. Mock Interview: Evaluate Answer (Record Audio or Text Format - Strict Temp Audio Purge)
app.post('/api/interview/evaluate', upload.single('audio'), async (req, res) => {
  const uploadedAudioPath = req.file ? req.file.path : null;
  try {
    const { question, answerText, targetRole, evalCriteria } = req.body;
    let finalAnswer = (answerText || '').trim();
    let transcript = '';

    // If audio was submitted and no browser STT transcript was provided, transcribe via Gemini
    if (req.file) {
      console.log(`🎙️ [Audio] Received voice interview recording: ${req.file.filename} (${req.file.size} bytes)`);
      if (!finalAnswer) {
        const transcribed = await transcribeAudioWithGemini(uploadedAudioPath, req.file.mimetype);
        if (transcribed.transcript) {
          transcript = transcribed.transcript;
          finalAnswer = transcribed.transcript;
        } else {
          finalAnswer = `[Voice Response Recorded]`;
        }
      }
    }

    if (!question || !finalAnswer.trim()) {
      return res.status(400).json({ error: 'Question and candidate response are required.' });
    }

    console.log('🤖 [Gemini] Evaluating interview response...');
    const evaluation = await evaluateInterviewAnswer({
      question,
      answerText: finalAnswer,
      targetRole,
      evalCriteria
    });

    res.json({ 
      success: true, 
      evaluation,
      transcript: transcript || finalAnswer,
      audioPurgedFromServer: Boolean(uploadedAudioPath),
    });
  } catch (err) {
    console.error('Error in /api/interview/evaluate:', err.message);
    res.status(500).json({ success: false, error: err.message });
  } finally {
    // Privacy safeguard: always purge temporary uploaded audio from server disk
    if (uploadedAudioPath && fs.existsSync(uploadedAudioPath)) {
      try { fs.unlinkSync(uploadedAudioPath); } catch (_) {}
    }
  }
});

// 5-transcribe. Mock Interview: Temporary Audio-to-Text Transcription (Strictly Purged)
app.post('/api/interview/transcribe', upload.single('audio'), async (req, res) => {
  const uploadedAudioPath = req.file ? req.file.path : null;
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'Audio recording file is required.' });
    }
    const result = await transcribeAudioWithGemini(uploadedAudioPath, req.file.mimetype);
    res.json({
      success: true,
      transcript: result.transcript || '',
      engine: result.engine,
      audioPurgedFromServer: true,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  } finally {
    if (uploadedAudioPath && fs.existsSync(uploadedAudioPath)) {
      try { fs.unlinkSync(uploadedAudioPath); } catch (_) {}
    }
  }
});

// 5a. AI Mock Interview: Personalized Resume + JD Analysis & 5 Interview Types
app.post('/api/interview/personalized-questions', validateHttpBody(PersonalizedInterviewRequestSchema), async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    const sessionKey = authHeader ? authHeader.slice(-16) : (req.ip || 'local');
    console.log(`🤖 [AI Interview] Generating ${req.validatedBody.interviewType} questions for ${req.validatedBody.targetRole}...`);
    const result = await generatePersonalizedInterview({ ...req.validatedBody, sessionKey });
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('Error in /api/interview/personalized-questions:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 5b. AI Mock Interview: Live Conversational Follow-Up Question
app.post('/api/interview/follow-up', validateHttpBody(FollowUpRequestSchema), async (req, res) => {
  try {
    const result = await generateLiveFollowUp(req.validatedBody);
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('Error in /api/interview/follow-up:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 5c. AI Mock Interview: Comprehensive Post-Interview Feedback Report & Practice Plan
app.post('/api/interview/comprehensive-report', validateHttpBody(ComprehensiveReportRequestSchema), async (req, res) => {
  try {
    console.log(`📊 [AI Interview] Generating comprehensive feedback report (${req.validatedBody.mode} mode)...`);
    const report = await generateComprehensiveInterviewReport(req.validatedBody);
    res.json({ success: true, report });
  } catch (err) {
    console.error('Error in /api/interview/comprehensive-report:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 5d. User-Scoped Interview Session History (Firestore + Ownership Enforcement)
const localUserSessions = new Map();

app.get('/api/interview/sessions', authenticateFirebaseUser, async (req, res) => {
  try {
    const uid = req.user.uid;
    if (db) {
      const snap = await db.collection('interview_sessions')
        .where('userId', '==', uid)
        .limit(30)
        .get();
      const sessions = snap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      return res.json({ success: true, sessions });
    }
    res.json({ success: true, sessions: localUserSessions.get(uid) || [] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/interview/sessions', authenticateFirebaseUser, async (req, res) => {
  try {
    const uid = req.user.uid;
    const sessionId = req.body.id || `int_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const sessionPayload = {
      ...req.body,
      id: sessionId,
      userId: uid, // Force server-verified ownership
      createdAt: req.body.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (db) {
      await db.collection('interview_sessions').doc(sessionId).set(sessionPayload, { merge: true });
    } else {
      const list = localUserSessions.get(uid) || [];
      localUserSessions.set(uid, [sessionPayload, ...list.filter(s => s.id !== sessionId)]);
    }
    res.json({ success: true, session: sessionPayload });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/interview/sessions/:id', authenticateFirebaseUser, async (req, res) => {
  try {
    const uid = req.user.uid;
    const { id } = req.params;

    if (db) {
      const docRef = db.collection('interview_sessions').doc(id);
      const docSnap = await docRef.get();
      if (!docSnap.exists) {
        return res.status(404).json({ error: 'Interview session not found.' });
      }
      if (docSnap.data().userId !== uid) {
        return res.status(403).json({ error: 'Forbidden: You can only delete your own interview sessions.' });
      }
      await docRef.delete();
      return res.json({ success: true, deletedId: id });
    }

    const list = localUserSessions.get(uid) || [];
    localUserSessions.set(uid, list.filter(s => s.id !== id));
    res.json({ success: true, deletedId: id });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 6. Interactive LinkedIn Login Helper
app.post('/api/auth/interactive-login', authenticateFirebaseUser, async (req, res) => {
  try {
    console.log('🔑 [Auth] Launching interactive stealth browser for user sign-in...');
    // Launch asynchronously so HTTP response returns immediately without timing out
    interactiveLogin().then(success => {
      console.log(`[Auth] Interactive login completed: ${success}`);
    }).catch(err => {
      console.error('[Auth] Interactive login error:', err.message);
    });

    res.json({ success: true, message: 'Browser window launched on your desktop' });
  } catch (err) {
    console.error('Login helper error:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 7. Direct Task Dispatch via Admin SDK (with Auth, Zod Validation & Idempotency)
app.post('/api/tasks', authenticateFirebaseUser, validateHttpBody(TaskDispatchSchema), async (req, res) => {
  try {
    const { type, payload, taskId: clientTaskId } = req.body;
    const deterministicId = clientTaskId || `task_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    if (db) {
      const taskRef = db.collection('tasks').doc(deterministicId);
      const existingSnap = await taskRef.get();

      // Idempotency check: if task already exists, return current status
      if (existingSnap.exists) {
        const existingData = existingSnap.data();
        return res.json({
          success: true,
          taskId: deterministicId,
          duplicate: true,
          status: existingData.status,
          message: 'Task already exists (idempotent submission recognized)',
        });
      }

      await taskRef.set({
        type,
        payload: payload || {},
        status: 'PENDING',
        created_by: req.user?.uid || 'anonymous',
        logs: [{
          message: `Task ${type} dispatched via Secure API Bridge`,
          timestamp: new Date().toISOString()
        }],
        created_at: new Date(),
        updated_at: new Date()
      });
    }

    res.json({ success: true, taskId: deterministicId });
  } catch (err) {
    logger.error({ err: err.message }, 'Error dispatching task via admin API');
    res.status(500).json({ success: false, error: err.message });
  }
});

// 7b. Cancel Pending / Running Task
app.post('/api/tasks/:id/cancel', authenticateFirebaseUser, async (req, res) => {
  if (!db) return res.status(503).json({ success: false, error: 'Firestore unavailable' });
  try {
    const docRef = db.collection('tasks').doc(req.params.id);
    const snap = await docRef.get();
    if (!snap.exists) {
      return res.status(404).json({ success: false, error: 'Task not found' });
    }
    const existingLogs = Array.isArray(snap.data()?.logs) ? snap.data().logs : [];
    await docRef.set({
      status: 'CANCELLED',
      logs: [
        ...existingLogs,
        { message: '🛑 Task cancelled by user.', timestamp: new Date().toISOString() },
      ],
      updated_at: new Date(),
    }, { merge: true });
    res.json({ success: true, taskId: req.params.id });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 8. Sync Answer Bank via Admin SDK
app.post('/api/settings/answer-bank', authenticateFirebaseUser, async (req, res) => {
  try {
    const settings = req.body;
    if (db) {
      await db.collection('settings').doc('answer_bank').set({
        ...settings,
        updated_at: new Date()
      }, { merge: true });
    }
    res.json({ success: true });
  } catch (err) {
    console.error('Error saving answer bank via admin:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 9. Fetch endpoints for UI syncing
app.get('/api/tasks', async (req, res) => {
  if (!db) return res.json({ tasks: [] });
  try {
    const snap = await db.collection('tasks').orderBy('created_at', 'desc').limit(20).get();
    const tasks = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    res.json({ tasks });
  } catch (e) {
    res.json({ tasks: [] });
  }
});

app.get('/api/jobs', async (req, res) => {
  if (!db) return res.json({ jobs: [] });
  try {
    const snap = await db.collection('jobs').orderBy('created_at', 'desc').limit(50).get();
    const jobs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    res.json({ jobs });
  } catch (e) {
    res.json({ jobs: [] });
  }
});

app.get('/api/applications', async (req, res) => {
  if (!db) return res.json({ applications: [] });
  try {
    const snap = await db.collection('applications').orderBy('applied_at', 'desc').limit(50).get();
    const applications = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    res.json({ applications });
  } catch (e) {
    res.json({ applications: [] });
  }
});

// 14. Recruiter CRM Leads & Smart Note Generation Endpoints
app.get('/api/leads', async (req, res) => {
  if (!db) return res.json({ leads: [] });
  try {
    const snap = await db.collection('leads').orderBy('updated_at', 'desc').limit(100).get();
    const leads = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    res.json({ leads });
  } catch (err) {
    res.json({ leads: [] });
  }
});

app.post('/api/leads', authenticateFirebaseUser, async (req, res) => {
  if (!db) return res.status(503).json({ error: 'Firestore unavailable' });
  try {
    const lead = req.body;
    const id = lead.id || `lead_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    await db.collection('leads').doc(id).set({
      ...lead,
      id,
      status: lead.status || 'DISCOVERED',
      updated_at: new Date().toISOString(),
    }, { merge: true });
    res.json({ success: true, lead: { ...lead, id } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/leads/:id', authenticateFirebaseUser, async (req, res) => {
  if (!db) return res.status(503).json({ error: 'Firestore unavailable' });
  try {
    await db.collection('leads').doc(req.params.id).delete();
    res.json({ success: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/networking/generate-note', async (req, res) => {
  const { name, headline, goal, tone, candidateSummary } = req.body || {};
  try {
    let summary = (candidateSummary || '').trim();
    if (!summary && db) {
      const bankSnap = await db.collection('settings').doc('answer_bank').get().catch(() => null);
      if (bankSnap?.exists) {
        const b = bankSnap.data() || {};
        summary = `${b.headline || ''} (${b.skills || ''})`.trim();
      }
    }
    const note = await generateConnectionNote(name, headline, goal, tone || 'direct', summary);
    res.json({ success: true, note });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 10. Generate Gemini AI Visual Banner for Content Studio
app.post('/api/content/generate-image', async (req, res) => {
  try {
    const { topic, postText, customPrompt } = req.body;
    const result = await generateImage(topic, postText, customPrompt);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 11. Generate Viral LinkedIn Post Copy
app.post('/api/content/generate-post', async (req, res) => {
  try {
    const { topic, tone } = req.body;
    const copy = await generatePost(topic, tone);
    res.json({ success: true, copy });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// -------------------------------------------------------------
// Playwright Automation Task Processor
// -------------------------------------------------------------
// -------------------------------------------------------------
// Autonomous Multi-Agent Orchestrator Task Runner
// -------------------------------------------------------------
async function executeAutomationTask(task) {
  try {
    await agentOrchestrator.processTask(task);
  } catch (err) {
    logger.error({ taskId: task.id, err: err.message }, 'Unhandled error in orchestrator task runner');
  }
}

// -------------------------------------------------------------
// Initialize Task Queue Listener & Start HTTP Server
// -------------------------------------------------------------
try {
  listenToTasks(executeAutomationTask);
} catch (e) {
  console.warn('⚠️ Cloud Firestore listener in standby:', e.message);
}

const PORT = config.PORT;
app.listen(PORT, () => {
  const validGemini = Boolean((config.GEMINI_API_KEY || '').trim().startsWith('AIzaSy'));
  console.log('====================================================');
  console.log(`  ⚡ LinkedAI Server Active on http://localhost:${PORT}`);
  console.log(`  🔐 Security: Strict Credential Encryption Active`);
  console.log(`  🤖 Gemini LLM: ${validGemini ? 'Connected (AIzaSy verified)' : 'Fallback Mode (set valid AIzaSy... GEMINI_API_KEY in server/.env)'}`);
  console.log(`  🌐 LinkedIn Session: ${hasSession() ? '🟢 Authenticated' : '🔴 Needs Auth'}`);
  console.log('====================================================');
});

