// ================================================================
//  server/middleware/validate.js
//  Strict Zod Schemas for API Requests & Task Queue Boundaries
// ================================================================

const { z } = require('zod');

// 1. Strict LinkedIn URL Refinement
const linkedInJobUrlValidator = z.string().url().refine((urlStr) => {
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();
    const isLinkedIn = host === 'www.linkedin.com' || host === 'linkedin.com';
    const isJobPath = parsed.pathname.includes('/jobs/view/') || parsed.pathname.includes('/jobs/collections/');
    return isLinkedIn && isJobPath;
  } catch (_) {
    return false;
  }
}, {
  message: 'jobUrl must be a valid LinkedIn job URL with hostname www.linkedin.com and path /jobs/view/*',
});

// 2. Specific Task Schemas
const ScoutJobsSchema = z.object({
  keywords: z.string().min(2, 'Keywords must be at least 2 characters').max(100),
  location: z.string().min(1).max(100).default('Bengaluru'),
  easyApplyOnly: z.boolean().default(true),
  max_jobs: z.coerce.number().int().min(1).max(25).default(10),
  goal: z.string().max(200).optional(),
});

const ApplyJobSchema = z.object({
  jobUrl: linkedInJobUrlValidator,
  jobId: z.string().max(100).optional(),
  title: z.string().max(200).optional(),
  company: z.string().max(200).optional(),
});

const ScoutLeadsSchema = z.object({
  role: z.string().min(2).max(100).default('Technical Recruiter'),
  company: z.string().max(100).optional(),
  location: z.string().max(100).default('Bengaluru'),
  maxLeads: z.coerce.number().int().min(1).max(20).default(5),
});

const SendConnectionSchema = z.object({
  profileUrl: z.string().url().refine((val) => {
    try {
      const u = new URL(val);
      return (u.hostname === 'www.linkedin.com' || u.hostname === 'linkedin.com') && u.pathname.includes('/in/');
    } catch { return false; }
  }, { message: 'profileUrl must be a valid LinkedIn profile URL (linkedin.com/in/*)' }),
  note: z.string().max(300, 'Connection note cannot exceed 300 characters').optional(),
});

// 3. Task Dispatch Envelope Schema
const TaskDispatchSchema = z.object({
  type: z.enum([
    'SCOUT_JOBS',
    'APPLY_JOB',
    'MANUAL_LOGIN',
    'INTERACTIVE_AUTH',
    'SCOUT_LEADS',
    'SEND_CONNECT',
    'PUBLISH_POST',
  ]),
  taskId: z.string().max(128).optional(),
  payload: z.record(z.any()).default({}),
});

// 4. Express HTTP Middleware Factory
function validateHttpBody(schema) {
  return (req, res, next) => {
    const parseResult = schema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: 'Validation Error',
        issues: parseResult.error.issues.map((i) => ({
          field: i.path.join('.'),
          message: i.message,
        })),
      });
    }
    req.validatedBody = parseResult.data;
    next();
  };
}

// 5. Worker-Boundary Payload Validator
function validateTaskPayload(type, payload = {}) {
  switch (type) {
    case 'SCOUT_JOBS':
      return ScoutJobsSchema.safeParse(payload);
    case 'APPLY_JOB':
      return ApplyJobSchema.safeParse(payload);
    case 'SCOUT_LEADS':
      return ScoutLeadsSchema.safeParse(payload);
    case 'SEND_CONNECT':
      return SendConnectionSchema.safeParse(payload);
    default:
      return { success: true, data: payload };
  }
}

// 6. AI Mock Interview Request & Output Validation Schemas
const InterviewTypeEnum = z.enum([
  'Technical',
  'Behavioral',
  'HR / Screening',
  'Project Deep-Dive',
  'Company-Specific',
]);

const PersonalizedInterviewRequestSchema = z.object({
  targetRole: z.string().min(2).max(120).default('Senior Full Stack Engineer'),
  interviewType: InterviewTypeEnum.default('Technical'),
  company: z.string().max(120).optional().default(''),
  companyType: z.string().max(80).optional().default('High-Growth Tech'),
  seniority: z.string().max(60).optional().default('Senior'),
  language: z.string().max(40).optional().default('English'),
  resumeContext: z.string().max(12000).optional().default(''),
  jobDescription: z.string().max(10000).optional().default(''),
  excludeQuestions: z.array(z.string()).max(150).optional().default([]),
  count: z.coerce.number().int().min(1).max(10).default(5),
});

