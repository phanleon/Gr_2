import React, { useState, useEffect, useRef } from 'react';
import {
  Send,
  Paperclip,
  File,
  Download,
  CheckCircle,
  AlertCircle,
  MessageSquare,
  Lock,
  VolumeX,
  Smile,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';

interface ChatPanelProps {
  roomId?: string; // If null, DM mode
  peerUser?: { id: string; full_name: string; username: string };
  isMuted?: boolean;
}

export const ChatPanel: React.FC<ChatPanelProps> = ({ roomId, peerUser, isMuted = false }) => {
  const { user, token, serverUrl } = useAuth();
  const { socket } = useSocket();

  const [messages, setMessages] = useState<any[]>([]);
  const [inputText, setInputText] = useState('');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadingFileName, setUploadingFileName] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!socket) return;

    if (roomId) {
      socket.emit('chat:join_room', { roomId });
    } else if (peerUser) {
      socket.emit('chat:get_history', { peerId: peerUser.id });
    }

    const handleRoomMessage = (msg: any) => {
      if (roomId && msg.room_id === roomId) {
        setMessages((prev) => [...prev, msg]);
      }
    };

    const handleDirectMessage = (msg: any) => {
      if (
        !roomId &&
        peerUser &&
        ((msg.sender_id === peerUser.id && msg.receiver_id === user?.id) ||
          (msg.sender_id === user?.id && msg.receiver_id === peerUser.id))
      ) {
        setMessages((prev) => [...prev, msg]);
      }
    };

    const handleHistory = (payload: any) => {
      if (roomId && payload.roomId === roomId) {
        setMessages(payload.messages || []);
      } else if (!roomId && payload.peerId === peerUser?.id) {
        setMessages(payload.messages || []);
      }
    };

    const handleMessageReacted = ({ messageId, reactions }: any) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, reactions } : m))
      );
    };

    socket.on('chat:room_message', handleRoomMessage);
    socket.on('chat:direct_message', handleDirectMessage);
    socket.on('chat:history', handleHistory);
    socket.on('chat:message_reacted', handleMessageReacted);

    return () => {
      if (roomId) {
        socket.emit('chat:leave_room', { roomId });
      }
      socket.off('chat:room_message', handleRoomMessage);
      socket.off('chat:direct_message', handleDirectMessage);
      socket.off('chat:history', handleHistory);
      socket.off('chat:message_reacted', handleMessageReacted);
    };
  }, [roomId, peerUser, socket]);

  const POPULAR_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🔥', '🎉', '👏'];
  const [activePickerMsgId, setActivePickerMsgId] = useState<string | null>(null);

  const handleToggleReaction = (messageId: string, emoji: string) => {
    if (!socket) return;
    socket.emit('chat:react_message', {
      messageId,
      emoji,
      roomId,
      peerId: peerUser?.id,
    });
    setActivePickerMsgId(null);
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || !socket || isMuted) return;

    if (roomId) {
      socket.emit('chat:send_room_message', {
        roomId,
        content: inputText,
      });
    } else if (peerUser) {
      socket.emit('chat:send_direct_message', {
        receiverId: peerUser.id,
        content: inputText,
      });
    }

    setInputText('');
  };

  // 10MB Chunked File Upload handler
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !socket || isMuted) return;

    setUploadingFileName(file.name);
    setUploadProgress(0);

    const CHUNK_SIZE = 10 * 1024 * 1024; // 10MB
    const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
    const uploadId = `upl_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    // Read full file to calculate SHA-256
    const fileBuffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest('SHA-256', fileBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const sha256Hex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');

    try {
      let finalFileMeta: any = null;

      for (let i = 0; i < totalChunks; i++) {
        const start = i * CHUNK_SIZE;
        const end = Math.min(start + CHUNK_SIZE, file.size);
        const chunkBlob = file.slice(start, end);
        const chunkArrayBuffer = await chunkBlob.arrayBuffer();

        // Convert arrayBuffer to Base64
        let binary = '';
        const bytes = new Uint8Array(chunkArrayBuffer);
        const len = bytes.byteLength;
        for (let j = 0; j < len; j++) {
          binary += String.fromCharCode(bytes[j]);
        }
        const chunkBase64 = btoa(binary);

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
            chunkBase64,
          }),
        });

        const data = await res.json();
        setUploadProgress(data.progress || Math.round(((i + 1) / totalChunks) * 100));

        if (data.completed && data.file) {
          finalFileMeta = data.file;
        }
      }

      if (finalFileMeta) {
        // Send in Chat
        if (roomId) {
          socket.emit('chat:send_room_message', {
            roomId,
            content: `Đã gửi tệp: ${file.name}`,
            fileMetadata: finalFileMeta,
          });
        } else if (peerUser) {
          socket.emit('chat:send_direct_message', {
            receiverId: peerUser.id,
            content: `Đã gửi tệp: ${file.name}`,
            fileMetadata: finalFileMeta,
          });
        }
      }
    } catch (err) {
      console.error('[ChunkedUpload] Error uploading file:', err);
    } finally {
      setUploadProgress(null);
      setUploadingFileName(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="flex flex-col h-full bg-white/90 border-l border-sky-200/80 text-slate-800">
      {/* Header */}
      <div className="p-3.5 bg-sky-50/90 border-b border-sky-200/80 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <MessageSquare className="w-4 h-4 text-sky-500" />
          <span className="text-xs font-black text-sky-950 flex items-center space-x-1">
            <span>{roomId ? 'Trò chuyện nhóm phòng' : `Nhắn tin riêng: ${peerUser?.full_name}`}</span>
            <span className="text-[11px]">💬</span>
          </span>
        </div>

        {isMuted && (
          <span className="text-[10px] font-bold text-rose-600 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full flex items-center space-x-1">
            <VolumeX className="w-3.5 h-3.5" />
            <span>Bị khóa chat</span>
          </span>
        )}
      </div>

      {/* Messages List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map((m) => {
          const isMe = m.sender_id === user?.id;
          let fileMeta: any = null;
          try {
            fileMeta = typeof m.file_metadata === 'string' ? JSON.parse(m.file_metadata) : m.file_metadata;
          } catch (e) {}

          return (
            <div key={m.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} group relative`}>
              <div className="flex items-center space-x-1.5 text-[10px] text-sky-600/80 mb-0.5 font-mono">
                <span className="font-bold text-sky-850">{isMe ? 'Bạn 🐾' : m.sender_name}</span>
                <span>•</span>
                <span>{m.created_at ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</span>
              </div>

              {/* Hover Emoji Reaction Bar */}
              <div
                className={`absolute top-0 ${
                  isMe ? 'right-0 -translate-y-4' : 'left-0 -translate-y-4'
                } hidden group-hover:flex items-center space-x-0.5 bg-white/95 border-2 border-sky-200 px-2.5 py-1 rounded-full shadow-lg shadow-sky-100/70 z-10 backdrop-blur-md animate-fade-in`}
              >
                {POPULAR_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleToggleReaction(m.id, emoji)}
                    className="hover:scale-125 transition-transform text-xs px-1 py-0.5 rounded hover:bg-sky-100"
                    title={`Thả icon ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-sm font-medium ${
                  isMe
                    ? 'bg-gradient-to-r from-sky-400 via-sky-500 to-cyan-400 text-white rounded-tr-none shadow-sky-200'
                    : 'bg-sky-50/90 text-slate-800 border border-sky-200 rounded-tl-none shadow-inner'
                }`}
              >
                {m.content && <p className="whitespace-pre-line">{m.content}</p>}

                {/* File Attachment Card */}
                {fileMeta && (
                  <div
                    className={`mt-2 p-2 rounded-xl flex items-center justify-between space-x-2 ${
                      isMe
                        ? 'bg-white/20 border border-white/30 text-white'
                        : 'bg-white border border-sky-200 text-sky-950 shadow-inner'
                    }`}
                  >
                    <div className="flex items-center space-x-2 overflow-hidden">
                      <File className={`w-4 h-4 shrink-0 ${isMe ? 'text-white' : 'text-sky-500'}`} />
                      <div className="truncate">
                        <div className="font-bold truncate">{fileMeta.name}</div>
                        <div className={`text-[10px] ${isMe ? 'text-white/80' : 'text-sky-600'}`}>
                          {(fileMeta.size / (1024 * 1024)).toFixed(2)} MB
                        </div>
                      </div>
                    </div>

                    <a
                      href={`${serverUrl}${fileMeta.url}`}
                      download={fileMeta.name}
                      target="_blank"
                      rel="noreferrer"
                      className={`p-1.5 rounded-lg transition shrink-0 ${
                        isMe
                          ? 'bg-white/30 hover:bg-white/40 text-white'
                          : 'bg-sky-500 hover:bg-sky-600 text-white shadow-sm'
                      }`}
                    >
                      <Download className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>

              {/* Reaction Badges Below Message */}
              {m.reactions && Object.keys(m.reactions).length > 0 && (
                <div className={`flex flex-wrap items-center gap-1 mt-1 ${isMe ? 'justify-end' : 'justify-start'}`}>
                  {Object.entries(m.reactions).map(([emoji, data]: [string, any]) => {
                    const hasUserReacted = data.userIds?.includes(user?.id);
                    return (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => handleToggleReaction(m.id, emoji)}
                        title={`Đã thả bởi: ${data.users?.join(', ')}`}
                        className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[11px] font-bold transition shadow-sm ${
                          hasUserReacted
                            ? 'bg-sky-100 border border-sky-300 text-sky-800'
                            : 'bg-white border border-sky-200 text-slate-700 hover:bg-sky-50'
                        }`}
                      >
                        <span>{emoji}</span>
                        <span className="text-[10px] font-bold">{data.count}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Upload Progress Bar */}
      {uploadProgress !== null && (
        <div className="px-4 py-2 bg-sky-50 border-t border-sky-200 text-xs">
          <div className="flex items-center justify-between text-sky-900 font-bold mb-1">
            <span className="truncate">Đang cắt mảnh 10MB: {uploadingFileName}</span>
            <span className="font-mono">{uploadProgress}%</span>
          </div>
          <div className="w-full bg-sky-100 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-gradient-to-r from-sky-400 to-teal-400 h-full transition-all duration-300"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Input Bar */}
      <form onSubmit={handleSendMessage} className="p-3 bg-white/95 border-t border-sky-200/80 flex items-center space-x-2">
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileUpload}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isMuted}
          className="p-2 text-sky-600 hover:text-sky-800 hover:bg-sky-100 rounded-xl transition disabled:opacity-40"
          title="Gửi tệp dung lượng lớn (Tự động cắt lát 10MB vượt giới hạn Cloudflare)"
        >
          <Paperclip className="w-4 h-4" />
        </button>

        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          disabled={isMuted}
          placeholder={isMuted ? 'Bạn đã bị tắt tiếng bởi Trưởng phòng' : 'Nhập tin nhắn đáng yêu... 🫧'}
          className="flex-1 px-3.5 py-2 bg-sky-50/60 border border-sky-200 rounded-xl text-xs text-slate-800 placeholder-sky-400 focus:outline-none focus:border-sky-400 focus:ring-1 focus:ring-sky-200 shadow-inner disabled:opacity-50"
        />

        <button
          type="submit"
          disabled={!inputText.trim() || isMuted}
          className="p-2.5 bg-gradient-to-r from-sky-400 via-cyan-400 to-teal-300 hover:from-sky-500 hover:to-teal-400 disabled:opacity-40 text-white rounded-xl shadow-md shadow-sky-200 transition active:scale-95"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};

