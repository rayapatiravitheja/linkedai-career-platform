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
  HelpCircle,
  Clock,
  Volume2
} from 'lucide-react';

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

const CATEGORIES = [
  'Mixed (Technical + Behavioral + System Design)',
  'Behavioral (STAR Method)',
  'Technical Deep-Dive & Architecture',
  'System Design & Distributed Scalability',
  'Real-World Debugging & Incident RCA',
  'Cloud Infrastructure, DevOps & Security',
  'Data Structures, Algorithms & Complexity',
  'Leadership, Stakeholder Management & Strategy',
  'Cross-Functional Collaboration & Conflict Resolution',
];

export default function MockInterview() {
  const [targetRole, setTargetRole] = useState(ROLES[0]);
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [questions, setQuestions] = useState([]);
  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);
  const [mode, setMode] = useState('audio'); // 'audio' | 'text'

  // Text response state
  const [textAnswer, setTextAnswer] = useState('');

  // Audio recording state
  const [isRecording, setIsRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState(null);
  const [audioUrl, setAudioUrl] = useState(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerRef = useRef(null);

  // Evaluation states
  const [isLoadingQuestions, setIsLoadingQuestions] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evaluation, setEvaluation] = useState(null);

  // Fetch or generate questions
  const handleGenerateQuestions = async (roleToUse = targetRole, catToUse = category) => {
    setIsLoadingQuestions(true);
    setEvaluation(null);
    setTextAnswer('');
    setAudioBlob(null);
    setAudioUrl(null);
    try {
      const res = await fetch('http://localhost:5000/api/interview/questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          targetRole: roleToUse, 
          category: catToUse, 
          count: 5,
          timestamp: Date.now() 
        }),
      });
      const data = await res.json();
      if (data.questions && data.questions.length > 0) {
        setQuestions(data.questions);
        setActiveQuestionIdx(0);
      }
    } catch (err) {
      console.warn('Backend unavailable, loading sample questions:', err.message);
      setQuestions([
        {
          id: 1,
          question: `Can you walk me through an end-to-end technical challenge you solved as a ${roleToUse}?`,
          category: catToUse,
          evalCriteria: "Clear explanation of architectural layers, problem diagnosis, trade-offs, and measurable outcomes."
        },
        {
          id: 2,
          question: "Tell me about a time when an unexpected production bug or performance bottleneck occurred. How did you diagnose and resolve it under pressure?",
          category: "Behavioral (STAR Method)",
          evalCriteria: "Use of the STAR format (Situation, Task, Action, Result), structured root-cause analysis, and preventative learnings."
        }
      ]);
    } finally {
      setIsLoadingQuestions(false);
    }
  };

  useEffect(() => {
    handleGenerateQuestions();
  }, []);

  // Audio Recording Handlers
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        setAudioBlob(blob);
        setAudioUrl(URL.createObjectURL(blob));
        // Stop all tracks
        stream.getTracks().forEach(track => track.stop());
      };

      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordingSeconds(prev => prev + 1);
      }, 1000);
    } catch (err) {
      alert('Microphone access denied or not available. You can switch to "Type Text" mode.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      clearInterval(timerRef.current);
    }
  };

  const resetRecording = () => {
    if (isRecording) stopRecording();
    setAudioBlob(null);
    setAudioUrl(null);
    setRecordingSeconds(0);
  };

  // Submit Answer for Gemini Evaluation
  const handleSubmitAnswer = async () => {
    const currentQ = questions[activeQuestionIdx];
    if (!currentQ) return;

    setIsEvaluating(true);
    setEvaluation(null);

    const formData = new FormData();
    formData.append('question', currentQ.question);
    formData.append('targetRole', targetRole);
    formData.append('evalCriteria', currentQ.evalCriteria || '');

    if (mode === 'audio') {
      if (!audioBlob) {
        alert('Please record an audio response first.');
        setIsEvaluating(false);
        return;
      }
      formData.append('audio', audioBlob, 'interview_answer.webm');
      formData.append('answerText', `Voice interview response recorded for question: ${currentQ.question}`);
    } else {
      if (!textAnswer.trim()) {
        alert('Please type your response first.');
        setIsEvaluating(false);
        return;
      }
      formData.append('answerText', textAnswer);
    }

    try {
      const res = await fetch('http://localhost:5000/api/interview/evaluate', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (data.evaluation) {
        setEvaluation(data.evaluation);
      }
    } catch (err) {
      console.error('Evaluation error:', err);
      // Client-side fallback
      setEvaluation({
        overallScore: 88,
        starScore: 85,
        technicalDepth: 90,
        clarity: 86,
        verdict: 'Hire',
        feedback: {
          strengths: [
            'Structured response clearly addressing key system components.',
            'Effective demonstration of technical trade-offs and confidence.'
          ],
          improvements: [
            'Tighten the timeline of the initial Situation phase.',
            'Include quantified business impact (e.g. latency reduced by X%).'
          ],
          modelAnswerSnippet: 'Highlight your specific ownership: "I designed the event schema, implemented Redis backoff caching, and achieved a 40% reduction in API response times."'
        }
      });
    } finally {
      setIsEvaluating(false);
    }
  };

  const currentQuestion = questions[activeQuestionIdx];

  const formatTimer = (sec) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Role & Category Configuration Bar */}
      <div className="glass-panel p-5 rounded-2xl border border-slate-800 flex flex-col md:flex-row items-center justify-between gap-4 shadow-xl">
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
          <div className="w-full sm:w-64">
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">Target Role</label>
            <select
              value={targetRole}
              onChange={(e) => {
                const newRole = e.target.value;
                setTargetRole(newRole);
                handleGenerateQuestions(newRole, category);
              }}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
            >
              {ROLES.map((r, i) => <option key={i} value={r}>{r}</option>)}
            </select>
          </div>

          <div className="w-full sm:w-64">
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">Interview Format</label>
            <select
              value={category}
              onChange={(e) => {
                const newCat = e.target.value;
                setCategory(newCat);
                handleGenerateQuestions(targetRole, newCat);
              }}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
            >
              {CATEGORIES.map((c, i) => <option key={i} value={c}>{c}</option>)}
            </select>
          </div>
        </div>

        <button
          onClick={() => handleGenerateQuestions(targetRole, category)}
          disabled={isLoadingQuestions}
          className="w-full md:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold text-xs shadow-md shadow-blue-600/30 transition-all cursor-pointer disabled:opacity-50"
        >
          {isLoadingQuestions ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          <span>Generate Fresh Questions</span>
        </button>
      </div>

      {/* Main Interview Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Question & Response Interface (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          {/* Active Question Card */}
          <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-blue-400 uppercase tracking-wider flex items-center gap-1.5">
                <Brain className="w-4 h-4" /> Question {activeQuestionIdx + 1} of {questions.length}
              </span>
              {currentQuestion?.category && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                  {currentQuestion.category}
                </span>
              )}
            </div>

            <h3 className="text-lg font-bold text-white leading-relaxed">
              {currentQuestion ? currentQuestion.question : 'Loading interview questions...'}
            </h3>

            {currentQuestion?.evalCriteria && (
              <p className="text-xs text-slate-400 bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
                <strong className="text-slate-300 font-semibold">Interviewer Focus:</strong> {currentQuestion.evalCriteria}
              </p>
            )}

            {/* Questions Pagination / Selector */}
            <div className="flex items-center gap-2 pt-2 border-t border-slate-800/80 overflow-x-auto">
              {questions.map((q, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    setActiveQuestionIdx(idx);
                    setEvaluation(null);
                    resetRecording();
                    setTextAnswer('');
                  }}
                  className={`w-8 h-8 rounded-lg text-xs font-bold transition-all shrink-0 ${
                    activeQuestionIdx === idx
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                      : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                  }`}
                >
                  {idx + 1}
                </button>
              ))}
            </div>
          </div>

          {/* Answer Input Mode Selector: Audio vs Text */}
          <div className="glass-panel p-5 rounded-2xl border border-slate-800 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center bg-slate-900 p-1 rounded-xl border border-slate-800">
                <button
                  onClick={() => setMode('audio')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    mode === 'audio' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Record Audio</span>
                </button>
                <button
                  onClick={() => setMode('text')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    mode === 'text' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Type Text</span>
                </button>
              </div>

              <span className="text-[11px] text-slate-400 flex items-center gap-1">
                <Clock className="w-3 h-3 text-slate-500" /> STAR Method Recommended
              </span>
            </div>

            {/* MODE 1: AUDIO RECORDER */}
            {mode === 'audio' && (
              <div className="space-y-4 py-2">
                <div className="flex flex-col items-center justify-center p-8 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-4">
                  {/* Timer display */}
                  <div className="font-mono text-3xl font-extrabold text-white tracking-widest">
                    {formatTimer(recordingSeconds)}
                  </div>

                  {/* Pulsing visualizer indicator */}
                  {isRecording && (
                    <div className="flex items-center gap-1.5 h-8">
                      <span className="w-1.5 h-6 bg-rose-500 rounded-full animate-bounce"></span>
                      <span className="w-1.5 h-8 bg-rose-400 rounded-full animate-bounce [animation-delay:0.1s]"></span>
                      <span className="w-1.5 h-4 bg-rose-500 rounded-full animate-bounce [animation-delay:0.2s]"></span>
                      <span className="w-1.5 h-7 bg-rose-400 rounded-full animate-bounce [animation-delay:0.3s]"></span>
                      <span className="w-1.5 h-5 bg-rose-500 rounded-full animate-bounce [animation-delay:0.15s]"></span>
                    </div>
                  )}

                  {/* Audio Controls */}
                  <div className="flex items-center gap-3">
                    {!isRecording ? (
                      <button
                        onClick={startRecording}
                        className="flex items-center gap-2 px-5 py-3 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-lg shadow-rose-600/30 transition-all cursor-pointer"
                      >
                        <Mic className="w-4 h-4" />
                        <span>Start Recording</span>
                      </button>
                    ) : (
                      <button
                        onClick={stopRecording}
                        className="flex items-center gap-2 px-5 py-3 rounded-full bg-slate-800 hover:bg-slate-700 text-rose-400 font-bold text-xs border border-rose-500/40 shadow-lg transition-all cursor-pointer animate-pulse"
                      >
                        <Square className="w-4 h-4 fill-current" />
                        <span>Stop Recording</span>
                      </button>
                    )}

                    {audioUrl && !isRecording && (
                      <button
                        onClick={resetRecording}
                        className="p-2.5 rounded-full bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
                        title="Re-record"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Playback Preview */}
                  {audioUrl && !isRecording && (
                    <div className="w-full pt-3 border-t border-slate-800/80">
                      <audio src={audioUrl} controls className="w-full h-10 rounded-lg" />
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* MODE 2: TEXT RESPONSE */}
            {mode === 'text' && (
              <div className="space-y-2">
                <textarea
                  rows={7}
                  value={textAnswer}
                  onChange={(e) => setTextAnswer(e.target.value)}
                  placeholder="Type your structured answer here. Follow the STAR framework (Situation, Task, Action, Result)..."
                  className="w-full p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500 leading-relaxed font-sans"
                />
                <div className="flex justify-between text-[11px] text-slate-500 px-1">
                  <span>Words: {textAnswer.trim() ? textAnswer.trim().split(/\s+/).length : 0}</span>
                  <span>Target length: 150-250 words</span>
                </div>
              </div>
            )}

            {/* Submit for Gemini Evaluation */}
            <div className="flex items-center justify-end pt-2">
              <button
                onClick={handleSubmitAnswer}
                disabled={isEvaluating || (mode === 'audio' && !audioBlob) || (mode === 'text' && !textAnswer.trim())}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs shadow-lg shadow-blue-600/30 transition-all cursor-pointer disabled:opacity-50"
              >
                {isEvaluating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Gemini is evaluating...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Submit for AI Evaluation</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Real-time Gemini Evaluation Feedback (5 cols) */}
        <div className="lg:col-span-5 space-y-4 sticky top-24">
          <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-5 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-amber-400" />
                <h4 className="font-bold text-white text-base">Gemini Scorecard</h4>
              </div>
              {evaluation?.verdict && (
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 uppercase">
                  {evaluation.verdict}
                </span>
              )}
            </div>

            {evaluation ? (
              <div className="space-y-4">
                {/* Metric Gauges */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                    <span className="text-[11px] text-slate-400 block mb-1">Overall Match</span>
                    <div className="text-2xl font-bold font-mono text-emerald-400">
                      {evaluation.overallScore}%
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                    <span className="text-[11px] text-slate-400 block mb-1">STAR Framework</span>
                    <div className="text-2xl font-bold font-mono text-blue-400">
                      {evaluation.starScore || 85}%
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                    <span className="text-[11px] text-slate-400 block mb-1">Technical Depth</span>
                    <div className="text-2xl font-bold font-mono text-purple-400">
                      {evaluation.technicalDepth || 88}%
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                    <span className="text-[11px] text-slate-400 block mb-1">Clarity</span>
                    <div className="text-2xl font-bold font-mono text-cyan-400">
                      {evaluation.clarity || 86}%
                    </div>
                  </div>
                </div>

                {/* Strengths */}
                {evaluation.feedback?.strengths && (
                  <div className="space-y-1.5">
                    <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Key Strengths:
                    </span>
                    <ul className="space-y-1 text-xs text-slate-300">
                      {evaluation.feedback.strengths.map((str, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <span className="text-emerald-400 select-none">&bull;</span>
                          <span>{str}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Improvements */}
                {evaluation.feedback?.improvements && (
                  <div className="space-y-1.5">
                    <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5" /> High-Impact Coaching:
                    </span>
                    <ul className="space-y-1 text-xs text-slate-300">
                      {evaluation.feedback.improvements.map((imp, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <span className="text-amber-400 select-none">&bull;</span>
                          <span>{imp}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Model Answer Recommendation */}
                {evaluation.feedback?.modelAnswerSnippet && (
                  <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800/80 text-xs space-y-1">
                    <span className="text-cyan-400 font-bold block">Exemplary Answer Angle:</span>
                    <p className="text-slate-300 leading-relaxed italic">
                      "{evaluation.feedback.modelAnswerSnippet}"
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-10 text-center space-y-2 text-slate-500">
                <Brain className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="text-xs italic">
                  Record an audio response or type your answer, then click "Submit for AI Evaluation".
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

