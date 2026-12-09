import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Paperclip,
  Smile,
  PhoneCall,
  Video,
  ArrowLeft,
  Download,
  File,
  Reply,
  X,
  Palette,
  Sparkles,
  Check,
  CheckCheck,
  ThumbsUp,
  Image as ImageIcon,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { ColleagueInfo } from './ColleaguesDirectoryView';

export interface UserCustomStatus {
  emoji: string;
  text: string;
  updatedAt?: string;
}

interface DirectMessengerViewProps {
  peer: ColleagueInfo;
  peerStatus?: UserCustomStatus;
  onBack?: () => void;
  onStartDirectCall: (colleague: ColleagueInfo, callType: 'voice' | 'video') => void;
  isMobile?: boolean;
}

const QUICK_REACTIONS = ['❤️', '😂', '😮', '😢', '😡', '👍', '🔥'];

const EMOJI_CATEGORIES: { label: string; icon: string; emojis: string[] }[] = [
  {
    label: 'Hay dùng',
    icon: '⭐',
    emojis: ['😀', '😂', '🤣', '😍', '🥰', '😎', '🥳', '😭', '😱', '🤯', '🙏', '👍', '❤️', '🔥', '💯', '🎉', '👏', '🫡', '🤝', '✨'],
  },
  {
    label: 'Cảm xúc',
    icon: '😊',
    emojis: ['😊', '😁', '😅', '😉', '😌', '😏', '😴', '🤤', '🤒', '🤕', '😡', '🤬', '🥺', '😳', '🤪', '🤩', '😇', '🫠', '🫣', '🤭'],
  },
  {
    label: 'Công việc',
    icon: '💼',
    emojis: ['💻', '📱', '📊', '📈', '📝', '📌', '✅', '🚀', '⚡', '🐛', '🔧', '🛡️', '📅', '⏰', '☕', '🧋', '🏆', '🎯', '💡', '📣'],
  },
  {
    label: 'Cử chỉ',
    icon: '👋',
    emojis: ['👋', '👌', '✌️', '🤞', '🤟', '🤙', '💪', '🙌', '🫶', '👊', '✊', '🤛', '🤜', '💅', '👀', '🧠', '🫀', '💐', '🌹', '🪷'],
  },
];

interface MemePreset {
  id: string;
  emoji: string;
  topText: string;
  bottomText: string;
  gradient: string;
  tag: string;
}

const MEME_PRESETS: MemePreset[] = [
  { id: 'm1', emoji: '🫡', topText: 'OK SẾP!', bottomText: 'LÀM LIỀN NGAY VÀ LUÔN', gradient: 'from-sky-500 via-blue-600 to-indigo-700', tag: 'Công sở' },
  { id: 'm2', emoji: '😱', topText: 'DEADLINE DÍ', bottomText: 'CHẠY KHÔNG KỊP THỞ!', gradient: 'from-rose-500 via-red-600 to-orange-600', tag: 'Deadline' },
  { id: 'm3', emoji: '☕', topText: 'CÀ PHÊ ĐẾN RỒI', bottomText: 'HỒI SINH 100% NĂNG LƯỢNG', gradient: 'from-amber-600 via-orange-600 to-yellow-700', tag: 'Chill' },
  { id: 'm4', emoji: '🐛', topText: 'FIX 1 BUG...', bottomText: 'ĐẺ RA THÊM 3 BUG MỚI', gradient: 'from-fuchsia-600 via-purple-700 to-indigo-800', tag: 'Dev' },
  { id: 'm5', emoji: '🔥', topText: 'ĐỈNH NÓC', bottomText: 'KỊCH TRẦN BAY PHẤP PHỚI!', gradient: 'from-orange-500 via-rose-500 to-pink-600', tag: 'Hype' },
  { id: 'm6', emoji: '🧋', topText: 'TRÀ SỮA KHÔNG?', bottomText: 'ORDER CHUNG CHO ĐỠ BUỒN', gradient: 'from-pink-500 via-rose-400 to-amber-400', tag: 'Ăn uống' },
  { id: 'm7', emoji: '🪷', topText: 'TĨNH TÂM LẠI', bottomText: 'HÍT THỞ SÂU ĐỪNG QUẠU', gradient: 'from-amber-500 via-yellow-600 to-emerald-600', tag: 'Thiền' },
  { id: 'm8', emoji: '🏃', topText: '17:30 RỒI!', bottomText: 'TAN CA THÔI ANH EM ƠI', gradient: 'from-emerald-500 via-teal-600 to-cyan-700', tag: 'Tan ca' },
  { id: 'm9', emoji: '💯', topText: 'CHỐT ĐƠN!', bottomText: '10 ĐIỂM KHÔNG CÓ NHƯNG', gradient: 'from-violet-500 via-indigo-600 to-sky-600', tag: 'Chốt' },
  { id: 'm10', emoji: '🤣', topText: 'CƯỜI XỈU', bottomText: 'KHÔNG NHẶT ĐƯỢC MỒM', gradient: 'from-yellow-400 via-amber-500 to-orange-500', tag: 'Hài' },
  { id: 'm11', emoji: '🚀', topText: 'GÉT GÔ!', bottomText: 'CHIẾN HẾT MÌNH NÀO', gradient: 'from-cyan-500 via-sky-600 to-blue-700', tag: 'Động lực' },
  { id: 'm12', emoji: '🔧', topText: 'ĐỢI MÌNH XÍU', bottomText: 'ĐANG XỬ LÝ NGAY ĐÂY...', gradient: 'from-slate-600 via-slate-700 to-indigo-800', tag: 'Support' },
];

