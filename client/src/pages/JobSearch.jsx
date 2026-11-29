import React, { useState } from 'react';
import { 
  Search, 
  MapPin, 
  Filter, 
  Sparkles, 
  Send, 
  ExternalLink, 
  Bookmark, 
  CheckCircle, 
  Clock, 
  Loader2,
  Briefcase,
  SlidersHorizontal,
  Plus,
  ThumbsUp,
  ThumbsDown,
  Info
} from 'lucide-react';
import { enqueueTask, saveApplicationToFirestore } from '../firebase/taskQueue';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase/config';

export default function JobSearch({ jobs = [], applications = [], onOpenTerminal }) {
  const [keywords, setKeywords] = useState('Full Stack Engineer');
  const [location, setLocation] = useState('Bengaluru');
  const [easyApplyOnly, setEasyApplyOnly] = useState(true);
  const [datePosted, setDatePosted] = useState('');
  const [workplaceType, setWorkplaceType] = useState('');
  const [minScoreFilter, setMinScoreFilter] = useState(0);
  const [isScouting, setIsScouting] = useState(false);
  const [isBatchQueuing, setIsBatchQueuing] = useState(false);
  const [applyingJobId, setApplyingJobId] = useState(null);
  const [filterQuery, setFilterQuery] = useState('');
  const [feedbackSent, setFeedbackSent] = useState({});
  const [rejectionModalJobId, setRejectionModalJobId] = useState(null);

  const handleFeedback = async (job, isPositive, reason = '') => {
    const jobId = job.id || job.jobId;
    setFeedbackSent(prev => ({ ...prev, [jobId]: isPositive ? 'up' : 'down' }));
    setRejectionModalJobId(null);
    try {
      if (db) {
        await addDoc(collection(db, 'feedback'), {
          jobId,
          title: job.title || '',
          company: job.company || '',
          location: job.location || '',
          isPositive,
          reason,
          created_at: serverTimestamp(),
        });
      }
    } catch (_) {}
  };

  // Dispatch SCOUT_JOBS task to Cloud Firestore
  const handleScoutJobs = async (e) => {
    e.preventDefault();
    setIsScouting(true);
    try {
      await enqueueTask('SCOUT_JOBS', {
        keywords,
        location,
        easyApplyOnly,
        datePosted,
        workplaceType,
      });
      if (onOpenTerminal) onOpenTerminal();
    } catch (err) {
      console.error('Error queuing scout task:', err);
    } finally {
      setTimeout(() => setIsScouting(false), 2000);
    }
  };

  // Dispatch 1-Click APPLY_JOB task to Cloud Firestore
  const handleApply = async (job) => {
    setApplyingJobId(job.id || job.jobId);
    try {
      // 1. Move or record application in Firestore
      await saveApplicationToFirestore({
        jobId: job.id || job.jobId,
        title: job.title,
        company: job.company,
        location: job.location,
        link: job.link,
        status: 'Queued',
        matchScore: job.matchScore || 85,
        notes: job.matchReason || 'Scouted role matched with skills',
      });

      // 2. Queue the Playwright worker task
      await enqueueTask('APPLY_JOB', {
        jobId: job.id || job.jobId,
        jobUrl: job.link,
        title: job.title,
        company: job.company,
      });

      if (onOpenTerminal) onOpenTerminal();
    } catch (err) {
      console.error('Error queuing apply task:', err);
    } finally {
      setApplyingJobId(null);
    }
  };

  const isJobApplied = (jobId) => {
    return applications.some(a => (a.jobId === jobId || a.id === jobId) && a.status === 'Applied');
  };

  const isJobQueued = (jobId) => {
    return applications.some(a => (a.jobId === jobId || a.id === jobId) && a.status === 'Queued');
  };

  const isJobAwaitingApproval = (jobId) => {
    return applications.some(a => (a.jobId === jobId || a.id === jobId) && (a.status === 'Awaiting Approval' || a.status === 'Pending Approval'));
  };

  const handleBatchApplyTopMatches = async () => {
    const candidates = filteredJobs
      .filter(j => {
        const jId = j.id || j.jobId;
        const sc = j.matchScore ?? j.score ?? 85;
        return sc >= 85 && !isJobApplied(jId) && !isJobQueued(jId) && !isJobAwaitingApproval(jId);
      })
      .slice(0, 5);

    if (!candidates.length) return;
    setIsBatchQueuing(true);
    try {
      for (const job of candidates) {
        await handleApply(job);
      }
    } finally {
      setIsBatchQueuing(false);
    }
  };

  const handleApproveJob = async (job) => {
    setApplyingJobId(job.id || job.jobId);
    try {
      await enqueueTask('APPLY_JOB', {
        jobId: job.id || job.jobId,
        jobUrl: job.link,
        title: job.title,
        company: job.company,
        approved: true,
      });
      if (onOpenTerminal) onOpenTerminal();
    } catch (err) {
      console.error('Error approving apply task:', err);
    } finally {
      setApplyingJobId(null);
    }
  };

  const filteredJobs = jobs.filter(j => {
    const q = filterQuery.toLowerCase();
    const sc = j.matchScore ?? j.score ?? 85;
    if (minScoreFilter > 0 && sc < minScoreFilter) return false;
    return (
      !q ||
      (j.title && j.title.toLowerCase().includes(q)) ||
      (j.company && j.company.toLowerCase().includes(q)) ||
      (j.location && j.location.toLowerCase().includes(q))
    );
  });

  const topMatchQueueableCount = filteredJobs.filter(j => {
    const jId = j.id || j.jobId;
    const sc = j.matchScore ?? j.score ?? 85;
    return sc >= 85 && !isJobApplied(jId) && !isJobQueued(jId) && !isJobAwaitingApproval(jId);
  }).length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Scout Query Bar */}
      <div className="glass-panel p-5 rounded-2xl border border-slate-800 shadow-xl">
        <form onSubmit={handleScoutJobs} className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
          {/* Job Title / Keywords Input */}
          <div className="flex-1 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder="Target Job Title (e.g., Senior Full Stack Engineer, React Developer)"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
              required
            />
          </div>

          {/* Location Input */}
          <div className="md:w-60 relative">
            <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location (e.g., Remote, United States)"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
              required
            />
          </div>

          {/* Easy Apply Toggle */}
          <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900/60 border border-slate-800 cursor-pointer text-xs select-none">
            <input
              type="checkbox"
              checked={easyApplyOnly}
              onChange={(e) => setEasyApplyOnly(e.target.checked)}
              className="rounded border-slate-700 text-blue-600 focus:ring-0 w-4 h-4 cursor-pointer"
            />
            <span className="font-semibold text-blue-400">Easy Apply Only</span>
          </label>

          {/* Scout Launch Button */}
          <button
            type="submit"
            disabled={isScouting}
            className="flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold text-xs tracking-wide shadow-lg shadow-blue-600/30 transition-all cursor-pointer disabled:opacity-50"
          >
            {isScouting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Dispatching Scout...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Scout LinkedIn</span>
              </>
            )}
          </button>
        </form>

        {/* Quick Location Pills + LinkedIn Search Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 mt-3 border-t border-slate-800/80 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-400">Quick Locations:</span>
            {['Bengaluru', 'Hyderabad', 'Pune', 'Remote', 'India'].map((loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => setLocation(loc)}
                className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition-all ${
                  location.toLowerCase() === loc.toLowerCase()
                    ? 'bg-blue-600/30 border-blue-500 text-blue-300 shadow-sm shadow-blue-500/20'
                    : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                {loc}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Date Posted Filter"
              value={datePosted}
              onChange={(e) => setDatePosted(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
            >
              <option value="">Any Time</option>
              <option value="24h">Past 24 Hours</option>
              <option value="7d">Past Week</option>
              <option value="30d">Past Month</option>
            </select>

            <select
              aria-label="Workplace Filter"
              value={workplaceType}
              onChange={(e) => setWorkplaceType(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
            >
              <option value="">Any Workplace</option>
              <option value="remote">Remote Only</option>
              <option value="hybrid">Hybrid</option>
              <option value="onsite">On-site</option>
            </select>
          </div>
        </div>
      </div>

      {/* Filter & Results Subhead */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Briefcase className="w-5 h-5 text-blue-400" />
          <h3 className="font-bold text-white text-base">Scouted Roles</h3>
          <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-mono">
            {filteredJobs.length} active
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="flex items-center bg-slate-900 border border-slate-800 rounded-xl p-0.5 text-[11px]">
            {[
              { label: 'All', val: 0 },
              { label: '75%+', val: 75 },
              { label: '85%+', val: 85 },
            ].map(opt => (
              <button
                key={opt.val}
                type="button"
                onClick={() => setMinScoreFilter(opt.val)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                  minScoreFilter === opt.val ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {topMatchQueueableCount > 0 && (
            <button
              type="button"
              onClick={handleBatchApplyTopMatches}
              disabled={isBatchQueuing}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {isBatchQueuing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>Queue Top Matches ({Math.min(5, topMatchQueueableCount)})</span>
            </button>
          )}

          <div className="flex-1 sm:w-56 relative">
            <input
              type="text"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Filter roles..."
              className="w-full px-3 py-1.5 rounded-xl bg-slate-900/80 border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-slate-700"
            />
          </div>
        </div>
      </div>

      {/* Jobs Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredJobs.map((job) => {
          const applied = isJobApplied(job.id || job.jobId);
          const queued = isJobQueued(job.id || job.jobId);
          const isApplying = applyingJobId === (job.id || job.jobId);

          const score = job.matchScore ?? job.score ?? 85;
          const matchReason = job.matchReason ?? job.match_reason;
          const scoreColor = score >= 90 ? 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10' :
                             score >= 75 ? 'text-blue-400 border-blue-500/30 bg-blue-500/10' :
                             'text-amber-400 border-amber-500/30 bg-amber-500/10';

          return (
            <div
              key={job.id || job.jobId}
              className="glass-card p-5 rounded-2xl flex flex-col justify-between hover:border-slate-700 transition-all space-y-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div>
                    <h4 className="font-bold text-white text-base leading-snug hover:text-blue-400 transition-colors">
                      {job.title}
                    </h4>
                    <p className="text-xs font-medium text-slate-300 mt-0.5">
                      {job.company} &bull; <span className="text-slate-400">{job.location || 'Remote'}</span>
                    </p>
                  </div>

                  <div className={`px-2.5 py-1 rounded-xl text-xs font-bold border flex items-center gap-1 ${scoreColor}`}>
                    <Sparkles className="w-3 h-3" />
                    <span>{score}% Match</span>
                  </div>
                </div>

                {/* AI Fit Verdict */}
                {matchReason && (
                  <p className="text-xs text-slate-400 bg-slate-950/50 p-2.5 rounded-xl border border-slate-800/80 leading-relaxed">
                    <strong className="text-slate-300 font-semibold">AI Fit Analysis:</strong> {matchReason}
                  </p>
                )}

                {/* Explainable 4-Factor Rubric Breakdown */}
                <div className="grid grid-cols-4 gap-1.5 pt-2 text-[10px]">
                  <div className="bg-slate-900/80 p-1.5 rounded-lg border border-slate-800 text-center">
                    <span className="text-slate-500 block">Skills (40%)</span>
                    <span className="font-bold text-blue-400">{job.breakdown?.skills || Math.min(100, score + 5)}%</span>
                  </div>
                  <div className="bg-slate-900/80 p-1.5 rounded-lg border border-slate-800 text-center">
                    <span className="text-slate-500 block">Exp (30%)</span>
                    <span className="font-bold text-emerald-400">{job.breakdown?.experience || score}%</span>
                  </div>
                  <div className="bg-slate-900/80 p-1.5 rounded-lg border border-slate-800 text-center">
                    <span className="text-slate-500 block">Workplace (15%)</span>
                    <span className="font-bold text-purple-400">{job.breakdown?.workplace || 90}%</span>
                  </div>
                  <div className="bg-slate-900/80 p-1.5 rounded-lg border border-slate-800 text-center">
                    <span className="text-slate-500 block">Title (15%)</span>
                    <span className="font-bold text-amber-400">{job.breakdown?.title || Math.max(70, score - 5)}%</span>
                  </div>
                </div>

                {/* Human Feedback Rating */}
                <div className="flex items-center justify-between pt-2 text-xs text-slate-400">
                  <span className="text-[11px] text-slate-500">Rate this recommendation:</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleFeedback(job, true)}
                      className={`p-1.5 rounded-lg border transition-all ${
                        feedbackSent[job.id || job.jobId] === 'up'
                          ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50'
                          : 'bg-slate-900/60 border-slate-800 hover:text-slate-200'
                      }`}
                      title="Accurate recommendation"
                    >
                      <ThumbsUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRejectionModalJobId(rejectionModalJobId === (job.id || job.jobId) ? null : (job.id || job.jobId))}
                      className={`p-1.5 rounded-lg border transition-all ${
                        feedbackSent[job.id || job.jobId] === 'down'
                          ? 'bg-rose-500/20 text-rose-400 border-rose-500/50'
                          : 'bg-slate-900/60 border-slate-800 hover:text-slate-200'
                      }`}
                      title="Irrelevant or poor match"
                    >
                      <ThumbsDown className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Granular Feedback Reason Selector */}
                {rejectionModalJobId === (job.id || job.jobId) && (
                  <div className="p-2.5 mt-2 bg-slate-900/95 border border-slate-700/80 rounded-xl space-y-2 text-xs">
                    <span className="font-semibold text-slate-300 block">Why is this role unsuitable?</span>
                    <div className="flex flex-wrap gap-1.5">
                      {['Skills Mismatch', 'Experience Mismatch', 'Wrong Location', 'Wrong Seniority', 'Irrelevant Role'].map(reason => (
                        <button
                          key={reason}
                          type="button"
                          onClick={() => handleFeedback(job, false, reason)}
                          className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] rounded-md transition-colors"
                        >
                          {reason}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-3">
                <a
                  href={job.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>View Post</span>
                </a>

                <div className="flex items-center gap-2">
                  {applied ? (
                    <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-semibold">
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>Applied</span>
                    </span>
                  ) : queued ? (
                    <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20 text-xs font-semibold">
                      <Clock className="w-3.5 h-3.5 animate-spin" />
                      <span>In Queue</span>
                    </span>
                  ) : isJobAwaitingApproval(job.id || job.jobId) ? (
                    <button
                      onClick={() => handleApproveJob(job)}
                      disabled={isApplying}
                      className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-md shadow-emerald-600/30 cursor-pointer disabled:opacity-50"
                    >
                      {isApplying ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle className="w-3.5 h-3.5" />
                      )}
                      <span>Approve & Submit</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => handleApply(job)}
                      disabled={isApplying}
                      className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-all shadow-md shadow-blue-600/30 cursor-pointer disabled:opacity-50"
                    >
                      {isApplying ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>1-Click Easy Apply</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {filteredJobs.length === 0 && (
        <div className="glass-panel p-12 rounded-2xl text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center mx-auto text-blue-400">
            <Search className="w-6 h-6" />
          </div>
          <h4 className="font-bold text-white text-lg">No Scouted Jobs In Cache</h4>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Click <strong>"Scout LinkedIn"</strong> above to dispatch the Playwright worker robot. It will inspect LinkedIn Easy Apply roles, compute AI match scores, and populate your queue.
          </p>
        </div>
      )}
    </div>
  );
}

