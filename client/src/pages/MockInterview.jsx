import React, { useState, useRef, useEffect } from 'react';
import { 
  Mic, 
  MicOff, 
  Square, 
  Play, 
  RotateCcw, 
  Sparkles, 
  Award, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  Brain, 
  FileText, 
  Send,
  Clock,
  Volume2,
  VolumeX,
  Briefcase,
  Building,
  Users,
  Code2,
  Rocket,
  Target,
  ShieldCheck,
  Trash2,
  History,
  Download,
  Copy,
  Check,
  MessageSquare,
  ChevronRight,
  ChevronDown,
  ListChecks,
  Upload,
  Lock,
  Info,
  Maximize2,
  Minimize2,
  ArrowLeft,
  FileCheck,
  Printer,
  Video,
  VideoOff,
  ShieldAlert,
  Camera
} from 'lucide-react';
import {
  generatePersonalizedQuestionsApi,
  generateLiveFollowUpApi,
  generateComprehensiveReportApi,
  saveInterviewSessionApi,
  fetchInterviewSessionsApi,
  deleteInterviewSessionApi,
  getSharedResumeProfile,
  saveSharedResumeProfile,
} from '../firebase/taskQueue';
import { apiFetch } from '../utils/api';

const ROLES = [
  'Senior Full Stack Engineer',
  'Frontend React Architect',
  'Backend Node.js / Cloud Engineer',
  'Python / FastAPI Cloud Engineer',
  'AI / Machine Learning Engineer',
  'Generative AI & LLM Systems Engineer',
  'Data Engineer & BigQuery Specialist',
  'DevOps & Platform / Kubernetes Engineer',
  'Site Reliability Engineer (SRE)',
  'Cybersecurity & AppSec Analyst',
  'Mobile Developer (React Native / iOS / Android)',
  'QA Automation & SDET Engineer',
  'Engineering Manager / Tech Lead',
  'Technical Product Manager',
  'Data Scientist & Analytics Specialist',
];

const INTERVIEW_TYPES = [
  {
    id: 'Technical',
    label: 'Technical',
    desc: 'DSA, system design, SQL, frontend/backend, DevOps & role-specific depth',
    icon: Code2,
  },
  {
    id: 'Behavioral',
    label: 'Behavioral',
    desc: 'Leadership, conflict, teamwork, failure, ownership & STAR judgment',
    icon: Users,
  },
  {
    id: 'HR / Screening',
    label: 'HR / Screening',
    desc: 'Intro, career goals, salary expectations, notice period & culture fit',
    icon: Briefcase,
  },
  {
    id: 'Project Deep-Dive',
    label: 'Project Deep-Dive',
    desc: 'Based on your resume projects, architecture decisions, tradeoffs & metrics',
    icon: Rocket,
  },
  {
    id: 'Company-Specific',
    label: 'Company-Specific',
    desc: 'Tailored to target JD, industry, seniority & realistic interview stage',
    icon: Building,
  },
];

const COMPANY_TYPES = [
  'FAANG / Big Tech',
  'High-Growth Tech Startup',
  'Early-Stage Startup',
  'Enterprise / FinTech',
  'AI-First Product Lab',
  'Consulting & Systems Integrator',
];

const SENIORITY_LEVELS = [
  'Junior / Entry-Level',
  'Mid-Level (2–4 yrs)',
  'Senior (5+ yrs)',
  'Staff / Principal',
  'Engineering Manager / Tech Lead',
];