const BIG_STICKERS = [
  { emoji: '🐶', label: 'Gâu gâu!' },
  { emoji: '🐱', label: 'Meo meo~' },
  { emoji: '🐼', label: 'Hết pin rồi' },
  { emoji: '🦊', label: 'Khôn đấy!' },
  { emoji: '🐸', label: 'Hóng hớt' },
  { emoji: '🦄', label: 'Lung linh' },
  { emoji: '👻', label: 'Hù nè!' },
  { emoji: '🤖', label: 'Beep boop' },
  { emoji: '🎉', label: 'Chúc mừng!' },
  { emoji: '❤️‍🔥', label: 'Yêu quá!' },
  { emoji: '🙏', label: 'Cảm ơn nhiều' },
  { emoji: '😴', label: 'Đi ngủ đây' },
];

const CHAT_THEMES = [
  { id: 'messenger', name: 'Messenger Blue', bubble: 'from-sky-500 to-blue-600', swatch: 'bg-blue-500' },
  { id: 'violet', name: 'Tím Mộng Mơ', bubble: 'from-violet-500 to-fuchsia-600', swatch: 'bg-purple-500' },
  { id: 'emerald', name: 'Xanh Ngọc', bubble: 'from-emerald-500 to-teal-600', swatch: 'bg-emerald-500' },
  { id: 'rose', name: 'Hoàng Hôn', bubble: 'from-rose-500 to-orange-500', swatch: 'bg-rose-500' },
  { id: 'amber', name: 'Vàng Thiền', bubble: 'from-amber-500 to-yellow-600', swatch: 'bg-amber-500' },
];

const MEME_GRADIENTS = [
  'from-sky-500 via-blue-600 to-indigo-700',
  'from-rose-500 via-red-600 to-orange-600',
  'from-fuchsia-600 via-purple-700 to-indigo-800',
  'from-emerald-500 via-teal-600 to-cyan-700',
  'from-amber-500 via-orange-500 to-rose-500',
];

