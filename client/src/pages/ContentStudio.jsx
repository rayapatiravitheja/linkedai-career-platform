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
  Flame
} from 'lucide-react';
import { enqueueTask, saveJobToFirestore } from '../firebase/taskQueue';

const TONES = [
  'Visionary Thought Leadership',
  'Deep Technical Breakdown',
  'Contrarian Industry Insight',
  'Personal Career & Growth Story',
];

export default function ContentStudio({ posts = [], onOpenTerminal }) {
  const [topic, setTopic] = useState('Why modern software engineers must master AI-assisted workflows in 2026');
  const [tone, setTone] = useState(TONES[0]);
  const [copy, setCopy] = useState(
    `Most developers think AI is here to replace them.\n\nHere's the harsh truth: AI won't replace engineers. But engineers using autonomous AI systems will replace those who don't.\n\nOver the last quarter, we automated:\n1. 80% of repetitive pipeline testing\n2. Real-time architecture diagramming\n3. Intelligent multi-modal documentation\n\nThe result? Our team spends 4x more time on high-leverage systems design and zero time writing boilerplate.\n\nAre you integrating AI agents into your development lifecycle yet?\n\n#SoftwareEngineering #ArtificialIntelligence #TechLeadership #CareerGrowth`
  );
  const [imageUrl, setImageUrl] = useState('https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&h=628&q=80');
  const [isGeneratingCopy, setIsGeneratingCopy] = useState(false);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);

  // Generate Image using Flux AI via Pollinations
  const handleGenerateFluxImage = () => {
    setIsGeneratingImage(true);
    const cleanPrompt = encodeURIComponent(`modern high-tech digital art representing ${topic}, 3d isometric neon glassmorphism banner, cinematic lighting, 8k resolution`);
    const fluxUrl = `https://image.pollinations.ai/prompt/${cleanPrompt}?width=1200&height=628&model=flux&nologo=true&seed=${Math.floor(Math.random() * 1000000)}`;
    
    const img = new Image();
    img.src = fluxUrl;
    img.onload = () => {
      setImageUrl(fluxUrl);
      setIsGeneratingImage(false);
    };
    img.onerror = () => {
      // Fallback
      setImageUrl(fluxUrl);
      setIsGeneratingImage(false);
    };
  };

  // Generate AI Copy
  const handleGenerateCopy = () => {
    setIsGeneratingCopy(true);
    setTimeout(() => {
      setCopy(
        `Breaking down the shift in high-performance engineering:\n\nTopic: ${topic}\nTone: ${tone}\n\n1. Stop building single-point monoliths\n2. Adopt real-time decoupled event queues\n3. Leverage autonomous agent loops for repetitive toil\n\nThe developers winning right now aren't typing faster—they are orchestrating smarter systems.\n\nDrop your thoughts below 👇\n\n#DevOps #TechTrends #CloudComputing #SystemsDesign`
      );
      setIsGeneratingCopy(false);
    }, 900);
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
        {/* Left Column: Post Editor & Visual Generator Controls (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          {/* Topic & Tone Settings */}
          <div className="glass-panel p-5 rounded-2xl border border-slate-800 space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-800">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <h3 className="font-bold text-white text-sm">Post Strategy & AI Writer</h3>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Post Subject / Core Theme</label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. 5 system design patterns every senior developer must know"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Tone & Persona</label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                >
                  {TONES.map((t, idx) => (
                    <option key={idx} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleGenerateCopy}
                  disabled={isGeneratingCopy}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-all cursor-pointer"
                >
                  {isGeneratingCopy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 text-blue-400" />}
                  <span>Synthesize AI Copy</span>
                </button>

                <button
                  type="button"
                  onClick={handleGenerateFluxImage}
                  disabled={isGeneratingImage}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white text-xs font-semibold shadow-md shadow-amber-600/20 transition-all cursor-pointer"
                >
                  {isGeneratingImage ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />}
                  <span>Generate Flux 1200x628 Banner</span>
                </button>
              </div>
            </div>

            {/* Post Content Textarea */}
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Post Copy</label>
              <textarea
                rows={9}
                value={copy}
                onChange={(e) => setCopy(e.target.value)}
                className="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-blue-500 font-sans leading-relaxed"
              ></textarea>
            </div>
          </div>

          {/* Action Dispatch Bar */}
          <div className="glass-panel p-4 rounded-2xl border border-slate-800 flex items-center justify-between">
            <div className="text-xs text-slate-400 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              <span>Ready for Cloud Worker Execution</span>
            </div>

            <button
              onClick={handlePublish}
              disabled={isPublishing}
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
              <Eye className="w-3.5 h-3.5 text-blue-400" /> LinkedIn Feed Preview
            </span>
            <span className="text-[10px] text-slate-500 font-mono">1200 &times; 628 Landscape Banner</span>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
            {/* Feed Post Header */}
            <div className="p-4 flex items-center gap-3 border-b border-slate-800/60">
              <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-blue-600 to-cyan-400 flex items-center justify-center text-white font-bold text-sm shadow">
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

            {/* Post Copy */}
            <div className="p-4 text-xs text-slate-200 whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto">
              {copy}
            </div>

            {/* Generated Flux AI Visual Banner */}
            {imageUrl && (
              <div className="relative border-t border-b border-slate-800/80 bg-black aspect-[1200/628] overflow-hidden group">
                <img
                  src={imageUrl}
                  alt="Post visual banner"
                  className="w-full h-full object-cover transition-transform group-hover:scale-105 duration-500"
                />
                <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/70 backdrop-blur-md text-[9px] font-mono text-slate-300 border border-white/10">
                  Flux AI Visual
                </div>
              </div>
            )}

            {/* Post Reactions Bar */}
            <div className="p-3 border-t border-slate-800/80 flex items-center justify-around text-slate-400 text-xs">
              <button className="flex items-center gap-1.5 hover:text-blue-400">
                <ThumbsUp className="w-3.5 h-3.5" /> <span>Like</span>
              </button>
              <button className="flex items-center gap-1.5 hover:text-blue-400">
                <MessageSquare className="w-3.5 h-3.5" /> <span>Comment</span>
              </button>
              <button className="flex items-center gap-1.5 hover:text-blue-400">
                <Repeat2 className="w-3.5 h-3.5" /> <span>Repost</span>
              </button>
              <button className="flex items-center gap-1.5 hover:text-blue-400">
                <Send className="w-3.5 h-3.5" /> <span>Send</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

