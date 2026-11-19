import React, { useState } from 'react';
import { 
  Users, 
  Send, 
  Sparkles, 
  ExternalLink, 
  CheckCircle, 
  Clock, 
  Search, 
  MessageSquare,
  Loader2,
  Building,
  UserCheck
} from 'lucide-react';
import { enqueueTask } from '../firebase/taskQueue';

export default function Networking({ leads = [], onOpenTerminal }) {
  const [role, setRole] = useState('Technical Recruiter');
  const [company, setCompany] = useState('');
  const [location, setLocation] = useState('Remote');
  const [isSearching, setIsSearching] = useState(false);
  const [activeNoteEditingId, setActiveNoteEditingId] = useState(null);
  const [editedNotes, setEditedNotes] = useState({});
  const [sendingLeadId, setSendingLeadId] = useState(null);

  // Dispatch SCOUT_LEADS task to worker
  const handleScoutLeads = async (e) => {
    e.preventDefault();
    setIsSearching(true);
    try {
      await enqueueTask('SCOUT_LEADS', {
        role,
        company,
        location,
      });
      if (onOpenTerminal) onOpenTerminal();
    } catch (err) {
      console.error('Error queuing leads search:', err);
    } finally {
      setTimeout(() => setIsSearching(false), 2000);
    }
  };

  // Dispatch SEND_CONNECT task to worker
  const handleSendConnect = async (lead) => {
    setSendingLeadId(lead.id);
    const noteToSend = editedNotes[lead.id] || lead.note || `Hi ${lead.name?.split(' ')[0] || 'there'}, I've been following your engineering updates and would love to connect!`;
    try {
      await enqueueTask('SEND_CONNECT', {
        profileUrl: lead.profileUrl || lead.profile_url,
        name: lead.name,
        note: noteToSend,
      });
      if (onOpenTerminal) onOpenTerminal();
    } catch (err) {
      console.error('Error queuing connection task:', err);
    } finally {
      setSendingLeadId(null);
    }
  };

  const handleNoteChange = (leadId, text) => {
    if (text.length <= 300) {
      setEditedNotes({ ...editedNotes, [leadId]: text });
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Scout Criteria Form */}
      <div className="glass-panel p-5 rounded-2xl border border-slate-800 shadow-xl">
        <form onSubmit={handleScoutLeads} className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-1">
            <label className="block text-xs font-semibold text-slate-400 mb-1">Target Title / Role</label>
            <input
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g. Technical Recruiter, VP Engineering"
              className="w-full px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
              required
            />
          </div>

          <div className="md:col-span-1">
            <label className="block text-xs font-semibold text-slate-400 mb-1">Target Company (Optional)</label>
            <input
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="e.g. OpenAI, Google, Stripe"
              className="w-full px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="md:col-span-1">
            <label className="block text-xs font-semibold text-slate-400 mb-1">Location</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. United States, Remote"
              className="w-full px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="md:col-span-1 flex items-end">
            <button
              type="submit"
              disabled={isSearching}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold text-xs tracking-wide shadow-lg shadow-blue-600/30 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSearching ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Scouting Prospects...</span>
                </>
              ) : (
                <>
                  <Users className="w-3.5 h-3.5" />
                  <span>Scout Prospects</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Prospect List & Note Personalizer */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-purple-400" />
            <h3 className="font-bold text-white text-base">Discovered Prospects</h3>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-mono">
              {leads.length} in CRM
            </span>
          </div>

          <span className="text-xs text-slate-400">
            Strict 300 character limit enforced by LinkedIn
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {leads.map((lead) => {
            const isConnected = lead.status === 'Connected' || lead.status === 'INVITED';
            const isSending = sendingLeadId === lead.id;
            const currentNote = editedNotes[lead.id] !== undefined ? editedNotes[lead.id] : (lead.note || `Hi ${lead.name?.split(' ')[0] || 'there'}, I've been following your engineering team's work and would love to connect!`);

            return (
              <div
                key={lead.id}
                className="glass-card p-5 rounded-2xl border border-slate-800/80 space-y-4 hover:border-slate-700 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-500 to-indigo-600 text-white font-bold flex items-center justify-center text-sm shadow-md">
                        {lead.name ? lead.name[0] : 'P'}
                      </div>
                      <div>
                        <h4 className="font-bold text-white text-sm">{lead.name || 'LinkedIn Prospect'}</h4>
                        <p className="text-xs text-slate-400 leading-snug">{lead.headline || 'Talent Acquisition & Hiring'}</p>
                      </div>
                    </div>

                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      isConnected ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' :
                      'bg-purple-500/10 text-purple-400 border-purple-500/30'
                    }`}>
                      {lead.status || 'Discovered'}
                    </span>
                  </div>

                  {/* 300-char AI Note Editor */}
                  <div className="space-y-1.5 pt-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400 flex items-center gap-1 font-semibold">
                        <Sparkles className="w-3 h-3 text-amber-400" /> Personalized Note:
                      </span>
                      <span className={`font-mono text-[10px] ${currentNote.length >= 280 ? 'text-amber-400' : 'text-slate-500'}`}>
                        {currentNote.length} / 300
                      </span>
                    </div>

                    <textarea
                      rows={3}
                      value={currentNote}
                      disabled={isConnected}
                      onChange={(e) => handleNoteChange(lead.id, e.target.value)}
                      placeholder="Craft a 300-char connection invitation..."
                      className="w-full p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-purple-500 transition-all disabled:opacity-60"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-3">
                  <a
                    href={lead.profileUrl || lead.profile_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>View Profile</span>
                  </a>

                  {isConnected ? (
                    <div className="flex items-center gap-1 text-xs text-emerald-400 font-semibold">
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>Invitation Dispatched</span>
                    </div>
                  ) : (
                    <button
                      onClick={() => handleSendConnect(lead)}
                      disabled={isSending}
                      className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-bold transition-all shadow-md shadow-purple-600/30 cursor-pointer disabled:opacity-50"
                    >
                      {isSending ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>Send Invitation</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {leads.length === 0 && (
          <div className="glass-panel p-12 rounded-2xl text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center mx-auto text-purple-400">
              <Users className="w-6 h-6" />
            </div>
            <h4 className="font-bold text-white text-lg">No Recruiter Leads In Cache</h4>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Use the scout tool above to find hiring managers and recruiters. The AI agent will auto-generate high-converting 300-character custom notes for each.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

