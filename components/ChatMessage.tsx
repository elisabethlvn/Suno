import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Languages, Loader2, Sparkles } from 'lucide-react';
import { TranscriptItem, LearningMode } from '../types';
import { LANGUAGES } from '../constants';
import { translateText } from '../utils/translation';

interface ChatMessageProps {
  item: TranscriptItem;
  nativeLang: string;
  targetLang: string;
  index: number;
  shouldPlayTutorial?: boolean;
  mode?: LearningMode;
}

interface SelectedWord {
  word: string;
  translation: string;
  rect: DOMRect;
}

interface Segment {
  segment: string;
  isWordLike?: boolean;
}

export const ChatMessage: React.FC<ChatMessageProps> = ({ item, nativeLang, targetLang, index, shouldPlayTutorial, mode }) => {
  const [fullTranslation, setFullTranslation] = useState<string | null>(null);
  const [isTranslatingFull, setIsTranslatingFull] = useState(false);
  const [selectedWord, setSelectedWord] = useState<SelectedWord | null>(null);
  const [isTranslatingWord, setIsTranslatingWord] = useState(false);
  
  // State for tutorial highlighting
  const [tutorialTargetIndex, setTutorialTargetIndex] = useState<number | null>(null);
  
  const containerRef = useRef<HTMLDivElement>(null);
  const wordRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const hasPlayedTutorialRef = useRef(false);

  // Get ISO code for the target language (the language the message is likely in)
  const langIso = useMemo(() => {
    const l = LANGUAGES.find(l => l.name === targetLang);
    return l?.iso || 'en';
  }, [targetLang]);

  // Segment text into words
  const segments = useMemo<Segment[]>(() => {
    const SafeIntl = Intl as any;
    if (!SafeIntl.Segmenter) {
      // Fallback for browsers without Segmenter (split by space)
      return item.text.split(/(\s+)/).map((s) => ({
        segment: s,
        isWordLike: /\S/.test(s)
      }));
    }
    
    const segmenter = new SafeIntl.Segmenter(langIso, { granularity: 'word' });
    return Array.from(segmenter.segment(item.text)).map((s: any) => ({
      segment: s.segment,
      isWordLike: s.isWordLike
    }));
  }, [item.text, langIso]);

  const handleWordClick = async (e: React.MouseEvent<HTMLSpanElement>, word: string) => {
    e.stopPropagation();
    
    const rect = e.currentTarget.getBoundingClientRect();
    showTranslationTooltip(word, rect);
  };

  const showTranslationTooltip = async (word: string, rect: DOMRect) => {
    setSelectedWord({
      word,
      translation: '...',
      rect
    });
    setIsTranslatingWord(true);

    const translation = await translateText(word, targetLang, nativeLang);
    
    setSelectedWord(prev => {
      if (prev && prev.word === word) {
        return { ...prev, translation };
      }
      return prev;
    });
    setIsTranslatingWord(false);
  };

  const handleFullTranslate = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (fullTranslation) {
      setFullTranslation(null); // Toggle off
      return;
    }

    setIsTranslatingFull(true);
    const translation = await translateText(item.text, targetLang, nativeLang);
    setFullTranslation(translation);
    setIsTranslatingFull(false);
  };

  // Tutorial Animation Logic
  useEffect(() => {
    // Only run if shouldPlayTutorial is true, once the message is complete
    if (shouldPlayTutorial && item.isComplete && !hasPlayedTutorialRef.current && segments.length > 0) {
       hasPlayedTutorialRef.current = true;
       
       const timer = setTimeout(async () => {
           // 1. Find a suitable word (longer than 3 chars, or just any word)
           const candidates = segments
            .map((s, i) => ({ ...s, idx: i }))
            .filter(s => s.isWordLike && s.segment.length > 3);
           
           // Fallback to any word if no long words found
           const fallbackCandidates = segments
            .map((s, i) => ({ ...s, idx: i }))
            .filter(s => s.isWordLike);

           const targets = candidates.length > 0 ? candidates : fallbackCandidates;
           
           if (targets.length === 0) return;
           
           // Pick one in the middle for better visibility
           const target = targets[Math.floor(targets.length / 2)];
           const targetIndex = target.idx;

           // 2. Trigger Highlight Animation via State
           setTutorialTargetIndex(targetIndex);

           // 3. Wait for visual pulse, then show tooltip
           setTimeout(() => {
               const el = wordRefs.current[targetIndex];
               if (el) {
                   const rect = el.getBoundingClientRect();
                   showTranslationTooltip(target.segment, rect);
                   
                   // 4. Clear highlight after a moment
                   setTimeout(() => {
                       setTutorialTargetIndex(null);
                   }, 1000);

                   // 5. Dismiss tooltip after reading time
                   setTimeout(() => {
                       setSelectedWord(prev => {
                           if (prev && prev.word === target.segment) return null;
                           return prev;
                       });
                   }, 5000);
               }
           }, 800);
       }, 1000); // Initial delay after message completion

       return () => clearTimeout(timer);
    }
  }, [item.isComplete, shouldPlayTutorial, segments, nativeLang, targetLang]);

  // Close tooltip on click outside
  useEffect(() => {
    const handleClickOutside = () => setSelectedWord(null);
    window.addEventListener('click', handleClickOutside);
    return () => window.removeEventListener('click', handleClickOutside);
  }, []);

  return (
    <div ref={containerRef} className={`flex flex-col ${item.role === 'user' ? 'items-end' : 'items-start'} mb-6 relative`}>
      <div className={`
        max-w-[85%] rounded-2xl px-4 pt-3 pb-8 text-lg leading-relaxed relative group transition-all duration-200
        ${item.role === 'user' 
          ? 'bg-gradient-to-br from-indigo-500 to-blue-600 text-white rounded-tr-none shadow-md shadow-indigo-100' 
          : 'bg-gradient-to-br from-orange-100 to-amber-100 text-stone-800 rounded-tl-none border border-orange-200 shadow-sm shadow-orange-50'
        }
      `}>
        {/* Main Text Content */}
        <p className="whitespace-pre-wrap break-words">
          {segments.map((seg, i) => {
            if (seg.isWordLike) {
              const isSelected = selectedWord?.word === seg.segment;
              const isTutorialTarget = tutorialTargetIndex === i;
              
              return (
                <span 
                  key={i}
                  ref={el => { wordRefs.current[i] = el; }}
                  onClick={(e) => handleWordClick(e, seg.segment)}
                  className={`
                    inline-block cursor-pointer rounded px-0.5 transition-all duration-300
                    ${item.role === 'user' ? 'hover:bg-indigo-400/50' : 'hover:bg-orange-200'}
                    ${isSelected ? 'bg-yellow-300 text-stone-900 shadow-sm ring-2 ring-yellow-100' : ''}
                    ${isTutorialTarget ? 'scale-110 bg-yellow-300 text-stone-900 shadow-md ring-4 ring-yellow-200/50 -rotate-2 z-10 relative' : ''}
                  `}
                >
                  {seg.segment}
                </span>
              );
            }
            return <span key={i} ref={el => { wordRefs.current[i] = el; }}>{seg.segment}</span>;
          })}
        </p>

        {/* Typing Indicator if incomplete */}
        {!item.isComplete && (
          <span className="inline-block w-1.5 h-1.5 bg-current rounded-full animate-pulse ml-1 opacity-60"/>
        )}

        {/* Full Translation Result */}
        {fullTranslation && (
          <div className={`mt-3 pt-3 border-t text-sm ${item.role === 'user' ? 'border-indigo-400 text-indigo-100' : 'border-orange-200 text-stone-600'}`}>
            <div className="flex items-start gap-2">
               <Languages size={14} className="mt-1 opacity-70 flex-shrink-0" />
               <span className="italic leading-snug">{fullTranslation}</span>
            </div>
          </div>
        )}

        {/* Translate Button (Bottom Right Inside) */}
        {item.isComplete && (
          <button 
            onClick={handleFullTranslate}
            className={`
              absolute bottom-2 right-2 p-1.5 rounded-full transition-all flex items-center justify-center
              ${item.role === 'user' 
                ? 'text-indigo-200 hover:text-white hover:bg-indigo-500' 
                : 'text-orange-400 hover:text-orange-700 hover:bg-orange-200'}
              ${fullTranslation ? 'bg-opacity-20 bg-black' : 'opacity-60 hover:opacity-100'}
            `}
            title={fullTranslation ? "Hide translation" : "Translate message"}
          >
             {isTranslatingFull ? <Loader2 size={16} className="animate-spin" /> : <Languages size={16} />}
          </button>
        )}
      </div>
      
      {/* Suggestions Section (Below Bubble) */}
      {(item.suggestionsStatus === 'loading' || (item.suggestions && item.suggestions.length > 0)) && (
         <div className="mt-2 ml-2 max-w-[90%] flex flex-col gap-2 animate-fade-in">
             <div className="text-[10px] font-bold text-orange-400 uppercase tracking-widest flex items-center gap-1">
                 {item.suggestionsStatus === 'loading' ? <Loader2 size={10} className="animate-spin"/> : <Sparkles size={10} />}
                 You could say...
             </div>
             
             {item.suggestionsStatus === 'loading' ? (
                 // Loading Skeleton
                 <div className="flex flex-wrap gap-2">
                     {[1, 2, 3].map((_, idx) => (
                        <div key={idx} className="bg-white border border-orange-100 shadow-sm rounded-xl px-3 py-2 w-32 h-14 animate-pulse">
                            <div className="h-3 bg-stone-200 rounded w-3/4 mb-2"></div>
                            <div className="h-2 bg-stone-100 rounded w-1/2"></div>
                        </div>
                     ))}
                 </div>
             ) : (
                 // Actual Suggestions
                 <div className="flex flex-wrap gap-2">
                     {item.suggestions?.map((suggestion, idx) => (
                        <div 
                            key={idx}
                            className="bg-white border border-orange-100 shadow-sm rounded-xl px-3 py-2 text-sm text-stone-700 hover:border-orange-300 hover:shadow-md transition-all cursor-default flex flex-col gap-0.5"
                        >
                            <div className="font-bold text-stone-800">{suggestion.text}</div>
                            {suggestion.romanization && (
                                <div className="text-xs text-stone-400 italic">{suggestion.romanization}</div>
                            )}
                            <div className="text-xs text-stone-500">{suggestion.translation}</div>
                        </div>
                     ))}
                 </div>
             )}
         </div>
      )}

      {/* Floating Word Translation Tooltip */}
      {selectedWord && (
        <div 
            className="fixed z-50 bg-stone-900 text-white text-sm px-3 py-2 rounded-lg shadow-xl pointer-events-none animate-fade-in flex flex-col items-center"
            style={{ 
              left: `${selectedWord.rect.left + (selectedWord.rect.width / 2)}px`,
              top: `${selectedWord.rect.bottom + 10}px`,
              transform: 'translateX(-50%)'
            }}
        >
          {/* Arrow */}
          <div className="absolute -top-1.5 w-3 h-3 bg-stone-900 rotate-45"></div>
          
          {/* Content */}
          <div className="font-semibold whitespace-nowrap relative z-10">
            {isTranslatingWord && selectedWord.translation === '...' ? (
              <span className="flex items-center gap-1"><Loader2 size={12} className="animate-spin"/> Translating...</span>
            ) : (
               selectedWord.translation
            )}
          </div>
          <div className="text-[10px] text-stone-400 font-mono mt-0.5 uppercase tracking-wider text-center relative z-10">
            {nativeLang}
          </div>
        </div>
      )}
    </div>
  );
};