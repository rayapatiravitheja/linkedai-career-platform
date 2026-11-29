import React, { useState } from 'react';
import { 
  Sparkles, 
  Image as ImageIcon, 
  Send, 
  RefreshCw, 
  Share2, 
  CheckCircle, 
  Eye, 
  Loader2,
  ThumbsUp,
  MessageSquare,
  Repeat2,
  Flame,
  Wand2,
  Layers,
  Sliders,
  ExternalLink,
  ShieldCheck,
  Calendar,
  Bookmark,
  History
} from 'lucide-react';
import { enqueueTask, generateGeminiImageApi, generatePostCopyApi } from '../firebase/taskQueue';

const TONES = [
  'Visionary Thought Leadership',
  'Deep Technical Breakdown',
  'Contrarian Industry Insight',
  'Personal Career & Growth Story',
];

const VISUAL_STYLES = [
  { id: 'isometric', label: '3D Isometric Tech', suffix: 'isometric 3D tech illustration, neon cyan and deep navy, clean glassmorphism, 8k render' },
  { id: 'glassmorphism', label: 'Dark Glassmorphism', suffix: 'dark mode frosted glass UI elements, holographic gradients, glowing data streams, octane render' },
  { id: 'minimalist', label: 'Minimalist Architectural', suffix: 'modern minimalist architectural systems design diagram, sleek geometric wireframe, studio lighting' },
  { id: 'cyberpunk', label: 'Cybernetic Futuristic', suffix: 'futuristic high-tech cybernetic neural network, glowing electric purple and cyan circuits, cinematic lighting' },
];

