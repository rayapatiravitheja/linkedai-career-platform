import React, { useState, useMemo } from 'react';
import { 
  Users, 
  UserPlus,
  Send, 
  Sparkles, 
  ExternalLink, 
  CheckCircle, 
  Clock, 
  Search, 
  MessageSquare,
  Loader2,
  Building,
  UserCheck,
  Trash2,
  RefreshCw,
  SlidersHorizontal,
  Filter,
  ShieldCheck,
  CheckSquare,
  Square,
  X,
  MapPin,
  Briefcase
} from 'lucide-react';
import { 
  enqueueTask, 
  deleteLeadFromFirestore, 
  saveLeadToFirestore, 
  updateLeadNoteInFirestore,
  updateLeadStatusInFirestore,
  generateConnectionNoteApi,
  getSharedResumeProfile
} from '../firebase/taskQueue';
import { apiFetch } from '../utils/api';

export default function Networking({ leads = [], onOpenTerminal }) {
  // Scout Search Criteria
  const [role, setRole] = useState('Technical Recruiter');
  const [company, setCompany] = useState('');
  const [location, setLocation] = useState('Remote');
  const [isSearching, setIsSearching] = useState(false);

  // CRM Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // ALL, DISCOVERED, INVITED, ACCEPTED
  const [remainingQuota, setRemainingQuota] = useState(null);

  React.useEffect(() => {
    apiFetch('/api/quotas/warmup')
      .then(r => r.json())
      .then(d => d.warmup && setRemainingQuota(d.warmup.remainingConnections))
      .catch(() => {});
  }, []);

  // Multi-Selection State for Batch Dispatch
  const [selectedLeadIds, setSelectedLeadIds] = useState(new Set());
  const [isBatchSending, setIsBatchSending] = useState(false);

  // Note Editing & AI Regeneration State
  const [editedNotes, setEditedNotes] = useState({});
  const [leadTones, setLeadTones] = useState({}); // { [leadId]: 'direct' | 'warm' | 'referral' }
  const [regeneratingNoteId, setRegeneratingNoteId] = useState(null);
  const [sendingLeadId, setSendingLeadId] = useState(null);

  // Manual Add Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualHeadline, setManualHeadline] = useState('');
  const [manualCompany, setManualCompany] = useState('');
  const [manualProfileUrl, setManualProfileUrl] = useState('');
  const [manualTone, setManualTone] = useState('direct');
  const [manualNote, setManualNote] = useState('');
  const [isGeneratingManualNote, setIsGeneratingManualNote] = useState(false);
  const [isSavingManual, setIsSavingManual] = useState(false);

  // Analytics Metrics
  const stats = useMemo(() => {
    const total = leads.length;
    const invited = leads.filter(l => l.status === 'INVITED' || l.status === 'Connected').length;
    const accepted = leads.filter(l => l.status === 'ACCEPTED' || l.status === 'FOLLOWED_UP').length;
    const discovered = total - invited - accepted;
    return { total, invited, accepted, discovered };
  }, [leads]);

  // Filtered Leads
  const filteredLeads = useMemo(() => {
    return leads.filter((lead) => {
      const isAccepted = lead.status === 'ACCEPTED' || lead.status === 'FOLLOWED_UP';
      const isInvited = lead.status === 'INVITED' || lead.status === 'Connected';
      if (statusFilter === 'DISCOVERED' && (isInvited || isAccepted)) return false;
      if (statusFilter === 'INVITED' && !isInvited) return false;
      if (statusFilter === 'ACCEPTED' && !isAccepted) return false;

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const name = (lead.name || '').toLowerCase();
      const headline = (lead.headline || '').toLowerCase();
      const comp = (lead.company || '').toLowerCase();
      return name.includes(q) || headline.includes(q) || comp.includes(q);
    });
  }, [leads, statusFilter, searchQuery]);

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

  // Dispatch single SEND_CONNECT task
  const handleSendConnect = async (lead) => {
    setSendingLeadId(lead.id);
    const noteToSend = (editedNotes[lead.id] !== undefined ? editedNotes[lead.id] : lead.note || `Hi ${lead.name?.split(' ')[0] || 'there'}, I'd love to connect and exchange engineering insights!`).slice(0, 195);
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

  // Dispatch BATCH_CONNECT task for all selected leads
  const handleBatchConnect = async () => {
    if (selectedLeadIds.size === 0) return;
    setIsBatchSending(true);

    const leadsToSend = leads
      .filter(l => selectedLeadIds.has(l.id))
      .map(l => ({
        id: l.id,
        name: l.name,
        profileUrl: l.profileUrl || l.profile_url,
        headline: l.headline,
        note: (editedNotes[l.id] !== undefined ? editedNotes[l.id] : l.note || `Hi ${l.name?.split(' ')[0] || 'there'}, I'd love to connect!`).slice(0, 195)
      }));

    try {
      await enqueueTask('BATCH_CONNECT', {
        leads: leadsToSend,
        delayRangeSec: [10, 16]
      });
      setSelectedLeadIds(new Set());
      if (onOpenTerminal) onOpenTerminal();
    } catch (err) {
      console.error('Error dispatching batch connection task:', err);
    } finally {
      setIsBatchSending(false);
    }
  };

  // AI Regenerate Note for a lead
  const handleRegenerateNote = async (lead) => {
    setRegeneratingNoteId(lead.id);
    const tone = leadTones[lead.id] || 'direct';
    const sharedResume = getSharedResumeProfile();
    const candidateSummary = sharedResume?.parsedData
      ? `${sharedResume.parsedData.headline || ''} (${(sharedResume.parsedData.skills || []).slice(0, 6).join(', ')})`
      : '';
    try {
      const generated = await generateConnectionNoteApi(
        lead.name,
        lead.headline,
        `Connect for ${role || 'engineering opportunities'}`,
        tone,
        candidateSummary
      );
      if (generated) {
        setEditedNotes(prev => ({ ...prev, [lead.id]: generated }));
        await updateLeadNoteInFirestore(lead.id, generated);
      }
    } catch (err) {
      console.error('Failed to regenerate note:', err);
    } finally {
      setRegeneratingNoteId(null);
    }
  };

  // Note text change with strict 200 char enforcement
  const handleNoteChange = (leadId, text) => {
    if (text.length <= 200) {
      setEditedNotes(prev => ({ ...prev, [leadId]: text }));
    }
  };

  const handleNoteBlur = async (leadId) => {
    const text = editedNotes[leadId];
    if (text !== undefined) {
      await updateLeadNoteInFirestore(leadId, text);
    }
  };

  // Delete lead from CRM
  const handleDeleteLead = async (leadId) => {
    if (window.confirm('Remove this lead from your CRM pipeline?')) {
      await deleteLeadFromFirestore(leadId);
      setSelectedLeadIds(prev => {
        const next = new Set(prev);
        next.delete(leadId);
        return next;
      });
    }
  };

  // Toggle selection
  const toggleSelectLead = (leadId) => {
    setSelectedLeadIds(prev => {
      const next = new Set(prev);
      if (next.has(leadId)) {
        next.delete(leadId);
      } else {
        next.add(leadId);
      }
      return next;
    });
  };

  // Select all eligible leads
  const toggleSelectAllEligible = () => {
    const eligible = filteredLeads.filter(l => l.status !== 'INVITED' && l.status !== 'Connected');
    if (selectedLeadIds.size >= eligible.length && eligible.length > 0) {
      setSelectedLeadIds(new Set());
    } else {
      setSelectedLeadIds(new Set(eligible.map(l => l.id)));
    }
  };

  // Generate note in manual add modal
  const handleGenerateManualModalNote = async () => {
    if (!manualName.trim()) return;
    setIsGeneratingManualNote(true);
    try {
      const generated = await generateConnectionNoteApi(
        manualName,
        manualHeadline || 'Recruiter & Talent Acquisition',
        manualCompany ? `Hiring at ${manualCompany}` : 'Job opportunities',
        manualTone
      );
      setManualNote(generated);
    } catch (err) {
      console.error('Error generating manual note:', err);
    } finally {
      setIsGeneratingManualNote(false);
    }
  };

  // Save manual lead
  const handleSaveManualLead = async (e) => {
    e.preventDefault();
    if (!manualName || !manualProfileUrl) return;
    setIsSavingManual(true);
    try {
      const leadPayload = {
        id: `manual_${Date.now()}`,
        name: manualName,
        headline: manualHeadline || 'Talent Acquisition & Hiring',
        company: manualCompany || '',
        profileUrl: manualProfileUrl,
        note: (manualNote || `Hi ${manualName.split(' ')[0] || 'there'}, I'd love to connect and follow your team's updates!`).slice(0, 195),
        status: 'Discovered',
        scouted_at: new Date().toISOString()
      };
      await saveLeadToFirestore(leadPayload);
      setIsAddModalOpen(false);
      setManualName('');
      setManualHeadline('');
      setManualCompany('');
      setManualProfileUrl('');
      setManualNote('');
    } catch (err) {
      console.error('Error saving manual lead:', err);
    } finally {
      setIsSavingManual(false);
    }
  };

  const eligibleCount = filteredLeads.filter(l => l.status !== 'INVITED' && l.status !== 'Connected').length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Analytics & Compliance Header Banner */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="glass-panel p-4 rounded-2xl border border-slate-800 flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-400">Total in CRM</span>
            <h4 className="text-2xl font-bold text-white">{stats.total}</h4>
          </div>
          <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="glass-panel p-4 rounded-2xl border border-slate-800 flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-400">Ready to Connect</span>
            <h4 className="text-2xl font-bold text-purple-400">{stats.discovered}</h4>
          </div>
          <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="glass-panel p-4 rounded-2xl border border-slate-800 flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-400">Invitations Sent</span>
            <h4 className="text-2xl font-bold text-emerald-400">{stats.invited}</h4>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
            <CheckCircle className="w-5 h-5" />
          </div>
        </div>

        <div className="glass-panel p-4 rounded-2xl border border-slate-800 flex items-center justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Anti-Detection Active</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-tight">
              10s-16s humanized pacing & strict 200-char limits.
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
            <Clock className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Scout Criteria Form */}
      <div className="glass-panel p-5 rounded-2xl border border-slate-800 shadow-xl">
        <div className="flex items-center justify-between mb-3 pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-purple-400" />
            <h3 className="font-bold text-white text-sm">Automated Recruiter & Manager Scout</h3>
          </div>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 text-xs font-semibold text-slate-200 transition-all cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5 text-purple-400" />
            <span>Add Prospect Manually</span>
          </button>
        </div>

        <form onSubmit={handleScoutLeads} className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-1">
            <label className="block text-xs font-semibold text-slate-400 mb-1">Target Title / Role</label>
            <input
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g. Technical Recruiter, VP Engineering"
              className="w-full px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-purple-500"
              required
            />
          </div>

          <div className="md:col-span-1">
            <label className="block text-xs font-semibold text-slate-400 mb-1">Target Company (Optional)</label>
            <input
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="e.g. Google, Microsoft, Stripe"
              className="w-full px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-purple-500"
            />
          </div>

          <div className="md:col-span-1">
            <label className="block text-xs font-semibold text-slate-400 mb-1">Location</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Bengaluru, Remote, United States"
              className="w-full px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-purple-500"
            />
          </div>

          <div className="md:col-span-1 flex items-end">
            <button
              type="submit"
              disabled={isSearching}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-semibold text-xs tracking-wide shadow-lg shadow-purple-600/30 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSearching ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Scouting Prospects...</span>
                </>
              ) : (
                <>
                  <Users className="w-3.5 h-3.5" />
                  <span>Scout LinkedIn Prospects</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* CRM Filter & Batch Action Toolbar */}
      <div className="glass-panel p-4 rounded-2xl border border-slate-800 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Status Tabs */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-900/90 rounded-xl border border-slate-800">
            <button
              onClick={() => setStatusFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                statusFilter === 'ALL'
                  ? 'bg-purple-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All ({leads.length})
            </button>
            <button
              onClick={() => setStatusFilter('DISCOVERED')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                statusFilter === 'DISCOVERED'
                  ? 'bg-purple-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Ready ({stats.discovered})
            </button>
            <button
              onClick={() => setStatusFilter('INVITED')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                statusFilter === 'INVITED'
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Sent ({stats.invited})
            </button>
            <button
              onClick={() => setStatusFilter('ACCEPTED')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                statusFilter === 'ACCEPTED'
                  ? 'bg-cyan-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Accepted ({stats.accepted})
            </button>
          </div>

          {/* Search Box */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by prospect name, title, or company..."
              className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-purple-500"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Batch Action Bar */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-xs">
          <div className="flex items-center gap-3">
            <button
              onClick={toggleSelectAllEligible}
              className="flex items-center gap-1.5 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
            >
              {selectedLeadIds.size > 0 && selectedLeadIds.size >= eligibleCount && eligibleCount > 0 ? (
                <CheckSquare className="w-4 h-4 text-purple-400" />
              ) : (
                <Square className="w-4 h-4" />
              )}
              <span>Select All Eligible ({eligibleCount})</span>
            </button>

            {selectedLeadIds.size > 0 && (
              <span className={`font-mono px-2 py-0.5 rounded-md border ${
                remainingQuota !== null && selectedLeadIds.size > remainingQuota
                  ? 'text-amber-300 bg-amber-500/15 border-amber-500/40'
                  : 'text-purple-400 bg-purple-500/10 border-purple-500/30'
              }`}>
                {selectedLeadIds.size} Selected {remainingQuota !== null ? `(Quota left today: ${remainingQuota})` : ''}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {remainingQuota !== null && selectedLeadIds.size === 0 && (
              <span className="text-[11px] font-mono text-slate-400">
                Daily Quota Remaining: <strong className="text-cyan-400">{remainingQuota}</strong>
              </span>
            )}
            {selectedLeadIds.size > 0 && (
              <button
                onClick={handleBatchConnect}
                disabled={isBatchSending}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold transition-all shadow-md shadow-purple-600/30 cursor-pointer disabled:opacity-50"
              >
                {isBatchSending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Batch Send to {selectedLeadIds.size} Selected</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Prospect Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredLeads.map((lead) => {
          const isConnected = lead.status === 'Connected' || lead.status === 'INVITED';
          const isSending = sendingLeadId === lead.id;
          const isRegenerating = regeneratingNoteId === lead.id;
          const isSelected = selectedLeadIds.has(lead.id);
          const currentTone = leadTones[lead.id] || 'direct';

          const currentNote = editedNotes[lead.id] !== undefined
            ? editedNotes[lead.id]
            : (lead.note || `Hi ${lead.name?.split(' ')[0] || 'there'}, came across your recruiting profile. As a Full Stack Engineer, I'd love to connect and exchange industry insights!`);

          const charCount = currentNote.length;
          const isOverLimit = charCount > 200;
          const isNearLimit = charCount >= 190 && charCount <= 200;

          return (
            <div
              key={lead.id}
              className={`glass-card p-5 rounded-2xl border transition-all flex flex-col justify-between space-y-4 ${
                isSelected 
                  ? 'border-purple-500 bg-purple-950/20 shadow-lg shadow-purple-900/20' 
                  : 'border-slate-800/80 hover:border-slate-700'
              }`}
            >
              <div>
                {/* Header: Checkbox + Avatar + Info + Delete */}
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex items-start gap-3">
                    {!isConnected ? (
                      <button
                        onClick={() => toggleSelectLead(lead.id)}
                        className="mt-1 text-slate-400 hover:text-purple-400 cursor-pointer"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-purple-400" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    ) : (
                      <CheckCircle className="w-4 h-4 text-emerald-400 mt-1 shrink-0" />
                    )}

                    <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-500 to-indigo-600 text-white font-bold flex items-center justify-center text-sm shadow-md shrink-0">
                      {lead.name ? lead.name[0] : 'P'}
                    </div>

                    <div>
                      <h4 className="font-bold text-white text-sm leading-tight flex items-center gap-1.5">
                        <span>{lead.name || 'LinkedIn Prospect'}</span>
                      </h4>
                      <p className="text-xs text-slate-400 leading-snug mt-0.5 line-clamp-2">
                        {lead.headline || 'Talent Acquisition & Hiring'}
                      </p>
                      {lead.company && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 mt-1 font-mono">
                          <Building className="w-3 h-3 text-slate-500" /> {lead.company}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      isConnected 
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' 
                        : 'bg-purple-500/10 text-purple-400 border-purple-500/30'
                    }`}>
                      {lead.status || 'Discovered'}
                    </span>

                    <button
                      onClick={() => handleDeleteLead(lead.id)}
                      className="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      title="Remove lead"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* AI Note Generator Toolbar: Tone Selector + 1-Click Regenerate */}
                <div className="mt-3 pt-3 border-t border-slate-800/80 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-400 font-semibold flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-amber-400" /> AI Note:
                      </span>
                      {/* Tone selector */}
                      <select
                        value={currentTone}
                        disabled={isConnected || isRegenerating}
                        onChange={(e) => setLeadTones({ ...leadTones, [lead.id]: e.target.value })}
                        className="bg-slate-900 border border-slate-700 rounded-md px-1.5 py-0.5 text-[10px] text-slate-300 focus:outline-none focus:border-purple-500"
                      >
                        <option value="direct">Direct</option>
                        <option value="warm">Warm</option>
                        <option value="referral">Referral</option>
                      </select>

                      <button
                        onClick={() => handleRegenerateNote(lead)}
                        disabled={isConnected || isRegenerating}
                        className="flex items-center gap-1 text-[10px] text-purple-400 hover:text-purple-300 bg-purple-500/10 px-1.5 py-0.5 rounded border border-purple-500/30 transition-colors cursor-pointer disabled:opacity-50"
                        title="Regenerate with Gemini AI"
                      >
                        <RefreshCw className={`w-2.5 h-2.5 ${isRegenerating ? 'animate-spin' : ''}`} />
                        <span>{isRegenerating ? 'Writing...' : 'Regen'}</span>
                      </button>
                    </div>

                    {/* Strict 200 Char Counter */}
                    <div className="flex items-center gap-1">
                      <span className={`font-mono text-[10px] font-bold ${
                        isOverLimit 
                          ? 'text-rose-400' 
                          : isNearLimit 
                            ? 'text-amber-400' 
                            : 'text-slate-500'
                      }`}>
                        {charCount} / 200
                      </span>
                      {isOverLimit && (
                        <span className="text-[9px] text-rose-400 font-bold bg-rose-500/10 px-1 rounded">
                          Exceeds Limit
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Note Textarea */}
                  <textarea
                    rows={3}
                    value={currentNote}
                    disabled={isConnected}
                    onChange={(e) => handleNoteChange(lead.id, e.target.value)}
                    onBlur={() => handleNoteBlur(lead.id)}
                    placeholder="Craft a concise <200 character personalized note..."
                    className={`w-full p-2.5 rounded-xl bg-slate-950/70 border text-xs text-slate-200 placeholder-slate-500 focus:outline-none transition-all disabled:opacity-60 resize-none ${
                      isOverLimit 
                        ? 'border-rose-500/80 focus:border-rose-500' 
                        : 'border-slate-800 focus:border-purple-500'
                    }`}
                  />
                </div>
              </div>

              {/* Bottom Actions Bar */}
              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-3">
                <a
                  href={lead.profileUrl || lead.profile_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>View LinkedIn</span>
                </a>

                {lead.status === 'ACCEPTED' || lead.status === 'FOLLOWED_UP' ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-cyan-400 font-semibold flex items-center gap-1">
                      <CheckCircle className="w-3.5 h-3.5" />
                      {lead.status === 'FOLLOWED_UP' ? 'Followed Up' : 'Accepted'}
                    </span>
                    {lead.status === 'ACCEPTED' && (
                      <button
                        type="button"
                        onClick={() => updateLeadStatusInFirestore(lead.id, 'FOLLOWED_UP')}
                        className="px-2.5 py-1 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/30 text-[11px] font-semibold text-cyan-300 cursor-pointer"
                      >
                        Mark Followed Up
                      </button>
                    )}
                  </div>
                ) : isConnected ? (
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1 text-xs text-emerald-400 font-semibold">
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>Dispatched</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateLeadStatusInFirestore(lead.id, 'ACCEPTED')}
                      className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-semibold text-slate-300 cursor-pointer"
                    >
                      Mark Accepted
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => handleSendConnect(lead)}
                    disabled={isSending || isOverLimit}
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

      {/* Empty State */}
      {filteredLeads.length === 0 && (
        <div className="glass-panel p-12 rounded-2xl text-center space-y-3 border border-slate-800">
          <div className="w-12 h-12 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center mx-auto text-purple-400">
            <Users className="w-6 h-6" />
          </div>
          <h4 className="font-bold text-white text-lg">
            {searchQuery || statusFilter !== 'ALL' ? 'No Matching Prospects Found' : 'No Recruiter Leads In CRM'}
          </h4>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {searchQuery || statusFilter !== 'ALL'
              ? 'Try adjusting your search query or switching the status filter tab.'
              : 'Use the automated scout tool above or click "Add Prospect Manually" to start personalizing LinkedIn outreach.'}
          </p>
        </div>
      )}

      {/* Modal: Add Prospect Manually */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="glass-panel w-full max-w-lg p-6 rounded-2xl border border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-purple-400" />
                <h3 className="font-bold text-white text-base">Add Lead to CRM</h3>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveManualLead} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder="e.g. Sarah Jenkins"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">LinkedIn Profile URL *</label>
                <input
                  type="url"
                  required
                  value={manualProfileUrl}
                  onChange={(e) => setManualProfileUrl(e.target.value)}
                  placeholder="https://www.linkedin.com/in/username"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Headline / Title</label>
                  <input
                    type="text"
                    value={manualHeadline}
                    onChange={(e) => setManualHeadline(e.target.value)}
                    placeholder="e.g. Senior Tech Recruiter"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Company</label>
                  <input
                    type="text"
                    value={manualCompany}
                    onChange={(e) => setManualCompany(e.target.value)}
                    placeholder="e.g. Google"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              {/* Note generation */}
              <div className="space-y-1 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-300">Tone:</span>
                    <select
                      value={manualTone}
                      onChange={(e) => setManualTone(e.target.value)}
                      className="bg-slate-900 border border-slate-700 rounded-md px-2 py-0.5 text-xs text-slate-300 focus:outline-none focus:border-purple-500"
                    >
                      <option value="direct">Direct</option>
                      <option value="warm">Warm</option>
                      <option value="referral">Referral</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleGenerateManualModalNote}
                      disabled={isGeneratingManualNote || !manualName}
                      className="flex items-center gap-1 text-[11px] text-purple-400 hover:text-purple-300 bg-purple-500/10 px-2 py-0.5 rounded border border-purple-500/30 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-3 h-3 text-amber-400" />
                      <span>{isGeneratingManualNote ? 'Generating...' : 'Auto-Generate Note'}</span>
                    </button>
                  </div>
                  <span className={`font-mono text-[10px] ${manualNote.length > 200 ? 'text-rose-400 font-bold' : 'text-slate-500'}`}>
                    {manualNote.length} / 200
                  </span>
                </div>

                <textarea
                  rows={3}
                  value={manualNote}
                  maxLength={200}
                  onChange={(e) => setManualNote(e.target.value)}
                  placeholder="Personalized connection message (enforces strict <200 chars)..."
                  className="w-full p-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingManual || !manualName || !manualProfileUrl}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-bold transition-all shadow-md shadow-purple-600/30 disabled:opacity-50"
                >
                  {isSavingManual ? 'Saving...' : 'Add Lead to CRM'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
