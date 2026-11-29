import React, { useState } from 'react';
import { 
  Kanban, 
  Table, 
  ExternalLink, 
  Image as ImageIcon, 
  Clock, 
  CheckCircle2, 
  ChevronRight, 
  Plus, 
  Sparkles, 
  Briefcase,
  Building2,
  Trash2,
  X,
  Mic,
  FileText,
  Calendar,
  Save
} from 'lucide-react';
import { updateApplicationStatus, updateApplicationFields, saveApplicationToFirestore, enqueueTask } from '../firebase/taskQueue';
import { apiUrl } from '../utils/api';

const COLUMNS = [
  { id: 'Wishlist', title: 'Wishlist', color: 'border-slate-700 bg-slate-900/30' },
  { id: 'Queued', title: 'Queued for Robot', color: 'border-amber-500/30 bg-amber-500/5' },
  { id: 'Awaiting Approval', title: 'Awaiting Approval', color: 'border-cyan-500/30 bg-cyan-500/5' },
  { id: 'Applied', title: 'Applied (Automated)', color: 'border-blue-500/30 bg-blue-500/5' },
  { id: 'Interviewing', title: 'Interviewing', color: 'border-purple-500/30 bg-purple-500/5' },
  { id: 'Offer', title: 'Offer Received', color: 'border-emerald-500/30 bg-emerald-500/5' },
  { id: 'Rejected', title: 'Rejected', color: 'border-rose-500/30 bg-rose-500/5' },
];

