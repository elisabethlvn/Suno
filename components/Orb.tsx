import React, { useRef, useEffect } from 'react';
import { VolumeData } from '../types';

interface OrbProps {
  volumeRef: React.MutableRefObject<VolumeData>;
  mode: 'assistant' | 'user' | 'neutral';
}

export const Orb: React.FC<OrbProps> = ({ volumeRef, mode }) => {
  const orbRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef<number | null>(null);

  const isAssistant = mode === 'assistant';
  const isUser = mode === 'user';
  const isActive = isAssistant || isUser;

  useEffect(() => {
    const animate = () => {
      if (orbRef.current && isActive) {
        // Pick volume based on mode
        const volume = isAssistant 
          ? volumeRef.current.output 
          : volumeRef.current.input;
          
        // Scale logic: base 1 + volume boost
        // Input volume (mic) tends to be lower/noisier, might need boost or smoothing
        const boost = isAssistant ? 2.5 : 5.0; 
        const volumeScale = Math.min(volume * boost, 0.6); 
        const scale = 1 + volumeScale;
        
        orbRef.current.style.transform = `scale(${scale})`;
      } else if (orbRef.current && !isActive) {
        orbRef.current.style.transform = 'scale(1)';
      }
      
      animationRef.current = requestAnimationFrame(animate);
    };

    animationRef.current = requestAnimationFrame(animate);

    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [mode, isActive, isAssistant, volumeRef]);
  
  // Theme classes
  const blobColor1 = isUser ? 'bg-indigo-400' : 'bg-orange-300';
  const blobColor2 = isUser ? 'bg-blue-400' : 'bg-yellow-300';
  const blobColor3 = isUser ? 'bg-purple-400' : 'bg-amber-300';
  
  const orbGradient = isUser 
    ? 'from-indigo-500 to-blue-500 shadow-indigo-200' 
    : 'from-orange-400 to-yellow-500 shadow-orange-200';
    
  const innerGradient = isUser
    ? 'from-indigo-300 to-blue-200'
    : 'from-orange-300 to-yellow-200';

  return (
    <div className="relative flex items-center justify-center w-64 h-64">
      {/* Background Glows (Dynamic Colors) */}
      <div className={`absolute top-0 left-10 w-48 h-48 rounded-full mix-blend-multiply filter blur-xl opacity-70 animate-blob transition-colors duration-700 ${blobColor1} ${isActive ? '' : 'hidden'}`}></div>
      <div className={`absolute top-0 right-10 w-48 h-48 rounded-full mix-blend-multiply filter blur-xl opacity-70 animate-blob animation-delay-2000 transition-colors duration-700 ${blobColor2} ${isActive ? '' : 'hidden'}`}></div>
      <div className={`absolute -bottom-8 left-20 w-48 h-48 rounded-full mix-blend-multiply filter blur-xl opacity-70 animate-blob animation-delay-4000 transition-colors duration-700 ${blobColor3} ${isActive ? '' : 'hidden'}`}></div>
      
      {/* Main Orb */}
      <div 
        ref={orbRef}
        className={`relative w-40 h-40 rounded-full bg-gradient-to-br shadow-xl transition-all duration-700 ease-out flex items-center justify-center ${orbGradient} ${isActive ? '' : 'opacity-50 grayscale'}`}
        style={{ transform: 'scale(1)' }}
      >
         {/* Inner highlight/texture */}
         <div className={`w-32 h-32 rounded-full bg-gradient-to-tr opacity-80 backdrop-blur-sm animate-pulse-slow transition-colors duration-700 ${innerGradient}`} />
      </div>
    </div>
  );
};