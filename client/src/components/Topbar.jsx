import React, { useState, useEffect } from 'react';
import { 
  Terminal, 
  Play, 
  CheckCircle, 
  AlertCircle, 
  Loader2, 
  ShieldCheck, 
  KeyRound,
  ExternalLink
} from 'lucide-react';
import { apiFetch } from '../utils/api';

export default function Topbar({ 
  activeTab, 
  tasks = [], 
  onOpenTerminal, 
  onTriggerAuth 
}) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    const checkAuthStatus = async () => {
      try {
        const res = await apiFetch('/api/health');
        if (res.ok) {
          const data = await res.json();
          setIsAuthenticated(Boolean(data.sessionActive));
        }
      } catch (_) {}
    };
    checkAuthStatus();
    const interval = setInterval(checkAuthStatus, 5000);
    return () => clearInterval(interval);
  }, []);

  const activeTask = tasks.find(t => t.status === 'RUNNING' || t.status === 'PENDING');
  const recentCompleted = tasks.find(t => t.status === 'COMPLETED');

  const titles = {
    dashboard: { title: 'Executive Overview', desc: 'Real-time automation telemetry, match performance & cloud queue' },
    jobs: { title: 'AI Job Scout', desc: 'Auto-scrapes LinkedIn Easy Apply roles & calculates deep profile match scores' },
    applications: { title: 'Applications Kanban', desc: 'End-to-end recruitment pipeline with automated audit proofs' },
    'mock-interview': { title: 'AI Mock Interview Suite', desc: 'Resume & JD personalized interviews with live follow-ups, voice/text modes, STAR coaching & replay' },
    'resume-studio': { title: 'Gemini Resume & Cover Letter Studio', desc: 'ATS resume parsing, skills extraction, and personalized tailored cover letter generation' },
    networking: { title: 'Recruiter CRM & Outreach', desc: 'Automated 1-on-1 personalized networking with 200-char AI notes' },
    content: { title: 'Viral Content Studio', desc: 'Algorithmic LinkedIn posts + Gemini AI generated visual banners' },
    settings: { title: 'Answer Bank & Settings', desc: 'Easy Apply Answer Bank, LinkedIn session management, account warm-up & webhook alerts' },
  };

  const current = titles[activeTab] || titles.dashboard;

  return (
    <header className="h-18 bg-slate-900/60 border-b border-slate-800/80 px-8 flex items-center justify-between backdrop-blur-md sticky top-0 z-30">
      <div>
        <h2 className="text-xl font-bold text-white tracking-tight">{current.title}</h2>
        <p className="text-xs text-slate-400 font-medium">{current.desc}</p>
      </div>

      <div className="flex items-center gap-4">
        {/* Worker Task Status Pill */}
        {activeTask ? (
          <button 
            onClick={onOpenTerminal}
            className="flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-300 text-xs font-semibold hover:bg-blue-500/20 transition-all cursor-pointer shadow-sm"
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />
            <span>Worker: {activeTask.type} ({activeTask.status})</span>
            <span className="w-2 h-2 rounded-full bg-blue-400 animate-ping"></span>
          </button>
        ) : recentCompleted ? (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-medium">
            <CheckCircle className="w-3.5 h-3.5" />
            <span>Idle (Last task completed)</span>
          </div>
        ) : (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-800/80 border border-slate-700 text-slate-400 text-xs font-medium">
            <div className="w-2 h-2 rounded-full bg-slate-500"></div>
            <span>Worker Standby</span>
          </div>
        )}

        {/* LinkedIn Auth Session Button */}
        {isAuthenticated ? (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-400 shadow-sm">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>LinkedIn Connected</span>
          </div>
        ) : (
          <button
            onClick={onTriggerAuth}
            title="Authenticate LinkedIn stealth session"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700/80 text-xs font-medium text-slate-200 transition-colors shadow-sm"
          >
            <KeyRound className="w-3.5 h-3.5 text-amber-400" />
            <span>LinkedIn Login</span>
          </button>
        )}

        {/* Live Terminal Drawer Toggle */}
        <button
          onClick={onOpenTerminal}
          className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-slate-800 to-slate-850 hover:from-slate-700 hover:to-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 transition-all shadow-sm group"
        >
          <Terminal className="w-4 h-4 text-cyan-400 group-hover:scale-110 transition-transform" />
          <span>Task Terminal</span>
        </button>
      </div>
    </header>
  );
}

