import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Send,
  Sparkles,
  Trash2,
  Copy,
  Check,
  ArrowRight,
  User as UserIcon,
  History,
  PlusCircle,
  Search,
  X,
  MessageSquare,
  Cpu,
  Mic,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useSocket } from '../../context/SocketContext';
import { useIsMobileLayout } from '../../utils/platform';
import { useLanguage } from '../../context/LanguageContext';
import { speakAsCuteMochi, stopMochiSpeaking } from '../../utils/mochiVoiceEngine';
import { MochiVoiceDialog } from './MochiVoiceDialog';

export type DetectedEmotion = 'happy' | 'sad' | 'tired' | 'angry' | 'focused';

interface AiAction {
  label: string;
  view: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  actions?: AiAction[];
  source?: string;
  emotion?: DetectedEmotion;
  emotionEmoji?: string;
  emotionLabel?: string;
}

interface AiChatSession {
  id: string;
  title: string;
  updatedAt: string;
  lastEmotionEmoji?: string;
  messages: ChatMessage[];
}

interface AiChatboxViewProps {
  onNavigateView?: (view: string) => void;
  onEmotionDetected?: (emotion: DetectedEmotion) => void;
  compact?: boolean;
}

function renderFormattedText(text: string) {
  return text.split('\n').map((line, lineIdx) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
    return (
      <div key={lineIdx} className={line.trim() === '' ? 'h-2' : ''}>
        {parts.map((part, pIdx) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return (
              <strong key={pIdx} className="font-black">
                {part.slice(2, -2)}
              </strong>
            );
          }
          if (part.startsWith('`') && part.endsWith('`')) {
            return (
              <code
                key={pIdx}
                className="px-1.5 py-0.5 mx-0.5 rounded bg-black/25 font-mono text-[11px] border border-white/15"
              >
                {part.slice(1, -1)}
              </code>
            );
          }
          if (part.startsWith('*') && part.endsWith('*')) {
            return (
              <em key={pIdx} className="italic opacity-90">
                {part.slice(1, -1)}
              </em>
            );
          }
          return <React.Fragment key={pIdx}>{part}</React.Fragment>;
        })}
      </div>
    );
  });
}