export default function ContentStudio({ posts = [], onOpenTerminal }) {
  const [topic, setTopic] = useState('Why modern software engineers must master AI-assisted workflows in 2026');
  const [tone, setTone] = useState(TONES[0]);
  const [visualStyle, setVisualStyle] = useState(VISUAL_STYLES[0].id);
  const [copy, setCopy] = useState(
    `Most developers think AI is here to replace them.\n\nHere's the harsh truth: AI won't replace engineers. But engineers using autonomous AI systems will replace those who don't.\n\nOver the last quarter, we automated:\n1. 80% of repetitive pipeline testing\n2. Real-time architecture diagramming\n3. Intelligent multi-modal documentation\n\nThe result? Our team spends 4x more time on high-leverage systems design and zero time writing boilerplate.\n\nAre you integrating AI agents into your development lifecycle yet?\n\n#SoftwareEngineering #ArtificialIntelligence #TechLeadership #CareerGrowth`
  );
  const [imageUrl, setImageUrl] = useState('https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&h=628&q=80');
  const [geminiPrompt, setGeminiPrompt] = useState('Modern minimalist 3D tech illustration of autonomous AI workflows, isometric perspective, deep navy and electric cyan palette, 8k render');
  const [isGeneratingCopy, setIsGeneratingCopy] = useState(false);
  const [isGeneratingHooks, setIsGeneratingHooks] = useState(false);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [generationEngine, setGenerationEngine] = useState('gemini-ai');
  const [showFoldPreview, setShowFoldPreview] = useState(true);
  const [scheduledFor, setScheduledFor] = useState('');
  const [savedDrafts, setSavedDrafts] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('linkedai_content_drafts') || '[]');
    } catch (_) {
      return [];
    }
  });

  // Generate Image using Gemini Image Generation
  const handleGenerateGeminiImage = async () => {
    setIsGeneratingImage(true);
    const selectedStyleObj = VISUAL_STYLES.find(s => s.id === visualStyle) || VISUAL_STYLES[0];
    const customizedPrompt = geminiPrompt?.trim()
      ? `${geminiPrompt.trim()}, ${selectedStyleObj.suffix}`
      : `Modern digital art representing ${topic}, ${selectedStyleObj.suffix}`;
    
    try {
      const result = await generateGeminiImageApi(topic, copy, customizedPrompt);
      if (result && result.url) {
        setImageUrl(result.url);
        if (result.prompt) setGeminiPrompt(result.prompt);
        if (result.engine) setGenerationEngine(result.engine);
      }
    } catch (err) {
      console.error('Error generating Gemini image:', err);
    } finally {
      setIsGeneratingImage(false);
    }
  };

  const handleGenerateHooks = async () => {
    setIsGeneratingHooks(true);
    try {
      const hookCopy = await generatePostCopyApi(
        `Write 3 scroll-stopping first-line LinkedIn hooks (under 180 chars each) about: ${topic}`,
        tone
      );
      if (hookCopy) {
        setCopy(prev => `${hookCopy.split('\n')[0]}\n\n${prev}`);
      }
    } finally {
      setIsGeneratingHooks(false);
    }
  };

  const handleSaveDraft = () => {
    const draft = {
      id: `draft_${Date.now()}`,
      topic,
      tone,
      copy,
      imageUrl,
      scheduledFor: scheduledFor || null,
      savedAt: new Date().toISOString(),
    };
    const next = [draft, ...savedDrafts].slice(0, 15);
    setSavedDrafts(next);
    localStorage.setItem('linkedai_content_drafts', JSON.stringify(next));
  };

  // Generate AI Copy using Gemini
  const handleGenerateCopy = async () => {
    setIsGeneratingCopy(true);
    try {
      const generatedCopy = await generatePostCopyApi(topic, tone);
      if (generatedCopy) {
        setCopy(generatedCopy);
      }
    } catch (err) {
      console.error('Error synthesizing copy:', err);
    } finally {
      setIsGeneratingCopy(false);
    }
  };

  // Enqueue PUBLISH_POST task to worker
  const handlePublish = async () => {
    setIsPublishing(true);
    try {
      await enqueueTask('PUBLISH_POST', {
        topic,
        copy,
        imageUrl,
      });
      if (onOpenTerminal) onOpenTerminal();
    } catch (err) {
      console.error('Failed to queue publish post:', err);
    } finally {
      setTimeout(() => setIsPublishing(false), 2000);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Post Editor & Gemini Visual Generator Controls (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          {/* Topic & Tone Settings */}
          <div className="glass-panel p-5 rounded-2xl border border-slate-800 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-400" />
                <h3 className="font-bold text-white text-sm">Post Strategy & Gemini AI Writer</h3>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded-full border border-purple-500/20">
                <Wand2 className="w-3 h-3" />
                <span>Gemini Engine Active</span>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Post Subject / Core Theme</label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. 5 system design patterns every senior developer must know"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Tone & Persona</label>
                  <select
                    value={tone}
                    onChange={(e) => setTone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-purple-500"
                  >
                    {TONES.map((t, idx) => (
                      <option key={idx} value={t}>{t}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Gemini Visual Style Preset</label>
                  <select
                    value={visualStyle}
                    onChange={(e) => setVisualStyle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-purple-500"
                  >
                    {VISUAL_STYLES.map((s) => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Action Buttons: Copywriter & Gemini Image Generator */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleGenerateCopy}
                  disabled={isGeneratingCopy}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-all cursor-pointer disabled:opacity-50"
                >
                  {isGeneratingCopy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 text-purple-400" />}
                  <span>Synthesize Gemini Copy</span>
                </button>

                <button
                  type="button"
                  onClick={handleGenerateHooks}
                  disabled={isGeneratingHooks}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-semibold border border-slate-700 transition-all cursor-pointer disabled:opacity-50"
                >
                  {isGeneratingHooks ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Flame className="w-3.5 h-3.5 text-amber-400" />}
                  <span>Prepend Hook</span>
                </button>

                <button
                  type="button"
                  onClick={handleGenerateGeminiImage}
                  disabled={isGeneratingImage}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 hover:from-purple-500 hover:via-indigo-500 hover:to-blue-500 text-white text-xs font-semibold shadow-md shadow-purple-600/25 transition-all cursor-pointer disabled:opacity-50"
                >
                  {isGeneratingImage ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Synthesizing Gemini Visual...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      <span>Generate Gemini 1200&times;628 Banner</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Post Content Textarea */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-400">Post Copy</label>
                <span className={`text-[10px] font-mono ${copy.length > 3000 ? 'text-rose-400 font-bold' : copy.length > 2600 ? 'text-amber-400' : 'text-slate-500'}`}>
                  {copy.length} / 3,000 characters
                </span>
              </div>
              <textarea
                rows={9}
                value={copy}
                onChange={(e) => setCopy(e.target.value)}
                className="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-purple-500 font-sans leading-relaxed"
              ></textarea>
            </div>

            {/* Editable Gemini Visual Prompt */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1 flex items-center gap-1.5">
                <Sparkles className="w-3 h-3 text-amber-400" /> Gemini Visual Prompt (Editable)
              </label>
              <input
                type="text"
                value={geminiPrompt}
                onChange={(e) => setGeminiPrompt(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-300 focus:outline-none focus:border-purple-500"
              />
            </div>
          </div>

          {/* Action Dispatch Bar */}
          <div className="glass-panel p-4 rounded-2xl border border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <button
                type="button"
                onClick={handleSaveDraft}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 cursor-pointer"
              >
                <Bookmark className="w-3.5 h-3.5 text-cyan-400" />
                <span>Save Draft</span>
              </button>
              <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5">
                <Calendar className="w-3.5 h-3.5 text-purple-400" />
                <input
                  type="datetime-local"
                  value={scheduledFor}
                  onChange={(e) => setScheduledFor(e.target.value)}
                  className="bg-transparent text-[11px] text-slate-300 focus:outline-none"
                  title="Optional draft target time"
                />
              </div>
            </div>

            <button
              onClick={handlePublish}
              disabled={isPublishing || copy.length > 3000}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-bold shadow-lg shadow-blue-600/30 transition-all cursor-pointer disabled:opacity-50"
            >
              {isPublishing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Dispatching to Playwright...</span>
                </>
              ) : (
                <>
                  <Share2 className="w-4 h-4" />
                  <span>Publish to LinkedIn</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right Column: Live LinkedIn Feed Simulation (5 cols) */}
        <div className="lg:col-span-5 space-y-3 sticky top-24">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-purple-400" /> LinkedIn Feed Preview
            </span>
            <span className="text-[10px] text-slate-500 font-mono">1200 &times; 628 Landscape Banner</span>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
            {/* Feed Post Header */}
            <div className="p-4 flex items-center gap-3 border-b border-slate-800/60">
              <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-purple-600 to-blue-500 flex items-center justify-center text-white font-bold text-sm shadow">
                ME
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h4 className="font-bold text-white text-xs">Your Profile</h4>
                  <span className="text-[10px] text-slate-500">&bull; 1st</span>
                </div>
                <p className="text-[10px] text-slate-400 truncate max-w-[240px]">Senior Software Engineer &bull; AI Automation</p>
                <p className="text-[9px] text-slate-500 flex items-center gap-1">Just now &bull; 🌐</p>
              </div>
            </div>

            {/* Post Copy with LinkedIn 210-Char Fold Preview */}
            <div className="p-4 text-xs text-slate-200 whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto">
              {showFoldPreview && copy.length > 210 ? (
                <>
                  <span>{copy.slice(0, 210)}</span>
                  <button
                    type="button"
                    onClick={() => setShowFoldPreview(false)}
                    className="text-slate-400 hover:text-blue-400 font-semibold ml-1 cursor-pointer"
                  >
                    ...see more
                  </button>
                </>
              ) : (
                <>
                  <span>{copy}</span>
                  {copy.length > 210 && (
                    <button
                      type="button"
                      onClick={() => setShowFoldPreview(true)}
                      className="block mt-2 text-[10px] text-slate-500 hover:text-slate-300 cursor-pointer"
                    >
                      Collapse to mobile fold preview (~210 chars)
                    </button>
                  )}
                </>
              )}
            </div>

            {/* Generated Gemini AI Visual Banner */}
            {imageUrl && (
              <div className="relative border-t border-b border-slate-800/80 bg-black aspect-[1200/628] overflow-hidden group">
                <img
                  src={imageUrl}
                  alt="Gemini AI visual banner"
                  className="w-full h-full object-cover transition-transform group-hover:scale-105 duration-500"
                />
                <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/75 backdrop-blur-md text-[9px] font-mono text-purple-300 border border-purple-500/30 flex items-center gap-1">
                  <Sparkles className="w-2.5 h-2.5 text-purple-400" />
                  <span>Gemini AI Visual</span>
                </div>
              </div>
            )}

            {/* Post Reactions Bar */}
            <div className="p-3 border-t border-slate-800/80 flex items-center justify-around text-slate-400 text-xs">
              <button className="flex items-center gap-1.5 hover:text-purple-400">
                <ThumbsUp className="w-3.5 h-3.5" /> <span>Like</span>
              </button>
              <button className="flex items-center gap-1.5 hover:text-purple-400">
                <MessageSquare className="w-3.5 h-3.5" /> <span>Comment</span>
              </button>
              <button className="flex items-center gap-1.5 hover:text-purple-400">
                <Repeat2 className="w-3.5 h-3.5" /> <span>Repost</span>
              </button>
              <button className="flex items-center gap-1.5 hover:text-purple-400">
                <Send className="w-3.5 h-3.5" /> <span>Send</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Published History & Saved Drafts Shelf */}
      {(posts.length > 0 || savedDrafts.length > 0) && (
        <div className="glass-panel p-5 rounded-2xl border border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <History className="w-4 h-4 text-purple-400" />
              <span>Post Drafts &amp; Published History ({savedDrafts.length + posts.length})</span>
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {savedDrafts.slice(0, 3).map(d => (
              <div key={d.id} className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    {d.scheduledFor ? `Target: ${new Date(d.scheduledFor).toLocaleDateString()}` : 'Saved Draft'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTopic(d.topic || '');
                      setCopy(d.copy || '');
                      if (d.imageUrl) setImageUrl(d.imageUrl);
                    }}
                    className="text-[11px] text-purple-400 hover:text-purple-300 font-semibold cursor-pointer"
                  >
                    Load
                  </button>
                </div>
                <p className="text-slate-300 line-clamp-2">{d.copy}</p>
              </div>
            ))}
            {posts.slice(0, 3).map((p, i) => (
              <div key={p.id || i} className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    Published
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTopic(p.topic || topic);
                      setCopy(p.text || p.copy || '');
                    }}
                    className="text-[11px] text-blue-400 hover:text-blue-300 font-semibold cursor-pointer"
                  >
                    Remix
                  </button>
                </div>
                <p className="text-slate-300 line-clamp-2">{p.text || p.copy || p.topic}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
