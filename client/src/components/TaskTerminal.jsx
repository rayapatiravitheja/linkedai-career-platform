import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  X, 
  Terminal, 
  Maximize2, 
  Minimize2, 
  CheckCircle, 
  AlertCircle, 
  Clock, 
  Loader2,
  RotateCcw,
  Ban,
  Image as ImageIcon
} from 'lucide-react';
import { cancelTaskApi, retryTaskApi } from '../firebase/taskQueue';
import { apiUrl } from '../utils/api';

export default function TaskTerminal({ isOpen, onClose, tasks = [] }) {
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [autoScroll, setAutoScroll] = useState(true);
  const [isBusyAction, setIsBusyAction] = useState(false);
  const logContainerRef = useRef(null);

  const filteredTasks = useMemo(() => {
    if (typeFilter === 'ALL') return tasks;
    return tasks.filter(t => t.type === typeFilter);
  }, [tasks, typeFilter]);

  const currentTask = useMemo(() => {
    return filteredTasks.find(t => t.id === selectedTaskId) || filteredTasks[0] || null;
  }, [filteredTasks, selectedTaskId]);

  useEffect(() => {
    if (!autoScroll || !logContainerRef.current) return;
    logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
  }, [currentTask?.logs?.length, currentTask?.id, autoScroll]);

  if (!isOpen) return null;

  const taskTypes = Array.from(new Set(tasks.map(t => t.type).filter(Boolean)));
  const screenshotPath = currentTask?.result?.screenshotUrl || currentTask?.result?.screenshot || '';
  const resolvedScreenshot = screenshotPath
    ? (screenshotPath.startsWith('http') ? screenshotPath : apiUrl(`/screenshots/${screenshotPath.split(/[\\/]/).pop()}`))
    : '';

  const handleCancelTask = async () => {
    if (!currentTask) return;
    setIsBusyAction(true);
    try {
      await cancelTaskApi(currentTask.id);
    } finally {
      setIsBusyAction(false);
    }
  };

  const handleRetryTask = async () => {
    if (!currentTask) return;
    setIsBusyAction(true);
    try {
      const newId = await retryTaskApi(currentTask);
      if (newId) setSelectedTaskId(newId);
    } finally {
      setIsBusyAction(false);
    }
  };

  return (
    <div className={`fixed bottom-0 right-0 z-50 bg-slate-950/95 border-t border-l border-slate-800 shadow-2xl backdrop-blur-2xl transition-all duration-300 flex flex-col ${
      isExpanded ? 'w-full h-4/5' : 'w-[780px] max-w-full h-96'
    }`}>
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900/90 border-b border-slate-800 select-none">
        <div className="flex items-center gap-2 min-w-0">
          <Terminal className="w-4 h-4 text-cyan-400 shrink-0" />
          <span className="text-xs font-bold text-slate-200 tracking-wide uppercase truncate">Worker Agent Execution Logs</span>
          {currentTask && (
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase shrink-0 ${
              currentTask.status === 'RUNNING' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30 animate-pulse' :
              currentTask.status === 'COMPLETED' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
              currentTask.status === 'FAILED' ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' :
              currentTask.status === 'CANCELLED' ? 'bg-slate-700/40 text-slate-300 border border-slate-600' :
              'bg-amber-500/20 text-amber-400 border border-amber-500/30'
            }`}>
              {currentTask.status}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Filter tasks by type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[11px] text-slate-200 focus:outline-none"
          >
            <option value="ALL">All Types ({tasks.length})</option>
            {taskTypes.map(type => (
              <option key={type} value={type}>{type}</option>
            ))}
          </select>

          <label className="hidden sm:flex items-center gap-1 text-[11px] text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={autoScroll}
              onChange={(e) => setAutoScroll(e.target.checked)}
              className="rounded border-slate-700 text-cyan-500"
            />
            <span>Auto-scroll</span>
          </label>

          {currentTask && (currentTask.status === 'PENDING' || currentTask.status === 'RUNNING') && (
            <button
              type="button"
              onClick={handleCancelTask}
              disabled={isBusyAction}
              className="flex items-center gap-1 px-2 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-[11px] text-rose-300 font-semibold cursor-pointer"
              title="Cancel Task"
            >
              <Ban className="w-3 h-3" />
              <span>Cancel</span>
            </button>
          )}

          {currentTask && (currentTask.status === 'FAILED' || currentTask.status === 'CANCELLED' || currentTask.status === 'COMPLETED') && (
            <button
              type="button"
              onClick={handleRetryTask}
              disabled={isBusyAction}
              className="flex items-center gap-1 px-2 py-1 rounded bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-[11px] text-cyan-300 font-semibold cursor-pointer"
              title="Re-queue this task"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Retry</span>
            </button>
          )}

          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 cursor-pointer"
            title={isExpanded ? 'Restore size' : 'Maximize'}
          >
            {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 cursor-pointer"
            title="Close Terminal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Task List Sidebar */}
        <div className="w-56 border-r border-slate-800/80 bg-slate-950/60 p-2 overflow-y-auto space-y-1 shrink-0">
          <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider px-2 py-1">Recent Tasks</div>
          {filteredTasks.length === 0 ? (
            <div className="text-xs text-slate-500 p-2 italic">No matching tasks</div>
          ) : (
            filteredTasks.map(t => {
              const isSelected = (currentTask && currentTask.id === t.id);
              return (
                <button
                  key={t.id}
                  onClick={() => setSelectedTaskId(t.id)}
                  className={`w-full text-left p-2 rounded-lg text-xs transition-colors flex items-center justify-between group cursor-pointer ${
                    isSelected ? 'bg-slate-800 text-white font-medium' : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                  }`}
                >
                  <div className="truncate pr-1">
                    <div className="font-mono text-[11px] truncate">{t.type}</div>
                    <div className="text-[10px] text-slate-400">
                      {t.created_at?.toDate ? t.created_at.toDate().toLocaleTimeString() : 'Just now'}
                    </div>
                  </div>
                  {t.status === 'RUNNING' && <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400 shrink-0" />}
                  {t.status === 'COMPLETED' && <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                  {t.status === 'FAILED' && <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                  {t.status === 'CANCELLED' && <Ban className="w-3.5 h-3.5 text-slate-500 shrink-0" />}
                  {t.status === 'PENDING' && <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                </button>
              );
            })
          )}
        </div>

        {/* Terminal Output Area */}
        <div ref={logContainerRef} className="flex-1 bg-black/60 p-4 font-mono text-xs overflow-y-auto space-y-1.5 selection:bg-cyan-500/30 text-slate-300">
          {currentTask ? (
            <>
              <div className="pb-2 mb-2 border-b border-slate-800/60 text-[11px] text-slate-400 flex items-center justify-between">
                <span>TASK ID: <strong className="text-cyan-400">{currentTask.id}</strong></span>
                <span>TYPE: <strong className="text-white">{currentTask.type}</strong></span>
              </div>

              {currentTask.logs && currentTask.logs.length > 0 ? (
                currentTask.logs.map((log, idx) => (
                  <div key={idx} className="flex items-start gap-2 leading-relaxed">
                    <span className="text-slate-500 text-[10px] select-none shrink-0">
                      {log.timestamp ? new Date(log.timestamp).toLocaleTimeString() : '..:..:..'}
                    </span>
                    <span className="text-cyan-500 select-none">❯</span>
                    <span className={`break-words ${
                      log.message.includes('❌') || log.message.includes('Error') ? 'text-rose-400' :
                      log.message.includes('✅') || log.message.includes('Success') ? 'text-emerald-400' :
                      log.message.includes('🤖') || log.message.includes('🚀') ? 'text-cyan-300' :
                      log.message.includes('⚠️') || log.message.includes('🛑') ? 'text-amber-300' : 'text-slate-300'
                    }`}>
                      {log.message}
                    </span>
                  </div>
                ))
              ) : (
                <div className="text-slate-500 italic py-4">Waiting for worker telemetry logs...</div>
              )}

              {resolvedScreenshot && (
                <div className="mt-3 p-3 bg-slate-900/80 rounded-lg border border-slate-800 space-y-2">
                  <div className="text-[10px] text-cyan-400 font-bold uppercase flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Diagnostic / Proof Screenshot</span>
                  </div>
                  <img
                    src={resolvedScreenshot}
                    alt="Task execution diagnostic screenshot"
                    className="rounded-lg border border-slate-800 max-h-56 object-contain bg-black"
                  />
                </div>
              )}

              {currentTask.result && (
                <div className="mt-4 p-3 bg-slate-900/80 rounded-lg border border-slate-800">
                  <div className="text-[10px] text-emerald-400 font-bold uppercase mb-1">Execution Result</div>
                  <pre className="text-[11px] text-slate-300 whitespace-pre-wrap overflow-x-auto">
                    {JSON.stringify(currentTask.result, null, 2)}
                  </pre>
                </div>
              )}
            </>
          ) : (
            <div className="h-full flex items-center justify-center text-slate-500 italic">
              Select or run a task to stream live logs
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
