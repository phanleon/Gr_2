import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Volume2,
  VolumeX,
  Send,
  Timer,
  CheckCircle2,
  ArrowRight,
  Keyboard,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import {
  playSiriChime,
  SiriRecognitionHandle,
  speakAsCuteMochi,
  startSiriVoiceRecognition,
  stopMochiSpeaking,
  VoiceEmotion,
} from '../../utils/mochiVoiceEngine';
import { zenMusicEngine } from '../../utils/zenMusicEngine';

export interface VoiceActionDirective {
  label: string;
  view: string;
}

export interface ConfirmDmPayload {
  receiverId: string;
  receiverName: string;
  content: string;
}

interface MochiVoiceDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateView?: (view: string) => void;
  onEmotionDetected?: (emotion: VoiceEmotion) => void;
  onTranscriptTurn?: (turn: {
    userText: string;
    aiReply: string;
    emotion: VoiceEmotion;
    emotionEmoji: string;
    emotionLabel: string;
    actions?: VoiceActionDirective[];
  }) => void;
}

/**
 * Ultra-Fast Minimalist Logo-Only 1-on-1 Voice Conversation Studio
 * - Opens immediately into fluid continuous voice conversation
 * - Clean centered Brand Logo with voice-reactive glow (NO "Đang nghe..." / clutter text!)
 * - Sub-second response turnaround + instant tap-logo Barge-In
 */