export default function MockInterview({ onExit, prefill = null, scoutedJobs = [], applications = [] }) {
  // Stage & Navigation
  const [stage, setStage] = useState('setup'); // 'setup' | 'interview' | 'report' | 'history' | 'terminated'
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(Boolean(document.fullscreenElement));

  const enterStrictFullscreen = async () => {
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
      return Boolean(document.fullscreenElement);
    } catch (_) {
      return false;
    }
  };

  const exitStrictFullscreen = () => {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch (_) {}
  };

  useEffect(() => {
    const onFsChange = () => {
      setIsNativeFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Stage 1: Interview Setup & Resume + Optional JD Context
  const [targetRole, setTargetRole] = useState(ROLES[0]);
  const [interviewType, setInterviewType] = useState('Technical');
  const [company, setCompany] = useState('');
  const [companyType, setCompanyType] = useState(COMPANY_TYPES[1]);
  const [seniority, setSeniority] = useState(SENIORITY_LEVELS[2]);
  const [language, setLanguage] = useState('English');
  const [questionCount, setQuestionCount] = useState(5);
  const mode = 'face-to-face'; // Strict Proctored Face-to-Face Only

  const [uploadedResume, setUploadedResume] = useState(null); // { fileName, fileSize, parsedData }
  const [isUploadingResume, setIsUploadingResume] = useState(false);
  const [showRawResumeText, setShowRawResumeText] = useState(false);
  const [resumeContext, setResumeContext] = useState('');
  const [jobDescription, setJobDescription] = useState('');

  // Mandatory Camera & Microphone Privacy Consent + Hardware Pre-Flight State
  const [proctoringConsent, setProctoringConsent] = useState(false);
  const [audioRetention, setAudioRetention] = useState('transcript-only'); // 'transcript-only' | 'local-replay'
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [hardwareStatus, setHardwareStatus] = useState({
    camera: 'idle', // 'idle' | 'ready' | 'error'
    mic: 'idle',
    error: '',
  });
  const [micLevel, setMicLevel] = useState(0);
  const [launchError, setLaunchError] = useState('');
  const [violationInfo, setViolationInfo] = useState(null); // { reason, terminatedAt, completedCount }

  // Stage 2: Active Interview Session State
  const [analysis, setAnalysis] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [sessionTurns, setSessionTurns] = useState([]);
  const [currentAnswer, setCurrentAnswer] = useState('');
  const [activeFollowUps, setActiveFollowUps] = useState([]); // [{ question, answer }]
  const [pendingFollowUpQ, setPendingFollowUpQ] = useState('');
  const [followUpRationale, setFollowUpRationale] = useState('');
  const [followUpAnswer, setFollowUpAnswer] = useState('');

  // Voice Recording + Speech-to-Text State
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribingAudio, setIsTranscribingAudio] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [localAudioMap, setLocalAudioMap] = useState({}); // { [questionIdx]: objectUrl }
  const [isSpeakingTTS, setIsSpeakingTTS] = useState(false);

  const mediaRecorderRef = useRef(null);
  const speechRecRef = useRef(null);
  const audioChunksRef = useRef([]);
  const liveTranscriptRef = useRef('');
  const timerRef = useRef(null);
  const fileUploadRef = useRef(null);
  const proctorStreamRef = useRef(null);
  const previewVideoRef = useRef(null);
  const liveVideoRef = useRef(null);
  const audioCtxRef = useRef(null);
  const micMeterIntervalRef = useRef(null);
  const proctorArmedRef = useRef(false);
  const mutedSinceRef = useRef(null);
  const blurTimeoutRef = useRef(null);

  // Loading States
  const [isStarting, setIsStarting] = useState(false);
  const [isGeneratingFollowUp, setIsGeneratingFollowUp] = useState(false);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);

  // Stage 3 & 4: Report + Session History & Replay
  const [report, setReport] = useState(null);
  const [copiedReport, setCopiedReport] = useState(false);
  const [sessionHistory, setSessionHistory] = useState([]);
  const [selectedReplaySession, setSelectedReplaySession] = useState(null);
  const [expandedTurnIdx, setExpandedTurnIdx] = useState(0);

  // Load past session history & shared resume profile + prefill on mount
  useEffect(() => {
    fetchInterviewSessionsApi().then(setSessionHistory).catch(() => {});
    const shared = getSharedResumeProfile();
    if (shared?.rawText && !resumeContext) {
      setResumeContext(shared.rawText);
      setUploadedResume({
        fileName: shared.fileName || 'Synced Resume Profile',
        fileSize: shared.fileSize || shared.rawText.length,
        parsedData: shared.parsedData || null,
      });
    }
    return () => {
      stopAllMedia();
    };
  }, []);

  useEffect(() => {
    if (!prefill) return;
    if (prefill.targetRole) {
      setTargetRole(ROLES.includes(prefill.targetRole) ? prefill.targetRole : prefill.targetRole);
    }
    if (prefill.company) setCompany(prefill.company);
    if (prefill.jobDescription) setJobDescription(prefill.jobDescription);
  }, [prefill]);

  const stopProctorStreamOnly = () => {
    if (micMeterIntervalRef.current) {
      clearInterval(micMeterIntervalRef.current);
      micMeterIntervalRef.current = null;
    }
    try {
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
      audioCtxRef.current = null;
    } catch (_) {}
    if (proctorStreamRef.current) {
      try {
        proctorStreamRef.current.getTracks().forEach(t => t.stop());
      } catch (_) {}
      proctorStreamRef.current = null;
    }
    setMicLevel(0);
    setHardwareStatus({ camera: 'idle', mic: 'idle', error: '' });
  };

  const stopAllMedia = () => {
    proctorArmedRef.current = false;
    mutedSinceRef.current = null;
    if (blurTimeoutRef.current) {
      clearTimeout(blurTimeoutRef.current);
      blurTimeoutRef.current = null;
    }
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch (_) {}
    try {
      if (speechRecRef.current) {
        speechRecRef.current.stop();
        speechRecRef.current = null;
      }
    } catch (_) {}
    if (timerRef.current) clearInterval(timerRef.current);
    setIsRecording(false);
    try {
      if (window.speechSynthesis) window.speechSynthesis.cancel();
    } catch (_) {}
    stopProctorStreamOnly();
  };

  const attachMicLevelMeter = (stream) => {
    try {
      if (micMeterIntervalRef.current) clearInterval(micMeterIntervalRef.current);
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      micMeterIntervalRef.current = setInterval(() => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((sum, v) => sum + v, 0) / Math.max(1, data.length);
        setMicLevel(Math.min(100, Math.round((avg / 64) * 100)));
      }, 120);
    } catch (_) {}
  };

  const acquireProctorMedia = async () => {
    if (proctorStreamRef.current) {
      const vt = proctorStreamRef.current.getVideoTracks()[0];
      const at = proctorStreamRef.current.getAudioTracks()[0];
      if (vt && at && vt.readyState === 'live' && at.readyState === 'live' && vt.enabled && at.enabled) {
        return proctorStreamRef.current;
      }
      stopProctorStreamOnly();
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Camera and microphone APIs are unavailable in this browser.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
      audio: { echoCancellation: true, noiseSuppression: true },
    });

    const videoTrack = stream.getVideoTracks()[0];
    const audioTrack = stream.getAudioTracks()[0];
    if (!videoTrack || videoTrack.readyState !== 'live' || !audioTrack || audioTrack.readyState !== 'live') {
      stream.getTracks().forEach(t => t.stop());
      throw new Error('Both Camera and Microphone must be active to start a face-to-face interview.');
    }

    proctorStreamRef.current = stream;
    setHardwareStatus({ camera: 'ready', mic: 'ready', error: '' });
    attachMicLevelMeter(stream);

    if (previewVideoRef.current) previewVideoRef.current.srcObject = stream;
    if (liveVideoRef.current) liveVideoRef.current.srcObject = stream;
    return stream;
  };

  const handleTestHardware = async () => {
    setLaunchError('');
    try {
      await acquireProctorMedia();
    } catch (err) {
      setHardwareStatus({ camera: 'error', mic: 'error', error: err.message });
    }
  };

  // Bind live proctor stream to visible video element whenever stage renders
  useEffect(() => {
    if (!proctorStreamRef.current) return;
    if (stage === 'setup' && previewVideoRef.current) {
      previewVideoRef.current.srcObject = proctorStreamRef.current;
    } else if (stage === 'interview' && liveVideoRef.current) {
      liveVideoRef.current.srcObject = proctorStreamRef.current;
    }
  }, [stage, hardwareStatus.camera]);

  // Terminate active session immediately on any proctoring violation
  const terminateInterviewForViolation = async (reason) => {
    if (!proctorArmedRef.current) return;
    proctorArmedRef.current = false;

    const qObj = questions[activeIdx];
    const capturedTurns = [...sessionTurns];
    if (qObj && currentAnswer.trim()) {
      capturedTurns[activeIdx] = {
        question: qObj.question,
        category: qObj.category || interviewType,
        evalCriteria: qObj.evalCriteria || '',
        answer: currentAnswer.trim(),
        followUps: activeFollowUps,
        durationSec: recordingSeconds,
      };
    }

    stopAllMedia();
    exitStrictFullscreen();

    const terminatedAt = new Date().toISOString();
    setViolationInfo({
      reason,
      terminatedAt,
      completedCount: capturedTurns.filter(Boolean).length,
    });
    setStage('terminated');

    try {
      const violationSession = {
        id: `int_${Date.now()}`,
        targetRole,
        company,
        companyType,
        interviewType,
        seniority,
        mode: 'face-to-face',
        proctoringMode: 'face-to-face',
        status: 'TERMINATED_VIOLATION',
        violationReason: reason,
        terminatedAt,
        overallScore: 0,
        simulatedReadinessSignal: 'Disqualified (Proctoring Violation)',
        turns: capturedTurns.filter(Boolean),
        report: null,
        createdAt: terminatedAt,
      };
      await saveInterviewSessionApi(violationSession);
      const refreshed = await fetchInterviewSessionsApi();
      setSessionHistory(refreshed);
    } catch (_) {}
  };

  // Strict Zero-Tolerance Proctoring Monitor during active interview
  useEffect(() => {
    if (stage !== 'interview') return undefined;

    const armTimer = setTimeout(() => {
      proctorArmedRef.current = true;
    }, 300);

    const checkHardwareTracks = () => {
      if (!proctorArmedRef.current) return;
      const stream = proctorStreamRef.current;
      if (!stream) {
        terminateInterviewForViolation('Proctoring media stream was closed.');
        return;
      }
      const videoTrack = stream.getVideoTracks()[0];
      const audioTrack = stream.getAudioTracks()[0];
      if (!videoTrack || videoTrack.readyState !== 'live' || !videoTrack.enabled) {
        terminateInterviewForViolation('Camera was turned off or disconnected.');
        return;
      }
      if (!audioTrack || audioTrack.readyState !== 'live' || !audioTrack.enabled) {
        terminateInterviewForViolation('Microphone was turned off or disconnected.');
        return;
      }
      if (videoTrack.muted || audioTrack.muted) {
        if (!mutedSinceRef.current) {
          mutedSinceRef.current = Date.now();
        } else if (Date.now() - mutedSinceRef.current > 1500) {
          const which = videoTrack.muted ? 'Camera feed muted/covered' : 'Microphone hardware muted';
          terminateInterviewForViolation(`${which} during face-to-face interview.`);
          return;
        }
      } else {
        mutedSinceRef.current = null;
      }
      if (!document.fullscreenElement) {
        terminateInterviewForViolation('Fullscreen exited (Esc / F11 / browser un-fullscreen).');
      }
    };

    const onFullscreenChange = () => {
      if (proctorArmedRef.current && !document.fullscreenElement) {
        terminateInterviewForViolation('Fullscreen exited (Esc / F11 / browser un-fullscreen).');
      }
    };

    const onKeyDown = (e) => {
      if (!proctorArmedRef.current) return;
      if (e.key === 'Escape' || e.key === 'F11') {
        e.preventDefault();
        e.stopPropagation();
        terminateInterviewForViolation(`Prohibited key pressed during proctored interview (${e.key}).`);
      }
    };

    const onVisibilityChange = () => {
      if (proctorArmedRef.current && document.hidden) {
        terminateInterviewForViolation('Switched browser tab or minimized window during interview.');
      }
    };

    const onWindowBlur = () => {
      if (!proctorArmedRef.current) return;
      blurTimeoutRef.current = setTimeout(() => {
        if (proctorArmedRef.current && (!document.hasFocus() || document.hidden)) {
          terminateInterviewForViolation('Window focus lost (Alt+Tab or external application switched).');
        }
      }, 400);
    };

    const onWindowFocus = () => {
      if (blurTimeoutRef.current) {
        clearTimeout(blurTimeoutRef.current);
        blurTimeoutRef.current = null;
      }
    };

    const stream = proctorStreamRef.current;
    const videoTrack = stream?.getVideoTracks()[0];
    const audioTrack = stream?.getAudioTracks()[0];
    const onVideoEnded = () => terminateInterviewForViolation('Camera stream stopped during interview.');
    const onAudioEnded = () => terminateInterviewForViolation('Microphone stream stopped during interview.');
    videoTrack?.addEventListener('ended', onVideoEnded);
    audioTrack?.addEventListener('ended', onAudioEnded);

    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);
    const pollId = setInterval(checkHardwareTracks, 500);

    return () => {
      clearTimeout(armTimer);
      clearInterval(pollId);
      proctorArmedRef.current = false;
      videoTrack?.removeEventListener('ended', onVideoEnded);
      audioTrack?.removeEventListener('ended', onAudioEnded);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('focus', onWindowFocus);
    };
  }, [stage, activeIdx, currentAnswer]);

  // Text-to-Speech Question Reader
  const speakText = (text) => {
    if (!ttsEnabled || !window.speechSynthesis || !text) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      utterance.onstart = () => setIsSpeakingTTS(true);
      utterance.onend = () => setIsSpeakingTTS(false);
      utterance.onerror = () => setIsSpeakingTTS(false);
      window.speechSynthesis.speak(utterance);
    } catch (_) {
      setIsSpeakingTTS(false);
    }
  };

  // Handle Resume File Upload (PDF, DOCX, TXT, MD)
  const processUploadedResumeFile = async (file) => {
    if (!file) return;
    setIsUploadingResume(true);
    try {
      const formData = new FormData();
      formData.append('resume', file);
      const res = await apiFetch('/api/resume/parse', {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();
      if (res.ok && json.success) {
        const d = json.data || {};
        const fullExtractedText = json.rawText || `${d.fullName || ''} — ${d.headline || ''}\nSkills: ${(d.skills || []).join(', ')}\nExperience: ${d.yearsOfExperience || ''} years`;
        setResumeContext(fullExtractedText);
        const resumeInfo = {
          fileName: file.name,
          fileSize: file.size,
          parsedData: d,
        };
        setUploadedResume(resumeInfo);
        saveSharedResumeProfile({ ...resumeInfo, rawText: fullExtractedText });
        return;
      }
      alert(json.error || 'Could not extract text from uploaded resume file.');
    } catch (err) {
      // Plain text fallback for .txt/.md if offline
      if (/\.(txt|md)$/i.test(file.name)) {
        const reader = new FileReader();
        reader.onload = (ev) => {
          const text = String(ev.target?.result || '').slice(0, 10000);
          setResumeContext(text);
          setUploadedResume({ fileName: file.name, fileSize: file.size, parsedData: null });
        };
        reader.readAsText(file);
      } else {
        alert('Could not reach backend server to extract PDF/DOCX text.');
      }
    } finally {
      setIsUploadingResume(false);
    }
  };

  const handleResumeFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (file) await processUploadedResumeFile(file);
  };

  const handleResumeDrop = async (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) await processUploadedResumeFile(file);
  };

  const handleClearResume = () => {
    setUploadedResume(null);
    setResumeContext('');
    setShowRawResumeText(false);
    if (fileUploadRef.current) fileUploadRef.current.value = '';
  };

  // Start Proctored Face-to-Face AI Interview Session
  const handleStartInterview = async () => {
    setLaunchError('');
    if (!resumeContext.trim()) {
      setLaunchError('Please upload your resume first so the AI generates questions based on your actual skills and projects.');
      return;
    }

    if (!proctoringConsent) {
      setLaunchError('You must accept the mandatory Camera, Microphone & Strict Proctoring policy to launch.');
      return;
    }

    setIsStarting(true);
    setViolationInfo(null);

    // 1. Verify & lock active Camera + Microphone hardware before starting
    try {
      await acquireProctorMedia();
    } catch (err) {
      setIsStarting(false);
      setLaunchError(`Camera & Microphone required: ${err.message}`);
      return;
    }

    // 2. Enforce native browser strict fullscreen BEFORE entering interview stage
    const fsEntered = await enterStrictFullscreen();
    if (!fsEntered) {
      setIsStarting(false);
      setLaunchError('Fullscreen permission was denied. Strict proctored face-to-face mode requires native Fullscreen.');
      return;
    }

    setReport(null);
    setSessionTurns([]);
    setActiveIdx(0);
    setCurrentAnswer('');
    setActiveFollowUps([]);
    setPendingFollowUpQ('');
    setFollowUpAnswer('');
    setLocalAudioMap({});

    try {
      // Collect all previously asked questions for this interviewType (from local history + saved sessions)
      const localKey = `linkedai_asked_qs_${interviewType}`;
      const localAsked = JSON.parse(localStorage.getItem(localKey) || '[]');
      const sessionAsked = (sessionHistory || [])
        .filter(s => s.interviewType === interviewType)
        .flatMap(s => (s.turns || []).map(t => t.question));
      const excludeQuestions = Array.from(new Set([...localAsked, ...sessionAsked])).slice(-40);

      const data = await generatePersonalizedQuestionsApi({
        targetRole,
        interviewType,
        company,
        companyType,
        seniority,
        language,
        resumeContext,
        jobDescription,
        excludeQuestions,
        count: questionCount,
      });

      if (data.questions && data.questions.length > 0) {
        // Persist newly asked questions to client anti-repeat history
        const updatedLocalAsked = Array.from(new Set([
          ...localAsked,
          ...data.questions.map(q => q.question),
        ])).slice(-60);
        localStorage.setItem(localKey, JSON.stringify(updatedLocalAsked));

        setAnalysis(data.analysis || null);
        setQuestions(data.questions);
        setStage('interview');
        if (ttsEnabled) {
          setTimeout(() => speakText(data.questions[0].question), 350);
        }
      }
    } catch (err) {
      console.error('Failed to initialize personalized interview:', err);
      exitStrictFullscreen();
      setLaunchError('Could not reach backend server. Ensure backend is running on port 5000.');
    } finally {
      setIsStarting(false);
    }
  };

  // Capture answer audio using active proctoring microphone track + live Speech-to-Text
  const startVoiceCapture = async () => {
    try {
      const stream = await acquireProctorMedia();
      const audioTrack = stream.getAudioTracks()[0];
      if (!audioTrack || audioTrack.readyState !== 'live' || !audioTrack.enabled) {
        terminateInterviewForViolation('Microphone unavailable when starting answer capture.');
        return;
      }

      const recordStream = new MediaStream([audioTrack]);
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(recordStream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        if (audioRetention === 'local-replay') {
          const url = URL.createObjectURL(blob);
          setLocalAudioMap(prev => ({ ...prev, [activeIdx]: url }));
        }

        // Fallback to server-side Gemini audio transcription if browser STT left answer blank
        const existingText = pendingFollowUpQ ? followUpAnswer : currentAnswer;
        if (!liveTranscriptRef.current.trim() && !existingText.trim() && blob.size > 500) {
          setIsTranscribingAudio(true);
          try {
            const fd = new FormData();
            fd.append('audio', blob, 'voice_answer.webm');
            const trRes = await apiFetch('/api/interview/transcribe', { method: 'POST', body: fd });
            if (trRes.ok) {
              const trJson = await trRes.json();
              if (trJson.transcript) {
                if (pendingFollowUpQ) {
                  setFollowUpAnswer(trJson.transcript);
                } else {
                  setCurrentAnswer(trJson.transcript);
                }
              }
            }
          } catch (_) {} finally {
            setIsTranscribingAudio(false);
          }
        }
      };

      liveTranscriptRef.current = '';
      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordingSeconds(prev => prev + 1);
      }, 1000);

      // Start browser SpeechRecognition for live transcription
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';
        let finalTranscript = currentAnswer ? currentAnswer + ' ' : '';

        recognition.onresult = (event) => {
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              finalTranscript += transcript + ' ';
            } else {
              interim += transcript;
            }
          }
          const combined = (finalTranscript + interim).trim();
          liveTranscriptRef.current = combined;
          if (pendingFollowUpQ) {
            setFollowUpAnswer(combined);
          } else {
            setCurrentAnswer(combined);
          }
        };
        recognition.onerror = () => {};
        recognition.start();
        speechRecRef.current = recognition;
      }
    } catch (err) {
      terminateInterviewForViolation(`Proctoring microphone capture interrupted: ${err.message}`);
    }
  };

  const stopVoiceCapture = () => {
    setIsRecording(false);
    if (timerRef.current) clearInterval(timerRef.current);
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch (_) {}
    try {
      if (speechRecRef.current) {
        speechRecRef.current.stop();
        speechRecRef.current = null;
      }
    } catch (_) {}
  };

  // Trigger Live AI Follow-Up Question
  const handleAskFollowUp = async () => {
    const qObj = questions[activeIdx];
    const ansText = currentAnswer.trim();
    if (!qObj || !ansText) {
      alert('Please provide your initial answer before requesting a live follow-up.');
      return;
    }
    if (isRecording) stopVoiceCapture();

    setIsGeneratingFollowUp(true);
    try {
      const historyContext = sessionTurns.flatMap(t => [
        { role: 'interviewer', text: t.question },
        { role: 'candidate', text: t.answer },
      ]);
      const data = await generateLiveFollowUpApi({
        targetRole,
        interviewType,
        currentQuestion: qObj.question,
        candidateAnswer: ansText,
        conversationHistory: historyContext,
      });

      if (data.needsFollowUp && data.followUpQuestion) {
        setPendingFollowUpQ(data.followUpQuestion);
        setFollowUpRationale(data.rationale || '');
        setFollowUpAnswer('');
        if (ttsEnabled) speakText(data.followUpQuestion);
      } else {
        setPendingFollowUpQ('Your answer covered the main points well. Would you like to add any final metrics or proceed to the next question?');
        setFollowUpRationale('Answer completeness verified.');
      }
    } catch (err) {
      console.error('Follow-up error:', err);
    } finally {
      setIsGeneratingFollowUp(false);
    }
  };

  // Save current question turn and advance or complete
  const commitCurrentTurn = () => {
    if (isRecording) stopVoiceCapture();
    const qObj = questions[activeIdx];
    if (!qObj) return sessionTurns;

    const updatedFollowUps = [...activeFollowUps];
    if (pendingFollowUpQ && followUpAnswer.trim()) {
      updatedFollowUps.push({
        question: pendingFollowUpQ,
        answer: followUpAnswer.trim(),
      });
    }

    const turnRecord = {
      question: qObj.question,
      category: qObj.category || interviewType,
      evalCriteria: qObj.evalCriteria || '',
      answer: currentAnswer.trim() || '(Skipped / No response)',
      followUps: updatedFollowUps,
      durationSec: recordingSeconds,
    };

    const nextTurns = [...sessionTurns];
    nextTurns[activeIdx] = turnRecord;
    setSessionTurns(nextTurns);
    return nextTurns;
  };

  const handleNextQuestion = () => {
    const updatedTurns = commitCurrentTurn();
    if (activeIdx + 1 < questions.length) {
      const nextIdx = activeIdx + 1;
      setActiveIdx(nextIdx);
      setCurrentAnswer(updatedTurns[nextIdx]?.answer || '');
      setActiveFollowUps(updatedTurns[nextIdx]?.followUps || []);
      setPendingFollowUpQ('');
      setFollowUpRationale('');
      setFollowUpAnswer('');
      setRecordingSeconds(0);
      if (ttsEnabled) {
        setTimeout(() => speakText(questions[nextIdx].question), 300);
      }
    }
  };

  const handleCompleteInterview = async () => {
    const completedTurns = commitCurrentTurn();
    // Disarm proctoring before intentionally stopping streams and leaving fullscreen
    proctorArmedRef.current = false;
    stopAllMedia();
    exitStrictFullscreen();
    setIsGeneratingReport(true);

    try {
      const res = await generateComprehensiveReportApi({
        targetRole,
        company,
        interviewType,
        mode: 'face-to-face',
        proctoringMode: 'face-to-face',
        sessionTurns: completedTurns,
        resumeContext,
        jobDescription,
      });

      if (res.report) {
        setReport(res.report);
        setExpandedTurnIdx(0);

        const sessionRecord = {
          id: `int_${Date.now()}`,
          targetRole,
          company,
          companyType,
          interviewType,
          seniority,
          mode: 'face-to-face',
          proctoringMode: 'face-to-face',
          status: 'COMPLETED',
          audioRetention,
          overallScore: res.report.overallScore,
          simulatedReadinessSignal: res.report.simulatedReadinessSignal,
          turns: completedTurns,
          report: res.report,
          createdAt: new Date().toISOString(),
        };

        await saveInterviewSessionApi(sessionRecord);
        const refreshed = await fetchInterviewSessionsApi();
        setSessionHistory(refreshed);
        setStage('report');
      }
    } catch (err) {
      console.error('Report generation failed:', err);
      alert('Failed to generate report. Please verify the backend server is online.');
    } finally {
      setIsGeneratingReport(false);
    }
  };

  // Delete Local Audio Recordings (Privacy Control - Safeguard #2)
  const handleDeleteLocalAudio = () => {
    Object.values(localAudioMap).forEach(url => {
      try { URL.revokeObjectURL(url); } catch (_) {}
    });
    setLocalAudioMap({});
  };

  const handleDeleteSession = async (sessionId) => {
    if (!window.confirm('Permanently delete this interview session and transcript?')) return;
    await deleteInterviewSessionApi(sessionId);
    setSessionHistory(prev => prev.filter(s => s.id !== sessionId));
    if (selectedReplaySession?.id === sessionId) {
      setSelectedReplaySession(null);
    }
  };

  // Export Report as Markdown
  const buildMarkdownReport = (rep) => {
    if (!rep) return '';
    return `# AI Mock Interview Performance Report
Role: ${targetRole} ${company ? `@ ${company}` : ''}
Round Type: ${interviewType} (${seniority})
Mode: ${rep.mode === 'audio' ? 'Voice Interview' : 'Text Interview'}
Simulated Signal: ${rep.simulatedReadinessSignal} (${rep.overallScore}/100)

> DISCLAIMER: ${rep.disclaimer}

## Content Quality Metrics
- Clarity: ${rep.contentMetrics.clarity}%
- Structure (STAR): ${rep.contentMetrics.structureStar}%
- Technical Depth: ${rep.contentMetrics.technicalDepth}%
- Relevance: ${rep.contentMetrics.relevance}%
- Concrete Examples & Metrics: ${rep.contentMetrics.examplesAndMetrics}%

${rep.deliveryIndicators ? `## Observable Voice Delivery Indicators
- Speaking Pace: ${rep.deliveryIndicators.wordsPerMinute} WPM (${rep.deliveryIndicators.pacingAssessment})
- Total Spoken Words: ${rep.deliveryIndicators.totalSpokenWords}
- Filler Words Detected: ${rep.deliveryIndicators.fillerWordCount}
- Note: ${rep.deliveryIndicators.note}` : `## Delivery Indicators
- ${rep.deliveryNote}`}

## Executive Summary
${rep.executiveSummary}

## Turn-by-Turn Feedback & Answer Improvements
${rep.turnFeedback.map((t, i) => `### Q${i + 1}: ${t.question} (Score: ${t.score}%)
**Your Response:** ${t.userAnswer}
**Critique:** ${t.critique}
**Stronger Upgraded Version (${t.improvementFramework}):**
${t.improvedAnswer}
`).join('\n')}

## 7-Day Actionable Practice Plan
**Focus Areas:** ${rep.practicePlan.focusAreas.join(', ')}
${rep.practicePlan.drills.map(d => `- **${d.dayOrPhase} (${d.topic}):** ${d.exercise}`).join('\n')}

**Revision Checklist:**
${rep.practicePlan.revisionChecklist.map(c => `- [ ] ${c}`).join('\n')}
`;
  };

  const handleCopyReport = () => {
    navigator.clipboard.writeText(buildMarkdownReport(report));
    setCopiedReport(true);
    setTimeout(() => setCopiedReport(false), 2000);
  };

  const handleDownloadReport = () => {
    const md = buildMarkdownReport(report);
    const blob = new Blob([md], { type: 'text/markdown' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Mock_Interview_Report_${targetRole.replace(/\s+/g, '_')}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const formatTimer = (sec) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const currentQuestion = questions[activeIdx];

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col">
      {/* Sticky Strict Full-Screen Studio Header */}
      <header className="sticky top-0 z-40 bg-slate-950/90 backdrop-blur-xl border-b border-slate-800 px-6 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {onExit && stage !== 'interview' && (
            <button
              type="button"
              onClick={() => {
                stopAllMedia();
                exitStrictFullscreen();
                onExit();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300 hover:text-white transition-all cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Exit Studio</span>
            </button>
          )}
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center text-white shadow">
              <Video className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white leading-tight">AI Face-to-Face Mock Interview Studio</h2>
              <p className="text-[10px] text-slate-400">
                {stage === 'interview'
                  ? 'Strict Proctored Lock Active — Camera, Mic & Fullscreen Required'
                  : 'Configure session, test Camera & Mic, then enter Proctored Fullscreen'}
              </p>
            </div>
          </div>
        </div>

        {/* Stage Navigation (Locked during Active Proctored Interview) */}
        <div className="flex flex-wrap items-center bg-slate-900 p-1 rounded-xl border border-slate-800 gap-1">
          <button
            disabled={stage === 'interview'}
            onClick={() => stage !== 'interview' && setStage('setup')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              stage === 'setup' ? 'bg-purple-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            1. Setup &amp; Hardware Check
          </button>
          <button
            onClick={() => questions.length > 0 && stage !== 'terminated' && setStage('interview')}
            disabled={questions.length === 0 || stage === 'terminated'}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 ${
              stage === 'interview' ? 'bg-purple-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            2. Live Face-to-Face
          </button>
          <button
            onClick={() => report && stage !== 'interview' && setStage('report')}
            disabled={!report || stage === 'interview'}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 ${
              stage === 'report' ? 'bg-emerald-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            3. Feedback Report
          </button>
          <button
            disabled={stage === 'interview'}
            onClick={() => {
              if (stage === 'interview') return;
              fetchInterviewSessionsApi().then(setSessionHistory).catch(() => {});
              setStage('history');
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              stage === 'history' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>History &amp; Replay ({sessionHistory.length})</span>
          </button>
        </div>

        {/* Proctoring Guard Status Badge */}
        <div className="flex items-center gap-2">
          {stage === 'interview' ? (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-[11px] font-bold text-rose-300">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping"></span>
              <span>PROCTORED LOCK • ESC / F11 / TAB ENDS SESSION</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-[11px] font-semibold text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Proctored on Launch</span>
            </div>
          )}
        </div>
      </header>

      {/* Main Content Container */}
      <div className="flex-1 w-full max-w-7xl mx-auto p-6 sm:p-8 space-y-6">

      {/* ============================================================ */}
      {/* STAGE 1: INTERVIEW SETUP, RESUME+JD ANALYSIS & CONSENT       */}
      {/* ============================================================ */}
      {stage === 'setup' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Interview Parameters & 5 Interview Types (7 cols) */}
          <div className="lg:col-span-7 space-y-5">
            <div className="glass-panel p-5 rounded-2xl border border-slate-800 space-y-4 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Target className="w-4 h-4 text-purple-400" />
                  <h3 className="font-bold text-white text-sm">Configure AI Interview Session</h3>
                </div>
                {(applications.length > 0 || scoutedJobs.length > 0) && (
                  <select
                    aria-label="Import Role from Pipeline"
                    defaultValue=""
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) return;
                      const allItems = [
                        ...applications.map(a => ({ id: `app_${a.id}`, title: a.title, company: a.company, jd: a.notes || '' })),
                        ...scoutedJobs.map(j => ({ id: `job_${j.id}`, title: j.title, company: j.company, jd: j.matchReason || j.match_reason || '' })),
                      ];
                      const chosen = allItems.find(x => x.id === val);
                      if (chosen) {
                        if (chosen.title) setTargetRole(chosen.title);
                        if (chosen.company) setCompany(chosen.company);
                        if (chosen.jd) setJobDescription(chosen.jd);
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-200 max-w-[230px]"
                  >
                    <option value="">Import Role from Pipeline...</option>
                    {applications.slice(0, 8).map(a => (
                      <option key={`app_${a.id}`} value={`app_${a.id}`}>{a.title} @ {a.company}</option>
                    ))}
                    {scoutedJobs.slice(0, 8).map(j => (
                      <option key={`job_${j.id}`} value={`job_${j.id}`}>Scouted: {j.title} @ {j.company}</option>
                    ))}
                  </select>
                )}
              </div>

              {/* 5 Interview Types Selector */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-300">Select Interview Round Type</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {INTERVIEW_TYPES.map((typeObj) => {
                    const IconComp = typeObj.icon;
                    const isSelected = interviewType === typeObj.id;
                    return (
                      <button
                        key={typeObj.id}
                        type="button"
                        onClick={() => setInterviewType(typeObj.id)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                          isSelected
                            ? 'bg-purple-600/15 border-purple-500 text-white shadow-md shadow-purple-900/20'
                            : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <IconComp className={`w-4 h-4 mt-0.5 shrink-0 ${isSelected ? 'text-purple-400' : 'text-slate-400'}`} />
                        <div>
                          <div className="text-xs font-bold">{typeObj.label}</div>
                          <div className="text-[10px] text-slate-400 leading-snug mt-0.5">{typeObj.desc}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Role, Company, Company Type, Seniority, Duration */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2">
                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Target Role</label>
                  <select
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-purple-500"
                  >
                    {!ROLES.includes(targetRole) && targetRole && (
                      <option value={targetRole}>{targetRole}</option>
                    )}
                    {ROLES.map((r, i) => <option key={i} value={r}>{r}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Target Company</label>
                  <input
                    type="text"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="e.g. Google, Stripe, Anthropic"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Company Stage / Type</label>
                  <select
                    value={companyType}
                    onChange={(e) => setCompanyType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-purple-500"
                  >
                    {COMPANY_TYPES.map((c, i) => <option key={i} value={c}>{c}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Seniority Level</label>
                  <select
                    value={seniority}
                    onChange={(e) => setSeniority(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-purple-500"
                  >
                    {SENIORITY_LEVELS.map((s, i) => <option key={i} value={s}>{s}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Session Duration</label>
                  <select
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-purple-500"
                  >
                    <option value={3}>Quick Drill (3 Questions • ~10m)</option>
                    <option value={5}>Standard Round (5 Questions • ~20m)</option>
                    <option value={8}>Full Loop Simulation (8 Questions • ~35m)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Language</label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-purple-500"
                  >
                    <option value="English">English</option>
                    <option value="English (US)">English (US)</option>
                    <option value="English (UK)">English (UK)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Mandatory Proctored Face-to-Face Pre-Check & Privacy Controls */}
            <div className="glass-panel p-5 rounded-2xl border border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
                <h4 className="font-bold text-white text-sm flex items-center gap-2">
                  <Video className="w-4 h-4 text-purple-400" />
                  <span>Face-to-Face Proctoring &amp; Camera/Mic Check</span>
                </h4>
                <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-purple-600/20 text-purple-300 border border-purple-500/40">
                  Camera + Mic Mandatory
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                {/* Webcam Test Viewport */}
                <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-800 aspect-video flex items-center justify-center">
                  <video
                    ref={previewVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className={`w-full h-full object-cover -scale-x-100 ${hardwareStatus.camera === 'ready' ? 'block' : 'hidden'}`}
                  />
                  {hardwareStatus.camera !== 'ready' && (
                    <div className="text-center p-4 space-y-1.5 text-xs text-slate-400">
                      <Camera className="w-6 h-6 mx-auto text-slate-500" />
                      <p>Camera preview inactive</p>
                    </div>
                  )}
                  <div className="absolute top-2 left-2 flex items-center gap-1.5">
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded bg-black/70 border ${
                      hardwareStatus.camera === 'ready' ? 'border-emerald-500/40 text-emerald-300' : 'border-slate-700 text-slate-400'
                    }`}>
                      {hardwareStatus.camera === 'ready' ? 'CAM READY' : 'CAM IDLE'}
                    </span>
                  </div>
                </div>

                {/* Hardware Check Actions + Mic Meter */}
                <div className="space-y-3 text-xs">
                  <button
                    type="button"
                    onClick={handleTestHardware}
                    className="w-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-cyan-400" />
                    <span>{hardwareStatus.camera === 'ready' ? 'Re-Verify Camera & Mic' : 'Test Camera & Microphone'}</span>
                  </button>

                  {hardwareStatus.camera === 'ready' && (
                    <button
                      type="button"
                      onClick={stopProctorStreamOnly}
                      className="w-full py-1.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] text-slate-400 cursor-pointer"
                    >
                      Stop Hardware Preview
                    </button>
                  )}

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span>Microphone Input Signal</span>
                      <span className="font-mono">{hardwareStatus.mic === 'ready' ? `${micLevel}%` : 'Offline'}</span>
                    </div>
                    <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
                      <div
                        className="h-full bg-emerald-500 transition-all duration-100"
                        style={{ width: `${micLevel}%` }}
                      />
                    </div>
                  </div>

                  {hardwareStatus.error && (
                    <p className="text-[11px] text-rose-400">{hardwareStatus.error}</p>
                  )}
                </div>
              </div>

              <div className="space-y-3 bg-slate-950/60 p-4 rounded-xl border border-slate-800 text-xs">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={proctoringConsent}
                    onChange={(e) => setProctoringConsent(e.target.checked)}
                    className="mt-0.5 rounded border-slate-700 bg-slate-900 text-purple-600"
                  />
                  <span className="text-slate-300 leading-snug">
                    <strong>Strict Face-to-Face Proctoring &amp; Privacy Policy:</strong> Both Camera and Microphone must remain active during the interview inside Fullscreen mode. Pressing <code className="text-rose-300">Esc</code> / <code className="text-rose-300">F11</code>, turning off Camera/Mic, or switching tabs immediately ends the interview. Video frames stay local in your browser; temporary audio is purged immediately after transcription.
                  </span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <div>
                    <span className="text-[11px] font-semibold text-slate-400 block mb-1">Audio Retention Policy</span>
                    <select
                      value={audioRetention}
                      onChange={(e) => setAudioRetention(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-200 text-xs"
                    >
                      <option value="transcript-only">Transcript Only (Discard Audio Immediately)</option>
                      <option value="local-replay">Keep Audio in Browser Memory for Replay</option>
                    </select>
                  </div>
                  <div className="flex items-end">
                    <label className="flex items-center gap-2 text-slate-300 pb-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ttsEnabled}
                        onChange={(e) => setTtsEnabled(e.target.checked)}
                        className="rounded border-slate-700 bg-slate-900 text-purple-600"
                      />
                      <span>AI Interviewer Voice Output (TTS)</span>
                    </label>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Uploaded Resume (Required) + Optional JD (5 cols) */}
          <div className="lg:col-span-5 space-y-5">
            <div className="glass-panel p-5 rounded-2xl border border-slate-800 space-y-4 shadow-xl">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <h3 className="font-bold text-white text-sm flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>Upload Resume & Optional JD</span>
                </h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30">
                  Resume Required
                </span>
              </div>

              <input
                ref={fileUploadRef}
                type="file"
                accept=".pdf,.docx,.doc,.txt,.md"
                onChange={handleResumeFileUpload}
                className="hidden"
              />

              <div className="space-y-4 text-xs">
                {/* Resume Upload Dropzone OR Uploaded Summary Card */}
                {!uploadedResume ? (
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={handleResumeDrop}
                    onClick={() => !isUploadingResume && fileUploadRef.current?.click()}
                    className="border-2 border-dashed border-purple-500/40 hover:border-purple-400 bg-slate-950/70 hover:bg-slate-900/60 rounded-2xl p-6 text-center cursor-pointer transition-all space-y-2 group"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-purple-500/15 border border-purple-500/30 text-purple-400 flex items-center justify-center mx-auto group-hover:scale-105 transition-transform">
                      {isUploadingResume ? <Loader2 className="w-6 h-6 animate-spin" /> : <Upload className="w-6 h-6" />}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white">
                        {isUploadingResume ? 'Extracting Skills & Projects from Resume...' : 'Upload Your Resume (PDF, DOCX, TXT)'}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Questions will be generated directly from your uploaded resume projects & stack.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-500/30 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="font-bold text-white truncate">{uploadedResume.fileName}</p>
                          <p className="text-[10px] text-emerald-300">
                            {(uploadedResume.fileSize / 1024).toFixed(1)} KB • Ready for Personalized Interview
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => fileUploadRef.current?.click()}
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-200 cursor-pointer"
                        >
                          Replace
                        </button>
                        <button
                          type="button"
                          onClick={handleClearResume}
                          className="p-1 rounded text-slate-400 hover:text-rose-400 cursor-pointer"
                          title="Remove resume"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {uploadedResume.parsedData?.skills?.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {uploadedResume.parsedData.skills.slice(0, 8).map((sk, idx) => (
                          <span key={idx} className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] text-purple-300">
                            {sk}
                          </span>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setShowRawResumeText(!showRawResumeText)}
                      className="text-[11px] text-slate-400 hover:text-slate-200 underline cursor-pointer"
                    >
                      {showRawResumeText ? 'Hide Extracted Text' : 'View Extracted Resume Text'}
                    </button>

                    {showRawResumeText && (
                      <textarea
                        rows={5}
                        value={resumeContext}
                        onChange={(e) => setResumeContext(e.target.value)}
                        className="w-full p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-300 font-mono leading-relaxed"
                      />
                    )}
                  </div>
                )}

                {/* Optional Job Description */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-slate-300 font-semibold">Target Job Description</label>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                      Optional
                    </span>
                  </div>
                  <textarea
                    rows={4}
                    value={jobDescription}
                    onChange={(e) => setJobDescription(e.target.value)}
                    placeholder="Optional: Paste a job description if you want role-gap checks. Leave blank to generate questions strictly from your uploaded resume."
                    className="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 focus:outline-none focus:border-purple-500 leading-relaxed font-sans"
                  />
                </div>

                {launchError && (
                  <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-[11px] font-semibold">
                    {launchError}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleStartInterview}
                  disabled={isStarting || isUploadingResume || !resumeContext.trim() || !proctoringConsent}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white font-bold text-xs tracking-wide shadow-lg shadow-purple-600/30 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isStarting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Locking Camera/Mic &amp; Launching Proctored Session...</span>
                    </>
                  ) : (
                    <>
                      <Video className="w-4 h-4" />
                      <span>Launch Proctored Face-to-Face Interview</span>
                    </>
                  )}
                </button>

                {!resumeContext.trim() && (
                  <p className="text-[11px] text-amber-400/90 text-center">
                    Upload your resume above to generate interview questions based on your profile.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* STAGE 2: LIVE CONVERSATIONAL AI INTERVIEWER                  */}
      {/* ============================================================ */}
      {stage === 'interview' && currentQuestion && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Active Question & Conversational Dialogue (7 cols) */}
          <div className="lg:col-span-7 space-y-5">
            {/* Interviewer Header & Resume+JD Context */}
            <div className="glass-panel p-5 rounded-2xl border border-slate-800 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/30 text-[11px] font-bold">
                    {interviewType}
                  </span>
                  <span className="text-xs font-bold text-slate-300">
                    Question {activeIdx + 1} of {questions.length}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {currentQuestion.difficulty && (
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                      currentQuestion.difficulty === 'High'
                        ? 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                        : 'bg-blue-500/10 text-blue-300 border-blue-500/30'
                    }`}>
                      {currentQuestion.difficulty}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => speakText(pendingFollowUpQ || currentQuestion.question)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
                    title="Read question aloud (TTS)"
                  >
                    {isSpeakingTTS ? <Volume2 className="w-4 h-4 text-purple-400 animate-pulse" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Active Question */}
              <div className="space-y-2">
                <h3 className="text-base sm:text-lg font-bold text-white leading-relaxed">
                  {currentQuestion.question}
                </h3>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                  {currentQuestion.sourceHint && (
                    <span className="bg-slate-900 px-2 py-0.5 rounded border border-slate-800 text-purple-300">
                      {currentQuestion.sourceHint}
                    </span>
                  )}
                  <span>
                    <strong>Focus:</strong> {currentQuestion.evalCriteria}
                  </span>
                </div>
              </div>

              {/* Live Follow-Up Question Bubble (if triggered) */}
              {pendingFollowUpQ && (
                <div className="p-4 rounded-xl bg-indigo-950/40 border border-indigo-500/40 space-y-2 animate-fade-in">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-indigo-300 flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5" /> Live AI Interviewer Follow-Up
                    </span>
                    {followUpRationale && (
                      <span className="text-[10px] text-indigo-400/80 font-mono">{followUpRationale}</span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-white leading-relaxed">{pendingFollowUpQ}</p>
                </div>
              )}

              {/* Question Navigation Dots */}
              <div className="flex items-center gap-2 pt-2 border-t border-slate-800/80 overflow-x-auto">
                {questions.map((_, idx) => {
                  const isAnswered = Boolean(sessionTurns[idx]?.answer);
                  return (
                    <button
                      key={idx}
                      onClick={() => {
                        commitCurrentTurn();
                        setActiveIdx(idx);
                        setCurrentAnswer(sessionTurns[idx]?.answer || '');
                        setActiveFollowUps(sessionTurns[idx]?.followUps || []);
                        setPendingFollowUpQ('');
                      }}
                      className={`w-8 h-8 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer ${
                        activeIdx === idx
                          ? 'bg-purple-600 text-white shadow-md'
                          : isAnswered
                            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                            : 'bg-slate-900 text-slate-400 border border-slate-800'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Answer Input Panel (Face-to-Face Voice STT Only) */}
            <div className="glass-panel p-5 rounded-2xl border border-slate-800 space-y-4 shadow-xl">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-purple-600/20 text-purple-200 border border-purple-500/40">
                    <Video className="w-3.5 h-3.5 text-purple-400" /> Face-to-Face Voice Answer
                  </span>
                </div>

                <span className="text-[11px] font-mono text-slate-400">
                  {pendingFollowUpQ ? 'Answering Follow-Up' : 'Primary Answer'} • {formatTimer(recordingSeconds)}
                </span>
              </div>

              {/* Voice Controls */}
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {!isRecording ? (
                    <button
                      type="button"
                      onClick={startVoiceCapture}
                      className="flex items-center gap-2 px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-lg shadow-rose-600/30 cursor-pointer"
                    >
                      <Mic className="w-3.5 h-3.5" />
                      <span>{currentAnswer ? 'Resume Speaking' : 'Start Speaking'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopVoiceCapture}
                      className="flex items-center gap-2 px-4 py-2 rounded-full bg-slate-800 text-rose-400 border border-rose-500/40 text-xs font-bold animate-pulse cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Stop Recording ({formatTimer(recordingSeconds)})</span>
                    </button>
                  )}

                  {isTranscribingAudio && (
                    <span className="flex items-center gap-1.5 text-[11px] text-purple-300 font-semibold">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Transcribing audio...
                    </span>
                  )}

                  {localAudioMap[activeIdx] && (
                    <audio src={localAudioMap[activeIdx]} controls className="h-8 max-w-[200px]" />
                  )}
                </div>

                <span className="text-[10px] text-slate-400 font-mono">
                  {audioRetention === 'local-replay' ? 'Local Replay Enabled' : 'Transcript-Only Privacy'}
                </span>
              </div>

              {/* Read-Only Live Speech Transcript Box */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-400 flex items-center justify-between">
                  <span>
                    {pendingFollowUpQ
                      ? 'Your Spoken Follow-Up Transcript:'
                      : 'Your Spoken Answer Transcript:'}
                  </span>
                  <span className="text-[10px] font-mono text-amber-400/90 flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Speech-Only (Read-Only)
                  </span>
                </label>
                <textarea
                  rows={6}
                  readOnly
                  value={pendingFollowUpQ ? followUpAnswer : currentAnswer}
                  placeholder='Click "Start Speaking" above while looking at your camera — your spoken answer appears here automatically...'
                  className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none leading-relaxed cursor-default select-none"
                />
              </div>

              {/* Action Buttons: Ask Live Follow-up, Next Question, Finish */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                {!pendingFollowUpQ ? (
                  <button
                    type="button"
                    onClick={handleAskFollowUp}
                    disabled={isGeneratingFollowUp || !currentAnswer.trim()}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-300 text-xs font-semibold transition-all cursor-pointer disabled:opacity-40"
                  >
                    {isGeneratingFollowUp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MessageSquare className="w-3.5 h-3.5" />}
                    <span>Get Live AI Follow-Up</span>
                  </button>
                ) : (
                  <span className="text-xs text-emerald-400 font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Follow-up active — respond above then proceed
                  </span>
                )}

                <div className="flex items-center gap-2">
                  {activeIdx + 1 < questions.length ? (
                    <button
                      type="button"
                      onClick={handleNextQuestion}
                      className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold border border-slate-700 cursor-pointer"
                    >
                      <span>Save & Next Question</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleCompleteInterview}
                      disabled={isGeneratingReport}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold shadow-lg shadow-emerald-600/30 cursor-pointer disabled:opacity-50"
                    >
                      {isGeneratingReport ? <Loader2 className="w-4 h-4 animate-spin" /> : <Award className="w-4 h-4" />}
                      <span>Finish & Generate Feedback Report</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Live Face-to-Face Webcam + Insights & Quick Finish (5 cols) */}
          <div className="lg:col-span-5 space-y-4 sticky top-24">
            {/* Proctored Candidate Webcam & Mic Monitor */}
            <div className="glass-panel p-4 rounded-2xl border border-slate-800 space-y-3 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Video className="w-4 h-4 text-emerald-400" /> Live Proctored Feed
                </span>
                <div className="flex items-center gap-1.5 text-[10px] font-mono">
                  <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    CAM ON
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    MIC {micLevel}%
                  </span>
                </div>
              </div>
              <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-black aspect-video">
                <video
                  ref={liveVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover -scale-x-100"
                />
                <div className="absolute bottom-2 left-2 right-2 h-1.5 bg-slate-900/90 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-100"
                    style={{ width: `${micLevel}%` }}
                  />
                </div>
              </div>
              <p className="text-[10px] text-slate-400 leading-snug">
                Video stays private in browser memory. Disabling camera/mic, pressing Esc/F11, or switching tabs immediately ends the session.
              </p>
            </div>

            {analysis && (
              <div className="glass-panel p-5 rounded-2xl border border-slate-800 space-y-4 shadow-xl">
                <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Brain className="w-4 h-4 text-purple-400" /> {jobDescription.trim() ? 'Resume + Optional JD Alignment' : 'Uploaded Resume Focus'}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">{company || companyType}</span>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">{analysis.tailoringStrategy}</p>

                {analysis.projectHooks?.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold text-purple-300">Extracted Resume Projects / Experience:</span>
                    <ul className="space-y-1 text-[11px] text-slate-400">
                      {analysis.projectHooks.slice(0, 3).map((hook, i) => (
                        <li key={i} className="truncate">&bull; {hook}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {analysis.matchedSkills?.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold text-emerald-400">Matched Strengths:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {analysis.matchedSkills.map((s, i) => (
                        <span key={i} className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-[10px] text-emerald-300">
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {analysis.identifiedGaps?.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold text-amber-400">Probed Gap Areas:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {analysis.identifiedGaps.map((g, i) => (
                        <span key={i} className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-[10px] text-amber-300">
                          {g}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="glass-panel p-5 rounded-2xl border border-slate-800 space-y-3">
              <h4 className="font-bold text-white text-xs">End Session Early?</h4>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                You can conclude the mock interview at any time to generate your full scorecard, STAR answer improvements, and practice plan for all answered questions.
              </p>
              <button
                type="button"
                onClick={handleCompleteInterview}
                disabled={isGeneratingReport}
                className="w-full py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 font-bold text-xs transition-all cursor-pointer disabled:opacity-40"
              >
                {isGeneratingReport ? 'Compiling Feedback Report...' : 'Complete Interview & View Report'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* STAGE 3: COMPREHENSIVE REPORT, IMPROVEMENT & PRACTICE PLAN   */}
      {/* ============================================================ */}
      {stage === 'report' && report && (
        <div className="space-y-6">
          {/* Safeguard #5: Explicit Simulated Feedback Disclaimer */}
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3 text-xs text-amber-200">
            <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <strong>Simulated Practice Evaluation Notice:</strong> {report.disclaimer}
            </div>
          </div>

          {/* Executive Scorecard Header */}
          <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-5 shadow-xl">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-400" />
                  <h3 className="text-lg font-bold text-white">
                    {targetRole} {company ? `@ ${company}` : ''} — {interviewType} Report
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    {report.simulatedReadinessSignal}
                  </span>
                  <span className="text-xs font-mono text-slate-400">
                    Score: <strong className="text-white">{report.overallScore}/100</strong>
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopyReport}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  {copiedReport ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedReport ? 'Copied!' : 'Copy Markdown'}</span>
                </button>
                <button
                  onClick={handleDownloadReport}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-xs font-bold text-white cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Report</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / PDF</span>
                </button>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">{report.executiveSummary}</p>

            {/* Safeguard #1: Observable Content Quality vs Voice Delivery Indicators */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-8 space-y-2">
                <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                  Observable Content Quality Metrics
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {[
                    { label: 'Clarity', val: report.contentMetrics.clarity, color: 'text-cyan-400' },
                    { label: 'Structure (STAR)', val: report.contentMetrics.structureStar, color: 'text-blue-400' },
                    { label: 'Technical Depth', val: report.contentMetrics.technicalDepth, color: 'text-purple-400' },
                    { label: 'Relevance', val: report.contentMetrics.relevance, color: 'text-emerald-400' },
                    { label: 'Examples/Metrics', val: report.contentMetrics.examplesAndMetrics, color: 'text-amber-400' },
                  ].map((m, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 text-center">
                      <div className={`text-xl font-bold font-mono ${m.color}`}>{m.val}%</div>
                      <div className="text-[10px] text-slate-400 mt-1">{m.label}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-4 space-y-2">
                <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                  Voice Delivery Indicators
                </span>
                {report.deliveryIndicators ? (
                  <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Speaking Pace:</span>
                      <span className="font-mono font-bold text-purple-300">{report.deliveryIndicators.wordsPerMinute} WPM</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Filler Words Detected:</span>
                      <span className="font-mono font-bold text-amber-300">{report.deliveryIndicators.fillerWordCount}</span>
                    </div>
                    <p className="text-[10px] text-slate-500 pt-1 border-t border-slate-800">
                      {report.deliveryIndicators.pacingAssessment}
                    </p>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 text-xs text-slate-400 h-[92px] flex items-center">
                    {report.deliveryNote}
                  </div>
                )}
              </div>
            </div>

            {/* Strengths & Improvement Themes */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/20 space-y-2 text-xs">
                <span className="font-bold text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Observed Strengths
                </span>
                <ul className="space-y-1 text-slate-300">
                  {report.strengths.map((s, i) => <li key={i}>&bull; {s}</li>)}
                </ul>
              </div>
              <div className="p-4 rounded-xl bg-amber-500/5 border border-amber-500/20 space-y-2 text-xs">
                <span className="font-bold text-amber-400 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4" /> Highest-Leverage Improvements
                </span>
                <ul className="space-y-1 text-slate-300">
                  {report.areasForImprovement.map((a, i) => <li key={i}>&bull; {a}</li>)}
                </ul>
              </div>
            </div>
          </div>

          {/* Module 7: Turn-by-Turn Answer Improvement (STAR / Technical Refactor) */}
          <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
            <h4 className="font-bold text-white text-base flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-purple-400" />
              <span>Answer Improvement & Coaching Breakdown</span>
            </h4>

            <div className="space-y-3">
              {report.turnFeedback.map((turn, idx) => {
                const isOpen = expandedTurnIdx === idx;
                return (
                  <div key={idx} className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-hidden">
                    <button
                      onClick={() => setExpandedTurnIdx(isOpen ? -1 : idx)}
                      className="w-full p-4 flex items-center justify-between text-left cursor-pointer hover:bg-slate-800/40"
                    >
                      <div className="flex items-center gap-3 pr-4">
                        <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 font-mono text-xs font-bold">
                          Q{idx + 1}
                        </span>
                        <span className="text-xs font-bold text-white line-clamp-1">{turn.question}</span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-xs font-bold text-emerald-400">{turn.score}%</span>
                        <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                      </div>
                    </button>

                    {isOpen && (
                      <div className="p-4 pt-0 border-t border-slate-800/80 space-y-4 text-xs">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3">
                          <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
                            <span className="font-bold text-slate-400 uppercase text-[10px]">Your Answer</span>
                            <p className="text-slate-300 whitespace-pre-wrap leading-relaxed">{turn.userAnswer}</p>
                            {localAudioMap[idx] && (
                              <audio src={localAudioMap[idx]} controls className="w-full h-8 mt-2" />
                            )}
                            <p className="text-amber-300/90 pt-2 border-t border-slate-800/80">
                              <strong>Coach Critique:</strong> {turn.critique}
                            </p>
                          </div>

                          <div className="p-3.5 rounded-xl bg-emerald-950/20 border border-emerald-500/30 space-y-2">
                            <span className="font-bold text-emerald-400 uppercase text-[10px]">
                              Stronger Upgraded Version ({turn.improvementFramework})
                            </span>
                            <p className="text-slate-200 whitespace-pre-wrap leading-relaxed">{turn.improvedAnswer}</p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Module 8: Personalized Practice Plan & Drills */}
          <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
            <h4 className="font-bold text-white text-base flex items-center gap-2">
              <ListChecks className="w-4 h-4 text-cyan-400" />
              <span>7-Day Targeted Practice Plan & Weak-Area Drills</span>
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              {report.practicePlan.drills.map((d, i) => (
                <div key={i} className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                  <span className="text-[10px] font-mono font-bold text-cyan-400 uppercase">{d.dayOrPhase}</span>
                  <h5 className="font-bold text-white text-sm">{d.topic}</h5>
                  <p className="text-slate-400 leading-relaxed">{d.exercise}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 text-xs">
              <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 space-y-2">
                <span className="font-bold text-purple-300">Likely Next-Round Follow-Up Questions:</span>
                <ul className="space-y-1 text-slate-300">
                  {report.practicePlan.likelyNextQuestions.map((q, i) => <li key={i}>&bull; {q}</li>)}
                </ul>
              </div>
              <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 space-y-2">
                <span className="font-bold text-emerald-300">Pre-Interview Revision Checklist:</span>
                <ul className="space-y-1 text-slate-300">
                  {report.practicePlan.revisionChecklist.map((c, i) => <li key={i}>&#9744; {c}</li>)}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* STAGE: TERMINATED DUE TO PROCTORING VIOLATION                */}
      {/* ============================================================ */}
      {stage === 'terminated' && violationInfo && (
        <div className="max-w-2xl mx-auto my-8 glass-panel p-8 rounded-2xl border border-rose-500/40 bg-rose-950/15 space-y-5 text-center shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center mx-auto text-rose-400">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <span className="text-[11px] font-mono uppercase tracking-wider px-3 py-1 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30">
              Proctoring Violation — Session Terminated
            </span>
            <h3 className="text-2xl font-extrabold text-white pt-2">Mock Interview Ended</h3>
            <p className="text-xs text-slate-300 leading-relaxed max-w-lg mx-auto">
              Our strict face-to-face proctoring monitor detected a rule violation and terminated the interview immediately to maintain authentic exam integrity.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-950/80 border border-rose-500/30 text-left space-y-2 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Violation Detected:</span>
              <span className="font-bold text-rose-300 text-right">{violationInfo.reason}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Terminated At:</span>
              <span className="font-mono text-slate-300">{new Date(violationInfo.terminatedAt).toLocaleTimeString()}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Answered Before Termination:</span>
              <span className="font-mono text-slate-300">{violationInfo.completedCount} question(s)</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setViolationInfo(null);
                setStage('setup');
              }}
              className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer"
            >
              Return to Interview Setup
            </button>
            <button
              type="button"
              onClick={() => {
                fetchInterviewSessionsApi().then(setSessionHistory).catch(() => {});
                setStage('history');
              }}
              className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
            >
              View Violation Audit in History
            </button>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* STAGE 4: USER-SCOPED SESSION HISTORY & REPLAY                */}
      {/* ============================================================ */}
      {stage === 'history' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Session List (5 cols) */}
          <div className="lg:col-span-5 space-y-3">
            <div className="glass-panel p-4 rounded-2xl border border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-2">
                <Lock className="w-3.5 h-3.5 text-emerald-400" /> Your Private Session History
              </span>
              {Object.keys(localAudioMap).length > 0 && (
                <button
                  onClick={handleDeleteLocalAudio}
                  className="text-[10px] text-rose-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> Purge Local Audio
                </button>
              )}
            </div>

            {sessionHistory.map((sess) => (
              <div
                key={sess.id}
                onClick={() => setSelectedReplaySession(sess)}
                className={`glass-card p-4 rounded-2xl border transition-all cursor-pointer space-y-2 ${
                  selectedReplaySession?.id === sess.id
                    ? 'border-purple-500 bg-purple-950/20'
                    : 'border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-white text-sm">{sess.targetRole}</h4>
                    <p className="text-[11px] text-slate-400">
                      {sess.interviewType} {sess.company ? `• ${sess.company}` : ''} • {sess.proctoringMode || (sess.mode === 'audio' ? 'Voice' : 'Face-to-Face')}
                    </p>
                    {sess.status === 'TERMINATED_VIOLATION' && (
                      <p className="text-[10px] text-rose-400 font-semibold mt-0.5">
                        Violation: {sess.violationReason}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`font-mono text-xs font-bold px-2 py-0.5 rounded border ${
                      sess.status === 'TERMINATED_VIOLATION'
                        ? 'text-rose-300 bg-rose-500/15 border-rose-500/30'
                        : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                    }`}>
                      {sess.status === 'TERMINATED_VIOLATION' ? 'Violation Ended' : `${sess.overallScore}%`}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteSession(sess.id);
                      }}
                      className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                      title="Delete session permanently"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="text-[10px] text-slate-500 font-mono">
                  {new Date(sess.createdAt).toLocaleString()}
                </div>
              </div>
            ))}

            {sessionHistory.length === 0 && (
              <div className="glass-panel p-8 rounded-2xl border border-slate-800 text-center text-xs text-slate-400">
                No past interview sessions stored yet. Complete a session to view transcripts and replay here.
              </div>
            )}
          </div>

          {/* Session Replay Panel (7 cols) */}
          <div className="lg:col-span-7">
            {selectedReplaySession ? (
              <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4 shadow-xl">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                  <div>
                    <h4 className="font-bold text-white text-base">
                      Session Replay: {selectedReplaySession.targetRole}
                    </h4>
                    <p className="text-xs text-slate-400">
                      {selectedReplaySession.simulatedReadinessSignal} ({selectedReplaySession.overallScore}/100)
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      if (selectedReplaySession.report) {
                        setReport(selectedReplaySession.report);
                        setTargetRole(selectedReplaySession.targetRole);
                        setCompany(selectedReplaySession.company || '');
                        setInterviewType(selectedReplaySession.interviewType);
                        setStage('report');
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Open Full Report
                  </button>
                </div>

                <div className="space-y-4 max-h-[540px] overflow-y-auto pr-1">
                  {(selectedReplaySession.turns || []).map((t, i) => (
                    <div key={i} className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2 text-xs">
                      <div className="font-bold text-purple-300">Interviewer (Q{i + 1}): {t.question}</div>
                      <div className="text-slate-200 bg-slate-950 p-3 rounded-lg border border-slate-800">
                        <span className="text-[10px] font-bold text-slate-400 block mb-1">Your Transcript:</span>
                        {t.answer}
                      </div>
                      {(t.followUps || []).map((fu, fi) => (
                        <div key={fi} className="pl-3 border-l-2 border-indigo-500/50 space-y-1">
                          <div className="text-indigo-300 font-semibold">Follow-Up: {fu.question}</div>
                          <div className="text-slate-300">{fu.answer}</div>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="glass-panel p-12 rounded-2xl border border-slate-800 text-center space-y-2 text-slate-400">
                <History className="w-8 h-8 mx-auto text-slate-600" />
                <p className="text-xs">Select any past interview session on the left to replay questions, answers, and follow-up probes.</p>
              </div>
            )}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
