import React, { useState, useEffect } from 'react';
import { 
  Settings as SettingsIcon, 
  Save, 
  KeyRound, 
  ShieldCheck, 
  FileText, 
  CheckCircle2, 
  AlertCircle,
  HelpCircle,
  FolderOpen,
  Loader2,
  Database,
  Lock,
  Sparkles,
  Bell,
  Send,
  TrendingUp,
  Activity
} from 'lucide-react';
import { updateAnswerBank, enqueueTask } from '../firebase/taskQueue';
import { getSavedFirebaseProjectId, saveFirebaseProjectId } from '../firebase/config';

export default function Settings({ settings = {}, onOpenTerminal }) {
  const [formData, setFormData] = useState({
    years_experience: '4',
    work_authorization: 'Yes',
    sponsorship_required: 'No',
    current_city: 'Bengaluru',
    english_proficiency: 'Professional',
    notice_period: 'Immediately',
    notice_days: '30',
    current_ctc: '800000',
    expected_ctc: '1200000',
    expected_salary: '12,00,000 INR',
    require_approval: true,
    phone: '+91 9182766890',
    headline: 'Senior Full Stack Software Engineer',
    skills: 'React, Node.js, TypeScript, Python, Firebase, Cloud Architecture, PostgreSQL, SQL',
  });

  const [firebaseProject, setFirebaseProject] = useState(getSavedFirebaseProjectId());
  const [firebaseSaved, setFirebaseSaved] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isTriggeringLogin, setIsTriggeringLogin] = useState(false);

  // Notifications & Account Warm-up State
  const [notifStatus, setNotifStatus] = useState({ isConfigured: false, discord: false, telegram: false });
  const [isTestingNotif, setIsTestingNotif] = useState(false);
  const [notifTestMessage, setNotifTestMessage] = useState(null);
  const [warmupStatus, setWarmupStatus] = useState(null);

  useEffect(() => {
    fetch('http://localhost:5000/api/notifications/status')
      .then(r => r.json())
      .then(setNotifStatus)
      .catch(() => {});

    fetch('http://localhost:5000/api/quotas/warmup')
      .then(r => r.json())
      .then(d => d.warmup && setWarmupStatus(d.warmup))
      .catch(() => {});
  }, []);

  const handleTestNotification = async () => {
    setIsTestingNotif(true);
    setNotifTestMessage(null);
    try {
      const res = await fetch('http://localhost:5000/api/notifications/test', { method: 'POST' });
      const data = await res.json();
      setNotifTestMessage(data.message || (data.success ? 'Notification sent!' : 'Error dispatching'));
    } catch (err) {
      setNotifTestMessage('Server connection error');
    } finally {
      setIsTestingNotif(false);
      setTimeout(() => setNotifTestMessage(null), 4000);
    }
  };

  useEffect(() => {
    if (settings && Object.keys(settings).length > 0) {
      setFormData(prev => ({ ...prev, ...settings }));
    }
  }, [settings]);

  const handleSave = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setSaveSuccess(false);
    try {
      await updateAnswerBank(formData);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      console.error('Failed to update answer bank:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveFirebase = (e) => {
    e.preventDefault();
    saveFirebaseProjectId(firebaseProject);
    setFirebaseSaved(true);
    setTimeout(() => {
      setFirebaseSaved(false);
      window.location.reload();
    }, 1500);
  };

  const handleLaunchLoginHelper = async () => {
    setIsTriggeringLogin(true);
    try {
      fetch('http://localhost:5000/api/auth/interactive-login', { method: 'POST' }).catch(() => {});
      await enqueueTask('MANUAL_LOGIN', {});
      if (onOpenTerminal) onOpenTerminal();
    } catch (err) {
      console.warn('Manual login dispatch notice:', err.message);
    } finally {
      setTimeout(() => setIsTriggeringLogin(false), 2000);
    }
  };

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      {/* Firebase Cloud Project Configuration */}
      <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4 shadow-xl">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
          <Database className="w-5 h-5 text-emerald-400" />
          <div>
            <h3 className="font-bold text-white text-base">Firebase Cloud Backend Project</h3>
            <p className="text-xs text-slate-400">
              Configure or change your Cloud Firebase Project ID dynamically without modifying source code.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveFirebase} className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
          <div className="flex-1">
            <label className="block text-xs font-semibold text-slate-300 mb-1">Firebase Project ID</label>
            <input
              type="text"
              value={firebaseProject}
              onChange={(e) => setFirebaseProject(e.target.value)}
              placeholder="e.g. your-new-firebase-project-id"
              className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-100 font-mono focus:outline-none focus:border-emerald-500"
              required
            />
          </div>

          <button
            type="submit"
            className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs shadow-md shadow-emerald-600/30 transition-all cursor-pointer shrink-0"
          >
            {firebaseSaved ? 'Updated & Reloading...' : 'Update Project ID'}
          </button>
        </form>

        <p className="text-[11px] text-slate-500">
          * Note: You can create a free Firebase project at console.firebase.google.com and paste your project ID here whenever you are ready.
        </p>
      </div>

      {/* Answer Bank Form */}
      <form onSubmit={handleSave} className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-6 shadow-xl">
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div>
            <h3 className="font-bold text-white text-base flex items-center gap-2">
              <FileText className="w-5 h-5 text-blue-400" />
              Easy Apply Answer Bank
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Deterministic answers auto-filled by the Playwright robot into multi-step LinkedIn Easy Apply modal questions.
            </p>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs shadow-md shadow-blue-600/30 transition-all cursor-pointer disabled:opacity-50"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Save Answer Bank</span>
          </button>
        </div>

        {saveSuccess && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>Answer Bank successfully synced to Firebase Cloud Firestore!</span>
          </div>
        )}

        {/* Human-in-the-Loop Approval Mode Toggle */}
        <div className="p-4 rounded-xl bg-cyan-950/30 border border-cyan-500/30 flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h4 className="text-xs font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
              Require User Approval Before Submitting Applications
            </h4>
            <p className="text-[11px] text-slate-300">
              When enabled, the AI agent will auto-fill all custom employer questions (CTC, Notice Period, Relocation, Experience) and pause on the Review step for your 1-click approval.
            </p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={formData.require_approval !== false}
              onChange={(e) => setFormData({ ...formData, require_approval: e.target.checked })}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-600"></div>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">Years of Relevant Experience</label>
            <input
              type="text"
              value={formData.years_experience}
              onChange={(e) => setFormData({ ...formData, years_experience: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
              required
            />
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">Current City (for Autocomplete)</label>
            <input
              type="text"
              value={formData.current_city}
              onChange={(e) => setFormData({ ...formData, current_city: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
              required
            />
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">Legally Authorized to Work?</label>
            <select
              value={formData.work_authorization}
              onChange={(e) => setFormData({ ...formData, work_authorization: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
            >
              <option value="Yes">Yes</option>
              <option value="No">No</option>
            </select>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">Will You Require Visa Sponsorship?</label>
            <select
              value={formData.sponsorship_required}
              onChange={(e) => setFormData({ ...formData, sponsorship_required: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
            >
              <option value="No">No</option>
              <option value="Yes">Yes</option>
            </select>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">English Proficiency</label>
            <select
              value={formData.english_proficiency}
              onChange={(e) => setFormData({ ...formData, english_proficiency: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
            >
              <option value="Professional">Professional</option>
              <option value="Native or bilingual">Native or bilingual</option>
              <option value="Fluent">Fluent</option>
            </select>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">Notice Period / Availability</label>
            <input
              type="text"
              value={formData.notice_period}
              onChange={(e) => setFormData({ ...formData, notice_period: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">Notice Period (Days, e.g. 30)</label>
            <input
              type="text"
              value={formData.notice_days}
              onChange={(e) => setFormData({ ...formData, notice_days: e.target.value })}
              placeholder="30"
              className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">Current CTC (INR)</label>
            <input
              type="text"
              value={formData.current_ctc}
              onChange={(e) => setFormData({ ...formData, current_ctc: e.target.value })}
              placeholder="800000"
              className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">Expected CTC (INR)</label>
            <input
              type="text"
              value={formData.expected_ctc}
              onChange={(e) => setFormData({ ...formData, expected_ctc: e.target.value })}
              placeholder="1200000"
              className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">Contact Phone Number</label>
            <input
              type="text"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">Expected Compensation</label>
            <input
              type="text"
              value={formData.expected_salary}
              onChange={(e) => setFormData({ ...formData, expected_salary: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-slate-300 font-semibold mb-1.5">Key Skills (Comma-separated for AI Match Scoring)</label>
            <input
              type="text"
              value={formData.skills}
              onChange={(e) => setFormData({ ...formData, skills: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>
      </form>

      {/* Strict Security Measures & Privacy Protocols */}
      <div className="glass-panel p-6 rounded-2xl border border-blue-500/30 space-y-4 shadow-xl bg-gradient-to-br from-slate-900/90 via-slate-900/60 to-blue-950/20">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
          <Lock className="w-5 h-5 text-cyan-400" />
          <div>
            <h3 className="font-bold text-white text-base">Strict Security Measures & Data Privacy Protocols</h3>
            <p className="text-xs text-slate-400">
              Military-grade isolation and zero cleartext credential storage.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1.5">
            <div className="text-slate-200 font-bold flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Zero-Password Storage</span>
            </div>
            <p className="text-slate-400 text-[11px] leading-relaxed">
              Passwords are never logged or stored in database tables. The interactive login captures an encrypted browser cookie state locally.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1.5">
            <div className="text-slate-200 font-bold flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Local File Vault Isolation</span>
            </div>
            <p className="text-slate-400 text-[11px] leading-relaxed">
              Audio recordings and resume files are stored strictly inside your local <code>server/storage</code> directory and not exposed to public web buckets.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1.5">
            <div className="text-slate-200 font-bold flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Sanitized Logging Shield</span>
            </div>
            <p className="text-slate-400 text-[11px] leading-relaxed">
              Express and Firestore log sanitizers automatically redact sensitive headers, authorization tokens, and personal identifiers.
            </p>
          </div>
        </div>
      </div>

      {/* Resume & Document Vault */}
      <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4 shadow-xl">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
          <FolderOpen className="w-5 h-5 text-indigo-400" />
          <div>
            <h3 className="font-bold text-white text-base">Resume Storage & Document Vault</h3>
            <p className="text-xs text-slate-400">
              Where your resume is stored and how LinkedIn Easy Apply uses it.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
              <span className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-[10px]">1</span>
              <span>Server Local Resume Directory</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Place your <strong className="text-slate-200 font-mono">resume.pdf</strong> (or .docx) directly into:
            </p>
            <div className="p-2.5 rounded-lg bg-black/60 border border-slate-800 font-mono text-[11px] text-cyan-400 select-all break-all">
              server/storage/resumes/
            </div>
            <p className="text-[11px] text-slate-500">
              The Playwright robot automatically attaches this file whenever a multi-step Easy Apply modal displays an upload prompt.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
              <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-[10px]">2</span>
              <span>LinkedIn Cloud Default (Recommended)</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              LinkedIn preserves the last resume you uploaded directly to your LinkedIn account.
            </p>
            <p className="text-xs text-slate-400">
              When applying via Easy Apply, LinkedIn automatically selects your default resume by default, which means zero upload delays and 100% native submission!
            </p>
          </div>
        </div>
      </div>

      {/* LinkedIn Stealth Session Manager */}
      <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4 shadow-xl">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
          <KeyRound className="w-5 h-5 text-amber-400" />
          <div>
            <h3 className="font-bold text-white text-base">LinkedIn Cookie & Stealth Session Manager</h3>
            <p className="text-xs text-slate-400">
              Captures your authentic encrypted session cookies into <code>server/storage/sessions/linkedin_state.json</code> so the agent never triggers CAPTCHAs.
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Interactive 1-Time Session Generator</span>
            </div>
            <p className="text-xs text-slate-400 max-w-lg">
              Launches an interactive Chromium browser window. Log in to your LinkedIn account once, and the server will automatically capture and save your session state.
            </p>
          </div>

          <button
            type="button"
            onClick={handleLaunchLoginHelper}
            disabled={isTriggeringLogin}
            className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-semibold text-xs shadow-md shadow-amber-600/20 transition-all cursor-pointer shrink-0 disabled:opacity-50 flex items-center gap-2"
          >
            {isTriggeringLogin ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
            <span>Launch Login Helper</span>
          </button>
        </div>
      </div>

      {/* Account Warm-Up & Safety Schedule (Option 4) */}
      <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4 shadow-xl">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
          <TrendingUp className="w-5 h-5 text-indigo-400" />
          <div>
            <h3 className="font-bold text-white text-base">Progressive Account Warm-Up & Safety Schedule</h3>
            <p className="text-xs text-slate-400">
              Automated ramp-up schedule protecting your LinkedIn account trust score and preventing rate limit checkpoints.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1">
            <span className="text-[11px] font-semibold text-slate-400">Current Safety Tier</span>
            <div className="text-sm font-bold text-indigo-400 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-indigo-400"></span>
              <span>{warmupStatus?.label || 'Tier 2 (Moderate Ramp-Up)'}</span>
            </div>
            <p className="text-[11px] text-slate-500">Pipeline Active: {warmupStatus?.daysActive ?? 7} days</p>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1">
            <span className="text-[11px] font-semibold text-slate-400">Today's Easy Apply Quota</span>
            <div className="text-sm font-bold text-emerald-400">
              {warmupStatus?.todayApplied ?? 0} / {warmupStatus?.maxDailyApplies ?? 10} applied
            </div>
            <p className="text-[11px] text-slate-500">{warmupStatus?.remainingApplies ?? 10} submissions remaining today</p>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1">
            <span className="text-[11px] font-semibold text-slate-400">Today's Connection Quota</span>
            <div className="text-sm font-bold text-purple-400">
              {warmupStatus?.todayConnected ?? 0} / {warmupStatus?.maxDailyConnections ?? 10} sent
            </div>
            <p className="text-[11px] text-slate-500">{warmupStatus?.remainingConnections ?? 10} invitations remaining today</p>
          </div>
        </div>
      </div>

      {/* Push Alert Webhook Notifications (Option 3) */}
      <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4 shadow-xl">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-cyan-400" />
            <div>
              <h3 className="font-bold text-white text-base">Instant Mobile & Desktop Push Alerts</h3>
              <p className="text-xs text-slate-400">
                Receive instant alerts on Discord or Telegram whenever an application succeeds or a recruiter lead is sourced.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
              notifStatus.discord ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20' : 'bg-slate-800 text-slate-500 border-slate-700'
            }`}>
              Discord: {notifStatus.discord ? 'Connected' : 'Disabled'}
            </span>
            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
              notifStatus.telegram ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20' : 'bg-slate-800 text-slate-500 border-slate-700'
            }`}>
              Telegram: {notifStatus.telegram ? 'Connected' : 'Disabled'}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-slate-200">
              Configuration via server/.env
            </div>
            <p className="text-xs text-slate-400 max-w-xl">
              Add <code className="text-cyan-400">DISCORD_WEBHOOK_URL</code> or <code className="text-cyan-400">TELEGRAM_BOT_TOKEN</code> &amp; <code className="text-cyan-400">TELEGRAM_CHAT_ID</code> into <code className="text-slate-300">server/.env</code> to activate mobile push alerts.
            </p>
            {notifTestMessage && (
              <p className="text-xs font-semibold text-emerald-400 pt-1 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> {notifTestMessage}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={handleTestNotification}
            disabled={isTestingNotif}
            className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs shadow-md shadow-cyan-600/20 transition-all cursor-pointer shrink-0 disabled:opacity-50 flex items-center gap-2"
          >
            {isTestingNotif ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>Test Webhook Alert</span>
          </button>
        </div>
      </div>
    </div>
  );
}