const FollowUpRequestSchema = z.object({
  targetRole: z.string().min(2).max(120).default('Senior Full Stack Engineer'),
  interviewType: InterviewTypeEnum.default('Technical'),
  currentQuestion: z.string().min(5).max(1500),
  candidateAnswer: z.string().min(1).max(8000),
  conversationHistory: z.array(z.object({
    role: z.enum(['interviewer', 'candidate']),
    text: z.string(),
  })).optional().default([]),
});

const SessionTurnSchema = z.object({
  question: z.string().min(1),
  category: z.string().optional().default('General'),
  evalCriteria: z.string().optional().default(''),
  answer: z.string().default(''),
  followUps: z.array(z.object({
    question: z.string(),
    answer: z.string().default(''),
  })).optional().default([]),
  durationSec: z.number().nonnegative().optional().default(0),
});

const ComprehensiveReportRequestSchema = z.object({
  targetRole: z.string().min(2).max(120).default('Senior Full Stack Engineer'),
  company: z.string().max(120).optional().default(''),
  interviewType: InterviewTypeEnum.default('Technical'),
  mode: z.enum(['audio', 'face-to-face', 'text']).default('face-to-face'),
  proctoringMode: z.string().max(40).optional().default('face-to-face'),
  sessionTurns: z.array(SessionTurnSchema).min(1),
  resumeContext: z.string().max(12000).optional().default(''),
  jobDescription: z.string().max(10000).optional().default(''),
});

// Strict AI Output Schemas (prevents malformed Gemini JSON from crashing UI)
const AIQuestionsOutputSchema = z.object({
  analysis: z.object({
    matchedSkills: z.array(z.string()).default([]),
    identifiedGaps: z.array(z.string()).default([]),
    projectHooks: z.array(z.string()).default([]),
    tailoringStrategy: z.string().default(''),
  }).default({ matchedSkills: [], identifiedGaps: [], projectHooks: [], tailoringStrategy: '' }),
  questions: z.array(z.object({
    id: z.union([z.number(), z.string()]),
    question: z.string().min(5),
    category: z.string().default('Technical'),
    difficulty: z.enum(['Easy', 'Medium', 'High']).default('Medium'),
    evalCriteria: z.string().default('Clarity, structured reasoning, and concrete impact.'),
    sourceHint: z.string().optional(),
  })).min(1),
});

const AIFollowUpOutputSchema = z.object({
  needsFollowUp: z.boolean().default(true),
  followUpQuestion: z.string().default(''),
  rationale: z.string().default(''),
});

const AIReportOutputSchema = z.object({
  simulatedReadinessSignal: z.enum([
    'Strong Performance (Strong Hire Benchmark)',
    'Solid Performance (Hire Benchmark)',
    'Developing (Leaning Benchmark)',
    'Foundational (Needs Targeted Practice)',
  ]),
  disclaimer: z.string().default('Simulated AI Practice Feedback — Generated for interview preparation and coaching purposes only. This does not represent an actual employer hiring decision.'),
  overallScore: z.number().min(0).max(100),
  contentMetrics: z.object({
    clarity: z.number().min(0).max(100),
    structureStar: z.number().min(0).max(100),
    technicalDepth: z.number().min(0).max(100),
    relevance: z.number().min(0).max(100),
    examplesAndMetrics: z.number().min(0).max(100),
  }),
  executiveSummary: z.string(),
  strengths: z.array(z.string()).min(1),
  areasForImprovement: z.array(z.string()).min(1),
  turnFeedback: z.array(z.object({
    questionIndex: z.number().int().nonnegative(),
    question: z.string(),
    userAnswer: z.string(),
    score: z.number().min(0).max(100),
    critique: z.string(),
    improvedAnswer: z.string(),
    improvementFramework: z.string().default('STAR / Structured Technical'),
  })),
  practicePlan: z.object({
    focusAreas: z.array(z.string()).min(1),
    drills: z.array(z.object({
      dayOrPhase: z.string(),
      topic: z.string(),
      exercise: z.string(),
    })).min(1),
    likelyNextQuestions: z.array(z.string()).min(1),
    revisionChecklist: z.array(z.string()).min(1),
  }),
});

module.exports = {
  linkedInJobUrlValidator,
  ScoutJobsSchema,
  ApplyJobSchema,
  ScoutLeadsSchema,
  SendConnectionSchema,
  TaskDispatchSchema,
  validateHttpBody,
  validateTaskPayload,
  InterviewTypeEnum,
  PersonalizedInterviewRequestSchema,
  FollowUpRequestSchema,
  ComprehensiveReportRequestSchema,
  AIQuestionsOutputSchema,
  AIFollowUpOutputSchema,
  AIReportOutputSchema,
};

