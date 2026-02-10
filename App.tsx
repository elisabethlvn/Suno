import React, { useEffect, useState, useRef } from 'react';
import { MicOff, AlertCircle, MessageSquare, ArrowRight, User, BookOpen, MapPin, RefreshCw, Volume2, Ear, Loader2, ChevronDown, Sparkles, Brain, Book } from 'lucide-react';
import { useLiveSession } from './hooks/useLiveSession';
import { Orb } from './components/Orb';
import { ChatMessage } from './components/ChatMessage';
import { ConnectionState, LearningMode } from './types';
import { LANGUAGES, SCENARIOS, LEARNING_MODES } from './constants';
import { loadImagesAsBase64 } from './utils/images';

// Mascot Component - Uses base64 src
const SunoMascot = ({ className = "w-full h-full", src }: { className?: string, src?: string }) => {
  if (!src) return <div className={`${className} animate-pulse bg-orange-100/50 rounded-full`} />;
  return (
    <img 
      src={src}
      alt="Suno Mascot" 
      className={`object-contain ${className}`} 
    />
  );
};

// Logo Component - Uses base64 src
const SunoLogo = ({ className = "w-8 h-8", src }: { className?: string, src?: string }) => {
  if (!src) return <div className={`${className} animate-pulse bg-orange-100/50 rounded-full`} />;
  return (
    <img 
      src={src}
      alt="Suno Logo" 
      className={`hover:rotate-12 transition-transform duration-300 object-contain ${className}`} 
    />
  );
};

