import React from 'react';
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
  Play
} from 'lucide-react';

export default function Dashboard({ 
  jobs = [], 
  applications = [], 
  leads = [], 
  posts = [], 
  tasks = [], 
  onNavigate,
  onOpenTerminal,
  onTriggerScout
}) {
  const appliedCount = applications.filter(a => a.status === 'Applied').length;
  const interviewingCount = applications.filter(a => a.status === 'Interviewing').length;
  const connectedCount = leads.filter(l => l.status === 'Connected').length;

  const activeTask = tasks.find(t => t.status === 'RUNNING' || t.status === 'PENDING');

  const statCards = [
    {
      label: 'Jobs Scouted',
      value: jobs.length,
      change: '+100% automated',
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
      label: 'Prospects Connected',
      value: connectedCount,
      change: `${leads.length} in pipeline`,
      icon: Users,
      color: 'from-purple-500 to-indigo-600',
      tab: 'networking'
    },
    {
      label: 'AI Content Published',
      value: posts.length,
      change: 'Viral Reach',
      icon: Share2,
      color: 'from-amber-500 to-orange-600',
      tab: 'content'
    },
  ];

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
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
              Your AI agent scouts high-match LinkedIn Easy Apply roles, customizes application responses via Answer Bank, conducts personalized outreach, and publishes thought leadership.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => onNavigate('mock-interview')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs transition-all shadow-md shadow-purple-600/30 cursor-pointer"
            >
              <span>🎙️ Mock Interview</span>
            </button>
            <button
              onClick={() => onNavigate('resume-studio')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition-all shadow-md shadow-indigo-600/30 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Gemini Cover Letter</span>
            </button>
            <button
              onClick={() => onNavigate('jobs')}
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

      {/* Active Worker Status & Safety Guards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Active Task & Cloud Telemetry */}
        <div className="lg:col-span-2 glass-panel p-6 rounded-2xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-ping"></span>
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

              {/* Progress message */}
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
                Ready to accept jobs. Click "Launch Scout" or visit the AI Job Scout tab to begin scanning.
              </p>
            </div>
          )}

          {/* Recent Automated Actions */}
          <div className="pt-2">
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Recent Pipeline Activity</h4>
            <div className="space-y-2">
              {applications.slice(0, 3).map((app, i) => (
                <div key={i} className="flex items-center justify-between p-3 rounded-xl bg-slate-900/40 border border-slate-800/60 text-xs">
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
              {applications.length === 0 && (
                <div className="text-xs text-slate-500 italic p-3 text-center">No applications logged yet. Scout jobs to apply.</div>
              )}
            </div>
          </div>
        </div>

        {/* Right Col: Anti-Detection & Safety Health */}
        <div className="glass-panel p-6 rounded-2xl space-y-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h3 className="font-bold text-white text-base">Anti-Ban Safety Shield</h3>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-slate-300">Daily Easy Apply Quota</span>
                <span className="font-mono text-slate-400">{appliedCount} / 15 safe limit</span>
              </div>
              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-blue-500 rounded-full transition-all"
                  style={{ width: `${Math.min(100, (appliedCount / 15) * 100)}%` }}
                ></div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-slate-300">Daily Connect Invitations</span>
                <span className="font-mono text-slate-400">{connectedCount} / 20 safe limit</span>
              </div>
              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-cyan-500 rounded-full transition-all"
                  style={{ width: `${Math.min(100, (connectedCount / 20) * 100)}%` }}
                ></div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800/80 space-y-2 text-xs text-slate-400">
              <div className="flex items-center gap-2 text-slate-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Stealth Human Delays (4-8s jitter)</span>
              </div>
              <div className="flex items-center gap-2 text-slate-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Encrypted Cookie Storage State</span>
              </div>
              <div className="flex items-center gap-2 text-slate-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>DOM Webdriver Flag Nullified</span>
              </div>
            </div>

            <button
              onClick={() => onNavigate('settings')}
              className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 font-semibold border border-slate-700 transition-colors"
            >
              Configure Answer Bank & Limits
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

