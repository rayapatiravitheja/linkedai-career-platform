import React, { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import TaskTerminal from './components/TaskTerminal';

// Pages
import Dashboard from './pages/Dashboard';
import JobSearch from './pages/JobSearch';
import Applications from './pages/Applications';
import Networking from './pages/Networking';
import ContentStudio from './pages/ContentStudio';
import Settings from './pages/Settings';
import MockInterview from './pages/MockInterview';
import ResumeStudio from './pages/ResumeStudio';
import { apiFetch } from './utils/api';

// Firestore Subscriptions & Task Queue
import { 
  subscribeToTasks, 
  subscribeToJobs, 
  subscribeToApplications, 
  subscribeToLeads, 
  subscribeToPosts, 
  subscribeToSettings,
  enqueueTask 
} from './firebase/taskQueue';

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isTerminalOpen, setIsTerminalOpen] = useState(false);

  // Real-time Cloud Firestore Data States
  const [tasks, setTasks] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [applications, setApplications] = useState([]);
  const [leads, setLeads] = useState([]);
  const [posts, setPosts] = useState([]);
  const [settings, setSettings] = useState({});

  // Cross-module quick-handoff prefill states
  const [interviewPrefill, setInterviewPrefill] = useState(null);
  const [coverLetterPrefill, setCoverLetterPrefill] = useState(null);

  useEffect(() => {
    // 1. Subscribe to Tasks (real-time worker telemetry)
    const unsubTasks = subscribeToTasks(setTasks);

    // 2. Subscribe to Jobs
    const unsubJobs = subscribeToJobs(setJobs);

    // 3. Subscribe to Applications
    const unsubApps = subscribeToApplications(setApplications);

    // 4. Subscribe to Leads
    const unsubLeads = subscribeToLeads(setLeads);

    // 5. Subscribe to Posts
    const unsubPosts = subscribeToPosts(setPosts);

    // 6. Subscribe to Settings
    const unsubSettings = subscribeToSettings(setSettings);

    return () => {
      unsubTasks();
      unsubJobs();
      unsubApps();
      unsubLeads();
      unsubPosts();
      unsubSettings();
    };
  }, []);

  const handleTriggerAuth = async () => {
    try {
      setIsTerminalOpen(true);
      apiFetch('/api/auth/interactive-login', { method: 'POST' }).catch(() => {});
      await enqueueTask('MANUAL_LOGIN', {});
    } catch (e) {
      console.warn('Trigger auth notice:', e.message);
    }
  };

  const handleTriggerScout = async () => {
    try {
      await enqueueTask('SCOUT_JOBS', {
        keywords: 'Full Stack Engineer',
        location: 'Bengaluru',
        easyApplyOnly: true,
      });
      setIsTerminalOpen(true);
    } catch (e) {
      console.error('Trigger scout error:', e);
    }
  };

  const handleTabChange = (newTab) => {
    if (newTab === 'mock-interview') {
      try {
        if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
        }
      } catch (_) {}
    } else if (document.fullscreenElement) {
      try {
        document.exitFullscreen().catch(() => {});
      } catch (_) {}
    }
    setActiveTab(newTab);
  };

  const handleOpenMockInterviewWithPrefill = (prefill = null) => {
    if (prefill) setInterviewPrefill(prefill);
    handleTabChange('mock-interview');
  };

  const handleOpenCoverLetterWithPrefill = (prefill = null) => {
    if (prefill) setCoverLetterPrefill(prefill);
    handleTabChange('resume-studio');
  };

  return (
    <div className="flex h-screen bg-slate-950 text-slate-100 overflow-hidden font-sans">
      {/* Strict Full-Screen Mock Interview Mode */}
      {activeTab === 'mock-interview' ? (
        <div className="fixed inset-0 z-50 bg-slate-950 text-slate-100 overflow-y-auto">
          <MockInterview
            onExit={() => handleTabChange('dashboard')}
            prefill={interviewPrefill}
            scoutedJobs={jobs}
            applications={applications}
          />
        </div>
      ) : (
        <>
          {/* Sidebar Navigation */}
          <Sidebar
            activeTab={activeTab}
            setActiveTab={handleTabChange}
            stats={{
              jobsCount: jobs.length,
              appsCount: applications.length,
              leadsCount: leads.length,
            }}
          />

          {/* Main App Container */}
          <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
            {/* Top Header Bar */}
            <Topbar
              activeTab={activeTab}
              tasks={tasks}
              onOpenTerminal={() => setIsTerminalOpen(true)}
              onTriggerAuth={handleTriggerAuth}
            />

            {/* Scrollable Main Content Area */}
            <main className="flex-1 overflow-y-auto p-8 relative">
              {activeTab === 'dashboard' && (
                <Dashboard
                  jobs={jobs}
                  applications={applications}
                  leads={leads}
                  posts={posts}
                  tasks={tasks}
                  onNavigate={handleTabChange}
                  onOpenTerminal={() => setIsTerminalOpen(true)}
                  onTriggerScout={handleTriggerScout}
                  onTriggerAuth={handleTriggerAuth}
                />
              )}

              {activeTab === 'jobs' && (
                <JobSearch
                  jobs={jobs}
                  applications={applications}
                  onOpenTerminal={() => setIsTerminalOpen(true)}
                />
              )}

              {activeTab === 'applications' && (
                <Applications
                  applications={applications}
                  onOpenMockInterview={handleOpenMockInterviewWithPrefill}
                  onOpenCoverLetter={handleOpenCoverLetterWithPrefill}
                />
              )}

              {activeTab === 'resume-studio' && (
                <ResumeStudio
                  prefill={coverLetterPrefill}
                  applications={applications}
                />
              )}

              {activeTab === 'networking' && (
                <Networking
                  leads={leads}
                  onOpenTerminal={() => setIsTerminalOpen(true)}
                />
              )}

              {activeTab === 'content' && (
                <ContentStudio
                  posts={posts}
                  onOpenTerminal={() => setIsTerminalOpen(true)}
                />
              )}

              {activeTab === 'settings' && (
                <Settings
                  settings={settings}
                  onOpenTerminal={() => setIsTerminalOpen(true)}
                />
              )}
            </main>
          </div>
        </>
      )}

      {/* Real-time Task Telemetry Terminal Drawer */}
      <TaskTerminal
        isOpen={isTerminalOpen}
        onClose={() => setIsTerminalOpen(false)}
        tasks={tasks}
      />
    </div>
  );
}