const App: React.FC = () => {
  const { 
    connect, 
    disconnect, 
    startAudioContext, 
    connectionState, 
    volumeRef, 
    isSunoSpeaking, 
    isGettingReady, 
    transcript
  } = useLiveSession();
  
  const [hasApiKey, setHasApiKey] = useState(false);
  const [nativeLang, setNativeLang] = useState('English');
  const [targetLang, setTargetLang] = useState('Spanish');
  const [selectedScenarioId, setSelectedScenarioId] = useState('free-talk');
  const [selectedMode, setSelectedMode] = useState<LearningMode>('practice');
  const [hasStarted, setHasStarted] = useState(false);
  
  // Store base64 image strings
  const [images, setImages] = useState<Record<string, string>>({});
  
  const transcriptRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollRef = useRef(true);

  useEffect(() => {
    if (process.env.API_KEY) {
      setHasApiKey(true);
    }
  }, []);

  // Load images as base64 on mount
  useEffect(() => {
    loadImagesAsBase64(['/mascott.png']).then(setImages);
  }, []);

  // Handle auto-scrolling
  useEffect(() => {
    if (!transcriptRef.current) return;
    
    // Only auto-scroll if we are supposed to (user hasn't scrolled up manually)
    if (shouldAutoScrollRef.current) {
      transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight;
    }
  }, [transcript, transcript.length]);

  // Monitor user scroll interactions to toggle auto-scroll
  const handleScroll = () => {
    if (!transcriptRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = transcriptRef.current;
    
    // If user is within 50px of the bottom, enable auto-scroll. Otherwise disable it.
    const isAtBottom = scrollHeight - scrollTop - clientHeight < 50;
    shouldAutoScrollRef.current = isAtBottom;
  };

  const handleStartSession = async () => {
    await startAudioContext();
    setHasStarted(true);
    // Start fresh
    connect(nativeLang, targetLang, selectedScenarioId, selectedMode, []);
  };

  const handleEndSession = () => {
    disconnect();
    setHasStarted(false);
  };

  const handleReconnect = async () => {
    await startAudioContext();
    // Pass existing transcript to preserve context
    connect(nativeLang, targetLang, selectedScenarioId, selectedMode, transcript);
  };

  const isConnected = connectionState === ConnectionState.CONNECTED;
  const isConnecting = connectionState === ConnectionState.CONNECTING;
  const isError = connectionState === ConnectionState.ERROR;
  const isDisconnected = connectionState === ConnectionState.DISCONNECTED;
  
  const activeScenario = SCENARIOS.find(s => s.id === selectedScenarioId);

  // Determine Orb Mode
  let orbMode: 'neutral' | 'assistant' | 'user' = 'neutral';
  if (isConnected) {
    if (isSunoSpeaking) {
      orbMode = 'assistant';
    } else if (isGettingReady) {
      orbMode = 'neutral';
    } else {
      orbMode = 'user';
    }
  }

  // Calculate the index of the first message from Suno (Assistant) for the tutorial
  const firstSunoIndex = transcript.findIndex(t => t.role === 'assistant');

  // Render Language Selection Screen (Onboarding)
  if (!hasStarted) {
    return (
      <div className="min-h-screen bg-orange-50/40 flex flex-col font-sans text-stone-800 selection:bg-orange-200">
        <header className="px-6 py-4 flex items-center justify-between bg-white/80 backdrop-blur-md sticky top-0 z-10 border-b border-orange-100">
          <div className="flex items-center gap-4">
            <SunoLogo src={images['mascott']} className="w-16 h-16" />
            <h1 className="text-3xl font-bold text-stone-800 tracking-tight">Suno</h1>
          </div>
        </header>

        <main className="flex-1 flex flex-col items-center justify-center p-4 md:p-8 overflow-y-auto">
          <div className="max-w-6xl w-full grid md:grid-cols-2 gap-12 items-start">
            
            <div className="text-center md:text-left space-y-8 order-2 md:order-1 pt-8">
               <div className="relative inline-block md:hidden mb-4">
                 <div className="absolute inset-0 bg-orange-300 blur-3xl opacity-30 rounded-full"></div>
                 <div className="w-32 h-32 mx-auto relative z-10">
                    <SunoMascot className="w-full h-full animate-blob" src={images['mascott']} />
                 </div>
               </div>
               
               <div className="space-y-4">
                 <h2 className="text-4xl md:text-5xl font-extrabold text-stone-800 tracking-tight leading-[1.1]">
                   Meet <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-500 to-amber-500">Suno!</span>
                 </h2>
                 <p className="text-xl text-stone-600 font-medium leading-relaxed max-w-lg">
                   Your friendly voice buddy for learning languages.
                 </p>
               </div>

               <div className="space-y-4">
                  <h3 className="font-bold text-stone-400 uppercase tracking-wider text-xs">Choose your learning style</h3>
                  <div className="grid gap-3">
                     {LEARNING_MODES.map((mode) => (
                       <div 
                         key={mode.id}
                         onClick={() => setSelectedMode(mode.id as LearningMode)}
                         className={`p-4 rounded-2xl border-2 cursor-pointer transition-all duration-200 flex items-center gap-4 ${selectedMode === mode.id ? 'border-orange-400 bg-orange-50 shadow-md ring-1 ring-orange-200' : 'border-stone-100 bg-white hover:border-orange-200 hover:shadow-sm'}`}
                       >
                          <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${selectedMode === mode.id ? 'bg-orange-100 text-orange-600' : 'bg-stone-100 text-stone-400'}`}>
                             {mode.id === 'practice' ? <Brain size={24} /> : <Book size={24} />}
                          </div>
                          <div>
                            <div className="font-bold text-lg text-stone-800">{mode.name}</div>
                            <div className="text-stone-500 text-sm">{mode.description}</div>
                          </div>
                          <div className={`ml-auto w-5 h-5 rounded-full border-2 flex items-center justify-center ${selectedMode === mode.id ? 'border-orange-500' : 'border-stone-300'}`}>
                             {selectedMode === mode.id && <div className="w-2.5 h-2.5 bg-orange-500 rounded-full" />}
                          </div>
                       </div>
                     ))}
                  </div>
               </div>
            </div>

            <div className="bg-white rounded-3xl shadow-xl shadow-orange-100/50 p-8 border border-stone-100 order-1 md:order-2 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-orange-100 rounded-bl-full opacity-50 -mr-16 -mt-16 pointer-events-none"></div>
              
              <div className="flex flex-col items-center mb-6 relative z-10">
                <div className="hidden md:flex w-24 h-24 rounded-full bg-orange-50 items-center justify-center mb-4 ring-8 ring-orange-50/50 overflow-hidden">
                   <SunoMascot className="w-20 h-20 animate-blob" src={images['mascott']} />
                </div>
                <h3 className="text-xl font-bold text-stone-800">Setup Conversation</h3>
              </div>

              <div className="space-y-5 relative z-10">
                <div className="grid grid-cols-1 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold uppercase text-stone-400 tracking-wider flex items-center gap-2">
                        <User size={12} /> I speak
                      </label>
                      <div className="relative">
                        <select 
                          value={nativeLang}
                          onChange={(e) => setNativeLang(e.target.value)}
                          className="w-full pl-3 pr-8 py-2.5 rounded-xl border-2 border-stone-100 focus:border-orange-400 focus:ring-4 focus:ring-orange-100 outline-none transition-all bg-stone-50 font-medium appearance-none cursor-pointer hover:border-orange-200 text-sm"
                        >
                          {LANGUAGES.map(lang => (
                            <option key={lang.code} value={lang.name}>{lang.name}</option>
                          ))}
                        </select>
                        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" size={14} />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold uppercase text-stone-400 tracking-wider flex items-center gap-2">
                        <BookOpen size={12} /> I want to learn
                      </label>
                      <div className="relative">
                        <select 
                          value={targetLang}
                          onChange={(e) => setTargetLang(e.target.value)}
                          className="w-full pl-3 pr-8 py-2.5 rounded-xl border-2 border-stone-100 focus:border-orange-400 focus:ring-4 focus:ring-orange-100 outline-none transition-all bg-stone-50 font-medium appearance-none cursor-pointer hover:border-orange-200 text-sm"
                        >
                          {LANGUAGES.map(lang => (
                            <option key={lang.code} value={lang.name}>{lang.name}</option>
                          ))}
                        </select>
                        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" size={14} />
                      </div>
                    </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase text-stone-400 tracking-wider flex items-center gap-2">
                    <MapPin size={12} /> Scenario
                  </label>
                  <div className="relative">
                    <select 
                      value={selectedScenarioId}
                      onChange={(e) => setSelectedScenarioId(e.target.value)}
                      className="w-full pl-3 pr-8 py-2.5 rounded-xl border-2 border-stone-100 focus:border-orange-400 focus:ring-4 focus:ring-orange-100 outline-none transition-all bg-stone-50 font-medium appearance-none cursor-pointer hover:border-orange-200 text-sm"
                    >
                       {SCENARIOS.map(s => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" size={14} />
                  </div>
                  <div className="bg-orange-50/50 p-2.5 rounded-xl border border-orange-100 flex gap-2 items-start">
                     <SunoMascot className="w-4 h-4 object-contain mt-0.5 shrink-0" src={images['mascott']} />
                     <p className="text-[11px] text-stone-600 leading-relaxed">
                       <span className="font-bold text-orange-600">Role:</span> {SCENARIOS.find(s => s.id === selectedScenarioId)?.role}
                     </p>
                  </div>
                </div>

                {!hasApiKey && (
                  <div className="text-amber-600 bg-amber-50 px-4 py-3 rounded-lg text-sm flex items-center gap-2 border border-amber-100">
                     <AlertCircle size={16} />
                     API Key missing.
                  </div>
                )}

                <button
                  onClick={handleStartSession}
                  disabled={!hasApiKey}
                  className="w-full bg-gradient-to-r from-orange-400 to-amber-500 hover:from-orange-500 hover:to-amber-600 text-white text-lg font-bold py-3.5 rounded-xl shadow-lg shadow-orange-200 flex items-center justify-center gap-2 transition-all transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed mt-2"
                >
                  <span>Start Conversation</span>
                  <ArrowRight size={20} />
                </button>
              </div>
            </div>
            
          </div>
        </main>
      </div>
    );
  }

  // Render Session Screen

  return (
    <div className="h-screen bg-stone-50 flex flex-col font-sans text-stone-800 overflow-hidden">
      {/* Header */}
      <header className="px-6 py-4 flex shrink-0 items-center justify-between bg-white shadow-sm z-10">
        <div className="flex items-center gap-4">
          <SunoLogo src={images['mascott']} className="w-16 h-16" />
          <h1 className="text-3xl font-bold text-stone-800 tracking-tight">Suno</h1>
        </div>
        <div className="hidden md:flex items-center gap-4 text-sm font-medium text-stone-500">
           <div className="flex items-center gap-1">
             <span className="text-stone-400">Mode:</span>
             <span className="text-stone-600 font-bold bg-stone-100 px-2 py-0.5 rounded-md flex items-center gap-1">
                {selectedMode === 'learn' ? <Book size={12} className="text-orange-500"/> : <Brain size={12} className="text-indigo-500"/>}
                {LEARNING_MODES.find(m => m.id === selectedMode)?.name}
             </span>
           </div>
           <div className="h-4 w-px bg-stone-300 mx-2"></div>
           <div className="flex items-center gap-1">
             <span className="text-stone-400">Scenario:</span> 
             <span className="text-orange-500 font-bold">{activeScenario?.name}</span>
           </div>
           <div className="h-4 w-px bg-stone-300 mx-2"></div>
           <div className="flex items-center gap-2">
             <span>{nativeLang}</span>
             <ArrowRight size={14} className="text-stone-300" />
             <span>{targetLang}</span>
           </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-0">
        
        {/* Left/Top: Avatar & Visuals */}
        <div className={`flex-1 flex flex-col items-center justify-center p-6 relative overflow-y-auto transition-colors duration-700 ${isSunoSpeaking ? 'bg-orange-50' : 'bg-stone-50'}`}>
           
           <div className="text-center mb-10 z-10 max-w-md w-full h-24 flex items-center justify-center">
             {!isConnected && (
               <h2 className="text-2xl font-bold text-stone-700 flex items-center gap-2">
                  {isConnecting && <span className="text-stone-400 animate-pulse">Connecting...</span>}
                  {isDisconnected && <span className="text-orange-500">Connection Lost</span>}
                  {isError && <span className="text-red-500">Connection Error</span>}
               </h2>
             )}
             
             {isConnected && (
               <div className="transition-all duration-300 transform">
                 {isGettingReady ? (
                    <div className="flex items-center gap-3 bg-white/80 backdrop-blur px-6 py-2 rounded-full shadow-sm border border-orange-100 animate-fade-in">
                       <Loader2 className="text-orange-500 animate-spin" size={20} />
                       <span className="text-lg font-bold text-stone-700">Connecting...</span>
                    </div>
                 ) : isSunoSpeaking ? (
                    <div className="flex items-center gap-3 bg-white/80 backdrop-blur px-6 py-2 rounded-full shadow-sm border border-orange-100 animate-fade-in">
                       <Volume2 className="text-orange-500 animate-pulse" size={20} />
                       <span className="text-lg font-bold text-stone-700">Suno is speaking...</span>
                    </div>
                 ) : (
                    <div className="group flex items-center gap-4 bg-white/90 backdrop-blur-xl px-8 py-3 rounded-full shadow-xl border border-indigo-100 ring-4 ring-indigo-50 animate-fade-in transition-transform hover:scale-105">
                        <div className="relative flex items-center justify-center">
                             <div className="absolute inset-0 bg-indigo-100 rounded-full animate-ping opacity-20"></div>
                             <Ear className="text-indigo-500 relative z-10" size={24} />
                        </div>
                        <div className="flex flex-col text-left">
                           <span className="text-xl font-extrabold text-stone-700 leading-none">
                             {transcript.length === 0 ? "Say Hello!" : "Your Turn"}
                           </span>
                           <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest mt-1">
                             Suno is listening
                           </span>
                        </div>
                    </div>
                 )}
               </div>
             )}
           </div>

           <div className="relative mb-12">
             <div className={`transition-transform duration-500 ${isSunoSpeaking ? 'scale-110' : 'scale-100'}`}>
                <Orb volumeRef={volumeRef} mode={orbMode} />
             </div>
             {/* Overlay Mascot Face on Orb - HIDDEN when in USER mode */}
             <div className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-28 h-28 pointer-events-none transition-all duration-500 ${orbMode === 'user' ? 'opacity-0 scale-50' : 'opacity-90 scale-100'}`}>
                 <SunoMascot className={`w-full h-full transition-all duration-300 ${isConnected ? 'scale-100' : 'scale-90 grayscale opacity-50'}`} src={images['mascott']} />
             </div>
           </div>
           
           {(isDisconnected || isError || isConnecting) && (
             <div className="z-20 flex gap-3">
               {isConnecting && (
                  <button
                    onClick={handleEndSession}
                    className="bg-stone-200 hover:bg-stone-300 text-stone-600 px-6 py-3 rounded-full font-bold transition-all"
                  >
                    Cancel
                  </button>
               )}
               {(isDisconnected || isError) && (
                <button 
                  onClick={handleReconnect}
                  className="bg-gradient-to-r from-orange-400 to-amber-500 hover:from-orange-500 hover:to-amber-600 text-white px-8 py-3 rounded-full font-bold shadow-lg shadow-orange-200 flex items-center gap-2 transition-all hover:scale-105"
                >
                  <RefreshCw size={18} />
                  <span>Reconnect</span>
                </button>
               )}
             </div>
           )}

           {isConnected && !isConnecting && (
            <div className="z-20 mt-4">
              <button
                onClick={handleEndSession}
                className="bg-stone-200 hover:bg-stone-300 text-stone-600 hover:text-red-600 px-6 py-3 rounded-full font-bold flex items-center gap-2 transition-all"
              >
                <MicOff size={20} />
                <span>End Session</span>
              </button>
            </div>
           )}
        </div>

        {/* Right/Bottom: Transcript */}
        <div className="flex-1 bg-white border-l border-stone-200 md:max-w-md w-full flex flex-col shadow-inner min-h-0">
           <div className="p-4 border-b border-stone-100 bg-stone-50 font-semibold text-stone-500 flex shrink-0 items-center gap-2">
             <MessageSquare size={18} />
             Conversation Log
           </div>
           
           <div 
             ref={transcriptRef} 
             onScroll={handleScroll}
             className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0"
           >
             {transcript.length === 0 && (
               <div className="h-full flex flex-col items-center justify-center text-stone-400 text-sm italic text-center p-8 gap-4">
                 <div className="bg-orange-50 p-4 rounded-full text-orange-400 animate-bounce-slow flex items-center justify-center">
                    <SunoMascot className="w-12 h-12" src={images['mascott']} />
                 </div>
                 <p className="font-semibold text-lg text-stone-600">
                   {isGettingReady ? "Connecting..." : "Say Hello to start!"}
                 </p>
                 <p className="max-w-[200px] text-xs text-stone-400">
                    Suno is listening. Speak clearly to begin.
                 </p>
               </div>
             )}
             
             {transcript.map((item, index) => (
                <ChatMessage 
                  key={item.id} 
                  index={index}
                  item={item} 
                  mode={selectedMode}
                  shouldPlayTutorial={index === firstSunoIndex}
                  nativeLang={nativeLang} 
                  targetLang={targetLang} 
                />
             ))}
           </div>
        </div>

      </main>
    </div>
  );
};

export default App;