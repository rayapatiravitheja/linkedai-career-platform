import React, { useState, useEffect } from 'react';
import { 
  LayoutDashboard, 
  Search, 
  Kanban, 
  Users, 
  Sparkles, 
  Settings, 
  Cpu, 
  Database,
  Flame,
  CheckCircle2,
  Layers,
  Mic,
  FileText,
  KeyRound,
  ShieldAlert
} from 'lucide-react';
import { getSavedFirebaseProjectId } from '../firebase/config';
import { apiFetch } from '../utils/api';

export default function Sidebar({ activeTab, setActiveTab, stats = {} }) {
  const [sessionHealth, setSessionHealth] = useState(null);

  useEffect(() => {
    const fetchSessionHealth = async () => {
      try {
        const res = await apiFetch('/api/session/health');
        const data = await res.json();
        if (data.success) {
          setSessionHealth(data);
        }
      } catch (_) {}
    };
    fetchSessionHealth();
    const interval = setInterval(fetchSessionHealth, 60000);
    return () => clearInterval(interval);
  }, []);
  const navItems = [
    { id: 'dashboard', label: 'Executive Dashboard', icon: LayoutDashboard, badge: null },
    { id: 'jobs', label: 'AI Job Scout', icon: Search, badge: stats.jobsCount || null },
    { id: 'applications', label: 'Applications Kanban', icon: Kanban, badge: stats.appsCount || null },
    { id: 'mock-interview', label: 'AI Mock Interview', icon: Mic, badge: 'Voice/Text' },
    { id: 'resume-studio', label: 'Resume & Cover Letter', icon: FileText, badge: 'Gemini' },
    { id: 'networking', label: 'Recruiter CRM', icon: Users, badge: stats.leadsCount || null },
    { id: 'content', label: 'Content Studio', icon: Sparkles, badge: 'AI' },
    { id: 'settings', label: 'Answer Bank & Setup', icon: Settings, badge: null },
  ];

  const currentProjectId = getSavedFirebaseProjectId();

  return (
    <aside className="w-72 bg-slate-900/90 border-r border-slate-800/80 flex flex-col justify-between p-5 backdrop-blur-xl shrink-0 select-none">
      <div>
        {/* Brand Header */}
        <div className="flex items-center gap-3 px-2 py-3 mb-6 border-b border-slate-800/70">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-cyan-400 flex items-center justify-center shadow-lg shadow-blue-500/25 ring-1 ring-white/20">
            <Flame className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="font-extrabold text-lg text-white tracking-tight">LinkedAI</h1>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400 border border-blue-500/30">CLOUD</span>
            </div>
            <p className="text-xs text-slate-400 font-medium">Autonomous Career Engine</p>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-medium text-xs transition-all duration-200 group ${
                  isActive
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/30 font-semibold'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 transition-transform group-hover:scale-110 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </div>
                {item.badge && (
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                    isActive ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-300 border border-slate-700'
                  }`}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Cloud & Server Status Card */}
      <div className="space-y-3 pt-4 border-t border-slate-800/70">
        <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-emerald-400" /> Cloud Firebase
            </span>
            <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span> Active
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-blue-400" /> Server Agent
            </span>
            <span className="text-[10px] font-semibold text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded-full border border-blue-500/20">
              Express + Playwright
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-amber-400" /> LinkedIn Session
            </span>
            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border flex items-center gap-1 ${
              sessionHealth?.status === 'HEALTHY' ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' :
              sessionHealth?.status === 'EXPIRING_SOON' ? 'text-amber-400 bg-amber-500/10 border-amber-500/20' :
              'text-red-400 bg-red-500/10 border-red-500/20'
            }`}>
              <span className={`w-1.5 h-1.5 rounded-full ${sessionHealth?.status === 'HEALTHY' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`}></span>
              {sessionHealth?.label || 'Checking...'}
            </span>
          </div>

          <div className="pt-1.5 border-t border-slate-800/60 flex items-center justify-between text-[11px] text-slate-400">
            <span>Project</span>
            <span className="font-mono text-slate-300 truncate max-w-[120px]">{currentProjectId}</span>
          </div>
        </div>

        {/* Safety Rate Limit Indicator */}
        <div className="px-1 text-[11px] text-slate-500 flex items-center justify-between">
          <span>Security Protocol:</span>
          <span className="text-slate-400 font-medium">Strict Privacy Active</span>
        </div>
      </div>
    </aside>
  );
}