export const MochiVoiceDialog: React.FC<MochiVoiceDialogProps> = ({
  isOpen,
  onClose,
  onNavigateView,
  onEmotionDetected,
  onTranscriptTurn,
}) => {
  const { token, serverUrl } = useAuth();
  const { socket } = useSocket();

  const [isListening, setIsListening] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);

  const [lastAiReply, setLastAiReply] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [actions, setActions] = useState<VoiceActionDirective[]>([]);
  const [pendingDm, setPendingDm] = useState<ConfirmDmPayload | null>(null);
  const [activeTimer, setActiveTimer] = useState<{ label: string; remainingSec: number } | null>(null);
  const [zenPlaying, setZenPlaying] = useState(false);
  const [showQuickInput, setShowQuickInput] = useState(false);
  const [fallbackInput, setFallbackInput] = useState('');

  const recRef = useRef<SiriRecognitionHandle | null>(null);
  const historyRef = useRef<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const isOpenRef = useRef(isOpen);
  const isThinkingRef = useRef(isThinking);
  const isSpeakingRef = useRef(isSpeaking);

  useEffect(() => { isOpenRef.current = isOpen; }, [isOpen]);
  useEffect(() => { isThinkingRef.current = isThinking; }, [isThinking]);
  useEffect(() => { isSpeakingRef.current = isSpeaking; }, [isSpeaking]);

  // Smooth aura decay
  useEffect(() => {
    const id = setInterval(() => {
      setMicLevel((prev) => (prev > 0.04 ? prev * 0.76 : 0));
    }, 80);
    return () => clearInterval(id);
  }, []);

  // Countdown timer
  useEffect(() => {
    if (!activeTimer) return;
    if (activeTimer.remainingSec <= 0) {
      playSiriChime('timer');
      if (!voiceMuted) {
        speakAsCuteMochi(`Hết giờ ${activeTimer.label} rồi nha!`, 'happy', { serverUrl, token });
      }
      setActiveTimer(null);
      return;
    }
    const id = setTimeout(() => {
      setActiveTimer((prev) => (prev ? { ...prev, remainingSec: prev.remainingSec - 1 } : null));
    }, 1000);
    return () => clearTimeout(id);
  }, [activeTimer, voiceMuted, serverUrl, token]);

  const stopListeningInternal = () => {
    recRef.current?.stop();
    recRef.current = null;
    setIsListening(false);
    setMicLevel(0);
  };

  const sendUtterance = async (text: string) => {
    const clean = text.trim();
    if (!clean) return;

    stopListeningInternal();
    setVoiceError(null);
    setIsThinking(true);
    setPendingDm(null);

    try {
      const res = await fetch(`${serverUrl}/api/ai/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: clean,
          history: historyRef.current.slice(-6),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.reply) {
        setVoiceError(data?.error || 'Không nhận được phản hồi.');
        setIsThinking(false);
        return;
      }

      const detectedEmotion: VoiceEmotion = data.emotion || 'focused';
      const replyText: string = data.reply;

      setLastAiReply(replyText);
      setActions(Array.isArray(data.actions) ? data.actions : []);
      onEmotionDetected?.(detectedEmotion);

      historyRef.current = [
        ...historyRef.current.slice(-8),
        { role: 'user', content: clean },
        { role: 'assistant', content: replyText },
      ];

      onTranscriptTurn?.({
        userText: clean,
        aiReply: replyText,
        emotion: detectedEmotion,
        emotionEmoji: data.emotionEmoji || '✨',
        emotionLabel: data.emotionLabel || '✨',
        actions: data.actions,
      });

      if (data.statusAction && socket) {
        socket.emit('user:set_status', {
          emoji: data.statusAction.emoji,
          text: data.statusAction.text,
        });
      }

      if (data.timerAction?.minutes) {
        setActiveTimer({
          label: data.timerAction.label || 'Hẹn giờ',
          remainingSec: Math.max(10, Math.round(data.timerAction.minutes * 60)),
        });
      }

      if (data.confirmDmAction?.receiverId) {
        setPendingDm(data.confirmDmAction);
      }

      if (data.relaxAction === 'zen_music') {
        zenMusicEngine.setVolume(0.2);
        zenMusicEngine.start('hoa_sen_an_lac');
        setZenPlaying(true);
      }

      if (data.autoNavigate && onNavigateView) {
        setTimeout(() => {
          onNavigateView(data.autoNavigate);
          handleClose();
        }, 900);
      }

      // Speak immediately -> resume listening within 80ms for seamless fluid 1-on-1 dialogue!
      if (!voiceMuted) {
        speakAsCuteMochi(replyText, detectedEmotion, {
          serverUrl,
          token,
          onStart: () => setIsSpeaking(true),
          onEnd: () => {
            setIsSpeaking(false);
            if (isOpenRef.current && !data.autoNavigate && !data.confirmDmAction) {
              setTimeout(() => {
                if (isOpenRef.current && !isThinkingRef.current) {
                  beginListening();
                }
              }, 80);
            }
          },
        });
      } else if (isOpenRef.current && !data.autoNavigate) {
        setTimeout(() => {
          if (isOpenRef.current) beginListening();
        }, 120);
      }
    } catch {
      setVoiceError('Mất kết nối máy chủ.');
    } finally {
      setIsThinking(false);
    }
  };

  const beginListening = () => {
    stopMochiSpeaking();
    setIsSpeaking(false);
    setVoiceError(null);
    setIsListening(true);

    const handle = startSiriVoiceRecognition({
      onInterim: () => {},
      onFinal: (finalText) => {
        sendUtterance(finalText);
      },
      onSpeechPulse: (lvl) => setMicLevel(lvl),
      onError: (errMsg) => {
        setVoiceError(errMsg);
        stopListeningInternal();
      },
      onEnd: (hadSpeech) => {
        setIsListening(false);
        setMicLevel(0);
        if (!hadSpeech && isOpenRef.current && !isThinkingRef.current && !isSpeakingRef.current) {
          setTimeout(() => {
            if (isOpenRef.current && !isThinkingRef.current && !isSpeakingRef.current) {
              beginListening();
            }
          }, 120);
        }
      },
    });
    recRef.current = handle;
  };

  useEffect(() => {
    if (isOpen) {
      beginListening();
    } else {
      stopListeningInternal();
      stopMochiSpeaking();
      setIsSpeaking(false);
      if (zenPlaying) {
        zenMusicEngine.stop();
        setZenPlaying(false);
      }
    }
    return () => {
      stopListeningInternal();
      stopMochiSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleClose = () => {
    stopListeningInternal();
    stopMochiSpeaking();
    if (zenPlaying) {
      zenMusicEngine.stop();
      setZenPlaying(false);
    }
    playSiriChime('end');
    onClose();
  };

  const handleConfirmSendDm = () => {
    if (!pendingDm || !socket) return;
    socket.emit('chat:send_direct_message', {
      receiverId: pendingDm.receiverId,
      content: pendingDm.content,
    });
    const name = pendingDm.receiverName;
    setPendingDm(null);
    if (!voiceMuted) {
      speakAsCuteMochi(`Đã gửi cho ${name} rồi nhé!`, 'happy', {
        serverUrl,
        token,
        onEnd: () => {
          if (isOpenRef.current) beginListening();
        },
      });
    }
  };

  if (!isOpen) return null;

  const logoScale = isSpeaking ? 1.09 : isListening ? 1 + micLevel * 0.22 : 1;

  return (
    <div className="fixed inset-0 z-[80] bg-[#04091a]/95 backdrop-blur-2xl text-white flex flex-col items-center justify-between p-5 animate-fade-in">
      {/* Minimal Top-Right Close & Mute Controls Only */}
      <div className="w-full max-w-xl flex items-center justify-end space-x-2">
        {activeTimer && (
          <div className="mr-auto px-3 py-1 rounded-full bg-indigo-500/25 border border-indigo-400/40 text-xs font-mono font-bold text-amber-300 flex items-center space-x-1.5">
            <Timer className="w-3.5 h-3.5" />
            <span>
              {String(Math.floor(activeTimer.remainingSec / 60)).padStart(2, '0')}:
              {String(activeTimer.remainingSec % 60).padStart(2, '0')}
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={() => setShowQuickInput((v) => !v)}
          className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition"
          title="Nhập nhanh bằng bàn phím"
        >
          <Keyboard className="w-4 h-4 text-slate-300" />
        </button>
        <button
          type="button"
          onClick={() => {
            const next = !voiceMuted;
            setVoiceMuted(next);
            if (next) {
              stopMochiSpeaking();
              setIsSpeaking(false);
            }
          }}
          className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition"
          title={voiceMuted ? 'Bật tiếng' : 'Tắt tiếng'}
        >
          {voiceMuted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-sky-300" />}
        </button>
        <button
          type="button"
          onClick={handleClose}
          className="p-2 rounded-full bg-white/10 hover:bg-rose-500/35 transition"
          title="Đóng"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Pure Minimalist Brand Logo Centerpiece (No "Đang nghe..." text!) */}
      <div className="flex-1 flex flex-col items-center justify-center space-y-6 max-w-lg w-full text-center">
        <button
          type="button"
          onClick={() => {
            // Instant Barge-In: tap logo to interrupt AI & talk immediately
            beginListening();
          }}
          className="relative w-44 h-44 sm:w-52 sm:h-52 rounded-full flex items-center justify-center focus:outline-none"
          aria-label="Secure Workspace AI"
        >
          {/* Voice-Reactive Glowing Aura */}
          <span
            className={`absolute inset-0 rounded-full blur-2xl transition-all duration-200 ${
              isSpeaking
                ? 'bg-gradient-to-tr from-sky-400 via-indigo-500 to-cyan-300 opacity-85 animate-pulse'
                : isThinking
                ? 'bg-gradient-to-tr from-amber-400 via-sky-400 to-indigo-500 opacity-75 animate-spin [animation-duration:3s]'
                : 'bg-gradient-to-tr from-sky-500 via-blue-600 to-indigo-500 opacity-55'
            }`}
            style={{ transform: `scale(${logoScale * 1.12})` }}
          />

          {/* Brand Logo */}
          <div
            className="relative w-36 h-36 sm:w-40 sm:h-40 rounded-full overflow-hidden border-2 border-sky-300/45 shadow-[0_0_50px_rgba(14,165,233,0.45)] transition-transform duration-150"
            style={{ transform: `scale(${logoScale})` }}
          >
            <img src="/app-icon.png" alt="SW AI" className="w-full h-full object-cover" />
          </div>
        </button>

        {/* Clean Subtle Reply Caption (Only when AI responds) */}
        {lastAiReply && (
          <div className="px-4 py-2.5 rounded-2xl bg-white/5 border border-white/10 text-xs sm:text-sm text-sky-100/90 leading-relaxed max-w-md whitespace-pre-line">
            {lastAiReply.replace(/\*\*/g, '')}
          </div>
        )}

        {/* Safe 1-Tap DM Confirmation Card if triggered */}
        {pendingDm && (
          <div className="w-full max-w-sm p-3.5 rounded-2xl bg-slate-900/95 border border-sky-400/50 text-left space-y-2.5">
            <div className="text-xs font-bold text-sky-300">Gửi tin nhắn cho {pendingDm.receiverName}:</div>
            <div className="text-xs text-slate-200 bg-slate-800 px-3 py-2 rounded-xl">“{pendingDm.content}”</div>
            <div className="flex justify-end space-x-2">
              <button type="button" onClick={() => setPendingDm(null)} className="px-3 py-1 rounded-lg bg-white/10 text-xs font-bold">Hủy</button>
              <button type="button" onClick={handleConfirmSendDm} className="px-3.5 py-1 rounded-lg bg-sky-500 text-xs font-black flex items-center space-x-1">
                <CheckCircle2 className="w-3.5 h-3.5" /><span>Gửi ngay</span>
              </button>
            </div>
          </div>
        )}

        {actions.length > 0 && onNavigateView && (
          <div className="flex flex-wrap justify-center gap-1.5">
            {actions.map((act) => (
              <button
                key={act.view + act.label}
                type="button"
                onClick={() => { onNavigateView(act.view); handleClose(); }}
                className="px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-xs font-bold flex items-center space-x-1"
              >
                <span>{act.label}</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            ))}
          </div>
        )}

        {voiceError && (
          <div className="px-3 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-xs text-rose-200">
            {voiceError}
          </div>
        )}
      </div>

      {/* Optional Quick Keyboard Input (Hidden by default for pure clean Logo screen) */}
      <div className="w-full max-w-md min-h-[42px]">
        {showQuickInput && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!fallbackInput.trim() || isThinking) return;
              const txt = fallbackInput;
              setFallbackInput('');
              sendUtterance(txt);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={fallbackInput}
              onChange={(e) => setFallbackInput(e.target.value)}
              placeholder="Nhập nhanh..."
              className="flex-1 px-4 py-2 rounded-full bg-white/10 border border-white/20 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
            />
            <button type="submit" disabled={!fallbackInput.trim() || isThinking} className="p-2.5 rounded-full bg-sky-500 text-white disabled:opacity-50">
              <Send className="w-4 h-4" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
