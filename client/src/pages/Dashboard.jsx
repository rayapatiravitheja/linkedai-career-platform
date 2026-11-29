import React, { useEffect, useState, useMemo } from 'react';
import { 
  Briefcase, 
  Send, 
  Users, 
  Share2, 
  TrendingUp, 
  ShieldCheck, 
  Sparkles, 
  Clock, 
  ArrowRight, 
  CheckCircle2, 
  AlertCircle,
  Play,
  Mic,
  KeyRound,
  Award,
  BarChart3
} from 'lucide-react';
import { apiFetch } from '../utils/api';
import { fetchInterviewSessionsApi } from '../firebase/taskQueue';

export default function Dashboard({ 
  jobs = [], 
  applications = [], 
  leads = [], 
  posts = [], 
  tasks = [], 
  onNavigate,
  onOpenTerminal,
  onTriggerScout,
  onTriggerAuth
}) {
  const [warmupStatus, setWarmupStatus] = useState(null);
  const [sessionHealth, setSessionHealth] = useState(null);
  const [interviewSessions, setInterviewSessions] = useState([]);
  const [activityFilter, setActivityFilter] = useState('ALL');

  useEffect(() => {
    apiFetch('/api/quotas/warmup')
      .then(r => r.json())
      .then(d => d.warmup && setWarmupStatus(d.warmup))
      .catch(() => {});

    apiFetch('/api/session/health')
      .then(r => r.json())
      .then(d => d.success && setSessionHealth(d))
      .catch(() => {});

    fetchInterviewSessionsApi()
      .then(list => Array.isArray(list) && setInterviewSessions(list))
      .catch(() => {});
  }, []);

  const appliedCount = applications.filter(a => a.status === 'Applied').length;
  const interviewingCount = applications.filter(a => a.status === 'Interviewing').length;
  const queuedCount = applications.filter(a => a.status === 'Queued' || a.status === 'Awaiting Approval').length;
  const offerCount = applications.filter(a => a.status === 'Offer').length;
  const connectedCount = leads.filter(l => l.status === 'Connected' || l.status === 'INVITED').length;

  const activeTask = tasks.find(t => t.status === 'RUNNING' || t.status === 'PENDING');

  const dailyApplyLimit = warmupStatus?.maxDailyApplies ?? 10;
  const dailyApplyUsed = warmupStatus?.todayApplied ?? appliedCount;
  const dailyConnectLimit = warmupStatus?.maxDailyConnections ?? 10;
  const dailyConnectUsed = warmupStatus?.todayConnected ?? connectedCount;

  const interviewStats = useMemo(() => {
    if (!interviewSessions.length) {
      return { total: 0, avgScore: null, latest: null };
    }
    const scores = interviewSessions
      .map(s => Number(s.report?.overallScore ?? s.overallScore))
      .filter(n => Number.isFinite(n) && n > 0);
    const avgScore = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
    return {
      total: interviewSessions.length,
      avgScore,
      latest: interviewSessions[0],
    };
  }, [interviewSessions]);

  const filteredActivity = useMemo(() => {
    if (activityFilter === 'ALL') return applications.slice(0, 4);
    return applications.filter(a => a.status === activityFilter).slice(0, 4);
  }, [applications, activityFilter]);

  const funnelStages = useMemo(() => {
    const base = Math.max(jobs.length, applications.length, 1);
    return [
      { label: 'Scouted Jobs', count: jobs.length, pct: Math.round((jobs.length / base) * 100), bar: 'bg-blue-500' },
      { label: 'Queued / Approval', count: queuedCount, pct: Math.round((queuedCount / base) * 100), bar: 'bg-amber-500' },
      { label: 'Applied', count: appliedCount, pct: Math.round((appliedCount / base) * 100), bar: 'bg-cyan-500' },
      { label: 'Interviewing', count: interviewingCount, pct: Math.round((interviewingCount / base) * 100), bar: 'bg-purple-500' },
      { label: 'Offers', count: offerCount, pct: Math.round((offerCount / base) * 100), bar: 'bg-emerald-500' },
    ];
  }, [jobs.length, applications.length, queuedCount, appliedCount, interviewingCount, offerCount]);

  const statCards = [
    {
      label: 'Jobs Scouted',
      value: jobs.length,
      change: `${Math.round((appliedCount / Math.max(jobs.length, 1)) * 100)}% applied rate`,
      icon: Briefcase,
      color: 'from-blue-500 to-indigo-600',
      tab: 'jobs'
    },
    {
      label: 'Applications Filed',
      value: appliedCount,
      change: `${interviewingCount} Interviewing`,
      icon: Send,
      color: 'from-cyan-500 to-blue-600',
      tab: 'applications'
    },
    {
      label: 'Prospects Outreached',
      value: connectedCount,
      change: `${leads.length} in pipeline`,
      icon: Users,
      color: 'from-purple-500 to-indigo-600',
      tab: 'networking'
    },
    {
      label: 'AI Content Published',
      value: posts.length,
      change: 'LinkedIn Feed Ready',
      icon: Share2,
      color: 'from-amber-500 to-orange-600',
      tab: 'content'
    },
  ];

  const showSessionBanner = sessionHealth && sessionHealth.status !== 'HEALTHY';

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Live LinkedIn Session Warning Banner */}
      {showSessionBanner && (
        <div className={`rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          sessionHealth.status === 'EXPIRING_SOON'
            ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
            : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
        }`}>
          <div className="flex items-center gap-3 text-xs">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <div>
              <p className="font-bold text-sm">
                LinkedIn Session Status: {sessionHealth.label}
              </p>
              <p className="text-slate-300">
                Refresh your encrypted LinkedIn browser session before running automated Scout, Apply, or Outreach tasks.
              </p>
            </div>
          </div>
          {onTriggerAuth && (
            <button
              onClick={onTriggerAuth}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-white shrink-0 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-amber-400" />
              <span>Re-Authenticate LinkedIn</span>
            </button>
          )}
        </div>
      )}

      {/* Top Banner / Welcome */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-blue-900/40 via-indigo-900/30 to-slate-900/60 border border-blue-500/20 p-6 backdrop-blur-xl">
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                Playwright Stealth Robot + Firebase Cloud
              </span>
            </div>
            <h1 className="text-2xl font-extrabold text-white tracking-tight">
              Autonomous Career Command Center
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl">
              Your AI agent scouts high-match LinkedIn Easy Apply roles, customizes application responses via Answer Bank, conducts personalized outreach, and runs mock interviews.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => onNavigate('mock-interview')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs transition-all shadow-md shadow-purple-600/30 cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Mock Interview</span>
            </button>
            <button
              onClick={() => onNavigate('resume-studio')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition-all shadow-md shadow-indigo-600/30 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Gemini Cover Letter</span>
            </button>
            <button
              onClick={onTriggerScout || (() => onNavigate('jobs'))}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs transition-all shadow-md shadow-blue-600/30 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Launch Scout</span>
            </button>
          </div>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {statCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <div
              key={idx}
              onClick={() => onNavigate(card.tab)}
              className="group glass-card p-5 rounded-2xl hover:border-slate-600 transition-all cursor-pointer hover:shadow-lg relative overflow-hidden"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-medium text-slate-400">{card.label}</span>
                <div className={`w-9 h-9 rounded-xl bg-gradient-to-tr ${card.color} flex items-center justify-center text-white shadow-md group-hover:scale-110 transition-transform`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-bold text-white mb-1 font-mono">{card.value}</div>
              <div className="text-xs text-slate-400 flex items-center justify-between">
                <span>{card.change}</span>
                <ArrowRight className="w-3 h-3 text-slate-500 group-hover:translate-x-1 group-hover:text-white transition-all" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Conversion Funnel + Mock Interview Readiness */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass-panel p-6 rounded-2xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-cyan-400" />
              <h3 className="font-bold text-white text-sm">Career Pipeline Conversion Funnel</h3>
            </div>
            <button
              onClick={() => onNavigate('applications')}
              className="text-xs text-cyan-400 hover:text-cyan-300 font-semibold"
            >
              Open Kanban &rarr;
            </button>
          </div>

          <div className="space-y-3">
            {funnelStages.map(stage => (
              <div key={stage.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-medium">{stage.label}</span>
                  <span className="font-mono text-slate-400">{stage.count} ({stage.pct}%)</span>
                </div>
                <div className="w-full h-2 bg-slate-800/90 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${stage.bar} rounded-full transition-all duration-500`}
                    style={{ width: `${Math.max(stage.count > 0 ? 4 : 0, Math.min(100, stage.pct))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-panel p-6 rounded-2xl flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-purple-400" />
                <h3 className="font-bold text-white text-sm">Interview Readiness</h3>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/30">
                {interviewStats.total} sessions
              </span>
            </div>

            {interviewStats.latest ? (
              <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">Average AI Score</span>
                  <span className="text-lg font-extrabold font-mono text-purple-300">
                    {interviewStats.avgScore !== null ? `${interviewStats.avgScore}/100` : '--'}
                  </span>
                </div>
                <div className="text-xs text-slate-300 truncate">
                  Latest: <strong className="text-white">{interviewStats.latest.targetRole || 'Mock Session'}</strong>
                </div>
                <div className="text-[11px] text-slate-400">
                  Type: {interviewStats.latest.interviewType || 'Technical'} &bull;{' '}
                  {interviewStats.latest.report?.hiringVerdict || 'Simulated Feedback'}
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 text-xs text-slate-400">
                No completed mock interviews yet. Upload your resume in AI Mock Interview to benchmark your readiness.
              </div>
            )}
          </div>

          <button
            onClick={() => onNavigate('mock-interview')}
            className="w-full py-2.5 rounded-xl bg-purple-600/90 hover:bg-purple-500 text-white text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Start Personalized Mock Interview</span>
          </button>
        </div>
      </div>

      {/* Active Worker Status & Safety Guards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Active Task & Cloud Telemetry */}
        <div className="lg:col-span-2 glass-panel p-6 rounded-2xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className={`w-2.5 h-2.5 rounded-full ${activeTask ? 'bg-blue-500 animate-ping' : 'bg-emerald-500'}`}></span>
              <h3 className="font-bold text-white text-base">Active Robot Automation Queue</h3>
            </div>
            <button
              onClick={onOpenTerminal}
              className="text-xs text-cyan-400 hover:text-cyan-300 font-semibold flex items-center gap-1"
            >
              Open Live Stream <span>&rarr;</span>
            </button>
          </div>

          {activeTask ? (
            <div className="p-4 rounded-xl bg-blue-950/40 border border-blue-500/30 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 font-bold">
                    {activeTask.type}
                  </span>
                  <span className="text-xs text-slate-300">
                    Running through Playwright engine
                  </span>
                </div>
                <span className="text-xs font-mono text-slate-400">ID: {activeTask.id.slice(0, 8)}...</span>
              </div>

              <div className="bg-slate-950/80 p-3 rounded-lg border border-slate-800 font-mono text-xs text-slate-300 flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-blue-400 animate-spin shrink-0" />
                <span className="truncate">
                  {activeTask.logs && activeTask.logs.length > 0
                    ? activeTask.logs[activeTask.logs.length - 1].message
                    : 'Task initialized, awaiting worker pickup...'}
                </span>
              </div>
            </div>
          ) : (
            <div className="p-5 rounded-xl bg-slate-900/50 border border-slate-800/80 text-center space-y-2">
              <CheckCircle2 className="w-6 h-6 text-emerald-400 mx-auto" />
              <div className="text-sm font-semibold text-slate-200">Worker Agent Idle</div>
              <p className="text-xs text-slate-400">
                Ready to accept jobs. Click &quot;Launch Scout&quot; or visit the AI Job Scout tab to begin scanning.
              </p>
            </div>
          )}

          {/* Recent Automated Actions with Filter Chips */}
          <div className="pt-2 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Recent Pipeline Activity</h4>
              <div className="flex items-center gap-1.5">
                {['ALL', 'Applied', 'Interviewing', 'Awaiting Approval'].map(status => (
                  <button
                    key={status}
                    onClick={() => setActivityFilter(status)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-colors cursor-pointer ${
                      activityFilter === status
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {status === 'ALL' ? 'All' : status}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              {filteredActivity.map((app, i) => (
                <div key={app.id || i} className="flex items-center justify-between p-3 rounded-xl bg-slate-900/40 border border-slate-800/60 text-xs">
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-400 flex items-center justify-center font-bold">
                      {app.company ? app.company[0].toUpperCase() : 'J'}
                    </div>
                    <div>
                      <div className="font-semibold text-white">{app.title || 'Software Engineer'}</div>
                      <div className="text-slate-400">{app.company} &bull; {app.location || 'Remote'}</div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    {app.status || 'Applied'}
                  </span>
                </div>
              ))}
              {filteredActivity.length === 0 && (
                <div className="text-xs text-slate-500 italic p-3 text-center">
                  No applications matching &quot;{activityFilter}&quot;.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Col: Dynamic Anti-Detection & Warm-Up Safety Health */}
        <div className="glass-panel p-6 rounded-2xl space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
              <h3 className="font-bold text-white text-base">Anti-Ban Safety Shield</h3>
            </div>
            {warmupStatus && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                Tier {warmupStatus.tier}
              </span>
            )}
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-slate-300">Daily Easy Apply Quota</span>
                <span className="font-mono text-slate-400">
                  {dailyApplyUsed} / {dailyApplyLimit} safe limit
                </span>
              </div>
              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-blue-500 rounded-full transition-all"
                  style={{ width: `${Math.min(100, (dailyApplyUsed / Math.max(dailyApplyLimit, 1)) * 100)}%` }}
                ></div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-slate-300">Daily Connect Invitations</span>
                <span className="font-mono text-slate-400">
                  {dailyConnectUsed} / {dailyConnectLimit} safe limit
                </span>
              </div>
              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-cyan-500 rounded-full transition-all"
                  style={{ width: `${Math.min(100, (dailyConnectUsed / Math.max(dailyConnectLimit, 1)) * 100)}%` }}
                ></div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800/80 space-y-2 text-xs text-slate-400">
              <div className="flex items-center gap-2 text-slate-300">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{warmupStatus?.label || 'Progressive Warm-Up Schedule Active'}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Stealth Human Delays (4-8s jitter)</span>
              </div>
              <div className="flex items-center gap-2 text-slate-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>AES-256-GCM Encrypted Session State</span>
              </div>
            </div>

            <button
              onClick={() => onNavigate('settings')}
              className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 font-semibold border border-slate-700 transition-colors cursor-pointer"
            >
              Configure Answer Bank & Limits
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