export const AiChatboxView: React.FC<AiChatboxViewProps> = ({
  onNavigateView,
  onEmotionDetected,
  compact = false,
}) => {
  const { user, token, serverUrl } = useAuth();
  const { theme } = useTheme();
  const { socket } = useSocket();
  const isMobile = useIsMobileLayout();
  const { language, langMeta } = useLanguage();
  const isDarkUi = isMobile || theme.isDark || compact;
  const showDesktopSidebar = !compact && !isMobile;

  const sessionsKey = `ai_chat_sessions_${user?.id || 'guest'}`;

  const [sessions, setSessions] = useState<AiChatSession[]>(() => {
    try {
      const raw = localStorage.getItem(sessionsKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  // Always start a fresh new chat every time the user opens the AI Chatbox / Bubble
  const [activeSessionId, setActiveSessionId] = useState<string>(
    () => `sess_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [currentEmotion, setCurrentEmotion] = useState<{
    emotion: DetectedEmotion;
    emoji: string;
    label: string;
  }>({
    emotion: 'focused',
    emoji: '✨',
    label: 'Lắng nghe cảm xúc tự động',
  });
  const [engineSource, setEngineSource] = useState<string>('local_zero_trust');

  const [isHistoryDrawerOpen, setIsHistoryDrawerOpen] = useState<boolean>(false);
  const [historySearch, setHistorySearch] = useState<string>('');
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Siri-style Cute Voice State
  const [isVoiceReplyOn, setIsVoiceReplyOn] = useState<boolean>(
    () => localStorage.getItem('mochi_voice_reply') !== 'false'
  );
  const [isVoiceDialogOpen, setIsVoiceDialogOpen] = useState<boolean>(false);
  const endRef = useRef<HTMLDivElement>(null);

  // Pre-load voices & clean up speech on unmount
  useEffect(() => {
    try {
      window.speechSynthesis?.getVoices();
    } catch {}
    return () => {
      stopMochiSpeaking();
    };
  }, []);

  const persistSessions = (nextSessions: AiChatSession[]) => {
    const trimmed = nextSessions.slice(0, 35);
    setSessions(trimmed);
    try {
      localStorage.setItem(sessionsKey, JSON.stringify(trimmed));
    } catch {}
  };

  const saveSessionSnapshot = (sessId: string, msgs: ChatMessage[], emotionEmoji?: string) => {
    const firstUserMsg = msgs.find((m) => m.role === 'user');
    if (!firstUserMsg) return;

    const title =
      firstUserMsg.content.length > 42
        ? `${firstUserMsg.content.slice(0, 42)}...`
        : firstUserMsg.content;

    const updatedSession: AiChatSession = {
      id: sessId,
      title,
      updatedAt: new Date().toISOString(),
      lastEmotionEmoji: emotionEmoji || '💬',
      messages: msgs.slice(-60),
    };

    setSessions((prev) => {
      const filtered = prev.filter((s) => s.id !== sessId);
      const next = [updatedSession, ...filtered].slice(0, 35);
      try {
        localStorage.setItem(sessionsKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleStartNewChat = () => {
    setActiveSessionId(`sess_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
    setMessages([]);
    setCurrentEmotion({ emotion: 'focused', emoji: '✨', label: 'Lắng nghe cảm xúc tự động' });
    setIsHistoryDrawerOpen(false);
  };

  const handleLoadSession = (session: AiChatSession) => {
    setActiveSessionId(session.id);
    setMessages(session.messages);
    const lastAi = [...session.messages].reverse().find((m) => m.role === 'assistant' && m.emotionLabel);
    if (lastAi && lastAi.emotion) {
      setCurrentEmotion({
        emotion: lastAi.emotion,
        emoji: lastAi.emotionEmoji || '✨',
        label: lastAi.emotionLabel || 'Lắng nghe cảm xúc tự động',
      });
    }
    setIsHistoryDrawerOpen(false);
  };

  const handleDeleteSession = (sessId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const next = sessions.filter((s) => s.id !== sessId);
    persistSessions(next);
    if (activeSessionId === sessId) {
      handleStartNewChat();
    }
  };

  const handleClearAllHistory = () => {
    if (!confirm('Bạn có chắc muốn xóa toàn bộ lịch sử trò chuyện AI?')) return;
    persistSessions([]);
    handleStartNewChat();
  };

  const sendMessage = async (textToSend?: string) => {
    const cleanText = (textToSend ?? input).trim();
    if (!cleanText || isSending) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: cleanText,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    saveSessionSnapshot(activeSessionId, nextHistory, currentEmotion.emoji);
    setInput('');
    setIsSending(true);

    try {
      const res = await fetch(`${serverUrl}/api/ai/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: cleanText,
          language,
          languageName: langMeta.aiInstructionName,
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      const data = await res.json();
      const detectedEmotion: DetectedEmotion = data?.emotion || 'focused';
      const emotionEmoji = data?.emotionEmoji || '✨';
      const emotionLabel = data?.emotionLabel || 'Cảm nhận: Tập trung công việc';

      if (res.ok && data.reply) {
        setCurrentEmotion({ emotion: detectedEmotion, emoji: emotionEmoji, label: emotionLabel });
        onEmotionDetected?.(detectedEmotion);
        if (data.source) setEngineSource(data.source);

        const assistantMsg: ChatMessage = {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: data.reply,
          actions: Array.isArray(data.actions) ? data.actions : [],
          source: data.source,
          emotion: detectedEmotion,
          emotionEmoji,
          emotionLabel,
          timestamp: data.timestamp || new Date().toISOString(),
        };
        const withReply = [...nextHistory, assistantMsg];
        setMessages(withReply);
        saveSessionSnapshot(activeSessionId, withReply, emotionEmoji);

        // Execute live workspace directives returned by 12-intent MLP
        if (data.statusAction && socket) {
          socket.emit('user:set_status', {
            emoji: data.statusAction.emoji,
            text: data.statusAction.text,
          });
        }
        if (data.autoNavigate && onNavigateView) {
          setTimeout(() => onNavigateView(data.autoNavigate), 900);
        }

        // Text chat stays silent by default — voice reading is reserved for "Hội thoại" mode (or manual tap on "Nghe")
      } else {
        const errMsg: ChatMessage = {
          id: `err_${Date.now()}`,
          role: 'assistant',
          content: `⚠️ ${data?.error || 'Không nhận được phản hồi từ máy chủ AI.'}`,
          timestamp: new Date().toISOString(),
        };
        const withErr = [...nextHistory, errMsg];
        setMessages(withErr);
        saveSessionSnapshot(activeSessionId, withErr);
      }
    } catch {
      const errMsg: ChatMessage = {
        id: `err_${Date.now()}`,
        role: 'assistant',
        content: '⚠️ Không thể kết nối tới Trợ lý AI trên máy chủ. Hãy kiểm tra kết nối mạng.',
        timestamp: new Date().toISOString(),
      };
      const withErr = [...nextHistory, errMsg];
      setMessages(withErr);
      saveSessionSnapshot(activeSessionId, withErr);
    } finally {
      setIsSending(false);
    }
  };

  const handleCopy = (id: string, content: string) => {
    navigator.clipboard?.writeText(content.replace(/\*\*/g, '')).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const handleToggleVoiceReply = () => {
    const next = !isVoiceReplyOn;
    setIsVoiceReplyOn(next);
    localStorage.setItem('mochi_voice_reply', String(next));
    if (!next) {
      stopMochiSpeaking();
    }
  };

  const filteredSessions = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [sessions, historySearch]);

  const renderHistoryContent = () => (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      <div className={`p-3 border-b space-y-2 ${isDarkUi ? 'border-slate-800' : 'border-sky-200'}`}>
        <button
          type="button"
          onClick={handleStartNewChat}
          className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-bold flex items-center justify-center space-x-1.5 shadow-sm transition active:scale-95"
        >
          <PlusCircle className="w-3.5 h-3.5" />
          <span>Cuộc trò chuyện mới</span>
        </button>

        <div className="relative">
          <Search className="w-3.5 h-3.5 opacity-50 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
            placeholder="Tìm trong lịch sử..."
            className={`w-full pl-8 pr-2.5 py-1.5 rounded-xl text-xs border focus:outline-none ${
              isDarkUi
                ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-400 focus:border-indigo-500'
                : 'bg-sky-50 border-sky-200 text-slate-800 focus:border-indigo-400'
            }`}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        <div className="px-2 py-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider opacity-60">
          <span>Lịch sử ({sessions.length})</span>
          {sessions.length > 0 && (
            <button
              type="button"
              onClick={handleClearAllHistory}
              className="text-rose-400 hover:underline normal-case"
            >
              Xóa hết
            </button>
          )}
        </div>

        {filteredSessions.length === 0 ? (
          <div className="py-10 px-3 text-center space-y-1.5 opacity-60">
            <MessageSquare className="w-6 h-6 mx-auto opacity-60" />
            <div className="text-[11px] font-semibold">Chưa có lịch sử chat</div>
          </div>
        ) : (
          filteredSessions.map((sess) => {
            const isCurrent = sess.id === activeSessionId;
            const dateLabel = new Date(sess.updatedAt).toLocaleString('vi-VN', {
              day: '2-digit',
              month: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <div
                key={sess.id}
                onClick={() => handleLoadSession(sess)}
                className={`group cursor-pointer p-2.5 rounded-xl border flex items-center justify-between gap-1.5 transition ${
                  isCurrent
                    ? isDarkUi
                      ? 'bg-indigo-600/25 border-indigo-400/70 text-white'
                      : 'bg-indigo-50 border-indigo-300 text-indigo-950'
                    : isDarkUi
                    ? 'bg-transparent border-transparent hover:bg-slate-800/80 text-slate-300'
                    : 'bg-transparent border-transparent hover:bg-sky-50 text-slate-700'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold truncate flex items-center space-x-1.5">
                    <span>{sess.lastEmotionEmoji || '💬'}</span>
                    <span className="truncate">{sess.title}</span>
                  </div>
                  <div className="text-[10px] opacity-60 mt-0.5">{dateLabel}</div>
                </div>
                <button
                  type="button"
                  onClick={(e) => handleDeleteSession(sess.id, e)}
                  className="p-1 rounded-lg opacity-0 group-hover:opacity-100 hover:text-rose-400 transition shrink-0"
                  title="Xóa"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div
      className={`relative flex-1 flex min-h-0 h-full overflow-hidden ${
        isDarkUi ? 'bg-slate-950 text-slate-100' : 'bg-[#f8fafc] text-slate-800'
      }`}
    >
      {/* Left History Sidebar (Desktop Full-Screen Professional Layout) */}
      {showDesktopSidebar && (
        <aside
          className={`w-64 xl:w-72 border-r flex flex-col shrink-0 ${
            isDarkUi ? 'bg-slate-900/95 border-slate-800' : 'bg-white border-sky-200/80'
          }`}
        >
          {renderHistoryContent()}
        </aside>
      )}

      {/* Main Professional AI Chat Stage */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden relative">
        {/* Top Professional Status Bar */}
        <div
          className={`px-3.5 sm:px-5 py-2.5 border-b flex items-center justify-between gap-2 shrink-0 ${
            isDarkUi ? 'bg-slate-900/95 border-slate-800' : 'bg-white border-sky-200/80'
          }`}
        >
          <div className="flex items-center space-x-2.5 min-w-0">
            {!compact && (
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-500 via-purple-500 to-pink-500 text-white flex items-center justify-center shadow shrink-0">
                <Bot className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center flex-wrap gap-1.5">
                {!compact && <span className="text-sm font-black truncate">Bé Mochi AI</span>}
                {/* Automatic Detected Emotion Pill (Reactive — NOT a manual selector) */}
                <span
                  className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    currentEmotion.emotion === 'sad'
                      ? 'bg-sky-500/15 text-sky-300 border-sky-400/40'
                      : currentEmotion.emotion === 'tired'
                      ? 'bg-amber-500/15 text-amber-300 border-amber-400/40'
                      : currentEmotion.emotion === 'angry'
                      ? 'bg-rose-500/15 text-rose-300 border-rose-400/40'
                      : currentEmotion.emotion === 'happy'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40'
                      : 'bg-indigo-500/15 text-indigo-300 border-indigo-400/40'
                  }`}
                >
                  <span>{currentEmotion.emoji}</span>
                  <span className="truncate max-w-[180px] sm:max-w-[260px]">{currentEmotion.label}</span>
                </span>
              </div>
              {!compact && (
                <div className="text-[10px] opacity-65 flex items-center space-x-1.5 mt-0.5">
                  <Cpu className="w-3 h-3" />
                  <span>
                    {engineSource === 'ollama_local_ai'
                      ? 'Ollama Local LLM (100% nội bộ)'
                      : 'Zero-Trust Local AI • Tự cảm nhận cảm xúc & đa nhiệm'}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Right Header Controls: History/New Chat (Text chat is silent; voice is in Hội thoại) */}
          <div className="flex items-center space-x-1 shrink-0">
            {!showDesktopSidebar && (
              <>
                <button
                  type="button"
                  onClick={() => setIsHistoryDrawerOpen((v) => !v)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center space-x-1 border transition ${
                    isHistoryDrawerOpen
                      ? 'bg-indigo-600 text-white border-indigo-400'
                      : isDarkUi
                      ? 'bg-slate-800 border-slate-700 text-slate-200'
                      : 'bg-sky-50 border-sky-200 text-sky-800'
                  }`}
                >
                  <History className="w-3 h-3" />
                  <span>Lịch sử ({sessions.length})</span>
                </button>
                <button
                  type="button"
                  onClick={handleStartNewChat}
                  className="px-2 py-1 rounded-lg text-[10px] font-bold flex items-center space-x-1 bg-indigo-600 hover:bg-indigo-500 text-white transition"
                >
                  <PlusCircle className="w-3 h-3" />
                  <span>Mới</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Slide-Over History Drawer (Compact / Mobile) */}
        {!showDesktopSidebar && isHistoryDrawerOpen && (
          <div
            className={`absolute inset-x-0 top-[46px] bottom-0 z-30 flex flex-col border-t shadow-2xl ${
              isDarkUi ? 'bg-slate-900/98 border-slate-700' : 'bg-white/98 border-sky-200'
            }`}
          >
            <div className={`px-3 py-2 border-b flex items-center justify-between ${isDarkUi ? 'border-slate-800' : 'border-sky-200'}`}>
              <span className="text-xs font-black">Lịch sử trò chuyện</span>
              <button type="button" onClick={() => setIsHistoryDrawerOpen(false)} className="p-1 rounded-lg hover:bg-slate-500/20">
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderHistoryContent()}
          </div>
        )}

        {/* Messages / Refined Minimal Welcome Stage (Zero preset buttons) */}
        <div className="flex-1 overflow-y-auto scroll-touch px-3.5 sm:px-6 py-4 flex flex-col">
          {messages.length === 0 ? (
            <div className="my-auto max-w-md mx-auto py-8 text-center space-y-3">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-tr from-indigo-500 via-purple-500 to-pink-500 text-white flex items-center justify-center text-3xl shadow-xl shadow-purple-500/25 animate-[bounce_3.5s_ease-in-out_infinite]">
                🐣
              </div>
              <h2 className="text-base sm:text-xl font-black tracking-tight">
                Chào {user?.full_name || 'bạn'}, mình đang lắng nghe...
              </h2>
              <p className="text-xs sm:text-[13px] opacity-65 leading-relaxed">
                Cứ nhắn tự nhiên bất kỳ điều gì — công việc, cảm xúc, câu hỏi hay ghi chú nhanh. Mình sẽ tự hiểu ngữ cảnh và hỗ trợ bạn tinh tế nhất.
              </p>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-4">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                const timeStr = new Date(msg.timestamp).toLocaleTimeString('vi-VN', {
                  hour: '2-digit',
                  minute: '2-digit',
                });

                return (
                  <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                    <div className={`flex items-end gap-2 max-w-[92%] sm:max-w-[82%] ${isUser ? 'flex-row-reverse' : 'flex-row'}`}>
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mb-1 ${
                          isUser
                            ? 'bg-sky-500 text-white'
                            : 'bg-gradient-to-tr from-indigo-500 via-purple-500 to-pink-500 text-white shadow'
                        }`}
                      >
                        {isUser ? <UserIcon className="w-3.5 h-3.5" /> : <span className="text-xs">{msg.emotionEmoji || '🐣'}</span>}
                      </div>

                      <div className="space-y-1.5 min-w-0">
                        <div
                          className={`px-3.5 py-2.5 rounded-2xl text-xs sm:text-[13px] leading-relaxed shadow-sm ${
                            isUser
                              ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-br-md'
                              : isDarkUi
                              ? 'bg-slate-900 border border-slate-800 text-slate-100 rounded-bl-md'
                              : 'bg-white border border-sky-200/80 text-slate-800 rounded-bl-md'
                          }`}
                        >
                          {renderFormattedText(msg.content)}
                        </div>

                        {!isUser && msg.actions && msg.actions.length > 0 && onNavigateView && (
                          <div className="flex flex-wrap gap-1.5">
                            {msg.actions.map((act) => (
                              <button
                                key={act.view + act.label}
                                type="button"
                                onClick={() => onNavigateView(act.view)}
                                className="px-2.5 py-1 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/40 text-indigo-400 text-[11px] font-bold flex items-center space-x-1 transition active:scale-95"
                              >
                                <span>{act.label}</span>
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className={`mt-1 flex items-center space-x-2 text-[10px] opacity-60 ${isUser ? 'pr-9' : 'pl-9'}`}>
                      <span>{timeStr}</span>
                      {!isUser && (
                        <>
                          <button
                            type="button"
                            onClick={() => speakAsCuteMochi(msg.content, msg.emotion || 'focused', { serverUrl, token })}
                            className="inline-flex items-center space-x-0.5 hover:opacity-100 hover:text-pink-400 font-semibold"
                            title="Nghe Bé Mochi đọc câu này"
                          >
                            <Volume2 className="w-3 h-3" />
                            <span>Nghe</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopy(msg.id, msg.content)}
                            className="inline-flex items-center space-x-0.5 hover:opacity-100 font-semibold"
                          >
                            {copiedId === msg.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedId === msg.id ? 'Đã chép' : 'Chép'}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}

              {isSending && (
                <div className="flex items-center space-x-2">
                  <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-indigo-500 to-pink-500 text-white flex items-center justify-center">
                    <Sparkles className="w-3.5 h-3.5 animate-spin" />
                  </div>
                  <div
                    className={`px-3.5 py-2 rounded-2xl rounded-bl-md text-xs font-semibold flex items-center space-x-1.5 ${
                      isDarkUi ? 'bg-slate-900 border border-slate-800 text-indigo-300' : 'bg-white border border-sky-200 text-indigo-700'
                    }`}
                  >
                    <span>Mochi đang lắng nghe & xử lý</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce [animation-delay:-0.3s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-bounce [animation-delay:-0.15s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-pink-400 animate-bounce" />
                  </div>
                </div>
              )}

              <div ref={endRef} />
            </div>
          )}
        </div>

        {/* Full-Focus Siri Voice Conversation Studio */}
        <MochiVoiceDialog
          isOpen={isVoiceDialogOpen}
          onClose={() => setIsVoiceDialogOpen(false)}
          onNavigateView={onNavigateView}
          onEmotionDetected={(em) => onEmotionDetected?.(em)}
          onTranscriptTurn={(turn) => {
            const nowIso = new Date().toISOString();
            const uMsg: ChatMessage = {
              id: `vu_${Date.now()}`,
              role: 'user',
              content: turn.userText,
              timestamp: nowIso,
            };
            const aMsg: ChatMessage = {
              id: `va_${Date.now() + 1}`,
              role: 'assistant',
              content: turn.aiReply,
              actions: turn.actions || [],
              emotion: turn.emotion,
              emotionEmoji: turn.emotionEmoji,
              emotionLabel: turn.emotionLabel,
              timestamp: nowIso,
            };
            setCurrentEmotion({
              emotion: turn.emotion,
              emoji: turn.emotionEmoji,
              label: turn.emotionLabel,
            });
            setMessages((prev) => {
              const next = [...prev, uMsg, aMsg];
              saveSessionSnapshot(activeSessionId, next, turn.emotionEmoji);
              return next;
            });
          }}
        />

        {/* Clean Minimal Composer Bar + Compact Hội Thoại Button */}
        <div
          className={`px-2.5 sm:px-5 py-2 sm:py-3 border-t shrink-0 ${
            isDarkUi ? 'bg-slate-900/95 border-slate-800' : 'bg-white border-sky-200/80'
          }`}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="max-w-3xl mx-auto flex items-center gap-1.5 sm:gap-2"
          >
            <button
              type="button"
              onClick={() => setIsVoiceDialogOpen(true)}
              className="h-9 w-9 sm:w-auto sm:h-10 sm:px-3 rounded-2xl flex items-center justify-center sm:space-x-1.5 shrink-0 transition shadow-md active:scale-95 bg-gradient-to-tr from-pink-500 via-purple-500 to-sky-500 hover:from-pink-400 hover:to-sky-400 text-white font-black text-xs"
              title="Mở chế độ Hội thoại giọng nói trực tiếp với Bé Mochi"
            >
              <Mic className="w-4 h-4" />
              <span className="hidden sm:inline">Hội thoại</span>
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Hỏi bất kỳ điều gì với Bé Mochi AI..."
              className={`flex-1 min-w-0 h-9 sm:h-10 px-3 sm:px-4 rounded-2xl text-xs sm:text-sm focus:outline-none border ${
                isDarkUi
                  ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-400 focus:border-indigo-500'
                  : 'bg-sky-50 border-sky-200 text-slate-800 placeholder:text-sky-500/70 focus:border-indigo-400'
              }`}
            />
            <button
              type="submit"
              disabled={!input.trim() || isSending}
              className="h-9 sm:h-10 px-3 sm:px-4 rounded-2xl bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 hover:from-indigo-400 hover:to-pink-400 text-white font-bold text-xs flex items-center space-x-1.5 shadow-md disabled:opacity-50 active:scale-95 transition shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Gửi</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
