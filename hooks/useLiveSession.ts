import { useRef, useState, useCallback, useEffect } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, Type } from '@google/genai';
import { createBlob, decode, decodeAudioData, downsampleTo16000 } from '../utils/audio';
import { ConnectionState, VolumeData, TranscriptItem, LearningMode, Suggestion } from '../types';
import { GET_SYSTEM_INSTRUCTION, MODEL_NAME, VOICE_NAME } from '../constants';

export const useLiveSession = () => {
  const [connectionState, setConnectionState] = useState<ConnectionState>(ConnectionState.DISCONNECTED);
  const [isSunoSpeaking, setIsSunoSpeaking] = useState(false);
  const [isGettingReady, setIsGettingReady] = useState(false);
  const [transcript, setTranscript] = useState<TranscriptItem[]>([]);
  
  // References for audio processing
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const inputSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const muteNodeRef = useRef<GainNode | null>(null);
  
  // Volume refs (Mutable, used for animation loops without re-rendering)
  const volumeRef = useRef<VolumeData>({ input: 0, output: 0 });
  
  // Audio Scheduling & Queue Management
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const audioQueueRef = useRef<Promise<void>>(Promise.resolve());
  const processingIdRef = useRef<number>(0); 
  
  // Message ID tracking
  const currentUserIdRef = useRef<string | null>(null);
  const currentAiIdRef = useRef<string | null>(null);
  const userTextBufferRef = useRef<string>("");
  const aiTextBufferRef = useRef<string>("");
  
  // Session handling
  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const isSessionActiveRef = useRef(false);
  
  // State refs for async callbacks to prevent closure staleness
  const isGettingReadyRef = useRef(false);
  const isAiSpeakingRef = useRef(false); 
  const isTurnCompleteRef = useRef(true); 
  const stopSpeakingTimeoutRef = useRef<number | null>(null);

  // Helper: Generate suggestions using a standard text model
  const generateSuggestions = async (history: TranscriptItem[], targetLang: string, nativeLang: string) => {
    try {
       const apiKey = process.env.API_KEY;
       if (!apiKey) return;
       const ai = new GoogleGenAI({ apiKey });
       
       // Filter context to last few turns to save tokens
       if (history.length === 0) return;

       const recentContext = history.slice(-4).map(h => `${h.role}: ${h.text}`).join('\n');
       
       const prompt = `
         You are a language tutor helper.
         User Native Language: ${nativeLang}
         Target Language: ${targetLang}
         
         Context:
         ${recentContext}
         
         Task: Provide 3 short, natural responses the User could say next in ${targetLang}.
         Requirements:
         1. Include Romanization (e.g. Pinyin, Romaji) if the script is not Latin. 
         2. If script is Latin (e.g. Spanish), Romanization can be empty or null.
         
         Format: JSON only.
       `;

       // Use gemini-3-flash-preview for reliable JSON schema support
       const response = await ai.models.generateContent({
         model: 'gemini-3-flash-preview',
         contents: prompt,
         config: {
            responseMimeType: 'application/json',
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    suggestions: {
                        type: Type.ARRAY,
                        items: {
                            type: Type.OBJECT,
                            properties: {
                                text: { type: Type.STRING },
                                translation: { type: Type.STRING },
                                romanization: { type: Type.STRING }
                            }
                        }
                    }
                }
            }
         }
       });

       const jsonText = response.text;
       if (jsonText) {
          const parsed = JSON.parse(jsonText);
          if (parsed.suggestions) {
             setTranscript(prev => {
                const newTranscript = [...prev];
                // Attach suggestions to the last assistant message
                let lastAiIndex = -1;
                for (let i = newTranscript.length - 1; i >= 0; i--) {
                  if (newTranscript[i].role === 'assistant') {
                    lastAiIndex = i;
                    break;
                  }
                }

                if (lastAiIndex !== -1) {
                    newTranscript[lastAiIndex] = {
                        ...newTranscript[lastAiIndex],
                        suggestions: parsed.suggestions,
                        suggestionsStatus: 'complete'
                    };
                }
                return newTranscript;
             });
          }
       }
    } catch (e) {
        console.warn("Failed to generate suggestions", e);
        // Reset loading status on error
        setTranscript(prev => {
            const newTranscript = [...prev];
            let lastAiIndex = -1;
            for (let i = newTranscript.length - 1; i >= 0; i--) {
              if (newTranscript[i].role === 'assistant') {
                lastAiIndex = i;
                break;
              }
            }
            if (lastAiIndex !== -1) {
                newTranscript[lastAiIndex] = {
                    ...newTranscript[lastAiIndex],
                    suggestionsStatus: 'error'
                };
            }
            return newTranscript;
        });
    }
  };
  
  // Initialize AudioContexts
  useEffect(() => {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    
    // Create contexts if they don't exist
    if (!inputAudioContextRef.current) {
      inputAudioContextRef.current = new AudioContextClass({ sampleRate: 16000, latencyHint: 'interactive' });
    }
    if (!outputAudioContextRef.current) {
      outputAudioContextRef.current = new AudioContextClass({ sampleRate: 24000, latencyHint: 'interactive' });
    }
    
    return () => {
      // Cleanup on unmount
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
      
      if (inputAudioContextRef.current) {
        inputAudioContextRef.current.close();
        inputAudioContextRef.current = null;
      }
      
      if (outputAudioContextRef.current) {
        outputAudioContextRef.current.close();
        outputAudioContextRef.current = null;
      }
    };
  }, []);

  const startAudioContext = useCallback(async () => {
    if (inputAudioContextRef.current?.state === 'suspended') {
      await inputAudioContextRef.current.resume();
    }
    if (outputAudioContextRef.current?.state === 'suspended') {
      await outputAudioContextRef.current.resume();
    }
  }, []);

  const cleanup = useCallback(() => {
    isSessionActiveRef.current = false;
    
    // 1. Stop Microphone Stream
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    // 2. Disconnect Input Nodes
    if (inputSourceRef.current) {
      inputSourceRef.current.disconnect();
      inputSourceRef.current = null;
    }
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (muteNodeRef.current) {
      muteNodeRef.current.disconnect();
      muteNodeRef.current = null;
    }

    // 3. Stop Active Output Sources
    activeSourcesRef.current.forEach(source => {
      try { source.stop(); } catch(e) { /* ignore */ }
    });
    activeSourcesRef.current.clear();
    
    if (stopSpeakingTimeoutRef.current) {
        window.clearTimeout(stopSpeakingTimeoutRef.current);
        stopSpeakingTimeoutRef.current = null;
    }
    
    setIsSunoSpeaking(false);
    isAiSpeakingRef.current = false;
    isTurnCompleteRef.current = true;
    setIsGettingReady(false);
    isGettingReadyRef.current = false;
    
    // 4. Close Session
    if (sessionPromiseRef.current) {
      const currentPromise = sessionPromiseRef.current;
      currentPromise.then(session => {
        try { session.close(); } catch(e) { console.warn("Session close error", e); }
      }).catch(e => { /* ignore */ });
      sessionPromiseRef.current = null;
    }
  }, []);

  const disconnect = useCallback(() => {
    cleanup();
    setConnectionState(ConnectionState.DISCONNECTED);
    // Reset volume refs
    volumeRef.current = { input: 0, output: 0 };
    setIsSunoSpeaking(false);
    isAiSpeakingRef.current = false;
    isTurnCompleteRef.current = true;
    setIsGettingReady(false);
    isGettingReadyRef.current = false;
  }, [cleanup]);

  const connect = useCallback(async (
    nativeLang: string, 
    targetLang: string, 
    scenarioId: string,
    mode: LearningMode,
    history?: TranscriptItem[]
  ) => {
    cleanup();

    try {
      setConnectionState(ConnectionState.CONNECTING);
      setIsGettingReady(true);
      isGettingReadyRef.current = true;
      
      if (!history || history.length === 0) {
        setTranscript([]);
      } else {
        setTranscript(history);
      }

      // Reset buffers
      currentUserIdRef.current = null;
      currentAiIdRef.current = null;
      userTextBufferRef.current = "";
      aiTextBufferRef.current = "";
      nextStartTimeRef.current = 0;
      audioQueueRef.current = Promise.resolve();
      processingIdRef.current = 0;
      isTurnCompleteRef.current = true; // Start clean
      isSessionActiveRef.current = false;

      const apiKey = process.env.API_KEY;
      if (!apiKey) throw new Error("API Key not found");
      const ai = new GoogleGenAI({ apiKey });

      // Ensure contexts are ready before stream
      if (inputAudioContextRef.current?.state === 'suspended') {
         await inputAudioContextRef.current.resume();
      }

      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          channelCount: 1,
          echoCancellation: true,
          autoGainControl: true,
          noiseSuppression: true,
        } 
      });
      streamRef.current = stream;

      // Construct System Instruction with Context
      let systemInstruction = GET_SYSTEM_INSTRUCTION(nativeLang, targetLang, scenarioId, mode);
      
      if (history && history.length > 0) {
        const contextStr = history.slice(-6).map(item => 
          `${item.role === 'user' ? 'User' : 'Suno'}: ${item.text}`
        ).join('\n');
        
        systemInstruction += `\n\n# PREVIOUS CONVERSATION CONTEXT (RESUME FROM HERE)\nThe following is the recent history of your conversation with the user. Do NOT repeat yourself. Continue naturally from the last turn.\n\n${contextStr}`;
      }

      // LiveConnectConfig
      const config: any = {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE_NAME } },
        },
        systemInstruction: systemInstruction,
        inputAudioTranscription: {}, 
        outputAudioTranscription: {},
        // Tools removed to prevent Live API errors
      };

      const sessionPromise = ai.live.connect({
        model: MODEL_NAME,
        config: config,
        callbacks: {
          onopen: async () => {
            isSessionActiveRef.current = true;
            setConnectionState(ConnectionState.CONNECTED);
            
            // USER STARTS FIRST:
            setIsGettingReady(false);
            isGettingReadyRef.current = false;

            if (!inputAudioContextRef.current || !streamRef.current) return;
            
            try {
              if (inputAudioContextRef.current.state === 'suspended') {
                await inputAudioContextRef.current.resume();
              }
            } catch (e) {
               console.error("Audio Context Resume Error", e);
            }

            const source = inputAudioContextRef.current.createMediaStreamSource(streamRef.current);
            inputSourceRef.current = source;
            
            // Use 4096 buffer size for better stability
            const scriptProcessor = inputAudioContextRef.current.createScriptProcessor(4096, 1, 1);
            processorRef.current = scriptProcessor;

            const muteNode = inputAudioContextRef.current.createGain();
            muteNode.gain.value = 0;
            muteNodeRef.current = muteNode;

            scriptProcessor.onaudioprocess = (e) => {
              // Safety check: Don't process if session is not active
              if (!isSessionActiveRef.current) return;

              const inputData = e.inputBuffer.getChannelData(0);
              
              // 1. Calculate RMS for UI Visualizer only
              let sum = 0;
              for (let i = 0; i < inputData.length; i++) sum += inputData[i] * inputData[i];
              const rms = Math.sqrt(sum / inputData.length);
              volumeRef.current.input = rms;

              // 2. STREAM AUDIO TO MODEL
              if (isGettingReadyRef.current) {
                  return;
              }

              // HALF-DUPLEX LOGIC:
              let dataToSend = inputData;
              if (isAiSpeakingRef.current) {
                  dataToSend = new Float32Array(inputData.length).fill(0);
              }

              // Downsample audio to 16000Hz
              const currentSampleRate = inputAudioContextRef.current?.sampleRate || 16000;
              const downsampledData = downsampleTo16000(dataToSend, currentSampleRate);
              
              const pcmBlob = createBlob(downsampledData);
              
              // Send input carefully using sessionPromise to avoid race conditions
              sessionPromise.then(session => {
                  if (!isSessionActiveRef.current) return;
                  try {
                      session.sendRealtimeInput({ media: pcmBlob });
                  } catch (e) {
                      // Suppress "Operation not implemented" or "Network error" if it happens sporadically
                      // console.warn("sendRealtimeInput error:", e);
                  }
              }).catch(e => {
                  // Session connect failed or is tearing down
              });
            };

            source.connect(scriptProcessor);
            scriptProcessor.connect(muteNode);
            muteNode.connect(inputAudioContextRef.current.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
             const serverContent = message.serverContent;
             
             // 1. Handle Audio
             const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
             if (base64Audio && outputAudioContextRef.current) {
                 const ctx = outputAudioContextRef.current;
                 const currentId = processingIdRef.current;
                 
                 // Clear pending stop
                 if (stopSpeakingTimeoutRef.current) {
                     window.clearTimeout(stopSpeakingTimeoutRef.current);
                     stopSpeakingTimeoutRef.current = null;
                 }
                 
                 // Mark speaking
                 if (!isAiSpeakingRef.current) {
                     isAiSpeakingRef.current = true;
                     setIsSunoSpeaking(true);
                 }
                 isTurnCompleteRef.current = false;

                 // Process Audio Queue
                 audioQueueRef.current = audioQueueRef.current.then(async () => {
                    if (currentId !== processingIdRef.current) return;
                    try {
                        const audioBuffer = await decodeAudioData(decode(base64Audio), ctx, 24000, 1);
                        if (currentId !== processingIdRef.current) return;

                        const source = ctx.createBufferSource();
                        source.buffer = audioBuffer;
                        const analyzer = ctx.createAnalyser();
                        analyzer.fftSize = 256;
                        source.connect(analyzer);
                        analyzer.connect(ctx.destination);
                        
                        const updateOutputVolume = () => {
                          if (!activeSourcesRef.current.has(source)) return;
                          const dataArray = new Uint8Array(analyzer.frequencyBinCount);
                          analyzer.getByteFrequencyData(dataArray);
                          const avg = dataArray.reduce((a, b) => a + b) / dataArray.length;
                          volumeRef.current.output = avg / 255;
                          requestAnimationFrame(updateOutputVolume);
                        };
                        
                        source.addEventListener('ended', () => {
                          activeSourcesRef.current.delete(source);
                          
                          if (activeSourcesRef.current.size === 0) {
                              if (stopSpeakingTimeoutRef.current) window.clearTimeout(stopSpeakingTimeoutRef.current);
                              
                              const delay = isTurnCompleteRef.current ? 600 : 2000;
                              
                              stopSpeakingTimeoutRef.current = window.setTimeout(() => {
                                  if (activeSourcesRef.current.size === 0) {
                                      volumeRef.current.output = 0;
                                      setIsSunoSpeaking(false);
                                      isAiSpeakingRef.current = false;
                                  }
                              }, delay);
                          }
                        });

                        const currentTime = ctx.currentTime;
                        let startTime = nextStartTimeRef.current;
                        
                        if (startTime < currentTime) startTime = currentTime;
                        
                        source.start(startTime);
                        activeSourcesRef.current.add(source);
                        
                        nextStartTimeRef.current = startTime + audioBuffer.duration;
                        updateOutputVolume();
                    } catch (err) {
                        console.error("Error processing audio chunk:", err);
                    }
                 });
             }

             // 2. Handle Interruption
             if (serverContent?.interrupted) {
               console.log("Session interrupted");
               processingIdRef.current++;
               
               activeSourcesRef.current.forEach((source) => {
                 try { source.stop(); } catch (e) { /* ignore */ }
               });
               activeSourcesRef.current.clear();
               
               if (stopSpeakingTimeoutRef.current) {
                 window.clearTimeout(stopSpeakingTimeoutRef.current);
                 stopSpeakingTimeoutRef.current = null;
               }

               setIsSunoSpeaking(false);
               isAiSpeakingRef.current = false;
               isTurnCompleteRef.current = true; 
               volumeRef.current.output = 0;

               if (outputAudioContextRef.current) {
                 nextStartTimeRef.current = outputAudioContextRef.current.currentTime;
               }
               
               if (currentAiIdRef.current) {
                 setTranscript(prev => prev.map(t => 
                   t.id === currentAiIdRef.current ? { ...t, isComplete: true } : t
                 ));
                 currentAiIdRef.current = null;
                 aiTextBufferRef.current = "";
               }
             }

            // 3. Handle Turn Complete
            if (serverContent?.turnComplete) {
               isTurnCompleteRef.current = true;
               
               // Finalize the transcript items
               setTranscript(prev => {
                   let newState = prev.map(item => ({...item, isComplete: true}));
                   
                   // TRIGGER SUGGESTIONS ONLY IF MODE IS LEARN AND LAST MSG WAS ASSISTANT
                   if (mode === 'learn') {
                       // Check if the last item is assistant
                       let lastAiIndex = -1;
                        for (let i = newState.length - 1; i >= 0; i--) {
                          if (newState[i].role === 'assistant') {
                            lastAiIndex = i;
                            break;
                          }
                        }

                       if (lastAiIndex !== -1) {
                           // Set loading state immediately so UI can show skeleton
                           newState[lastAiIndex] = {
                               ...newState[lastAiIndex],
                               suggestionsStatus: 'loading'
                           };
                           
                           // Trigger generation
                           generateSuggestions(newState, targetLang, nativeLang);
                       }
                   }
                   
                   return newState;
               });

               currentUserIdRef.current = null;
               currentAiIdRef.current = null;
               userTextBufferRef.current = "";
               aiTextBufferRef.current = "";
            }

            // 4. Handle Text Transcription (Input)
            if (serverContent?.inputTranscription) {
              const text = serverContent.inputTranscription.text;
              userTextBufferRef.current += text;
              
              setTranscript(prev => {
                const newTranscript = [...prev];
                if (currentUserIdRef.current) {
                  const index = newTranscript.findIndex(t => t.id === currentUserIdRef.current);
                  if (index !== -1) {
                    newTranscript[index] = { ...newTranscript[index], text: userTextBufferRef.current };
                    return newTranscript;
                  }
                }
                
                const newId = crypto.randomUUID();
                currentUserIdRef.current = newId;
                newTranscript.push({
                  id: newId,
                  role: 'user',
                  text: userTextBufferRef.current,
                  timestamp: new Date(),
                  isComplete: false
                });
                
                if (currentAiIdRef.current) {
                   const aiIndex = newTranscript.findIndex(t => t.id === currentAiIdRef.current);
                   if (aiIndex !== -1) newTranscript[aiIndex].isComplete = true;
                   currentAiIdRef.current = null;
                   aiTextBufferRef.current = "";
                }
                return newTranscript;
              });
            }
            
            // 5. Handle Text Transcription (Output)
            if (serverContent?.outputTranscription) {
              const text = serverContent.outputTranscription.text;
              aiTextBufferRef.current += text;

              setTranscript(prev => {
                const newTranscript = [...prev];
                if (currentUserIdRef.current) {
                   const userIndex = newTranscript.findIndex(t => t.id === currentUserIdRef.current);
                   if (userIndex !== -1) newTranscript[userIndex].isComplete = true;
                   currentUserIdRef.current = null;
                   userTextBufferRef.current = "";
                }

                if (currentAiIdRef.current) {
                  const index = newTranscript.findIndex(t => t.id === currentAiIdRef.current);
                  if (index !== -1) {
                    newTranscript[index] = { ...newTranscript[index], text: aiTextBufferRef.current };
                    return newTranscript;
                  }
                }

                const newId = crypto.randomUUID();
                currentAiIdRef.current = newId;
                newTranscript.push({
                  id: newId,
                  role: 'assistant',
                  text: aiTextBufferRef.current,
                  timestamp: new Date(),
                  isComplete: false
                });
                return newTranscript;
              });
            }
          },
          onclose: (e) => {
            console.log("Session closed", e);
            isSessionActiveRef.current = false;
            // Don't rely on activeSessionRef here, just cleanup
            setConnectionState(ConnectionState.DISCONNECTED);
            cleanup(); 
          },
          onerror: (e) => {
            console.error("Session Error:", e);
            isSessionActiveRef.current = false;
            cleanup(); 
            setConnectionState(ConnectionState.ERROR);
          }
        }
      });
      sessionPromiseRef.current = sessionPromise;
      // We don't assign to activeSessionRef anymore to force promise usage

    } catch (error) {
      console.error("Connection failed:", error);
      setConnectionState(ConnectionState.ERROR);
    }
  }, [cleanup]);

  return { 
    connect, 
    disconnect, 
    startAudioContext, 
    connectionState, 
    volumeRef, 
    isSunoSpeaking, 
    isGettingReady, 
    transcript
  };
};