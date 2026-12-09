import React, { useEffect, useRef, useState } from 'react';
import { X, Maximize2, Minimize2, Mic, GripHorizontal, ChevronDown, ChevronLeft } from 'lucide-react';
import { AiChatboxView, DetectedEmotion } from './AiChatboxView';
import { MochiVoiceDialog } from './MochiVoiceDialog';
import { useIsMobileLayout } from '../../utils/platform';

interface FloatingAiBubbleProps {
  onNavigateView: (view: string) => void;
  currentView: string;
}

const CUTE_GREETINGS = [
  'Chào bạn~ Cần Mochi giúp gì hong? ✨',
  'Gõ "Tạo task..." mình làm giúp liền! 🎯',
  'Hôm nay nhớ chấm công nha~ ⏰',
  'Mệt rồi thì vào Chánh Điện 3D nghỉ xíu 🪷',
  'Hỏi mình ai đang online nhé! 💬',
];

/**
 * Animated Cute Kawaii AI Mascot ("Bé Mochi AI") floating on the right edge of the screen
 */
const CuteMochiMascotSvg: React.FC<{ blinking?: boolean; excited?: boolean }> = ({
  blinking = false,
  excited = false,
}) => (
  <svg viewBox="0 0 80 80" className="w-12 h-12 drop-shadow-[0_4px_10px_rgba(168,85,247,0.45)]">
    <defs>
      <linearGradient id="mochiBody" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#fff1f2" />
        <stop offset="50%" stopColor="#f3e8ff" />
        <stop offset="100%" stopColor="#dbeafe" />
      </linearGradient>
      <linearGradient id="mochiVisor" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#312e81" />
        <stop offset="100%" stopColor="#1e1b4b" />
      </linearGradient>
    </defs>

    {/* Cute bouncing antenna with glowing star */}
    <line x1="40" y1="18" x2="40" y2="8" stroke="#c084fc" strokeWidth="3" strokeLinecap="round" />
    <circle cx="40" cy="7" r="4.2" fill="#facc15" stroke="#fef08a" strokeWidth="1.2">
      <animate attributeName="r" values="3.6;4.8;3.6" dur="1.8s" repeatCount="indefinite" />
    </circle>

    {/* Little cute side ear-buds */}
    <circle cx="13" cy="43" r="6" fill="#a855f7" />
    <circle cx="67" cy="43" r="6" fill="#38bdf8" />

    {/* Plump Mochi Robot Head */}
    <rect x="14" y="18" width="52" height="46" rx="22" fill="url(#mochiBody)" stroke="#c084fc" strokeWidth="2.5" />

    {/* Glossy Visor Face Screen */}
    <rect x="21" y="27" width="38" height="24" rx="11" fill="url(#mochiVisor)" />

    {/* Blinking Kawaii Eyes */}
    {blinking ? (
      <>
        <path d="M29 38 Q32 34 35 38" stroke="#67e8f9" strokeWidth="2.6" strokeLinecap="round" fill="none" />
        <path d="M45 38 Q48 34 51 38" stroke="#67e8f9" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      </>
    ) : excited ? (
      <>
        <path d="M29 39 Q32 33 35 39" stroke="#fde047" strokeWidth="2.8" strokeLinecap="round" fill="none" />
        <path d="M45 39 Q48 33 51 39" stroke="#fde047" strokeWidth="2.8" strokeLinecap="round" fill="none" />
      </>
    ) : (
      <>
        <circle cx="32" cy="38" r="3.6" fill="#67e8f9" />
        <circle cx="33.2" cy="36.8" r="1.2" fill="#ffffff" />
        <circle cx="48" cy="38" r="3.6" fill="#67e8f9" />
        <circle cx="49.2" cy="36.8" r="1.2" fill="#ffffff" />
      </>
    )}

    {/* Rosy Cheeks */}
    <ellipse cx="26.5" cy="43" rx="3.2" ry="1.8" fill="#fb7185" opacity="0.85" />
    <ellipse cx="53.5" cy="43" rx="3.2" ry="1.8" fill="#fb7185" opacity="0.85" />

    {/* Cute Smile */}
    <path d="M36 44 Q40 48 44 44" stroke="#f9a8d4" strokeWidth="2.2" strokeLinecap="round" fill="none" />

    {/* Little waving hands */}
    <ellipse cx="16" cy="58" rx="4.5" ry="3.2" fill="#e9d5ff" stroke="#a855f7" strokeWidth="1.5">
      <animateTransform
        attributeName="transform"
        type="rotate"
        values="-12 16 58;14 16 58;-12 16 58"
        dur="1.6s"
        repeatCount="indefinite"
      />
    </ellipse>
    <ellipse cx="64" cy="58" rx="4.5" ry="3.2" fill="#dbeafe" stroke="#38bdf8" strokeWidth="1.5">
      <animateTransform
        attributeName="transform"
        type="rotate"
        values="12 64 58;-14 64 58;12 64 58"
        dur="1.6s"
        repeatCount="indefinite"
      />
    </ellipse>
  </svg>
);

