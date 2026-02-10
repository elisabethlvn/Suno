import React, { useRef, useEffect } from 'react';
import { VolumeData } from '../types';

interface VisualizerProps {
  volumeRef: React.MutableRefObject<VolumeData>;
  isActive: boolean;
}

export const Visualizer: React.FC<VisualizerProps> = ({ volumeRef, isActive }) => {
  const barsRef = useRef<HTMLDivElement[]>([]);

  useEffect(() => {
    const animate = () => {
      if (!isActive) {
         // Reset bars when not active
         barsRef.current.forEach(bar => {
           if(bar) bar.style.height = '4px';
         });
      } else {
        const volume = volumeRef.current.input;
        
        barsRef.current.forEach((bar, i) => {
          if (bar) {
             // Create a wave effect or random jitter based on volume
             // Use Math.random() inside the loop to make bars vary
             const jitter = Math.random() * 0.5 + 0.5;
             const height = Math.max(4, Math.min(32, volume * 100 * jitter));
             bar.style.height = `${height}px`;
          }
        });
      }
      requestAnimationFrame(animate);
    };
    
    const id = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(id);
  }, [isActive, volumeRef]);
  
  return (
    <div className="flex items-end justify-center space-x-1 h-8">
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          ref={el => { if (el) barsRef.current[i] = el; }}
          className={`w-1.5 rounded-full transition-colors duration-200 ${isActive ? 'bg-indigo-500' : 'bg-stone-300'}`}
          style={{ height: '4px', transitionProperty: 'height', transitionDuration: '75ms' }}
        />
      ))}
    </div>
  );
};