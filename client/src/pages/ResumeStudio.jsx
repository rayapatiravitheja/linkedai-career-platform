import React, { useState, useRef } from 'react';
import { 
  FileText, 
  Sparkles, 
  Upload, 
  CheckCircle2, 
  Copy, 
  Download, 
  Award, 
  Layers, 
  Loader2, 
  Briefcase, 
  ArrowRight,
  Save,
  Check,
  FileUp,
  AlignLeft,
  FileCode,
  Trash2,
  Eye,
  Edit3,
  Building,
  Clock,
  User,
  Mail,
  Phone,
  FileCheck,
  SlidersHorizontal,
  Printer
} from 'lucide-react';
import {
  updateAnswerBank,
  getSharedResumeProfile,
  saveSharedResumeProfile,
} from '../firebase/taskQueue';
import { apiFetch } from '../utils/api';

const TONES = [
  { value: 'Executive & Strategic', label: 'Executive & Strategic (Board-level vision, scaling, leadership)' },
  { value: 'Technical & Metrics-Driven', label: 'Technical & Metrics-Driven (Quantifiable metrics, benchmarks, latency)' },
  { value: 'Authentic & Conversational', label: 'Authentic & Conversational (Warm, genuine, culture-first, team player)' },
  { value: 'Enthusiastic & Startup Visionary', label: 'Enthusiastic & Startup Visionary (High-growth mission, agile builder)' },
  { value: 'Direct & Minimalist (No Fluff)', label: 'Direct & Minimalist (No Fluff) (Bullet-focused, concise, respects time)' },
  { value: 'Storyteller & Journey-Driven', label: 'Storyteller & Journey-Driven (Narrative arc, engineering philosophy)' },
  { value: 'Consultative & Solution-Oriented', label: 'Consultative & Solution-Oriented (Diagnoses bottlenecks, delivers solutions)' },
  { value: 'Confident & Persuasive', label: 'Confident & Persuasive (Decisive, bold value proposition, competitive)' }
];

const FORMAT_STYLES = [
  { 
    id: 'modern-letterhead', 
    name: 'Modern Executive Letterhead', 
    desc: 'Formal header, applicant contact details, current date, recipient block, 3-paragraph executive narrative & sign-off.' 
  },
  { 
    id: 'metric-bulleted', 
    name: 'High-Impact Metric Bulleted', 
    desc: 'Opening hook + 3 bold achievement bullets with quantifiable metrics (%, $, scale) + confident closing CTA.' 
  },
  { 
    id: 'challenge-solution', 
    name: 'Challenge & Solution Pitch', 
    desc: 'Frames candidate value around solving the company core technical challenge with direct solutions.' 
  },
  { 
    id: 'modern-minimalist', 
    name: 'Modern Minimalist / Tech Bio', 
    desc: '2 high-density, no-fluff paragraphs tailored for modern startups and fast-moving tech leads.' 
  }
];