export const FloatingAiBubble: React.FC<FloatingAiBubbleProps> = ({
  onNavigateView,
  currentView,
}) => {
  const isMobile = useIsMobileLayout();
  const [isOpen, setIsOpen] = useState(false);
  const [isVoiceOpen, setIsVoiceOpen] = useState(false);
  const [isHidden, setIsHidden] = useState<boolean>(() => localStorage.getItem('mochi_bubble_hidden') === 'true');
  const [isExpanded, setIsExpanded] = useState(false);

  const toggleHidden = (next: boolean) => {
    setIsHidden(next);
    if (next) setIsOpen(false);
    try {
      localStorage.setItem('mochi_bubble_hidden', String(next));
    } catch {}
  };
  const [isBlinking, setIsBlinking] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [liveEmotion, setLiveEmotion] = useState<DetectedEmotion>('focused');
  const [tipIndex, setTipIndex] = useState(0);
  const [showTip, setShowTip] = useState(true);

  // Draggable position for Floating Bubble (stored as right/bottom offsets in px)
  const [bubblePos, setBubblePos] = useState<{ x: number; y: number }>(() => {
    try {
      const saved = localStorage.getItem('mochi_bubble_pos');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number') return parsed;
      }
    } catch {}
    return { x: 20, y: 24 };
  });

  // Draggable position for Opened Chatbox Window (offset from default right/bottom)
  const [winPos, setWinPos] = useState<{ x: number; y: number }>({ x: 20, y: 96 });
  const bubbleDragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);
  const winDragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const justDraggedBubbleRef = useRef(false);

  const clampBubble = (x: number, y: number) => ({
    x: Math.max(8, Math.min(window.innerWidth - 190, x)),
    y: Math.max(12, Math.min(window.innerHeight - 90, y)),
  });

  const clampWindow = (x: number, y: number, expanded: boolean) => {
    const w = expanded ? 540 : 390;
    const h = expanded ? 660 : 540;
    return {
      x: Math.max(8, Math.min(window.innerWidth - Math.min(w, window.innerWidth - 16), x)),
      y: Math.max(12, Math.min(window.innerHeight - Math.min(h, window.innerHeight - 80), y)),
    };
  };

  useEffect(() => {
    const onResize = () => {
      setBubblePos((p) => clampBubble(p.x, p.y));
      setWinPos((p) => clampWindow(p.x, p.y, isExpanded));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [isExpanded]);

  const onBubblePointerDown = (e: React.PointerEvent) => {
    bubbleDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: bubblePos.x,
      origY: bubblePos.y,
      moved: false,
    };
    const onMove = (ev: PointerEvent) => {
      const d = bubbleDragRef.current;
      if (!d) return;
      const dx = ev.clientX - d.startX;
      const dy = ev.clientY - d.startY;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
        d.moved = true;
      }
      if (d.moved) {
        // Right/Bottom coordinates: moving mouse left increases right-offset
        const next = clampBubble(d.origX - dx, d.origY - dy);
        setBubblePos(next);
      }
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (bubbleDragRef.current?.moved) {
        justDraggedBubbleRef.current = true;
        setTimeout(() => {
          justDraggedBubbleRef.current = false;
        }, 120);
        setBubblePos((curr) => {
          try {
            localStorage.setItem('mochi_bubble_pos', JSON.stringify(curr));
          } catch {}
          return curr;
        });
      }
      bubbleDragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const onWindowHeaderPointerDown = (e: React.PointerEvent) => {
    if (isMobile) return;
    if ((e.target as HTMLElement).closest('button')) return;
    winDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: winPos.x,
      origY: winPos.y,
    };
    const onMove = (ev: PointerEvent) => {
      const d = winDragRef.current;
      if (!d) return;
      const dx = ev.clientX - d.startX;
      const dy = ev.clientY - d.startY;
      setWinPos(clampWindow(d.origX - dx, d.origY - dy, isExpanded));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      winDragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Global Keyboard Shortcut: Ctrl + Shift + M to open Siri Voice Dialog from anywhere
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setIsVoiceOpen((v) => !v);
      } else if (e.key === 'Escape' && isVoiceOpen) {
        setIsVoiceOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isVoiceOpen]);

  // Cute natural eye blink loop every ~3.6 seconds
  useEffect(() => {
    const t = setInterval(() => {
      setIsBlinking(true);
      setTimeout(() => setIsBlinking(false), 180);
    }, 3600);
    return () => clearInterval(t);
  }, []);

  // Rotate cute greeting tooltip every 9 seconds
  useEffect(() => {
    const t = setInterval(() => {
      setTipIndex((i) => (i + 1) % CUTE_GREETINGS.length);
    }, 9000);
    return () => clearInterval(t);
  }, []);

  // Hide floating bubble when already inside full-screen AI Chatbox or Video Call
  if (currentView === 'ai_chat' || currentView === 'video') {
    return null;
  }

  return (
    <>
      {/* Draggable Floating Popover Chat Window */}
      {isOpen && (
        <div
          style={isMobile ? undefined : { right: `${winPos.x}px`, bottom: `${winPos.y}px` }}
          className={`fixed z-50 flex flex-col overflow-hidden rounded-3xl border border-purple-400/60 shadow-[0_20px_60px_rgba(88,28,135,0.45)] ${
            isMobile
              ? 'inset-x-2.5 bottom-20 h-[72vh] max-h-[580px]'
              : isExpanded
              ? 'w-[540px] h-[660px] max-h-[82vh]'
              : 'w-[390px] h-[540px] max-h-[76vh]'
          }`}
        >
          {/* Draggable Mini Window Header Bar */}
          <div
            onPointerDown={onWindowHeaderPointerDown}
            className={`bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-500 px-3.5 py-2 flex items-center justify-between text-white shrink-0 select-none ${
              !isMobile ? 'cursor-grab active:cursor-grabbing' : ''
            }`}
            title={!isMobile ? 'Giữ và kéo để di chuyển khung chatbox' : undefined}
          >
            <div className="flex items-center space-x-2 min-w-0">
              {!isMobile && <GripHorizontal className="w-4 h-4 text-white/75 shrink-0" />}
              <span className="text-base animate-bounce">🐣</span>
              <span className="text-xs font-black tracking-wide truncate">Bé Mochi AI • Trợ Lý Đa Nhiệm</span>
            </div>
            <div className="flex items-center space-x-1 shrink-0">
              <button
                type="button"
                onClick={() => setIsVoiceOpen(true)}
                className="px-2.5 py-1 rounded-xl bg-white/20 hover:bg-white/30 text-white text-[11px] font-black flex items-center space-x-1 transition"
                title="Hội thoại giọng nói trực tiếp (Ctrl + Shift + M)"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Hội thoại</span>
              </button>
              {!isMobile && (
                <button
                  type="button"
                  onClick={() => setIsExpanded((v) => !v)}
                  className="p-1.5 rounded-xl hover:bg-white/20 transition"
                  title={isExpanded ? 'Thu nhỏ khung chat' : 'Mở rộng khung chat'}
                >
                  {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-xl hover:bg-white/20 transition"
                title="Thu gọn thành bong bóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <AiChatboxView
              compact={true}
              onEmotionDetected={(em) => setLiveEmotion(em)}
              onNavigateView={(view) => {
                onNavigateView(view);
                setIsOpen(false);
              }}
            />
          </div>
        </div>
      )}

      {/* Full-Focus Siri Voice Conversation Studio (Ctrl + Shift + M) */}
      <MochiVoiceDialog
        isOpen={isVoiceOpen}
        onClose={() => setIsVoiceOpen(false)}
        onEmotionDetected={(em) => setLiveEmotion(em)}
        onNavigateView={(view) => {
          onNavigateView(view);
          setIsVoiceOpen(false);
          setIsOpen(false);
        }}
      />

      {/* Hidden / Docked Mini Edge Tab (click to restore bubble) */}
      {isHidden ? (
        <button
          type="button"
          onClick={() => toggleHidden(false)}
          className={`fixed z-50 right-0 flex items-center space-x-1 pl-2 pr-1.5 py-2 rounded-l-2xl bg-gradient-to-b from-indigo-600 via-purple-600 to-pink-500 text-white shadow-lg border border-r-0 border-white/25 hover:pr-2.5 transition-all ${
            isMobile ? 'bottom-24' : 'bottom-8'
          }`}
          title="Hiện lại bong bóng Bé Mochi AI"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span className="text-sm">🐣</span>
        </button>
      ) : (
        /* Draggable Floating Cute Animated AI Bubble (Voice button lives inside the bubble!) */
        <div
          onPointerDown={onBubblePointerDown}
          style={{
            right: `${isMobile ? Math.max(8, bubblePos.x) : bubblePos.x}px`,
            bottom: `${isMobile ? Math.max(76, bubblePos.y) : bubblePos.y}px`,
          }}
          className="fixed z-50 flex items-center space-x-2 touch-none select-none cursor-grab active:cursor-grabbing"
        >
          {/* Cute Speech Bubble Tooltip (Desktop / when closed) */}
          {!isOpen && showTip && !isMobile && (
            <div
              onClick={() => {
                if (!justDraggedBubbleRef.current) setIsOpen(true);
              }}
              className="cursor-pointer max-w-[200px] px-3 py-1.5 rounded-2xl rounded-br-sm bg-slate-900/95 border border-purple-400/50 text-purple-100 text-[11px] font-bold shadow-xl backdrop-blur-md flex items-center space-x-1.5 hover:scale-105 transition"
            >
              <span className="truncate">{CUTE_GREETINGS[tipIndex]}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowTip(false);
                }}
                className="text-purple-300 hover:text-white shrink-0"
                title="Ẩn lời nhắc"
              >
                ×
              </button>
            </div>
          )}

          {/* Animated Mascot Button + Discreet Hide-Down Badge */}
          <div className="relative group">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleHidden(true);
              }}
              className="absolute -bottom-1 -left-1 z-20 w-5 h-5 rounded-full bg-slate-900/90 hover:bg-slate-800 border border-white/30 text-slate-200 flex items-center justify-center shadow opacity-85 hover:opacity-100 transition"
              title="Ẩn bong bóng AI xuống cạnh màn hình"
            >
              <ChevronDown className="w-3 h-3" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (!justDraggedBubbleRef.current) setIsOpen((v) => !v);
              }}
              onMouseEnter={() => setIsHovered(true)}
              onMouseLeave={() => setIsHovered(false)}
              className="relative w-15 h-15 sm:w-16 sm:h-16 rounded-full bg-gradient-to-tr from-indigo-600 via-purple-500 to-pink-500 p-1 shadow-[0_8px_28px_rgba(147,51,234,0.55)] hover:shadow-[0_10px_36px_rgba(236,72,153,0.65)] active:scale-90 transition-all duration-300 flex items-center justify-center animate-[bounce_3.2s_ease-in-out_infinite]"
              title="Bấm để mở Bé Mochi AI (Chat & Hội thoại) • Giữ và kéo để di chuyển"
            >
              {/* Soft pulsing aura ring */}
              <span className="pointer-events-none absolute -inset-1 rounded-full bg-gradient-to-tr from-sky-400 via-purple-400 to-pink-400 opacity-40 blur-sm group-hover:opacity-75 transition" />

              <div className="relative w-full h-full rounded-full bg-slate-950/85 border border-white/25 flex items-center justify-center overflow-hidden">
                <CuteMochiMascotSvg
                  blinking={isBlinking || liveEmotion === 'tired'}
                  excited={isHovered || isOpen || liveEmotion === 'happy'}
                />
              </div>

              {/* Online Sparkle Dot */}
              <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-emerald-400 border-2 border-slate-950 flex items-center justify-center text-[8px] font-black text-slate-950 shadow">
                AI
              </span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};