function parseMeta(raw: any): any {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function isPureEmoji(str: string): boolean {
  const trimmed = str.trim();
  if (!trimmed || trimmed.length > 12) return false;
  // Matches 1-3 emoji characters without letters/digits
  return /^[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\u200D\s]+$/u.test(trimmed);
}

function isImageFile(name?: string): boolean {
  if (!name) return false;
  return /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(name);
}

export const DirectMessengerView: React.FC<DirectMessengerViewProps> = ({
  peer,
  peerStatus,
  onBack,
  onStartDirectCall,
  isMobile = false,
}) => {
  const { user, token, serverUrl } = useAuth();
  const { socket } = useSocket();

  const [messages, setMessages] = useState<any[]>([]);
  const [inputText, setInputText] = useState('');
  const [isPeerTyping, setIsPeerTyping] = useState(false);
  const [peerSeenAt, setPeerSeenAt] = useState<string | null>(null);
  const [replyTarget, setReplyTarget] = useState<{ id: string; senderName: string; preview: string } | null>(null);
  const [activeReactionMsgId, setActiveReactionMsgId] = useState<string | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<'none' | 'emoji' | 'meme' | 'theme'>('none');
  const [emojiTabIdx, setEmojiTabIdx] = useState(0);
  const [memeTab, setMemeTab] = useState<'presets' | 'stickers' | 'custom'>('presets');
  const [chatThemeId, setChatThemeId] = useState<string>(() => localStorage.getItem('dm_chat_theme') || 'messenger');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Custom Meme Maker state
  const [customMemeEmoji, setCustomMemeEmoji] = useState('😎');
  const [customMemeTop, setCustomMemeTop] = useState('KHI CODE CHẠY');
  const [customMemeBottom, setCustomMemeBottom] = useState('KHÔNG 1 LỖI NÀO!');
  const [customMemeGrad, setCustomMemeGrad] = useState(MEME_GRADIENTS[0]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const typingTimeoutRef = useRef<any>(null);
  const isTypingSentRef = useRef<boolean>(false);

  const activeTheme = CHAT_THEMES.find((t) => t.id === chatThemeId) || CHAT_THEMES[0];

  // Fetch DM history & subscribe to real-time Messenger events
  useEffect(() => {
    if (!socket || !peer?.id) return;

    setMessages([]);
    setIsPeerTyping(false);
    setPeerSeenAt(null);
    setReplyTarget(null);
    setActiveDrawer('none');

    socket.emit('chat:get_history', { peerId: peer.id });
    socket.emit('chat:mark_seen', { peerId: peer.id });

    const handleHistory = (payload: any) => {
      if (payload.peerId === peer.id) {
        setMessages(payload.messages || []);
      }
    };

    const handleDirectMessage = (msg: any) => {
      const isThisConversation =
        (msg.sender_id === peer.id && msg.receiver_id === user?.id) ||
        (msg.sender_id === user?.id && msg.receiver_id === peer.id);
      if (!isThisConversation) return;

      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });

      if (msg.sender_id === peer.id) {
        setIsPeerTyping(false);
        socket.emit('chat:mark_seen', { peerId: peer.id });
      }
    };

    const handleTyping = (payload: any) => {
      if (payload.peerId === peer.id) {
        setIsPeerTyping(Boolean(payload.isTyping));
      }
    };

    const handleSeen = (payload: any) => {
      if (payload.peerId === peer.id) {
        setPeerSeenAt(payload.seenAt || new Date().toISOString());
      }
    };

    const handleReacted = ({ messageId, reactions }: any) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, reactions } : m))
      );
    };

    socket.on('chat:history', handleHistory);
    socket.on('chat:direct_message', handleDirectMessage);
    socket.on('chat:typing', handleTyping);
    socket.on('chat:seen', handleSeen);
    socket.on('chat:message_reacted', handleReacted);

    return () => {
      if (isTypingSentRef.current) {
        socket.emit('chat:typing', { peerId: peer.id, isTyping: false });
        isTypingSentRef.current = false;
      }
      socket.off('chat:history', handleHistory);
      socket.off('chat:direct_message', handleDirectMessage);
      socket.off('chat:typing', handleTyping);
      socket.off('chat:seen', handleSeen);
      socket.off('chat:message_reacted', handleReacted);
    };
  }, [socket, peer.id, user?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isPeerTyping]);

  const emitTypingState = (typing: boolean) => {
    if (!socket) return;
    if (typing && !isTypingSentRef.current) {
      socket.emit('chat:typing', { peerId: peer.id, isTyping: true });
      isTypingSentRef.current = true;
    }
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    if (typing) {
      typingTimeoutRef.current = setTimeout(() => {
        socket.emit('chat:typing', { peerId: peer.id, isTyping: false });
        isTypingSentRef.current = false;
      }, 2200);
    } else if (isTypingSentRef.current) {
      socket.emit('chat:typing', { peerId: peer.id, isTyping: false });
      isTypingSentRef.current = false;
    }
  };

  const sendDirect = (content: string, extraMeta?: any) => {
    if (!socket) return;
    const fileMetadata =
      extraMeta || replyTarget
        ? {
            ...(extraMeta || {}),
            ...(replyTarget ? { replyTo: replyTarget } : {}),
          }
        : undefined;

    socket.emit('chat:send_direct_message', {
      receiverId: peer.id,
      content,
      fileMetadata,
    });
    setReplyTarget(null);
    emitTypingState(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    sendDirect(inputText.trim());
    setInputText('');
    setActiveDrawer('none');
  };

  const handleSendMeme = (meme: { emoji: string; topText: string; bottomText: string; gradient: string }) => {
    sendDirect(`[Meme] ${meme.topText} ${meme.bottomText}`.trim(), {
      kind: 'meme',
      meme,
    });
    setActiveDrawer('none');
  };

  const handleSendSticker = (sticker: { emoji: string; label: string }) => {
    sendDirect(sticker.emoji, {
      kind: 'sticker',
      sticker,
    });
    setActiveDrawer('none');
  };

  const handleToggleReaction = (messageId: string, emoji: string) => {
    if (!socket) return;
    socket.emit('chat:react_message', {
      messageId,
      emoji,
      peerId: peer.id,
    });
    setActiveReactionMsgId(null);
  };

  // Chunked file / image upload
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !socket) return;

    setUploadProgress(5);
    const CHUNK_SIZE = 10 * 1024 * 1024;
    const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
    const uploadId = `upl_dm_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    try {
      const fileBuffer = await file.arrayBuffer();
      const hashBuffer = await crypto.subtle.digest('SHA-256', fileBuffer);
      const sha256Hex = Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');

      let finalFileMeta: any = null;
      for (let i = 0; i < totalChunks; i++) {
        const start = i * CHUNK_SIZE;
        const end = Math.min(start + CHUNK_SIZE, file.size);
        const bytes = new Uint8Array(await file.slice(start, end).arrayBuffer());
        let binary = '';
        for (let j = 0; j < bytes.byteLength; j++) binary += String.fromCharCode(bytes[j]);

        const res = await fetch(`${serverUrl}/api/upload/chunk`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            uploadId,
            chunkIndex: i,
            totalChunks,
            fileName: file.name,
            fileTotalSize: file.size,
            sha256: sha256Hex,
            chunkBase64: btoa(binary),
          }),
        });
        const data = await res.json();
        setUploadProgress(data.progress || Math.round(((i + 1) / totalChunks) * 100));
        if (data.completed && data.file) {
          finalFileMeta = data.file;
        }
      }

      if (finalFileMeta) {
        sendDirect(isImageFile(file.name) ? `🖼️ Đã gửi ảnh: ${file.name}` : `📎 Đã gửi tệp: ${file.name}`, {
          ...finalFileMeta,
          kind: isImageFile(file.name) ? 'image' : 'file',
        });
      }
    } catch (err) {
      console.error('[DirectMessenger] File upload error:', err);
    } finally {
      setUploadProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const lastMyMessageId = [...messages].reverse().find((m) => m.sender_id === user?.id)?.id;

  return (
    <div
      className={`flex-1 flex flex-col h-full min-h-0 overflow-hidden ${
        isMobile ? 'bg-slate-950 text-slate-100' : 'bg-white/95 text-slate-800'
      }`}
    >
      {/* Messenger Top Header */}
      <div
        className={`px-3 sm:px-4 py-2.5 border-b flex items-center justify-between gap-2 shrink-0 ${
          isMobile ? 'bg-slate-900 border-slate-800' : 'bg-white border-sky-200/80'
        }`}
      >
        <div className="flex items-center space-x-2.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className={`p-2 rounded-xl transition shrink-0 ${
                isMobile ? 'bg-slate-800 text-slate-200' : 'hover:bg-sky-50 text-sky-700'
              }`}
              title="Quay lại danh bạ đồng nghiệp"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}

          <div className="relative shrink-0">
            <div className={`w-10 h-10 rounded-full bg-gradient-to-tr ${activeTheme.bubble} p-0.5 shadow-sm`}>
              <div
                className={`w-full h-full rounded-full flex items-center justify-center text-sm font-black ${
                  isMobile ? 'bg-slate-900 text-sky-300' : 'bg-white text-sky-700'
                }`}
              >
                {peer.full_name?.charAt(0)?.toUpperCase() || 'U'}
              </div>
            </div>
            <span
              className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 ${
                isMobile ? 'border-slate-900' : 'border-white'
              } ${peer.is_online ? 'bg-emerald-400' : 'bg-slate-400'}`}
            />
          </div>

          <div className="min-w-0">
            <div className={`text-sm font-black truncate ${isMobile ? 'text-slate-100' : 'text-sky-950'}`}>
              {peer.full_name}
            </div>
            <div className="text-[11px] flex items-center space-x-1.5 truncate">
              {isPeerTyping ? (
                <span className="text-sky-500 font-bold animate-pulse">Đang nhập tin nhắn...</span>
              ) : peerStatus?.text ? (
                <span className={`truncate font-semibold ${isMobile ? 'text-amber-300' : 'text-sky-700'}`}>
                  {peerStatus.emoji} {peerStatus.text}
                </span>
              ) : (
                <span className={peer.is_online ? 'text-emerald-500 font-semibold' : 'text-slate-400'}>
                  {peer.is_online ? '● Đang hoạt động' : '○ Ngoại tuyến'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Call & Theme Controls */}
        <div className="flex items-center space-x-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onStartDirectCall(peer, 'voice')}
            className="w-9 h-9 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-500 flex items-center justify-center transition active:scale-95"
            title="Gọi thoại"
          >
            <PhoneCall className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onStartDirectCall(peer, 'video')}
            className="w-9 h-9 rounded-full bg-sky-500/15 hover:bg-sky-500/25 text-sky-500 flex items-center justify-center transition active:scale-95"
            title="Gọi video"
          >
            <Video className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setActiveDrawer(activeDrawer === 'theme' ? 'none' : 'theme')}
            className={`w-9 h-9 rounded-full flex items-center justify-center transition ${
              activeDrawer === 'theme'
                ? 'bg-purple-500 text-white'
                : 'bg-purple-500/15 hover:bg-purple-500/25 text-purple-500'
            }`}
            title="Đổi màu khung chat"
          >
            <Palette className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Chat Color Picker Strip */}
      {activeDrawer === 'theme' && (
        <div
          className={`px-4 py-2.5 border-b flex items-center justify-between gap-2 shrink-0 ${
            isMobile ? 'bg-slate-900/95 border-slate-800' : 'bg-sky-50/90 border-sky-200'
          }`}
        >
          <span className="text-[11px] font-bold opacity-80">Màu đoạn chat:</span>
          <div className="flex items-center space-x-2">
            {CHAT_THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setChatThemeId(t.id);
                  localStorage.setItem('dm_chat_theme', t.id);
                  setActiveDrawer('none');
                }}
                className={`w-6 h-6 rounded-full ${t.swatch} transition ring-offset-2 ${
                  chatThemeId === t.id ? 'ring-2 ring-sky-400 scale-110' : 'opacity-75 hover:opacity-100'
                }`}
                title={t.name}
              />
            ))}
          </div>
        </div>
      )}

      {/* Message Stream */}
      <div
        className={`flex-1 overflow-y-auto scroll-touch px-3 sm:px-4 py-4 space-y-2.5 ${
          isMobile ? 'bg-slate-950' : 'bg-gradient-to-b from-sky-50/40 via-white to-sky-50/30'
        }`}
        onClick={() => {
          if (activeReactionMsgId) setActiveReactionMsgId(null);
        }}
      >
        {messages.length === 0 ? (
          <div className="py-12 text-center space-y-2.5 max-w-xs mx-auto">
            <div className={`w-16 h-16 mx-auto rounded-full bg-gradient-to-tr ${activeTheme.bubble} text-white flex items-center justify-center text-2xl font-black shadow-lg`}>
              {peer.full_name?.charAt(0)?.toUpperCase() || 'U'}
            </div>
            <div className="text-sm font-black">{peer.full_name}</div>
            <div className="text-xs opacity-65">
              {peer.department} • @{peer.username}
            </div>
            <p className="text-[11px] opacity-60">
              Hãy gửi lời chào, emoji hoặc một tấm meme vui vẻ để bắt đầu cuộc trò chuyện!
            </p>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => sendDirect('👋 Chào bạn nhé!')}
                className="px-3 py-1.5 rounded-full bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-600 text-xs font-bold transition"
              >
                👋 Chào bạn!
              </button>
              <button
                type="button"
                onClick={() => handleSendMeme(MEME_PRESETS[2])}
                className="px-3 py-1.5 rounded-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-600 text-xs font-bold transition"
              >
                ☕ Mời cà phê
              </button>
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.sender_id === user?.id;
            const meta = parseMeta(msg.file_metadata);
            const isMeme = meta?.kind === 'meme' && meta?.meme;
            const isSticker = meta?.kind === 'sticker' && meta?.sticker;
            const isFile = meta?.url && !isMeme && !isSticker;
            const isImg = isFile && (meta?.kind === 'image' || isImageFile(meta?.originalName || meta?.name));
            const pureEmoji = !isMeme && !isSticker && !isFile && isPureEmoji(msg.content || '');
            const reactions: any[] = Array.isArray(msg.reactions) ? msg.reactions : [];

            // Group reactions by emoji
            const groupedReactions = reactions.reduce((acc: Record<string, number>, r: any) => {
              acc[r.emoji] = (acc[r.emoji] || 0) + 1;
              return acc;
            }, {});

            const fileUrl = meta?.url?.startsWith('http') ? meta.url : `${serverUrl}${meta?.url || ''}`;
            const timeLabel = msg.created_at
              ? new Date(msg.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
              : '';

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} group`}
              >
                <div className={`flex items-end gap-1.5 max-w-[85%] sm:max-w-[74%] ${isMine ? 'flex-row-reverse' : 'flex-row'}`}>
                  {/* Peer mini avatar */}
                  {!isMine && (
                    <div className="w-7 h-7 rounded-full bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-[10px] font-black text-sky-500 shrink-0 mb-1">
                      {peer.full_name?.charAt(0)?.toUpperCase() || 'U'}
                    </div>
                  )}

                  <div className="relative flex flex-col">
                    {/* Reply Quote Header */}
                    {meta?.replyTo && (
                      <div
                        className={`mb-1 px-2.5 py-1.5 rounded-xl text-[10px] border-l-2 border-sky-400 max-w-full truncate ${
                          isMobile ? 'bg-slate-800/80 text-slate-300' : 'bg-sky-50 text-sky-800'
                        }`}
                      >
                        <span className="font-bold">↩ {meta.replyTo.senderName}: </span>
                        <span className="opacity-80">{meta.replyTo.preview}</span>
                      </div>
                    )}

                    {/* Message Body */}
                    {isMeme ? (
                      <div
                        className={`w-56 sm:w-64 rounded-2xl p-4 bg-gradient-to-br ${meta.meme.gradient} text-white shadow-lg border border-white/20 text-center space-y-1.5 select-none`}
                      >
                        <div className="text-[11px] font-black uppercase tracking-wider drop-shadow">
                          {meta.meme.topText}
                        </div>
                        <div className="text-5xl py-1 drop-shadow-md">{meta.meme.emoji}</div>
                        <div className="text-xs font-black uppercase tracking-wide bg-black/25 rounded-lg px-2 py-1 drop-shadow">
                          {meta.meme.bottomText}
                        </div>
                      </div>
                    ) : isSticker ? (
                      <div className="px-3 py-2 text-center select-none">
                        <div className="text-6xl leading-none drop-shadow-md">{meta.sticker.emoji}</div>
                        <div className="text-[10px] font-bold opacity-75 mt-1">{meta.sticker.label}</div>
                      </div>
                    ) : pureEmoji ? (
                      <div className="text-4xl sm:text-5xl leading-tight py-0.5 select-none">
                        {msg.content}
                      </div>
                    ) : isImg ? (
                      <div className="space-y-1">
                        <img
                          src={fileUrl}
                          alt={meta.originalName || 'image'}
                          onClick={() => setLightboxUrl(fileUrl)}
                          className="max-w-[240px] sm:max-w-[280px] max-h-64 rounded-2xl border border-sky-200/50 object-cover cursor-pointer shadow-md hover:opacity-95 transition"
                        />
                      </div>
                    ) : isFile ? (
                      <a
                        href={fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className={`flex items-center space-x-2.5 px-3.5 py-2.5 rounded-2xl border shadow-sm transition ${
                          isMine
                            ? `bg-gradient-to-r ${activeTheme.bubble} text-white border-white/20`
                            : isMobile
                            ? 'bg-slate-800 text-slate-100 border-slate-700'
                            : 'bg-white text-slate-800 border-sky-200'
                        }`}
                      >
                        <File className="w-5 h-5 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold truncate">{meta.originalName || meta.name || 'Tệp đính kèm'}</div>
                          {meta.size && (
                            <div className="text-[10px] opacity-75">
                              {(meta.size / 1024).toFixed(1)} KB
                            </div>
                          )}
                        </div>
                        <Download className="w-4 h-4 shrink-0" />
                      </a>
                    ) : (
                      <div
                        className={`px-3.5 py-2 rounded-2xl text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap break-words shadow-sm ${
                          isMine
                            ? `bg-gradient-to-r ${activeTheme.bubble} text-white rounded-br-md`
                            : isMobile
                            ? 'bg-slate-800 text-slate-100 border border-slate-700/80 rounded-bl-md'
                            : 'bg-white text-slate-800 border border-sky-200/80 rounded-bl-md'
                        }`}
                      >
                        {msg.content}
                      </div>
                    )}

                    {/* Grouped Reactions Pill */}
                    {Object.keys(groupedReactions).length > 0 && (
                      <div
                        className={`flex flex-wrap gap-1 -mt-1.5 z-10 ${
                          isMine ? 'justify-end pr-1' : 'justify-start pl-1'
                        }`}
                      >
                        {Object.entries(groupedReactions).map(([em, count]) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => handleToggleReaction(msg.id, em)}
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border shadow-sm flex items-center space-x-0.5 ${
                              isMobile
                                ? 'bg-slate-900 border-slate-700 text-slate-200'
                                : 'bg-white border-sky-200 text-slate-700'
                            }`}
                          >
                            <span>{em}</span>
                            {count > 1 && <span>{count}</span>}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Floating Quick Reaction Bar */}
                    {activeReactionMsgId === msg.id && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className={`absolute -top-10 z-30 flex items-center space-x-1 px-2 py-1 rounded-full border shadow-xl ${
                          isMine ? 'right-0' : 'left-0'
                        } ${isMobile ? 'bg-slate-800 border-slate-700' : 'bg-white border-sky-200'}`}
                      >
                        {QUICK_REACTIONS.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => handleToggleReaction(msg.id, em)}
                            className="w-7 h-7 rounded-full hover:scale-125 transition flex items-center justify-center text-base"
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Hover Action Buttons (React & Reply) */}
                  <div className="flex items-center space-x-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition shrink-0 mb-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveReactionMsgId(activeReactionMsgId === msg.id ? null : msg.id);
                      }}
                      className="p-1 rounded-full hover:bg-sky-500/15 text-slate-400 hover:text-sky-500 transition"
                      title="Thả cảm xúc"
                    >
                      <Smile className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setReplyTarget({
                          id: msg.id,
                          senderName: isMine ? 'Bạn' : peer.full_name,
                          preview: isMeme ? `[Meme] ${meta.meme.topText}` : (msg.content || 'Tệp đính kèm').slice(0, 60),
                        })
                      }
                      className="p-1 rounded-full hover:bg-sky-500/15 text-slate-400 hover:text-sky-500 transition"
                      title="Trả lời"
                    >
                      <Reply className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Timestamp & Read Receipt */}
                <div className={`text-[9px] opacity-55 mt-0.5 flex items-center space-x-1 ${isMine ? 'pr-1' : 'pl-9'}`}>
                  <span>{timeLabel}</span>
                  {isMine && msg.id === lastMyMessageId && (
                    <span className="inline-flex items-center space-x-0.5 font-bold">
                      {peerSeenAt ? (
                        <>
                          <CheckCheck className="w-3 h-3 text-sky-500" />
                          <span className="text-sky-500">Đã xem</span>
                        </>
                      ) : peer.is_online ? (
                        <>
                          <CheckCheck className="w-3 h-3" />
                          <span>Đã nhận</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Đã gửi</span>
                        </>
                      )}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}

        {/* Animated Typing Indicator Bubble */}
        {isPeerTyping && (
          <div className="flex items-center space-x-2">
            <div className="w-7 h-7 rounded-full bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-[10px] font-black text-sky-500">
              {peer.full_name?.charAt(0)?.toUpperCase() || 'U'}
            </div>
            <div
              className={`px-3.5 py-2.5 rounded-2xl rounded-bl-md flex items-center space-x-1 ${
                isMobile ? 'bg-slate-800 border border-slate-700' : 'bg-white border border-sky-200'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-bounce [animation-delay:-0.3s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-bounce [animation-delay:-0.15s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-bounce" />
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Upload Progress Strip */}
      {uploadProgress !== null && (
        <div className="px-4 py-1.5 bg-sky-500/15 border-t border-sky-400/30 flex items-center justify-between text-[11px] font-bold text-sky-500 shrink-0">
          <span>Đang tải tệp lên...</span>
          <span>{uploadProgress}%</span>
        </div>
      )}

      {/* Reply Preview Bar */}
      {replyTarget && (
        <div
          className={`px-3.5 py-2 border-t flex items-center justify-between gap-2 text-xs shrink-0 ${
            isMobile ? 'bg-slate-900 border-slate-800' : 'bg-sky-50 border-sky-200'
          }`}
        >
          <div className="min-w-0 border-l-2 border-sky-500 pl-2">
            <div className="text-[10px] font-bold text-sky-500">Đang trả lời {replyTarget.senderName}</div>
            <div className="text-[11px] opacity-75 truncate">{replyTarget.preview}</div>
          </div>
          <button
            type="button"
            onClick={() => setReplyTarget(null)}
            className="p-1 rounded-lg hover:bg-slate-500/20"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Emoji Drawer */}
      {activeDrawer === 'emoji' && (
        <div
          className={`border-t p-3 space-y-2 shrink-0 ${
            isMobile ? 'bg-slate-900 border-slate-800' : 'bg-white border-sky-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-1">
              {EMOJI_CATEGORIES.map((cat, i) => (
                <button
                  key={cat.label}
                  type="button"
                  onClick={() => setEmojiTabIdx(i)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                    emojiTabIdx === i
                      ? 'bg-sky-500 text-white'
                      : isMobile
                      ? 'bg-slate-800 text-slate-300'
                      : 'bg-sky-50 text-sky-700'
                  }`}
                >
                  {cat.icon} {cat.label}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setActiveDrawer('none')} className="p-1 opacity-60 hover:opacity-100">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-10 gap-1 max-h-36 overflow-y-auto">
            {EMOJI_CATEGORIES[emojiTabIdx].emojis.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setInputText((prev) => prev + em)}
                className="h-9 rounded-lg hover:bg-sky-500/15 text-xl flex items-center justify-center active:scale-90 transition"
              >
                {em}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Meme & Sticker Studio Drawer */}
      {activeDrawer === 'meme' && (
        <div
          className={`border-t p-3 space-y-2.5 shrink-0 ${
            isMobile ? 'bg-slate-900 border-slate-800' : 'bg-white border-sky-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center space-x-1">
              {(
                [
                  { id: 'presets', label: '🎭 Meme VN' },
                  { id: 'stickers', label: '🐻 Sticker' },
                  { id: 'custom', label: '✨ Tự Chế Meme' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMemeTab(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                    memeTab === tab.id
                      ? 'bg-purple-600 text-white'
                      : isMobile
                      ? 'bg-slate-800 text-slate-300'
                      : 'bg-sky-50 text-sky-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setActiveDrawer('none')} className="p-1 opacity-60 hover:opacity-100">
              <X className="w-4 h-4" />
            </button>
          </div>

          {memeTab === 'presets' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-52 overflow-y-auto pr-1">
              {MEME_PRESETS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSendMeme(m)}
                  className={`p-2.5 rounded-xl bg-gradient-to-br ${m.gradient} text-white text-center space-y-1 hover:scale-[1.03] active:scale-95 transition shadow-md`}
                >
                  <div className="text-[9px] font-black uppercase truncate">{m.topText}</div>
                  <div className="text-2xl leading-none">{m.emoji}</div>
                  <div className="text-[9px] font-extrabold bg-black/25 rounded px-1 py-0.5 truncate">
                    {m.bottomText}
                  </div>
                </button>
              ))}
            </div>
          )}

          {memeTab === 'stickers' && (
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-48 overflow-y-auto">
              {BIG_STICKERS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => handleSendSticker(s)}
                  className={`p-2 rounded-xl border text-center hover:scale-105 active:scale-95 transition ${
                    isMobile ? 'bg-slate-800 border-slate-700' : 'bg-sky-50 border-sky-200'
                  }`}
                >
                  <div className="text-3xl leading-none">{s.emoji}</div>
                  <div className="text-[9px] font-bold mt-1 truncate opacity-80">{s.label}</div>
                </button>
              ))}
            </div>
          )}

          {memeTab === 'custom' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              {/* Live Preview */}
              <div
                className={`rounded-2xl p-3.5 bg-gradient-to-br ${customMemeGrad} text-white text-center space-y-1 shadow-lg`}
              >
                <div className="text-[11px] font-black uppercase truncate">{customMemeTop || 'DÒNG TRÊN'}</div>
                <div className="text-4xl">{customMemeEmoji}</div>
                <div className="text-[11px] font-black uppercase bg-black/25 rounded-lg px-2 py-0.5 truncate">
                  {customMemeBottom || 'DÒNG DƯỚI'}
                </div>
              </div>

              {/* Editor Controls */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={customMemeEmoji}
                    onChange={(e) => setCustomMemeEmoji(e.target.value)}
                    className={`w-12 text-center py-1.5 rounded-lg border text-base ${
                      isMobile ? 'bg-slate-800 border-slate-700' : 'bg-sky-50 border-sky-200'
                    }`}
                    title="Icon giữa meme"
                  />
                  <div className="flex items-center space-x-1">
                    {MEME_GRADIENTS.map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setCustomMemeGrad(g)}
                        className={`w-5 h-5 rounded-full bg-gradient-to-br ${g} ${
                          customMemeGrad === g ? 'ring-2 ring-sky-400 scale-110' : 'opacity-70'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  value={customMemeTop}
                  onChange={(e) => setCustomMemeTop(e.target.value)}
                  placeholder="Chữ phía trên..."
                  className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${
                    isMobile ? 'bg-slate-800 border-slate-700' : 'bg-sky-50 border-sky-200'
                  }`}
                />
                <input
                  type="text"
                  value={customMemeBottom}
                  onChange={(e) => setCustomMemeBottom(e.target.value)}
                  placeholder="Chữ phía dưới..."
                  className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${
                    isMobile ? 'bg-slate-800 border-slate-700' : 'bg-sky-50 border-sky-200'
                  }`}
                />
                <button
                  type="button"
                  onClick={() =>
                    handleSendMeme({
                      emoji: customMemeEmoji || '😎',
                      topText: customMemeTop || 'MEME',
                      bottomText: customMemeBottom || 'SIÊU CẤP VIP PRO',
                      gradient: customMemeGrad,
                    })
                  }
                  className="w-full py-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-xs font-bold shadow"
                >
                  🚀 Gửi Meme Tự Chế
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Messenger Composer Bar */}
      <form
        onSubmit={handleSubmit}
        className={`px-2.5 sm:px-3.5 py-2.5 border-t flex items-center gap-1.5 shrink-0 ${
          isMobile ? 'bg-slate-900 border-slate-800' : 'bg-white border-sky-200/80'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          onChange={handleFileSelect}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-9 h-9 rounded-full hover:bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0 transition"
          title="Đính kèm ảnh / tệp"
        >
          <Paperclip className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setActiveDrawer(activeDrawer === 'meme' ? 'none' : 'meme')}
          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition ${
            activeDrawer === 'meme'
              ? 'bg-purple-600 text-white'
              : 'hover:bg-purple-500/15 text-purple-500'
          }`}
          title="Gửi Meme & Sticker"
        >
          <Sparkles className="w-4 h-4" />
        </button>

        <div className="relative flex-1 min-w-0">
          <input
            type="text"
            value={inputText}
            onChange={(e) => {
              setInputText(e.target.value);
              emitTypingState(e.target.value.trim().length > 0);
            }}
            placeholder={`Nhắn tin cho ${peer.full_name}...`}
            className={`w-full pl-3.5 pr-9 py-2 rounded-full text-xs sm:text-sm focus:outline-none border ${
              isMobile
                ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-400 focus:border-sky-500'
                : 'bg-sky-50/90 border-sky-200 text-slate-800 placeholder:text-sky-400 focus:border-sky-400'
            }`}
          />
          <button
            type="button"
            onClick={() => setActiveDrawer(activeDrawer === 'emoji' ? 'none' : 'emoji')}
            className={`absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center transition ${
              activeDrawer === 'emoji' ? 'bg-amber-500 text-white' : 'text-amber-500 hover:bg-amber-500/15'
            }`}
            title="Chọn Emoji"
          >
            <Smile className="w-4 h-4" />
          </button>
        </div>

        {inputText.trim() ? (
          <button
            type="submit"
            className={`w-9 h-9 rounded-full bg-gradient-to-r ${activeTheme.bubble} text-white flex items-center justify-center shrink-0 shadow-md active:scale-95 transition`}
            title="Gửi tin nhắn"
          >
            <Send className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => sendDirect('👍')}
            className="w-9 h-9 rounded-full bg-sky-500/15 hover:bg-sky-500/25 text-sky-500 flex items-center justify-center shrink-0 active:scale-90 transition"
            title="Gửi nhanh 👍"
          >
            <ThumbsUp className="w-4 h-4" />
          </button>
        )}
      </form>

      {/* Image Lightbox Modal */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="preview"
            className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
};
