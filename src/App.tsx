import React, { useState, useEffect, useRef } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, query, where, orderBy, onSnapshot, addDoc, deleteDoc, doc, getDocFromServer, updateDoc } from 'firebase/firestore';
import { auth, db, signIn, logOut } from './firebase';
import { Decision, AnalysisType } from './types';
import { analyzeDecision, generateDecisionImage, generateDecisionVideo, connectLive } from './services/gemini';
import { 
  Brain, 
  Plus, 
  History as HistoryIcon, 
  LogOut, 
  ChevronRight, 
  Trash2, 
  Loader2, 
  Mic, 
  Image as ImageIcon, 
  Video,
  CheckCircle2,
  AlertCircle,
  X
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: any;
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [selectedDecision, setSelectedDecision] = useState<Decision | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [isGeneratingVideo, setIsGeneratingVideo] = useState(false);
  const [showLive, setShowLive] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState<string>('');
  const [isLiveActive, setIsLiveActive] = useState(false);

  // Form state
  const [title, setTitle] = useState('');
  const [context, setContext] = useState('');
  const [analysisType, setAnalysisType] = useState<AnalysisType>('pros-cons');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) {
      setDecisions([]);
      return;
    }

    const path = 'decisions';
    const q = query(
      collection(db, path),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Decision));
      setDecisions(docs);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    });

    return unsubscribe;
  }, [user]);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title) return;

    setIsAnalyzing(true);
    const path = 'decisions';
    try {
      const result = await analyzeDecision(title, context, analysisType);
      const newDecision: Decision = {
        userId: user.uid,
        title,
        context,
        analysisType,
        result,
        createdAt: new Date().toISOString()
      };
      const docRef = await addDoc(collection(db, path), newDecision);
      setSelectedDecision({ ...newDecision, id: docRef.id });
      setTitle('');
      setContext('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDelete = async (id: string) => {
    const path = `decisions/${id}`;
    try {
      await deleteDoc(doc(db, 'decisions', id));
      if (selectedDecision?.id === id) setSelectedDecision(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleGenerateImage = async () => {
    if (!selectedDecision?.id) return;
    setIsGeneratingImage(true);
    try {
      const imageUrl = await generateDecisionImage(selectedDecision.title);
      if (imageUrl) {
        const path = `decisions/${selectedDecision.id}`;
        await updateDoc(doc(db, 'decisions', selectedDecision.id), { imageUrl });
        setSelectedDecision(prev => prev ? { ...prev, imageUrl } : null);
      }
    } catch (error) {
      console.error('Image generation error:', error);
    } finally {
      setIsGeneratingImage(false);
    }
  };

  const handleGenerateVideo = async () => {
    if (!selectedDecision?.id || !selectedDecision.imageUrl) return;
    setIsGeneratingVideo(true);
    try {
      const videoUrl = await generateDecisionVideo(selectedDecision.title, selectedDecision.imageUrl);
      if (videoUrl) {
        const path = `decisions/${selectedDecision.id}`;
        await updateDoc(doc(db, 'decisions', selectedDecision.id), { videoUrl });
        setSelectedDecision(prev => prev ? { ...prev, videoUrl } : null);
      }
    } catch (error) {
      console.error('Video generation error:', error);
    } finally {
      setIsGeneratingVideo(false);
    }
  };

  const startLiveSession = async () => {
    setIsLiveActive(true);
    setLiveTranscript('Connecting to Live API...');
    // In a real implementation, we'd handle audio capture here.
    // For now, we'll simulate the connection UI.
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#E4E3E0] flex items-center justify-center font-mono">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 animate-spin text-[#141414]" />
          <p className="text-xs uppercase tracking-widest opacity-50">Initializing System...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#E4E3E0] flex items-center justify-center p-6">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full bg-white border border-[#141414] p-8 shadow-[8px_8px_0px_0px_rgba(20,20,20,1)]"
        >
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 bg-[#141414] flex items-center justify-center">
              <Brain className="text-white w-6 h-6" />
            </div>
            <h1 className="text-2xl font-bold tracking-tighter uppercase italic font-serif">The Tiebreaker</h1>
          </div>
          <p className="text-sm text-[#141414]/70 mb-8 font-mono leading-relaxed">
            Welcome to the decision-making engine. Authenticate to begin your analysis.
          </p>
          <button 
            onClick={signIn}
            className="w-full bg-[#141414] text-white py-4 font-mono text-sm uppercase tracking-widest hover:bg-[#141414]/90 transition-colors flex items-center justify-center gap-2"
          >
            Initialize Session
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#E4E3E0] text-[#141414] font-sans flex flex-col">
      {/* Header */}
      <header className="border-b border-[#141414] bg-white px-6 py-4 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-4">
          <div className="w-8 h-8 bg-[#141414] flex items-center justify-center">
            <Brain className="text-white w-5 h-5" />
          </div>
          <h1 className="text-xl font-bold tracking-tighter uppercase italic font-serif">The Tiebreaker</h1>
        </div>
        <div className="flex items-center gap-6">
          <div className="hidden md:flex flex-col items-end">
            <span className="text-[10px] uppercase font-mono opacity-50">Active Session</span>
            <span className="text-xs font-mono font-bold">{user.email}</span>
          </div>
          <button 
            onClick={logOut}
            className="p-2 hover:bg-[#141414] hover:text-white transition-colors border border-transparent hover:border-[#141414]"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Sidebar - History */}
        <aside className="w-full md:w-80 border-r border-[#141414] bg-white overflow-y-auto flex flex-col">
          <div className="p-4 border-b border-[#141414] flex items-center justify-between bg-[#141414]/5">
            <h2 className="text-[11px] uppercase font-mono font-bold tracking-widest opacity-50 flex items-center gap-2">
              <HistoryIcon className="w-3 h-3" />
              Decision Archive
            </h2>
            <span className="text-[10px] font-mono bg-[#141414] text-white px-1.5 py-0.5">{decisions.length}</span>
          </div>
          <div className="flex-1">
            {decisions.map((d) => (
              <button
                key={d.id}
                onClick={() => setSelectedDecision(d)}
                className={cn(
                  "w-full p-4 text-left border-b border-[#141414]/10 hover:bg-[#141414] hover:text-white transition-all group relative",
                  selectedDecision?.id === d.id && "bg-[#141414] text-white"
                )}
              >
                <div className="flex justify-between items-start mb-1">
                  <span className="text-[10px] font-mono opacity-50 group-hover:opacity-70">
                    {new Date(d.createdAt).toLocaleDateString()}
                  </span>
                  <div className="flex gap-2">
                    <span className="text-[9px] uppercase font-mono border border-current px-1 opacity-50">
                      {d.analysisType}
                    </span>
                  </div>
                </div>
                <h3 className="text-sm font-bold truncate pr-6">{d.title}</h3>
                <ChevronRight className={cn(
                  "absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity",
                  selectedDecision?.id === d.id && "opacity-100"
                )} />
              </button>
            ))}
            {decisions.length === 0 && (
              <div className="p-8 text-center opacity-30 font-mono text-xs italic">
                No archived decisions found.
              </div>
            )}
          </div>
          <button 
            onClick={() => setSelectedDecision(null)}
            className="p-4 bg-[#141414] text-white font-mono text-xs uppercase tracking-widest hover:bg-[#141414]/90 flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            New Analysis
          </button>
        </aside>

        {/* Content Area */}
        <section className="flex-1 overflow-y-auto bg-[#E4E3E0] p-6">
          <AnimatePresence mode="wait">
            {!selectedDecision ? (
              <motion.div
                key="new-form"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="max-w-2xl mx-auto"
              >
                <div className="bg-white border border-[#141414] p-8 shadow-[8px_8px_0px_0px_rgba(20,20,20,1)]">
                  <div className="mb-8 border-b border-[#141414] pb-4">
                    <h2 className="text-2xl font-bold italic font-serif">New Decision Analysis</h2>
                    <p className="text-xs font-mono opacity-50 uppercase mt-1">Define your parameters for AI evaluation</p>
                  </div>

                  <form onSubmit={handleAnalyze} className="space-y-6">
                    <div>
                      <label className="block text-[11px] uppercase font-mono font-bold mb-2">The Decision</label>
                      <input 
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g., Should I move to Tokyo for work?"
                        className="w-full bg-[#E4E3E0]/30 border border-[#141414] p-3 font-mono text-sm focus:outline-none focus:ring-1 focus:ring-[#141414]"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] uppercase font-mono font-bold mb-2">Context & Details (Optional)</label>
                      <textarea 
                        value={context}
                        onChange={(e) => setContext(e.target.value)}
                        placeholder="Provide more details to help the AI understand the situation..."
                        className="w-full bg-[#E4E3E0]/30 border border-[#141414] p-3 font-mono text-sm h-32 focus:outline-none focus:ring-1 focus:ring-[#141414] resize-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] uppercase font-mono font-bold mb-2">Analysis Methodology</label>
                      <div className="grid grid-cols-3 gap-4">
                        {(['pros-cons', 'table', 'swot'] as AnalysisType[]).map((type) => (
                          <button
                            key={type}
                            type="button"
                            onClick={() => setAnalysisType(type)}
                            className={cn(
                              "py-3 border border-[#141414] font-mono text-[10px] uppercase tracking-widest transition-all",
                              analysisType === type ? "bg-[#141414] text-white" : "bg-white hover:bg-[#141414]/5"
                            )}
                          >
                            {type.replace('-', ' ')}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button 
                      disabled={isAnalyzing}
                      className="w-full bg-[#141414] text-white py-4 font-mono text-sm uppercase tracking-widest hover:bg-[#141414]/90 disabled:opacity-50 flex items-center justify-center gap-3"
                    >
                      {isAnalyzing ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Processing Logic...
                        </>
                      ) : (
                        <>
                          Run Tiebreaker Analysis
                          <ChevronRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </form>
                </div>

                <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white border border-[#141414] p-4 flex items-center gap-4">
                    <div className="w-10 h-10 bg-[#141414]/5 flex items-center justify-center">
                      <Mic className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-[11px] font-bold uppercase font-mono">Voice Assistant</h4>
                      <button 
                        onClick={() => setShowLive(true)}
                        className="text-[10px] font-mono text-[#141414] underline hover:no-underline"
                      >
                        Start Live Session
                      </button>
                    </div>
                  </div>
                  <div className="bg-white border border-[#141414] p-4 flex items-center gap-4">
                    <div className="w-10 h-10 bg-[#141414]/5 flex items-center justify-center">
                      <Brain className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-[11px] font-bold uppercase font-mono">Decision Engine</h4>
                      <p className="text-[10px] font-mono">v3.1 Pro Active</p>
                    </div>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="result"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                className="max-w-4xl mx-auto space-y-6"
              >
                <div className="bg-white border border-[#141414] shadow-[8px_8px_0px_0px_rgba(20,20,20,1)]">
                  <div className="p-6 border-b border-[#141414] flex items-center justify-between bg-[#141414]/5">
                    <div>
                      <span className="text-[10px] font-mono uppercase opacity-50">Analysis Report</span>
                      <h2 className="text-xl font-bold font-serif italic">{selectedDecision.title}</h2>
                    </div>
                    <div className="flex gap-2">
                      <button 
                        onClick={() => handleDelete(selectedDecision.id!)}
                        className="p-2 hover:bg-red-500 hover:text-white transition-colors border border-[#141414]/10"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => setSelectedDecision(null)}
                        className="px-4 py-2 bg-[#141414] text-white font-mono text-[10px] uppercase tracking-widest"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                  
                  <div className="p-8 prose prose-sm max-w-none font-sans prose-headings:font-serif prose-headings:italic prose-headings:border-b prose-headings:border-[#141414]/10 prose-th:bg-[#141414]/5 prose-th:p-2 prose-td:p-2 prose-td:border prose-td:border-[#141414]/10">
                    <ReactMarkdown>{selectedDecision.result}</ReactMarkdown>
                  </div>

                  {selectedDecision.imageUrl && (
                    <div className="px-8 pb-8">
                      <div className="border border-[#141414] p-1 bg-white shadow-[4px_4px_0px_0px_rgba(20,20,20,1)]">
                        <img 
                          src={selectedDecision.imageUrl} 
                          alt="Decision Visualization" 
                          className="w-full h-auto grayscale hover:grayscale-0 transition-all duration-500"
                          referrerPolicy="no-referrer"
                        />
                        <div className="p-2 bg-[#141414] text-white text-[9px] font-mono uppercase text-center">
                          Visual Representation Generated by Gemini 3.1 Flash Image
                        </div>
                      </div>
                    </div>
                  )}

                  {selectedDecision.videoUrl && (
                    <div className="px-8 pb-8">
                      <div className="border border-[#141414] p-1 bg-white shadow-[4px_4px_0px_0px_rgba(20,20,20,1)]">
                        <video 
                          src={selectedDecision.videoUrl} 
                          controls 
                          className="w-full h-auto"
                        />
                        <div className="p-2 bg-[#141414] text-white text-[9px] font-mono uppercase text-center">
                          Concept Animation Generated by Veo 3.1
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="p-6 border-t border-[#141414] bg-[#141414]/5 flex flex-wrap gap-4">
                    {!selectedDecision.imageUrl && (
                      <button 
                        onClick={handleGenerateImage}
                        disabled={isGeneratingImage}
                        className="flex items-center gap-2 px-4 py-2 border border-[#141414] bg-white font-mono text-[10px] uppercase tracking-widest hover:bg-[#141414] hover:text-white transition-all disabled:opacity-50"
                      >
                        {isGeneratingImage ? <Loader2 className="w-3 h-3 animate-spin" /> : <ImageIcon className="w-3 h-3" />}
                        Visualize Decision
                      </button>
                    )}
                    {selectedDecision.imageUrl && !selectedDecision.videoUrl && (
                      <button 
                        onClick={handleGenerateVideo}
                        disabled={isGeneratingVideo}
                        className="flex items-center gap-2 px-4 py-2 border border-[#141414] bg-white font-mono text-[10px] uppercase tracking-widest hover:bg-[#141414] hover:text-white transition-all disabled:opacity-50"
                      >
                        {isGeneratingVideo ? <Loader2 className="w-3 h-3 animate-spin" /> : <Video className="w-3 h-3" />}
                        Animate Concept (Veo)
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </main>

      {/* Live Assistant Modal */}
      <AnimatePresence>
        {showLive && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#141414]/80 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="bg-[#141414] text-white border border-white/20 w-full max-w-lg p-8 shadow-2xl relative"
            >
              <button 
                onClick={() => {
                  setShowLive(false);
                  setIsLiveActive(false);
                }}
                className="absolute top-4 right-4 text-white/50 hover:text-white"
              >
                <X className="w-6 h-6" />
              </button>
              
              <div className="flex flex-col items-center text-center gap-6">
                <div className={cn(
                  "w-20 h-20 rounded-full bg-white/10 flex items-center justify-center relative transition-all duration-500",
                  isLiveActive && "bg-white/20"
                )}>
                  {isLiveActive && <div className="absolute inset-0 rounded-full border border-white/20 animate-ping" />}
                  <Mic className={cn("w-8 h-8", isLiveActive && "text-emerald-400")} />
                </div>
                <div>
                  <h3 className="text-xl font-serif italic mb-2">Live Decision Assistant</h3>
                  <p className="text-xs font-mono text-white/50 uppercase tracking-widest">
                    {isLiveActive ? 'Voice Session Active' : 'Ready to Connect'}
                  </p>
                </div>
                <div className="w-full h-32 bg-white/5 border border-white/10 flex items-center justify-center p-4">
                  <p className="text-sm font-mono italic text-white/70">
                    {isLiveActive ? liveTranscript : '"I\'m listening. Tell me about the decision you\'re weighing..."'}
                  </p>
                </div>
                <div className="flex flex-col gap-4 w-full">
                  {!isLiveActive ? (
                    <button 
                      onClick={startLiveSession}
                      className="w-full bg-white text-[#141414] py-3 font-mono text-xs uppercase tracking-widest hover:bg-white/90"
                    >
                      Initialize Live API
                    </button>
                  ) : (
                    <div className="flex items-center justify-center gap-2 text-[10px] font-mono uppercase text-white/40">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      Gemini 2.5 Native Audio Active
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Footer Status */}
      <footer className="border-t border-[#141414] bg-white px-6 py-2 flex items-center justify-between text-[10px] font-mono uppercase tracking-widest opacity-50">
        <div className="flex gap-6">
          <span className="flex items-center gap-1.5">
            <div className="w-1 h-1 rounded-full bg-emerald-500" />
            System Online
          </span>
          <span>Latency: 42ms</span>
        </div>
        <div>
          © 2026 The Tiebreaker Engine
        </div>
      </footer>
    </div>
  );
}