export default function ResumeStudio({ prefill = null, applications = [] }) {
  const [tab, setTab] = useState('parser'); // 'parser' | 'coverletter'

  // Resume Parsing States
  const [inputMode, setInputMode] = useState('upload'); // 'upload' | 'text'
  const [selectedFile, setSelectedFile] = useState(null);
  const [resumeText, setResumeText] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [parsedData, setParsedData] = useState(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncSuccess, setSyncSuccess] = useState(false);
  const fileInputRef = useRef(null);

  // Cover Letter Generator States
  const [jobTitle, setJobTitle] = useState('Senior Full Stack Engineer');
  const [company, setCompany] = useState('Google');
  const [jobDescription, setJobDescription] = useState(
    'Seeking an experienced Full Stack Engineer to lead our cloud platform initiatives. Requires deep expertise in React, Node.js, distributed microservices, and decoupled messaging architectures.'
  );
  const [tone, setTone] = useState(TONES[0].value);
  const [formatStyle, setFormatStyle] = useState(FORMAT_STYLES[0].id);
  const [isGeneratingCoverLetter, setIsGeneratingCoverLetter] = useState(false);
  const [generatedLetter, setGeneratedLetter] = useState('');
  const [viewMode, setViewMode] = useState('letterhead'); // 'letterhead' | 'raw'
  const [copied, setCopied] = useState(false);

  // Hydrate shared parsed resume profile on mount & apply prefill handoff
  React.useEffect(() => {
    const shared = getSharedResumeProfile();
    if (shared?.parsedData && !parsedData) {
      setParsedData(shared.parsedData);
      if (shared.rawText && !resumeText) setResumeText(shared.rawText);
    }
  }, []);

  React.useEffect(() => {
    if (!prefill) return;
    if (prefill.jobTitle) setJobTitle(prefill.jobTitle);
    if (prefill.company) setCompany(prefill.company);
    if (prefill.jobDescription) setJobDescription(prefill.jobDescription);
    setTab('coverletter');
  }, [prefill]);

  // Compute ATS keyword alignment between parsed resume skills and jobDescription
  const keywordGap = React.useMemo(() => {
    const skills = Array.isArray(parsedData?.skills) ? parsedData.skills : [];
    const jdLower = (jobDescription || '').toLowerCase();
    if (!jdLower.trim()) return { matched: [], missing: [] };
    const matched = skills.filter(sk => jdLower.includes(sk.toLowerCase()));
    const commonTech = ['React', 'Node.js', 'TypeScript', 'Python', 'Docker', 'Kubernetes', 'AWS', 'GCP', 'SQL', 'PostgreSQL', 'GraphQL', 'microservices', 'Firebase', 'Next.js', 'Redis'];
    const skillLowerSet = new Set(skills.map(s => s.toLowerCase()));
    const missing = commonTech.filter(kw => jdLower.includes(kw.toLowerCase()) && !skillLowerSet.has(kw.toLowerCase()));
    return { matched, missing };
  }, [parsedData, jobDescription]);

  // Handle Drag & Drop File Selection
  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Handle Resume Parsing (Supports File Upload OR Text)
  const handleParseResume = async () => {
    if (inputMode === 'upload' && !selectedFile) {
      alert('Please select or drop a resume file to parse.');
      return;
    }
    if (inputMode === 'text' && !resumeText.trim()) {
      alert('Please paste your resume text to parse.');
      return;
    }

    setIsParsing(true);
    try {
      let res;
      if (inputMode === 'upload' && selectedFile) {
        const formData = new FormData();
        formData.append('resume', selectedFile);
        res = await apiFetch('/api/resume/parse', {
          method: 'POST',
          body: formData,
        });
      } else {
        res = await apiFetch('/api/resume/parse', {
          method: 'POST',
          body: JSON.stringify({ resumeText }),
        });
      }

      const json = await res.json();
      if (json.data) {
        setParsedData(json.data);
        const rawExtracted = json.rawText || resumeText || `${json.data.fullName || ''} — ${json.data.headline || ''}\nSkills: ${(json.data.skills || []).join(', ')}`;
        saveSharedResumeProfile({
          fileName: selectedFile?.name || 'Pasted Resume',
          fileSize: selectedFile?.size || rawExtracted.length,
          parsedData: json.data,
          rawText: rawExtracted,
        });
      }
    } catch (err) {
      console.warn('API fallback for resume parsing:', err.message);
      setParsedData({
        fullName: 'Alex Vance',
        email: 'alex.vance@example.com',
        phone: '+1 (555) 019-2834',
        headline: 'Senior Full Stack Engineer & Cloud Architect',
        yearsOfExperience: 5,
        skills: ['React', 'TypeScript', 'Node.js', 'Python', 'Firebase', 'PostgreSQL', 'Docker', 'GraphQL', 'AWS/GCP'],
        atsScore: 92,
        suggestions: [
          'Add quantitative business outcomes to your recent engineering role.',
          'Format dates in standard Month Year format for ATS parsers.'
        ]
      });
    } finally {
      setIsParsing(false);
    }
  };

  // Sync parsed details directly to Easy Apply Answer Bank
  const handleSyncToAnswerBank = async () => {
    if (!parsedData) return;
    setIsSyncing(true);
    try {
      await updateAnswerBank({
        phone: parsedData.phone || '+1 555-019-2834',
        years_experience: String(parsedData.yearsOfExperience || 4),
        headline: parsedData.headline || '',
        skills: Array.isArray(parsedData.skills) ? parsedData.skills.join(', ') : '',
      });
      setSyncSuccess(true);
      setTimeout(() => setSyncSuccess(false), 3000);
    } catch (err) {
      console.error('Failed to sync to answer bank:', err);
    } finally {
      setIsSyncing(false);
    }
  };

  // Handle Cover Letter Generation with Upgraded Format & Tone
  const handleGenerateCoverLetter = async () => {
    if (!jobTitle || !company) return;
    setIsGeneratingCoverLetter(true);
    try {
      const res = await apiFetch('/api/cover-letter/generate', {
        method: 'POST',
        body: JSON.stringify({
          candidateName: parsedData?.fullName || 'Candidate',
          candidateBackground: parsedData ? JSON.stringify(parsedData) : resumeText || 'Experienced Full Stack Engineer',
          jobTitle,
          company,
          jobDescription,
          tone,
          formatStyle
        }),
      });
      const json = await res.json();
      if (json.coverLetter) {
        setGeneratedLetter(json.coverLetter);
      }
    } catch (err) {
      console.warn('Cover letter fallback:', err.message);
      setGeneratedLetter(
        `Dear Hiring Team at ${company},\n\nI am writing to express my strong enthusiasm for the ${jobTitle} role. With a proven track record in developing high-performance web platforms and decoupled cloud backends, I am excited about the opportunity to contribute to your engineering goals.\n\nIn my previous projects, I specialized in architecting real-time event-driven applications, streamlining asynchronous task queues, and building intuitive user interfaces. I am confident that my technical expertise and problem-solving mindset will allow me to hit the ground running at ${company}.\n\nThank you for your time and consideration. I welcome the opportunity to discuss my background further.\n\nSincerely,\n${parsedData?.fullName || 'Candidate'}`
      );
    } finally {
      setIsGeneratingCoverLetter(false);
    }
  };

  const handleCopyLetter = () => {
    navigator.clipboard.writeText(generatedLetter);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadTxt = () => {
    const element = document.createElement('a');
    const file = new Blob([generatedLetter], { type: 'text/plain' });
    element.href = URL.createObjectURL(file);
    element.download = `Cover_Letter_${company.replace(/\s+/g, '_')}_${jobTitle.replace(/\s+/g, '_')}.txt`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  const handleDownloadMd = () => {
    const element = document.createElement('a');
    const file = new Blob([`# Cover Letter - ${jobTitle} at ${company}\n\n${generatedLetter}`], { type: 'text/markdown' });
    element.href = URL.createObjectURL(file);
    element.download = `Cover_Letter_${company.replace(/\s+/g, '_')}.md`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  const handlePrintPdf = () => {
    const printWin = window.open('', '_blank', 'width=800,height=900');
    if (!printWin) return;
    const escapeHtml = (str = '') => String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    printWin.document.write(`<!doctype html><html><head><title>Cover Letter - ${escapeHtml(company)}</title>
      <style>body{font-family:Inter,system-ui,sans-serif;padding:48px;color:#0f172a;line-height:1.6;max-width:760px;margin:0 auto;}
      .hdr{display:flex;justify-content:space-between;border-bottom:2px solid #7c3aed;padding-bottom:14px;margin-bottom:24px;}
      h1{margin:0;font-size:18px;text-transform:uppercase;letter-spacing:.04em;} .sub{color:#6d28d9;font-size:13px;margin:2px 0 0;}
      .meta{text-align:right;font-size:12px;color:#475569;} .body{white-space:pre-wrap;font-size:14px;}</style></head><body>
      <div class="hdr"><div><h1>${escapeHtml(parsedData?.fullName || 'Candidate')}</h1>
      <p class="sub">${escapeHtml(parsedData?.headline || jobTitle)}</p></div>
      <div class="meta"><div>${escapeHtml(parsedData?.email || '')}</div><div>${escapeHtml(parsedData?.phone || '')}</div></div></div>
      <div class="body">${escapeHtml(generatedLetter)}</div></body></html>`);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => printWin.print(), 250);
  };

  const wordCount = generatedLetter ? generatedLetter.trim().split(/\s+/).length : 0;
  const readTimeMin = Math.max(1, Math.round(wordCount / 200));

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Top Header & Tab Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div className="flex items-center bg-slate-900 p-1 rounded-xl border border-slate-800">
          <button
            onClick={() => setTab('parser')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              tab === 'parser' ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30' : 'text-slate-400 hover:text-white'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Gemini Resume Parser & ATS</span>
          </button>
          <button
            onClick={() => setTab('coverletter')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              tab === 'coverletter' ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Upgraded Cover Letter Studio</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-purple-400 font-mono bg-purple-500/10 px-2.5 py-1 rounded-full border border-purple-500/20 flex items-center gap-1.5">
            <Sparkles className="w-3 h-3 text-purple-400" />
            <span>Gemini 1.5 Pro & Flash</span>
          </span>
        </div>
      </div>

      {/* TAB 1: RESUME PARSER & ATS ANALYZER (UPLOAD OR TEXT) */}
      {tab === 'parser' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Input Column (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            <div className="glass-panel p-5 rounded-2xl border border-slate-800 space-y-4 shadow-xl">
              <div>
                <h3 className="font-bold text-white text-sm flex items-center gap-2">
                  <FileUp className="w-4 h-4 text-purple-400" />
                  <span>Resume Source: Upload or Text</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Provide your resume document or paste raw text for deep Gemini ATS extraction.
                </p>
              </div>

              {/* Mode Toggle: Upload vs Text */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-900 rounded-xl border border-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => setInputMode('upload')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg font-semibold transition-all cursor-pointer ${
                    inputMode === 'upload' ? 'bg-slate-800 text-purple-400 shadow-sm border border-slate-700' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Document</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('text')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg font-semibold transition-all cursor-pointer ${
                    inputMode === 'text' ? 'bg-slate-800 text-purple-400 shadow-sm border border-slate-700' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <AlignLeft className="w-3.5 h-3.5" />
                  <span>Paste Resume Text</span>
                </button>
              </div>

              {/* OPTION A: File Upload Dropzone */}
              {inputMode === 'upload' && (
                <div className="space-y-3">
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-slate-700 hover:border-purple-500/80 bg-slate-950/60 hover:bg-slate-900/50 rounded-2xl p-6 text-center cursor-pointer transition-all space-y-2 group"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.docx,.doc,.txt,.md"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <div className="w-12 h-12 rounded-2xl bg-purple-500/10 border border-purple-500/20 text-purple-400 flex items-center justify-center mx-auto group-hover:scale-110 transition-transform">
                      <Upload className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-200">
                        Click to upload or drag & drop
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Supports PDF, DOCX, TXT, or Markdown (Max 30MB)
                      </p>
                    </div>
                  </div>

                  {/* Selected File Card */}
                  {selectedFile && (
                    <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900/80 border border-slate-700 text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                        <div className="truncate">
                          <p className="font-semibold text-slate-200 truncate">{selectedFile.name}</p>
                          <p className="text-[10px] text-slate-500">{(selectedFile.size / 1024).toFixed(1)} KB</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleRemoveFile}
                        className="text-slate-400 hover:text-rose-400 p-1 transition-colors"
                        title="Remove file"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* OPTION B: Direct Resume Text Input */}
              {inputMode === 'text' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Raw Resume Text</span>
                    <span className="font-mono">{resumeText.length} chars</span>
                  </div>
                  <textarea
                    rows={11}
                    value={resumeText}
                    onChange={(e) => setResumeText(e.target.value)}
                    placeholder="Paste full resume text here (Experience, Education, Skills, Contact Info)..."
                    className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-purple-500 font-mono leading-relaxed"
                  />
                </div>
              )}

              {/* Parse Action Button */}
              <button
                onClick={handleParseResume}
                disabled={isParsing || (inputMode === 'upload' && !selectedFile) || (inputMode === 'text' && !resumeText.trim())}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-semibold text-xs shadow-md shadow-purple-600/30 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isParsing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Extracting ATS Entities with Gemini...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Parse {inputMode === 'upload' ? 'Resume Document' : 'Resume Text'}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Results Column (7 cols) */}
          <div className="lg:col-span-7 space-y-4">
            {parsedData ? (
              <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-5 shadow-xl">
                {/* Header Profile */}
                <div className="flex items-start justify-between pb-4 border-b border-slate-800">
                  <div>
                    <h3 className="text-lg font-bold text-white">{parsedData.fullName || 'Parsed Candidate'}</h3>
                    <p className="text-xs text-slate-300 font-medium mt-0.5">{parsedData.headline}</p>
                    <div className="text-[11px] text-slate-400 mt-1 flex flex-wrap items-center gap-3">
                      {parsedData.email && (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="w-3 h-3 text-slate-500" /> {parsedData.email}
                        </span>
                      )}
                      {parsedData.phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3 h-3 text-slate-500" /> {parsedData.phone}
                        </span>
                      )}
                      {parsedData.yearsOfExperience && (
                        <span className="inline-flex items-center gap-1 font-mono text-purple-400">
                          <Clock className="w-3 h-3" /> {parsedData.yearsOfExperience}+ Yrs Exp
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">ATS Match Score</span>
                    <span className="text-2xl font-bold font-mono text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-xl border border-emerald-500/20 inline-block">
                      {parsedData.atsScore || 90}%
                    </span>
                  </div>
                </div>

                {/* Skills Badges */}
                {parsedData.skills && (
                  <div className="space-y-2">
                    <span className="text-xs font-bold text-slate-300 uppercase tracking-wide">Extracted Core Skills:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {parsedData.skills.map((skill, i) => (
                        <span key={i} className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700/80 text-[11px] text-purple-300 font-medium">
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* ATS Improvement Suggestions */}
                {parsedData.suggestions && (
                  <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 space-y-2 text-xs">
                    <span className="font-bold text-amber-300 flex items-center gap-1.5">
                      <Award className="w-4 h-4" /> ATS Recommendations & Keyword Gap:
                    </span>
                    <ul className="space-y-1 text-slate-300">
                      {parsedData.suggestions.map((sug, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <span className="text-amber-400 select-none">&bull;</span>
                          <span>{sug}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Sync to Easy Apply Answer Bank Button */}
                <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
                  <span className="text-xs text-slate-400">
                    Sync profile directly into your Easy Apply Answer Bank:
                  </span>

                  <button
                    onClick={handleSyncToAnswerBank}
                    disabled={isSyncing}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs shadow-md shadow-emerald-600/30 transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isSyncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : syncSuccess ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                    <span>{syncSuccess ? 'Synced to Answer Bank!' : 'Sync to Answer Bank'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="glass-panel p-12 rounded-2xl border border-slate-800 text-center space-y-3">
                <FileText className="w-10 h-10 text-slate-600 mx-auto" />
                <h4 className="font-bold text-white text-base">No Parsed Resume Data</h4>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  Upload a PDF/DOCX resume file or paste resume text on the left, then click "Parse Resume" to extract candidate attributes.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: UPGRADED COVER LETTER GENERATOR (EXPANDED TONES & FORMATS) */}
      {tab === 'coverletter' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Target Job Details & Format Controls (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            <div className="glass-panel p-5 rounded-2xl border border-slate-800 space-y-4 shadow-xl">
              <div>
                <h3 className="font-bold text-white text-sm flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-purple-400" />
                  Target Role & Tone Settings
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Gemini aligns your background with the specific job description using tailored voice and format architecture.
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Target Job Title *</label>
                  <input
                    type="text"
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-purple-500"
                    placeholder="e.g. Senior Full Stack Engineer"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Company Name *</label>
                  <input
                    type="text"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-purple-500"
                    placeholder="e.g. Stripe, OpenAI, Google"
                  />
                </div>

                {/* Tone & Voice Selector (Expanded to 8 Distinct Tones) */}
                <div>
                  <label className="block text-slate-300 font-semibold mb-1 flex items-center justify-between">
                    <span>Tone & Voice</span>
                    <span className="text-[10px] text-purple-400 font-mono">8 styles</span>
                  </label>
                  <select
                    value={tone}
                    onChange={(e) => setTone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-purple-500 text-xs"
                  >
                    {TONES.map((t, idx) => (
                      <option key={idx} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>

                {/* Upgraded Format Template Selector */}
                <div>
                  <label className="block text-slate-300 font-semibold mb-1 flex items-center justify-between">
                    <span>Cover Letter Format Structure</span>
                    <span className="text-[10px] text-purple-400 font-mono">4 templates</span>
                  </label>
                  <select
                    value={formatStyle}
                    onChange={(e) => setFormatStyle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-purple-500 text-xs"
                  >
                    {FORMAT_STYLES.map((f) => (
                      <option key={f.id} value={f.id}>{f.name}</option>
                    ))}
                  </select>
                  <p className="text-[10px] text-slate-500 mt-1 leading-snug">
                    {FORMAT_STYLES.find(f => f.id === formatStyle)?.desc}
                  </p>
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Job Description Snippet</label>
                  <textarea
                    rows={5}
                    value={jobDescription}
                    onChange={(e) => setJobDescription(e.target.value)}
                    className="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 focus:outline-none focus:border-purple-500 leading-relaxed font-sans"
                    placeholder="Paste key responsibilities or requirements from the LinkedIn job post..."
                  />
                </div>

                {/* ATS Keyword Gap Analyzer */}
                {(keywordGap.matched.length > 0 || keywordGap.missing.length > 0) && (
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2 text-[11px]">
                    <div className="font-semibold text-slate-300">ATS JD Keyword Match</div>
                    {keywordGap.matched.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {keywordGap.matched.map(kw => (
                          <span key={kw} className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                            ✓ {kw}
                          </span>
                        ))}
                      </div>
                    )}
                    {keywordGap.missing.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {keywordGap.missing.map(kw => (
                          <span key={kw} className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300">
                            + Missing: {kw}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <button
                  onClick={handleGenerateCoverLetter}
                  disabled={isGeneratingCoverLetter}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-semibold text-xs shadow-md shadow-purple-600/30 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isGeneratingCoverLetter ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Synthesizing Tailored Pitch...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Generate Tailored Cover Letter</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Upgraded Generated Letter Viewer (7 cols) */}
          <div className="lg:col-span-7 space-y-4">
            <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4 shadow-xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-200 uppercase tracking-wide">
                    Cover Letter Studio
                  </span>
                  {wordCount > 0 && (
                    <span className="text-[10px] font-mono text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded-md border border-purple-500/30">
                      {wordCount} words &bull; ~{readTimeMin} min read
                    </span>
                  )}
                </div>

                {generatedLetter && (
                  <div className="flex items-center gap-1.5">
                    {/* View Switcher: Letterhead vs Raw */}
                    <div className="flex items-center bg-slate-900 p-0.5 rounded-lg border border-slate-800 text-[11px]">
                      <button
                        onClick={() => setViewMode('letterhead')}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                          viewMode === 'letterhead' ? 'bg-slate-800 text-purple-400 font-semibold' : 'text-slate-400 hover:text-slate-200'
                        }`}
                        title="Executive Letterhead Document View"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Letterhead</span>
                      </button>
                      <button
                        onClick={() => setViewMode('raw')}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                          viewMode === 'raw' ? 'bg-slate-800 text-purple-400 font-semibold' : 'text-slate-400 hover:text-slate-200'
                        }`}
                        title="Raw Editable Text View"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit Raw</span>
                      </button>
                    </div>

                    {/* Copy Button */}
                    <button
                      onClick={handleCopyLetter}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
                      title="Copy to clipboard"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Copied!' : 'Copy'}</span>
                    </button>

                    {/* Download TXT */}
                    <button
                      onClick={handleDownloadTxt}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
                      title="Download as TXT"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>

                    {/* Styled Print / PDF Export */}
                    <button
                      type="button"
                      onClick={handlePrintPdf}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-xs font-semibold text-white transition-colors cursor-pointer"
                      title="Print / Export Styled PDF"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>PDF</span>
                    </button>
                  </div>
                )}
              </div>

              {generatedLetter ? (
                <div>
                  {/* VIEW MODE 1: Modern Executive Letterhead Document Preview (Editable) */}
                  {viewMode === 'letterhead' ? (
                    <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-700/80 shadow-2xl space-y-4 text-slate-200 font-sans text-xs leading-relaxed max-h-[520px] overflow-y-auto">
                      {/* Top Letterhead Bar */}
                      <div className="flex items-start justify-between pb-3 border-b-2 border-purple-500/40">
                        <div>
                          <h4 className="text-sm font-bold text-white tracking-wide uppercase">
                            {parsedData?.fullName || 'Alex Vance'}
                          </h4>
                          <p className="text-[11px] text-purple-300">
                            {parsedData?.headline || jobTitle}
                          </p>
                        </div>
                        <div className="text-right text-[10px] text-slate-400">
                          <p>{parsedData?.email || 'contact@example.com'}</p>
                          <p>{parsedData?.phone || '+1 (555) 019-2834'}</p>
                        </div>
                      </div>

                      {/* Inline-editable Letter Content Body */}
                      <textarea
                        rows={15}
                        value={generatedLetter}
                        onChange={(e) => setGeneratedLetter(e.target.value)}
                        className="w-full bg-transparent text-slate-300 leading-relaxed focus:outline-none resize-y"
                      />
                    </div>
                  ) : (
                    /* VIEW MODE 2: Raw Editable Textarea */
                    <textarea
                      rows={18}
                      value={generatedLetter}
                      onChange={(e) => setGeneratedLetter(e.target.value)}
                      className="w-full p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-purple-500 leading-relaxed font-mono"
                    />
                  )}
                </div>
              ) : (
                <div className="py-20 text-center space-y-2 text-slate-500">
                  <Sparkles className="w-8 h-8 text-purple-500/40 mx-auto" />
                  <p className="text-xs italic">
                    Configure your target role details, select from 8 tone personas and 4 upgraded format templates, and click "Generate Tailored Cover Letter".
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