export default function Applications({ applications = [], onOpenMockInterview, onOpenCoverLetter }) {
  const [viewMode, setViewMode] = useState('kanban'); // 'kanban' | 'table'
  const [selectedApp, setSelectedApp] = useState(null);
  const [draggedAppId, setDraggedAppId] = useState(null);
  const [dragOverColId, setDragOverColId] = useState(null);
  const [editNotes, setEditNotes] = useState('');
  const [editFollowUpDate, setEditFollowUpDate] = useState('');
  const [isSavingMeta, setIsSavingMeta] = useState(false);
  const [dupWarning, setDupWarning] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newApp, setNewApp] = useState({
    title: '',
    company: '',
    location: 'Remote',
    status: 'Wishlist',
    notes: '',
  });

  const openAppModal = (app) => {
    setSelectedApp(app);
    setEditNotes(app.notes || '');
    setEditFollowUpDate(app.interviewDate || app.followUpDate || '');
  };

  const handleSaveAppMeta = async () => {
    if (!selectedApp?.id) return;
    setIsSavingMeta(true);
    try {
      await updateApplicationFields(selectedApp.id, {
        notes: editNotes,
        interviewDate: editFollowUpDate,
      });
      setSelectedApp(prev => (prev ? { ...prev, notes: editNotes, interviewDate: editFollowUpDate } : null));
    } finally {
      setIsSavingMeta(false);
    }
  };

  const handleStatusChange = async (appId, newStatus) => {
    try {
      await updateApplicationStatus(appId, newStatus);
    } catch (e) {
      console.error('Failed to update status:', e);
    }
  };

  const handleApprove = async (app) => {
    const alreadySubmitted = applications.some(
      a => a.id !== app.id && a.status === 'Applied' &&
      ((a.jobId && a.jobId === app.jobId) ||
       (a.title?.toLowerCase() === app.title?.toLowerCase() && a.company?.toLowerCase() === app.company?.toLowerCase()))
    );
    if (alreadySubmitted) {
      setDupWarning(`Duplicate prevented: "${app.title}" at ${app.company} is already Applied.`);
      setTimeout(() => setDupWarning(''), 4000);
      return;
    }
    try {
      await enqueueTask('APPLY_JOB', {
        jobId: app.jobId || app.id,
        jobUrl: app.link || app.job_url || app.jobUrl,
        title: app.title,
        company: app.company,
        approved: true,
      });
      await updateApplicationStatus(app.id, 'Queued');
      setSelectedApp(null);
    } catch (e) {
      console.error('Failed to dispatch approved application:', e);
    }
  };

  const handleCreateApp = async (e) => {
    e.preventDefault();
    if (!newApp.title || !newApp.company) return;
    const duplicate = applications.some(
      a => a.title?.toLowerCase() === newApp.title.trim().toLowerCase() &&
           a.company?.toLowerCase() === newApp.company.trim().toLowerCase()
    );
    if (duplicate) {
      setDupWarning(`"${newApp.title}" at ${newApp.company} already exists in your pipeline.`);
      setTimeout(() => setDupWarning(''), 4000);
      return;
    }
    try {
      await saveApplicationToFirestore({
        ...newApp,
        matchScore: 90,
      });
      setIsAddModalOpen(false);
      setNewApp({ title: '', company: '', location: 'Remote', status: 'Wishlist', notes: '' });
    } catch (e) {
      console.error('Failed to create application:', e);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Top Bar with View Mode Toggle and Add Manual App */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center bg-slate-900 p-1 rounded-xl border border-slate-800">
            <button
              onClick={() => setViewMode('kanban')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                viewMode === 'kanban' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              <span>Kanban Board</span>
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                viewMode === 'table' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Table className="w-3.5 h-3.5" />
              <span>Table View</span>
            </button>
          </div>

          <span className="text-xs text-slate-400 font-mono">
            {applications.length} Total Applications
          </span>
        </div>

        <button
          onClick={() => setIsAddModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition-all cursor-pointer shadow-sm"
        >
          <Plus className="w-4 h-4 text-blue-400" />
          <span>Add Custom Application</span>
        </button>
      </div>

      {dupWarning && (
        <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-200 text-xs font-semibold">
          {dupWarning}
        </div>
      )}

      {/* KANBAN BOARD VIEW */}
      {viewMode === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 items-start overflow-x-auto pb-4">
          {COLUMNS.map((col) => {
            const colApps = applications.filter(a => (a.status || 'Wishlist') === col.id);
            const isDragTarget = dragOverColId === col.id;
            return (
              <div
                key={col.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverColId(col.id);
                }}
                onDragLeave={() => setDragOverColId(null)}
                onDrop={async (e) => {
                  e.preventDefault();
                  setDragOverColId(null);
                  const droppedId = draggedAppId || e.dataTransfer.getData('text/plain');
                  setDraggedAppId(null);
                  if (droppedId) {
                    await handleStatusChange(droppedId, col.id);
                  }
                }}
                className={`rounded-2xl border p-4 space-y-3 min-w-[220px] backdrop-blur-md transition-all ${col.color} ${
                  isDragTarget ? 'ring-2 ring-blue-500 border-blue-500/70' : ''
                }`}
              >
                {/* Column Header */}
                <div className="flex items-center justify-between pb-2 border-b border-slate-800/80">
                  <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wide">
                    {col.title}
                  </h4>
                  <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                    {colApps.length}
                  </span>
                </div>

                {/* Cards List */}
                <div className="space-y-3 min-h-[300px]">
                  {colApps.map((app) => (
                    <div
                      key={app.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggedAppId(app.id);
                        e.dataTransfer.setData('text/plain', app.id);
                      }}
                      onDragEnd={() => {
                        setDraggedAppId(null);
                        setDragOverColId(null);
                      }}
                      onClick={() => openAppModal(app)}
                      className="glass-card p-3.5 rounded-xl border border-slate-800/80 hover:border-blue-500/50 transition-all cursor-grab active:cursor-grabbing space-y-2 group shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-1">
                        <h5 className="font-bold text-white text-xs leading-tight group-hover:text-blue-400 transition-colors">
                          {app.title}
                        </h5>
                        {app.matchScore && (
                          <span className="text-[10px] font-bold text-emerald-400 shrink-0">
                            {app.matchScore}%
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] text-slate-400">
                        {app.company} &bull; <span className="text-slate-500">{app.location || 'Remote'}</span>
                      </div>

                      {/* Screenshot proof tag */}
                      {(app.screenshotUrl || app.proof_screenshot) && (
                        <div className="flex items-center gap-1 text-[10px] text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/20">
                          <ImageIcon className="w-3 h-3" />
                          <span>{app.status === 'Awaiting Approval' ? 'Review Screenshot Ready' : 'Proof Captured'}</span>
                        </div>
                      )}

                      {/* 1-Click Approval Action if awaiting user confirmation */}
                      {(app.status === 'Awaiting Approval' || app.status === 'Pending Approval') && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleApprove(app);
                          }}
                          className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md shadow-emerald-600/30 transition-all cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve & Submit</span>
                        </button>
                      )}

                      {/* Move Quick Actions */}
                      <div className="pt-2 border-t border-slate-800/60 flex items-center justify-between">
                        <span className="text-[10px] text-slate-500">
                          {app.applied_at?.toDate ? app.applied_at.toDate().toLocaleDateString() : 'Active'}
                        </span>
                        
                        <select
                          value={app.status || 'Wishlist'}
                          onChange={(e) => {
                            e.stopPropagation();
                            handleStatusChange(app.id, e.target.value);
                          }}
                          className="text-[10px] font-semibold bg-slate-900 border border-slate-800 rounded px-1.5 py-0.5 text-slate-300 focus:outline-none"
                        >
                          {COLUMNS.map(c => (
                            <option key={c.id} value={c.id}>{c.title}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}

                  {colApps.length === 0 && (
                    <div className="h-28 border border-dashed border-slate-800/60 rounded-xl flex items-center justify-center text-[11px] text-slate-600 italic">
                      Empty
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TABLE VIEW */}
      {viewMode === 'table' && (
        <div className="glass-panel rounded-2xl border border-slate-800 overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/90 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
                <tr>
                  <th className="px-5 py-3">Role & Title</th>
                  <th className="px-5 py-3">Company</th>
                  <th className="px-5 py-3">Location</th>
                  <th className="px-5 py-3">Match</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-300">
                {applications.map((app) => (
                  <tr key={app.id} className="hover:bg-slate-900/40 transition-colors">
                    <td className="px-5 py-3.5 font-bold text-white">{app.title}</td>
                    <td className="px-5 py-3.5">{app.company}</td>
                    <td className="px-5 py-3.5 text-slate-400">{app.location || 'Remote'}</td>
                    <td className="px-5 py-3.5 font-semibold text-emerald-400">{app.matchScore || 85}%</td>
                    <td className="px-5 py-3.5">
                      <select
                        value={app.status || 'Wishlist'}
                        onChange={(e) => handleStatusChange(app.id, e.target.value)}
                        className="bg-slate-900 border border-slate-700/80 rounded-lg px-2 py-1 text-xs text-slate-200"
                      >
                        {COLUMNS.map(c => (
                          <option key={c.id} value={c.id}>{c.title}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 font-mono">
                      {app.applied_at?.toDate ? app.applied_at.toDate().toLocaleDateString() : 'Today'}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        onClick={() => openAppModal(app)}
                        className="text-xs text-blue-400 hover:text-blue-300 font-semibold"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Application Detail & Audit Proof Modal */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl relative">
            <button
              onClick={() => setSelectedApp(null)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>

            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-400">Application Audit</span>
              <h3 className="text-xl font-bold text-white mt-1">{selectedApp.title}</h3>
              <p className="text-xs text-slate-400">{selectedApp.company} &bull; {selectedApp.location}</p>
            </div>

            <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Current Status:</span>
                <span className="font-bold text-white">{selectedApp.status}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">AI Match Rating:</span>
                <span className="font-bold text-emerald-400">{selectedApp.matchScore || 85}%</span>
              </div>
              <div className="pt-2 border-t border-slate-800/60 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-slate-400 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-purple-400" /> Follow-up / Interview Date
                  </label>
                  <input
                    type="date"
                    value={editFollowUpDate}
                    onChange={(e) => setEditFollowUpDate(e.target.value)}
                    className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 text-xs"
                  />
                </div>
                <div>
                  <span className="text-slate-400 block mb-1">Notes &amp; Job Description Snippet:</span>
                  <textarea
                    rows={3}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Add interview prep notes, recruiter contacts, or JD requirements..."
                    className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveAppMeta}
                    disabled={isSavingMeta}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer"
                  >
                    <Save className="w-3 h-3 text-blue-400" />
                    <span>{isSavingMeta ? 'Saving...' : 'Save Notes & Date'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Cross-Module Quick Prep Actions */}
            <div className="grid grid-cols-2 gap-2.5">
              {onOpenMockInterview && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenMockInterview({
                      targetRole: selectedApp.title,
                      company: selectedApp.company,
                      jobDescription: editNotes || selectedApp.notes || '',
                    });
                    setSelectedApp(null);
                  }}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/30 text-purple-200 text-xs font-semibold cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5 text-purple-400" />
                  <span>Practice Mock Interview</span>
                </button>
              )}
              {onOpenCoverLetter && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenCoverLetter({
                      jobTitle: selectedApp.title,
                      company: selectedApp.company,
                      jobDescription: editNotes || selectedApp.notes || '',
                    });
                    setSelectedApp(null);
                  }}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 text-indigo-200 text-xs font-semibold cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Tailor Cover Letter</span>
                </button>
              )}
            </div>

            {(selectedApp.status === 'Awaiting Approval' || selectedApp.status === 'Pending Approval') && (
              <div className="p-3.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 space-y-2.5">
                <div className="flex items-center gap-2 text-cyan-400 font-bold text-xs">
                  <Sparkles className="w-4 h-4" />
                  <span>Custom Questions Answered — User Approval Required</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  The AI agent auto-filled all custom employer questions (CTC, Notice Period, Relocation, Experience) and prepared your application. Inspect the review screen below and click below to submit.
                </p>
                <button
                  onClick={() => handleApprove(selectedApp)}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shadow-emerald-600/30 transition-all cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Approve & Submit Application</span>
                </button>
              </div>
            )}

            {(selectedApp.screenshotUrl || selectedApp.proof_screenshot) ? (
              <div className="space-y-1">
                <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
                  {selectedApp.status === 'Awaiting Approval' ? 'Application Form Review Screenshot' : 'Playwright Submission Proof'}
                </span>
                <div className="rounded-xl overflow-hidden border border-slate-800 bg-black">
                  <img
                    src={selectedApp.screenshotUrl || (selectedApp.proof_screenshot && selectedApp.proof_screenshot.startsWith('http') ? selectedApp.proof_screenshot : apiUrl(`/screenshots/${selectedApp.proof_screenshot.split(/[\\/]/).pop()}`))}
                    alt="Application preview screenshot"
                    className="w-full object-cover max-h-64"
                  />
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-slate-950/40 border border-slate-800 text-xs text-slate-500 italic text-center">
                Automated screenshot proof stored in worker local storage.
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setSelectedApp(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Custom Application Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl relative">
            <button
              onClick={() => setIsAddModalOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>

            <h3 className="text-lg font-bold text-white">Add Application to Pipeline</h3>

            <form onSubmit={handleCreateApp} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Job Title</label>
                <input
                  type="text"
                  required
                  value={newApp.title}
                  onChange={(e) => setNewApp({ ...newApp, title: e.target.value })}
                  placeholder="e.g. Lead Frontend Architect"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Company</label>
                <input
                  type="text"
                  required
                  value={newApp.company}
                  onChange={(e) => setNewApp({ ...newApp, company: e.target.value })}
                  placeholder="e.g. Stripe"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Location</label>
                  <input
                    type="text"
                    value={newApp.location}
                    onChange={(e) => setNewApp({ ...newApp, location: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Status</label>
                  <select
                    value={newApp.status}
                    onChange={(e) => setNewApp({ ...newApp, status: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 focus:outline-none"
                  >
                    {COLUMNS.map(c => (
                      <option key={c.id} value={c.id}>{c.title}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Notes</label>
                <textarea
                  rows={3}
                  value={newApp.notes}
                  onChange={(e) => setNewApp({ ...newApp, notes: e.target.value })}
                  placeholder="Key requirements, referral info, or interview prep notes..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
                ></textarea>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-semibold hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold shadow-md shadow-blue-600/30"
                >
                  Save Application
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

