import React, { useState, useEffect } from 'react';
import {
  FileText,
  Send,
  Sparkles,
  Paperclip,
  Image,
  RefreshCw,
  Clock,
  User,
  Shield,
  Layers,
  Heart,
  MessageCircle,
  Share2,
  Smile,
  Megaphone,
  PartyPopper,
  Flame,
  Star,
  CheckCircle2,
  BarChart2,
  PlusCircle,
  X,
  Calendar,
  ChevronRight,
  MapPin,
  Video as VideoIcon,
  Play,
  MessageSquareText,
  MoreHorizontal,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useIsMobileLayout } from '../../utils/platform';

interface DepartmentFeedProps {
  roomId: string | null; // null = Global Channel
  roomName: string;
  roomOwnerId?: string | null;
  onOpenCalendar?: () => void;
}

export const DepartmentFeed: React.FC<DepartmentFeedProps> = ({ roomId, roomName, roomOwnerId, onOpenCalendar }) => {
  const { token, serverUrl, user } = useAuth();
  const { socket } = useSocket();
  const isMobile = useIsMobileLayout();
  const [isBannerExpanded, setIsBannerExpanded] = useState<boolean>(false);
  const [isMobileComposerOpen, setIsMobileComposerOpen] = useState<boolean>(false);

  const [posts, setPosts] = useState<any[]>([]);
  const [upcomingEvents, setUpcomingEvents] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [postCategory, setPostCategory] = useState<'EVENT' | 'NOTICE' | 'IDEA' | 'PROGRESS' | 'RELAX'>('EVENT');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [summarizingPostId, setSummarizingPostId] = useState<string | null>(null);

  // Media attachments state for new post
  interface MediaItem {
    name: string;
    url: string;
    size: number;
    type: 'image' | 'video' | 'file';
  }
  const [attachedMedia, setAttachedMedia] = useState<MediaItem[]>([]);
  const [isUploadingMedia, setIsUploadingMedia] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadingFileName, setUploadingFileName] = useState<string | null>(null);
  const mediaInputRef = React.useRef<HTMLInputElement>(null);

  // Fullscreen Image Lightbox
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);

  // Comments state
  const [expandedCommentsPostId, setExpandedCommentsPostId] = useState<string | null>(null);
  const [commentInputs, setCommentInputs] = useState<{ [postId: string]: string }>({});
  const [submittingCommentPostId, setSubmittingCommentPostId] = useState<string | null>(null);
  const [openMenuPostId, setOpenMenuPostId] = useState<string | null>(null);
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);

  const handleDeletePost = async (postId: string) => {
    setOpenMenuPostId(null);
    if (!confirm('Bạn có chắc chắn muốn xóa bài đăng này không?')) return;
    setDeletingPostId(postId);
    try {
      const res = await fetch(`${serverUrl}/api/feed/posts/${postId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setPosts((prev) => prev.filter((p) => p.id !== postId));
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.error || 'Không thể xóa bài đăng.');
      }
    } catch {
      alert('Lỗi kết nối khi xóa bài đăng.');
    } finally {
      setDeletingPostId(null);
    }
  };

  // Poll Form State
  const [isPollOpen, setIsPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['Đồng ý', 'Cần thảo luận thêm']);

  // Local Reactions State (Likes, Claps, Stars)
  const [reactions, setReactions] = useState<{ [postId: string]: { [type: string]: number } }>({});
  const [userReacted, setUserReacted] = useState<{ [postId: string]: string }>({});

  const fetchFeed = async () => {
    setIsLoading(true);
    try {
      const endpoint = roomId ? `${serverUrl}/api/feed/${roomId}` : `${serverUrl}/api/feed/global`;
      const res = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setPosts(data.posts || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchUpcomingEvents = async () => {
    try {
      const res = await fetch(`${serverUrl}/api/events`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setUpcomingEvents((data.events || []).slice(0, 3));
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Upload photo/video attachments in chunks
  const handleMediaFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploadingMedia(true);

    for (let fIdx = 0; fIdx < files.length; fIdx++) {
      const file = files[fIdx];
      setUploadingFileName(file.name);
      setUploadProgress(0);

      const isImg = file.type.startsWith('image/');
      const isVid = file.type.startsWith('video/');
      const mediaType: 'image' | 'video' | 'file' = isImg ? 'image' : isVid ? 'video' : 'file';

      const CHUNK_SIZE = 10 * 1024 * 1024; // 10MB
      const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
      const uploadId = `upl_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

      try {
        const fileBuffer = await file.arrayBuffer();
        const hashBuffer = await crypto.subtle.digest('SHA-256', fileBuffer);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        const sha256Hex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');

        for (let i = 0; i < totalChunks; i++) {
          const start = i * CHUNK_SIZE;
          const end = Math.min(start + CHUNK_SIZE, file.size);
          const chunkBlob = file.slice(start, end);
          const chunkArrayBuffer = await chunkBlob.arrayBuffer();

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

          if (res.ok) {
            const data = await res.json();
            setUploadProgress(Math.round(((i + 1) / totalChunks) * 100));
            if (data.file) {
              setAttachedMedia((prev) => [
                ...prev,
                {
                  name: file.name,
                  url: data.file.url,
                  size: file.size,
                  type: mediaType,
                },
              ]);
            }
          }
        }
      } catch (err) {
        console.error('[MediaUpload] Error uploading:', err);
      }
    }

    setIsUploadingMedia(false);
    setUploadProgress(null);
    setUploadingFileName(null);
    if (mediaInputRef.current) mediaInputRef.current.value = '';
  };

  // Submit comment to post
  const handleSendComment = async (postId: string) => {
    const text = commentInputs[postId]?.trim();
    if (!text) return;

    setSubmittingCommentPostId(postId);
    try {
      const res = await fetch(`${serverUrl}/api/feed/posts/${postId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ content: text }),
      });
      if (res.ok) {
        const data = await res.json();
        setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
        // Append locally if socket hasn't delivered yet
        setPosts((prev) =>
          prev.map((p) => {
            if (p.id === postId) {
              const existing = p.comments || [];
              if (existing.some((c: any) => c.id === data.comment.id)) return p;
              return {
                ...p,
                comments: [...existing, data.comment],
                comments_count: (p.comments_count || 0) + 1,
              };
            }
            return p;
          })
        );
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSubmittingCommentPostId(null);
    }
  };

  useEffect(() => {
    fetchFeed();
    fetchUpcomingEvents();

    if (socket) {
      socket.on('feed:new_post', (post: any) => {
        if (!roomId || post.room_id === roomId) {
          setPosts((prev) => [post, ...prev]);
        }
      });

      socket.on('feed:new_comment', ({ postId, comment }: any) => {
        setPosts((prev) =>
          prev.map((p) => {
            if (p.id === postId) {
              const existing = p.comments || [];
              if (existing.some((c: any) => c.id === comment.id)) return p;
              return {
                ...p,
                comments: [...existing, comment],
                comments_count: (p.comments_count || 0) + 1,
              };
            }
            return p;
          })
        );
      });

      socket.on('feed:poll_voted', ({ pollId, updatedPoll }: any) => {
        setPosts((prev) =>
          prev.map((p) => {
            if (p.poll && p.poll.id === pollId) {
              return { ...p, poll: updatedPoll };
            }
            return p;
          })
        );
      });

      socket.on('feed:post_deleted', ({ postId }: { postId: string }) => {
        setPosts((prev) => prev.filter((p) => p.id !== postId));
      });

      socket.on('calendar:new_event', () => fetchUpcomingEvents());
    }

    return () => {
      socket?.off('feed:new_post');
      socket?.off('feed:new_comment');
      socket?.off('feed:poll_voted');
      socket?.off('feed:post_deleted');
      socket?.off('calendar:new_event');
    };
  }, [roomId, token, serverUrl, socket]);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;

    const finalTitle = title.trim() || (
      postCategory === 'EVENT' ? '🎉 Sự kiện mới toàn công ty' :
      postCategory === 'NOTICE' ? '📢 Thông báo quan trọng' :
      postCategory === 'IDEA' ? '💡 Ý tưởng & Sáng kiến mới' :
      postCategory === 'PROGRESS' ? '🚀 Báo cáo tiến độ dự án' : '☕ Góc thư giãn & trò chuyện'
    );

    const pollPayload =
      isPollOpen && pollQuestion.trim() && pollOptions.filter((o) => o.trim()).length >= 2
        ? {
            question: pollQuestion.trim(),
            options: pollOptions.filter((o) => o.trim()),
          }
        : null;

    try {
      const res = await fetch(`${serverUrl}/api/feed`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: finalTitle,
          content,
          room_id: roomId,
          media_files: attachedMedia,
          poll: pollPayload,
        }),
      });

      if (res.ok) {
        setTitle('');
        setContent('');
        setAttachedMedia([]);
        setIsPollOpen(false);
        setPollQuestion('');
        setPollOptions(['Đồng ý', 'Cần thảo luận thêm']);
        fetchFeed();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleVotePoll = async (pollId: string, optionIndex: number) => {
    try {
      const res = await fetch(`${serverUrl}/api/feed/polls/${pollId}/vote`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ optionIndex }),
      });
      if (res.ok) {
        fetchFeed();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleGenerateAiSummary = async (post: any) => {
    setSummarizingPostId(post.id);
    try {
      const res = await fetch(`${serverUrl}/api/ai/summarize-post`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          postId: post.id,
          title: post.title,
          content: post.content,
        }),
      });
      const data = await res.json();
      if (res.ok && data.summary) {
        setPosts((prev) =>
          prev.map((p) => (p.id === post.id ? { ...p, ai_summary: data.summary } : p))
        );
      } else {
        alert(data?.error || 'Không thể tóm tắt bài viết bằng AI.');
      }
    } catch (err: any) {
      console.error(err);
      alert(err?.message || 'Lỗi kết nối khi tóm tắt bài viết AI.');
    } finally {
      setSummarizingPostId(null);
    }
  };

  const handleReact = (postId: string, type: string) => {
    setUserReacted((prev) => ({
      ...prev,
      [postId]: prev[postId] === type ? '' : type,
    }));
    setReactions((prev) => {
      const postReactions = prev[postId] || { heart: 8, clap: 5, star: 3 };
      const current = postReactions[type] || 0;
      return {
        ...prev,
        [postId]: {
          ...postReactions,
          [type]: userReacted[postId] === type ? Math.max(0, current - 1) : current + 1,
        },
      };
    });
  };

  return (
    <div
      className={`flex-1 min-h-0 overflow-y-auto scroll-touch ${
        isMobile
          ? 'bg-slate-900 p-2.5 space-y-3 text-slate-100'
          : 'bg-gradient-to-b from-[#f0f9ff] via-[#e8f4fc] to-[#f4fbff] p-4 md:p-6 space-y-5 text-slate-800'
      }`}
    >
      {/* 🌟 1. BANNER SỰ KIỆN NỔI BẬT (Siêu gọn thu mở được trên Mobile) */}
      {isMobile ? (
        <div className="shrink-0 bg-slate-800 border border-slate-700 rounded-2xl px-3 py-2 shadow-sm space-y-2">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setIsBannerExpanded(!isBannerExpanded)}
              className="flex items-center space-x-2 min-w-0 text-left flex-1"
            >
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30 shrink-0">
                🎉 Thông báo
              </span>
              <span className="text-xs font-bold text-slate-100 truncate">
                Chào mừng đến với Secure Workspace
              </span>
            </button>
            <div className="flex items-center space-x-1 shrink-0">
              <button
                type="button"
                onClick={() => setIsBannerExpanded(!isBannerExpanded)}
                className="text-[10px] font-semibold text-sky-400 px-1.5 py-1"
              >
                {isBannerExpanded ? 'Thu gọn' : 'Xem'}
              </button>
              <button
                onClick={() => { fetchFeed(); fetchUpcomingEvents(); }}
                disabled={isLoading}
                className="p-1.5 text-slate-300 bg-slate-900 border border-slate-700 rounded-lg"
                title="Làm mới bảng tin"
              >
                <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {isBannerExpanded && (
            <div className="pt-1.5 border-t border-slate-700 space-y-2 text-xs text-slate-300">
              <p className="text-[11px] leading-relaxed">
                Hệ thống Không Gian Làm Việc Bảo Mật Zero-Trust hoạt động xuyên mạng toàn cầu. Chúc anh chị em làm việc hiệu quả! 🚀
              </p>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  onClick={() => handleReact('featured_banner', 'heart')}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-rose-400 font-semibold"
                >
                  ❤️ {reactions['featured_banner']?.heart || 24}
                </button>
                <button
                  onClick={() => handleReact('featured_banner', 'clap')}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-amber-300 font-semibold"
                >
                  👏 {reactions['featured_banner']?.clap || 18}
                </button>
                <button
                  onClick={() => handleReact('featured_banner', 'star')}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-sky-300 font-semibold"
                >
                  ⭐ {reactions['featured_banner']?.star || 15}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
      <div className="shrink-0 relative overflow-hidden bg-gradient-to-r from-sky-100/90 via-cyan-100/80 to-teal-50/90 border-2 border-sky-200 rounded-[32px] p-5 md:p-6 shadow-lg shadow-sky-200/50 flex flex-col gap-3.5 water-glow text-sky-950">
        <div className="absolute -top-10 -right-10 w-40 h-40 bg-sky-200/40 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-teal-100/50 rounded-full blur-3xl pointer-events-none"></div>

        <div className="flex items-center justify-between relative z-10">
          <div className="flex items-center space-x-2">
            <span className="px-3.5 py-1 rounded-full text-xs font-bold bg-gradient-to-r from-sky-400 to-cyan-400 text-white shadow-md shadow-sky-300 flex items-center space-x-1.5 animate-pulse">
              <PartyPopper className="w-3.5 h-3.5" />
              <span>SỰ KIỆN NỔI BẬT TOÀN THỂ 🫧</span>
            </span>
            <span className="text-xs text-sky-700 font-semibold hidden sm:inline">
              ✨ Tin tức mới nhất hôm nay
            </span>
          </div>

          <button
            onClick={() => { fetchFeed(); fetchUpcomingEvents(); }}
            disabled={isLoading}
            className="p-1.5 text-sky-600 hover:text-sky-900 bg-white hover:bg-sky-100 border border-sky-200 rounded-xl transition shadow-sm"
            title="Làm mới bảng tin"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="relative z-10 space-y-1.5">
          <h1 className="text-base md:text-lg font-black text-sky-950 tracking-tight flex items-center space-x-2">
            <span>🎉 Chào mừng toàn thể thành viên đến với Secure Remote Workspace!</span>
          </h1>
          <p className="text-xs text-sky-800 leading-relaxed max-w-3xl font-medium">
            Hệ thống Không Gian Làm Việc Bảo Mật Zero-Trust chính thức đi vào hoạt động thông suốt xuyên qua mạng Internet toàn cầu với $0 chi phí. Mọi thông báo sự kiện, tiến độ dự án, tài liệu và các cuộc gọi video đều được mã hóa an toàn tuyệt đối. Chúc toàn thể anh chị em một tuần làm việc tràn đầy năng lượng và sáng tạo! 🚀
          </p>
        </div>

        {/* Reaction Buttons on Banner */}
        <div className="relative z-10 pt-1 flex flex-wrap items-center gap-2 text-xs">
          <button
            onClick={() => handleReact('featured_banner', 'heart')}
            className={`px-3 py-1.5 rounded-xl border flex items-center space-x-1.5 transition ${
              userReacted['featured_banner'] === 'heart'
                ? 'bg-rose-500 text-white border-rose-400 font-bold shadow-sm shadow-rose-200'
                : 'bg-white hover:bg-rose-50 text-rose-600 border-rose-200 font-medium'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${userReacted['featured_banner'] === 'heart' ? 'fill-white' : 'fill-rose-500'}`} />
            <span>Thả tim ({reactions['featured_banner']?.heart || 24})</span>
          </button>

          <button
            onClick={() => handleReact('featured_banner', 'clap')}
            className={`px-3 py-1.5 rounded-xl border flex items-center space-x-1.5 transition ${
              userReacted['featured_banner'] === 'clap'
                ? 'bg-amber-500 text-white border-amber-400 font-bold shadow-sm shadow-amber-200'
                : 'bg-white hover:bg-amber-50 text-amber-700 border-amber-200 font-medium'
            }`}
          >
            <span>👏 Hoan hô ({reactions['featured_banner']?.clap || 18})</span>
          </button>

          <button
            onClick={() => handleReact('featured_banner', 'star')}
            className={`px-3 py-1.5 rounded-xl border flex items-center space-x-1.5 transition ${
              userReacted['featured_banner'] === 'star'
                ? 'bg-sky-500 text-white border-sky-400 font-bold shadow-sm shadow-sky-200'
                : 'bg-white hover:bg-sky-50 text-sky-700 border-sky-200 font-medium'
            }`}
          >
            <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
            <span>Tuyệt vời ({reactions['featured_banner']?.star || 15})</span>
          </button>
        </div>
      </div>
      )}

      {/* 📅 MINI CAROUSEL: SỰ KIỆN SẮP DIỄN RA */}
      {upcomingEvents.length > 0 && (
        <div
          className={`shrink-0 rounded-2xl md:rounded-3xl p-3 md:p-4 shadow-sm space-y-2 md:space-y-3 ${
            isMobile
              ? 'bg-slate-800 border border-slate-700'
              : 'bg-white/90 border-2 border-sky-200 shadow-sky-100'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-1.5">
              <span className="text-sm md:text-base">📅</span>
              <span className={`text-[11px] md:text-xs font-black uppercase tracking-wider ${isMobile ? 'text-slate-100' : 'text-sky-950'}`}>
                Lịch Sự Kiện Sắp Diễn Ra
              </span>
            </div>

            {onOpenCalendar && (
              <button
                onClick={onOpenCalendar}
                className={`text-[11px] md:text-xs font-bold flex items-center space-x-0.5 transition ${isMobile ? 'text-sky-400' : 'text-sky-600 hover:text-sky-800'}`}
              >
                <span>Tất cả</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className={isMobile ? 'flex overflow-x-auto gap-2 pb-0.5' : 'grid grid-cols-1 sm:grid-cols-3 gap-3'}>
            {upcomingEvents.map((evt) => {
              const dateObj = new Date(evt.event_date);
              const timeStr = dateObj.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
              const dateStr = `${dateObj.getDate()}/${dateObj.getMonth() + 1}`;

              return (
                <div
                  key={evt.id}
                  onClick={onOpenCalendar}
                  className={
                    isMobile
                      ? 'min-w-[185px] max-w-[200px] shrink-0 p-2.5 bg-slate-900 border border-slate-700 rounded-xl space-y-1 cursor-pointer'
                      : 'p-3 bg-sky-50/70 border border-sky-200 hover:border-sky-300 rounded-2xl transition cursor-pointer space-y-1.5 group shadow-sm hover:shadow-md'
                  }
                >
                  <div className={`flex items-center justify-between text-[10px] font-mono ${isMobile ? 'text-sky-400' : 'text-sky-700'}`}>
                    <span className={`font-bold px-1.5 py-0.5 rounded-md border ${isMobile ? 'bg-slate-800 border-slate-700' : 'bg-white border-sky-200 shadow-inner'}`}>
                      {dateStr} • {timeStr}
                    </span>
                  </div>
                  <h4 className={`text-xs font-bold truncate ${isMobile ? 'text-slate-100' : 'text-sky-950 group-hover:text-sky-800 transition'}`}>
                    {evt.title}
                  </h4>
                  {!isMobile && (
                    <p className="text-[11px] text-sky-600/80 line-clamp-1">
                      {evt.description || 'Sự kiện nội bộ toàn công ty'}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 📝 2. HỘP ĐĂNG BÀI & BÌNH CHỌN (Gọn 1 dòng trên Mobile, chạm để bung khung soạn) */}
      {isMobile && !isMobileComposerOpen ? (
        <button
          type="button"
          onClick={() => setIsMobileComposerOpen(true)}
          className="w-full shrink-0 p-3 bg-slate-800 border border-slate-700 rounded-2xl flex items-center space-x-3 text-left active:scale-[0.99] transition shadow-sm"
        >
          <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-xs font-black text-sky-300 shrink-0">
            {user?.full_name?.charAt(0) || 'U'}
          </div>
          <span className="flex-1 text-xs text-slate-400 truncate">
            Chia sẻ thông báo, hình ảnh tại {roomName}...
          </span>
          <span className="px-2.5 py-1 rounded-xl bg-sky-500 text-white text-[11px] font-bold shrink-0">
            + Đăng
          </span>
        </button>
      ) : (
      <form
        onSubmit={(e) => {
          handleCreatePost(e);
          if (isMobile) setIsMobileComposerOpen(false);
        }}
        className={`shrink-0 rounded-3xl shadow-sm space-y-3 ${
          isMobile
            ? 'p-3.5 bg-slate-800 border border-slate-700'
            : 'p-4 md:p-5 bg-white/95 border-2 border-sky-200 shadow-sky-100'
        }`}
      >
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-sky-400 to-cyan-400 p-0.5 shadow-md shadow-sky-200 shrink-0">
            <div className="w-full h-full bg-white rounded-[14px] flex items-center justify-center text-xs font-black text-sky-700">
              {user?.full_name?.charAt(0) || 'U'}
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <div className={`text-xs font-bold ${isMobile ? 'text-slate-100' : 'text-sky-950'}`}>
              {user?.full_name} <span className="font-normal text-sky-500 font-mono">(@{user?.username})</span>
            </div>
            <div className={`text-[11px] font-medium ${isMobile ? 'text-slate-400' : 'text-sky-600'}`}>
              Đang đăng tại: <span className="underline font-bold">{roomName}</span>
            </div>
          </div>
          {isMobile && (
            <button
              type="button"
              onClick={() => setIsMobileComposerOpen(false)}
              className="p-1.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-400"
              title="Thu gọn"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-1.5 pt-1 text-[11px]">
          <button
            type="button"
            onClick={() => setPostCategory('EVENT')}
            className={`px-3 py-1 rounded-xl transition flex items-center space-x-1 font-bold ${
              postCategory === 'EVENT'
                ? 'bg-gradient-to-r from-sky-400 to-cyan-400 text-white shadow-sm shadow-sky-200'
                : 'bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200/60'
            }`}
          >
            <span>🎉 Sự kiện</span>
          </button>

          <button
            type="button"
            onClick={() => setPostCategory('NOTICE')}
            className={`px-3 py-1 rounded-xl transition flex items-center space-x-1 font-bold ${
              postCategory === 'NOTICE'
                ? 'bg-gradient-to-r from-sky-400 to-teal-400 text-white shadow-sm shadow-sky-200'
                : 'bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200/60'
            }`}
          >
            <span>📢 Thông báo</span>
          </button>

          <button
            type="button"
            onClick={() => setPostCategory('IDEA')}
            className={`px-3 py-1 rounded-xl transition flex items-center space-x-1 font-bold ${
              postCategory === 'IDEA'
                ? 'bg-amber-500 text-white shadow-sm shadow-amber-200'
                : 'bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200/60'
            }`}
          >
            <span>💡 Sáng kiến</span>
          </button>

          <button
            type="button"
            onClick={() => setPostCategory('PROGRESS')}
            className={`px-3 py-1 rounded-xl transition flex items-center space-x-1 font-bold ${
              postCategory === 'PROGRESS'
                ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-200'
                : 'bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200/60'
            }`}
          >
            <span>🚀 Tiến độ</span>
          </button>

          <button
            type="button"
            onClick={() => setPostCategory('RELAX')}
            className={`px-3 py-1 rounded-xl transition flex items-center space-x-1 font-bold ${
              postCategory === 'RELAX'
                ? 'bg-teal-500 text-white shadow-sm shadow-teal-200'
                : 'bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200/60'
            }`}
          >
            <span>☕ Trò chuyện</span>
          </button>
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Tiêu đề bài viết (tùy chọn)... 🫧"
          className="w-full px-3.5 py-2 bg-sky-50/50 border border-sky-200 rounded-xl text-xs font-semibold text-sky-950 placeholder-sky-400 focus:outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100 transition shadow-inner"
        />

        <textarea
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={`Chào ${user?.full_name || 'bạn'}! Hôm nay bạn có sự kiện, tiến độ hay ý tưởng gì mới muốn chia sẻ cùng mọi người không? ✨`}
          className="w-full px-3.5 py-2.5 bg-sky-50/50 border border-sky-200 rounded-2xl text-xs text-slate-800 placeholder-sky-400 focus:outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100 resize-none transition leading-relaxed shadow-inner"
        />

        {/* Poll Builder Section */}
        {isPollOpen && (
          <div className="p-4 bg-sky-50/60 border border-sky-200 rounded-2xl space-y-3 animate-in fade-in">
            <div className="flex items-center justify-between pb-1 border-b border-sky-200">
              <span className="text-xs font-bold text-sky-950 flex items-center space-x-1.5">
                <BarChart2 className="w-4 h-4 text-sky-500" />
                <span>Thăm dò ý kiến / Bình chọn (Poll)</span>
              </span>
              <button
                type="button"
                onClick={() => setIsPollOpen(false)}
                className="text-sky-400 hover:text-sky-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="Câu hỏi bình chọn (Ví dụ: Địa điểm tổ chức Year-End Party?)..."
              className="w-full px-3 py-1.5 bg-white border border-sky-200 rounded-xl text-xs text-sky-950 focus:outline-none focus:border-sky-400"
            />

            <div className="space-y-2">
              {pollOptions.map((opt, idx) => (
                <div key={idx} className="flex items-center space-x-2">
                  <span className="text-[10px] text-sky-600 w-4 font-mono font-bold">{idx + 1}.</span>
                  <input
                    type="text"
                    value={opt}
                    onChange={(e) => {
                      const newOpts = [...pollOptions];
                      newOpts[idx] = e.target.value;
                      setPollOptions(newOpts);
                    }}
                    placeholder={`Lựa chọn ${idx + 1}...`}
                    className="flex-1 px-3 py-1.5 bg-white border border-sky-200 rounded-xl text-xs text-sky-950 focus:outline-none focus:border-sky-400"
                  />
                  {pollOptions.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setPollOptions(pollOptions.filter((_, i) => i !== idx))}
                      className="p-1 text-sky-400 hover:text-rose-500"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {pollOptions.length < 5 && (
              <button
                type="button"
                onClick={() => setPollOptions([...pollOptions, ''])}
                className="text-[11px] font-bold text-sky-600 hover:text-sky-800 flex items-center space-x-1"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Thêm lựa chọn</span>
              </button>
            )}
          </div>
        )}

        {/* Hidden File Input for Image/Video Attachments */}
        <input
          type="file"
          ref={mediaInputRef}
          accept="image/*,video/*"
          multiple
          onChange={handleMediaFilesSelected}
          className="hidden"
        />

        {/* Attached Media Previews */}
        {attachedMedia.length > 0 && (
          <div className="flex flex-wrap gap-2 p-2 bg-sky-50 rounded-2xl border border-sky-200">
            {attachedMedia.map((m, idx) => (
              <div key={idx} className="relative group w-24 h-24 rounded-xl overflow-hidden bg-white border border-sky-200 shadow-sm">
                {m.type === 'image' ? (
                  <img src={`${serverUrl}${m.url}`} alt={m.name} className="w-full h-full object-cover" />
                ) : m.type === 'video' ? (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-sky-100 relative">
                    <VideoIcon className="w-7 h-7 text-sky-500" />
                    <span className="text-[9px] font-mono text-sky-800 mt-1 truncate max-w-[80px] px-1">{m.name}</span>
                    <span className="absolute top-1 left-1 px-1 py-0.2 rounded bg-sky-800/80 text-[8px] font-mono text-white">Video</span>
                  </div>
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-sky-700 text-xs p-1 text-center truncate">
                    {m.name}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setAttachedMedia(attachedMedia.filter((_, i) => i !== idx))}
                  className="absolute top-1 right-1 p-1 rounded-full bg-black/70 hover:bg-rose-600 text-white transition"
                  title="Xóa tệp này"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Upload Progress Bar */}
        {isUploadingMedia && (
          <div className="p-2.5 bg-sky-100 border border-sky-200 rounded-xl space-y-1 text-xs">
            <div className="flex items-center justify-between text-sky-800 font-bold">
              <span className="truncate">Đang tải lên: {uploadingFileName}</span>
              <span className="font-mono">{uploadProgress}%</span>
            </div>
            <div className="w-full bg-white h-1.5 rounded-full overflow-hidden">
              <div className="bg-gradient-to-r from-sky-400 to-teal-400 h-full transition-all duration-300" style={{ width: `${uploadProgress || 0}%` }} />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center space-x-2">
            {!isPollOpen && (
              <button
                type="button"
                onClick={() => setIsPollOpen(true)}
                className="px-2.5 sm:px-3 py-1.5 bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 rounded-xl text-xs font-bold flex items-center space-x-1 transition shadow-sm"
              >
                <BarChart2 className="w-3.5 h-3.5 text-sky-500" />
                <span>{isMobile ? 'Bình chọn' : '+ Thêm bình chọn'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => mediaInputRef.current?.click()}
              disabled={isUploadingMedia}
              className="px-2.5 sm:px-3 py-1.5 bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 rounded-xl text-xs font-bold flex items-center space-x-1 transition shadow-sm"
              title="Đính kèm hình ảnh hoặc video vào bài đăng"
            >
              <Image className="w-3.5 h-3.5 text-sky-500" />
              <span>{isMobile ? 'Ảnh/Video' : '+ Đính kèm Ảnh / Video'}</span>
            </button>
          </div>

          <button
            type="submit"
            disabled={!content.trim() || isUploadingMedia}
            className="px-4 sm:px-5 py-2 bg-gradient-to-r from-sky-400 via-cyan-400 to-teal-300 hover:from-sky-500 hover:to-teal-400 disabled:opacity-40 text-white rounded-2xl text-xs font-bold flex items-center space-x-1.5 transition shadow-md shadow-sky-200 active:scale-95"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{isMobile ? 'Đăng' : 'Đăng bài viết 🫧'}</span>
          </button>
        </div>
      </form>
      )}

      {/* 📰 3. DÒNG THỜI GIAN BÀI VIẾT (TIMELINE FEED) */}
      <div className="space-y-4">
        {posts.map((post) => (
          <div
            key={post.id}
            className="p-5 bg-white/95 border-2 border-sky-200/80 hover:border-sky-300 rounded-3xl shadow-sm hover:shadow-md space-y-3 transition"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-sky-400 to-cyan-300 p-0.5 shrink-0 shadow-sm shadow-sky-100">
                  <div className="w-full h-full bg-white rounded-[14px] flex items-center justify-center text-xs font-black text-sky-700">
                    {post.author_name?.charAt(0) || 'U'}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-bold text-sky-950 flex items-center space-x-1.5">
                    <span>{post.author_name}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-100 border border-sky-200 text-sky-800 font-bold">
                      {post.author_role}
                    </span>
                  </div>
                  <div className="text-[11px] text-sky-600/80 flex items-center space-x-1 font-mono">
                    <Clock className="w-3 h-3 text-sky-500" />
                    <span>{new Date(post.created_at).toLocaleString('vi-VN')}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center space-x-1.5 shrink-0">
                {!post.ai_summary && (
                  <button
                    onClick={() => handleGenerateAiSummary(post)}
                    disabled={summarizingPostId === post.id}
                    className="px-2.5 sm:px-3 py-1 bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 rounded-xl text-[11px] sm:text-xs font-bold flex items-center space-x-1.5 transition shadow-sm"
                  >
                    {summarizingPostId === post.id ? (
                      <RefreshCw className="w-3 h-3 animate-spin text-sky-600" />
                    ) : (
                      <Sparkles className="w-3 h-3 text-sky-500" />
                    )}
                    <span className="hidden sm:inline">✨ AI Tóm tắt 3 ý</span>
                    <span className="sm:hidden">AI</span>
                  </button>
                )}

                {/* 3-Dots Post Action Menu:
                    - SERVER_ADMIN: all rooms & global channel
                    - ROOM_OWNER (Trưởng ban): ONLY in their own/affiliated department room (not Global, not other depts)
                    - Author: their own mistaken post */}
                {(() => {
                  const isDeptHeadOfCurrentRoom =
                    user?.role === 'ROOM_OWNER' &&
                    Boolean(roomId) &&
                    (roomOwnerId === user.id ||
                      Boolean(
                        user.department &&
                          roomName &&
                          (roomName.toLowerCase().includes(user.department.toLowerCase()) ||
                            user.department.toLowerCase().includes(roomName.toLowerCase()))
                      ));
                  const canDelete =
                    user?.role === 'SERVER_ADMIN' ||
                    user?.id === post.author_id ||
                    isDeptHeadOfCurrentRoom;
                  if (!canDelete) return null;
                  return (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenMenuPostId((prev) => (prev === post.id ? null : post.id));
                      }}
                      disabled={deletingPostId === post.id}
                      className="w-8 h-8 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 flex items-center justify-center transition"
                      title="Tùy chọn bài đăng"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>

                    {openMenuPostId === post.id && (
                      <>
                        <div
                          className="fixed inset-0 z-20"
                          onClick={() => setOpenMenuPostId(null)}
                        />
                        <div className="absolute right-0 mt-1.5 w-44 bg-white border border-sky-200 rounded-2xl shadow-xl py-1.5 z-30 animate-fade-in">
                          <button
                            type="button"
                            onClick={() => handleDeletePost(post.id)}
                            className="w-full px-3.5 py-2.5 text-left text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center space-x-2 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Xóa bài đăng</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                  );
                })()}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-black text-sky-950 mb-1.5">{post.title}</h3>
              <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">{post.content}</p>
            </div>

            {/* Post Attached Media (Images & Videos) */}
            {(() => {
              let mediaList: any[] = [];
              if (Array.isArray(post.media_files)) {
                mediaList = post.media_files;
              } else if (typeof post.media_files === 'string') {
                try {
                  mediaList = JSON.parse(post.media_files);
                } catch {
                  mediaList = [];
                }
              }
              if (!mediaList || mediaList.length === 0) return null;

              const imageItems = mediaList.filter((m: any) => m.type === 'image' || m.url?.match(/\.(jpeg|jpg|png|gif|webp)$/i));
              const videoItems = mediaList.filter((m: any) => m.type === 'video' || m.url?.match(/\.(mp4|webm|mov|mkv)$/i));

              return (
                <div className="space-y-2.5 pt-1">
                  {/* Images Gallery */}
                  {imageItems.length > 0 && (
                    <div
                      className={`grid gap-2 ${
                        imageItems.length > 1
                          ? 'grid-cols-2'
                          : 'grid-cols-1'
                      }`}
                    >
                      {imageItems.map((img: any, i: number) => (
                        <div
                          key={i}
                          onClick={() => setLightboxImageUrl(`${serverUrl}${img.url}`)}
                          className="rounded-2xl overflow-hidden max-h-80 bg-sky-50 border border-sky-200 cursor-pointer hover:border-sky-400 transition group relative shadow-inner"
                        >
                          <img
                            src={`${serverUrl}${img.url}`}
                            alt={img.name || 'Ảnh đính kèm'}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Videos */}
                  {videoItems.map((vid: any, i: number) => (
                    <div key={i} className="rounded-2xl overflow-hidden bg-slate-900 border border-sky-200 shadow-md">
                      <video
                        controls
                        playsInline
                        src={`${serverUrl}${vid.url}`}
                        className="w-full max-h-96 object-contain"
                      />
                    </div>
                  ))}
                </div>
              );
            })()}

            {/* Interactive Poll Display */}
            {post.poll && (
              <div className="p-4 bg-sky-50/70 border border-sky-200 rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between pb-1 border-b border-sky-200/80">
                  <span className="text-xs font-bold text-sky-950 flex items-center space-x-1.5">
                    <BarChart2 className="w-4 h-4 text-sky-500" />
                    <span>{post.poll.question}</span>
                  </span>
                  <span className="text-[11px] text-sky-600/80 font-mono">
                    {post.poll.totalVotes} lượt bình chọn
                  </span>
                </div>

                <div className="space-y-2">
                  {post.poll.options.map((opt: string, idx: number) => {
                    const votes = post.poll.votesCount[idx] || 0;
                    const percent = post.poll.totalVotes > 0 ? Math.round((votes / post.poll.totalVotes) * 100) : 0;
                    const isVotedByUser = post.poll.userVotedIndex === idx;

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleVotePoll(post.poll.id, idx)}
                        className={`w-full relative overflow-hidden p-2.5 rounded-xl text-left border transition ${
                          isVotedByUser
                            ? 'border-sky-400 bg-sky-100/90 text-sky-950 font-bold shadow-sm shadow-sky-200'
                            : 'border-sky-200 bg-white/80 hover:bg-sky-50 text-sky-900'
                        }`}
                      >
                        {/* Progress Bar Background */}
                        <div
                          className="absolute inset-y-0 left-0 bg-sky-300/30 transition-all duration-500"
                          style={{ width: `${percent}%` }}
                        />

                        <div className="relative z-10 flex items-center justify-between text-xs">
                          <span className="flex items-center space-x-2">
                            {isVotedByUser && <CheckCircle2 className="w-3.5 h-3.5 text-sky-600" />}
                            <span>{opt}</span>
                          </span>
                          <span className="text-[11px] font-mono text-sky-700">
                            {percent}% ({votes})
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* AI Executive Summary Card */}
            {post.ai_summary && (
              <div className="p-3.5 bg-gradient-to-r from-sky-50 via-cyan-50 to-teal-50/60 border border-sky-200 rounded-2xl space-y-1.5 shadow-sm">
                <div className="flex items-center space-x-1.5 text-xs font-bold text-sky-900">
                  <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                  <span>Trợ lý AI phân tích & tóm tắt 3 điểm trọng yếu:</span>
                </div>
                <div className="text-xs text-sky-950 whitespace-pre-line font-medium leading-relaxed pl-2.5 border-l-2 border-sky-400">
                  {post.ai_summary}
                </div>
              </div>
            )}

            {/* Post Reactions & Comment Bar */}
            <div className="pt-2 border-t border-sky-100 flex flex-wrap items-center justify-between gap-2 text-xs text-sky-700">
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => handleReact(post.id, 'heart')}
                  className={`px-2.5 py-1 rounded-xl flex items-center space-x-1 transition shadow-sm ${
                    userReacted[post.id] === 'heart'
                      ? 'bg-rose-100 text-rose-600 font-bold border border-rose-200'
                      : 'bg-white hover:bg-rose-50 text-slate-600 border border-sky-200'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${userReacted[post.id] === 'heart' ? 'fill-rose-500 text-rose-500' : ''}`} />
                  <span>{reactions[post.id]?.heart || 6}</span>
                </button>

                <button
                  onClick={() => handleReact(post.id, 'clap')}
                  className={`px-2.5 py-1 rounded-xl flex items-center space-x-1 transition shadow-sm ${
                    userReacted[post.id] === 'clap'
                      ? 'bg-amber-100 text-amber-700 font-bold border border-amber-200'
                      : 'bg-white hover:bg-amber-50 text-slate-600 border border-sky-200'
                  }`}
                >
                  <span>👏</span>
                  <span>{reactions[post.id]?.clap || 4}</span>
                </button>

                <button
                  onClick={() => handleReact(post.id, 'star')}
                  className={`px-2.5 py-1 rounded-xl flex items-center space-x-1 transition shadow-sm ${
                    userReacted[post.id] === 'star'
                      ? 'bg-yellow-100 text-yellow-700 font-bold border border-yellow-200'
                      : 'bg-white hover:bg-yellow-50 text-slate-600 border border-sky-200'
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${userReacted[post.id] === 'star' ? 'fill-yellow-500 text-yellow-500' : ''}`} />
                  <span>{reactions[post.id]?.star || 2}</span>
                </button>
              </div>

              {/* Comment Toggle Button */}
              <button
                type="button"
                onClick={() => setExpandedCommentsPostId(expandedCommentsPostId === post.id ? null : post.id)}
                className={`px-3 py-1 rounded-xl flex items-center space-x-1.5 transition font-bold shadow-sm ${
                  expandedCommentsPostId === post.id
                    ? 'bg-sky-100 text-sky-800 border border-sky-300'
                    : 'bg-white hover:bg-sky-50 text-sky-700 border border-sky-200'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5 text-sky-500" />
                <span>Bình luận ({post.comments_count || post.comments?.length || 0})</span>
              </button>
            </div>

            {/* Comments Section */}
            {expandedCommentsPostId === post.id && (
              <div className="pt-3 border-t border-sky-100 space-y-3 animate-fade-in">
                {/* Comments List */}
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {(post.comments || []).length > 0 ? (
                    (post.comments || []).map((c: any) => (
                      <div key={c.id} className="p-2.5 bg-sky-50/70 border border-sky-200 rounded-2xl space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <div className="flex items-center space-x-2">
                            <span className="font-bold text-sky-950">{c.author_name}</span>
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-mono bg-white text-sky-700 border border-sky-200 font-bold">
                              {c.author_role}
                            </span>
                          </div>
                          <span className="text-[10px] text-sky-600/80 font-mono">
                            {c.created_at ? new Date(c.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                          {c.content}
                        </p>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-3 text-xs text-sky-600/80">
                      Chưa có bình luận nào. Hãy là người đầu tiên bình luận! 🫧
                    </div>
                  )}
                </div>

                {/* Comment Input */}
                <div className="flex items-center space-x-2 pt-1">
                  <input
                    type="text"
                    value={commentInputs[post.id] || ''}
                    onChange={(e) => setCommentInputs({ ...commentInputs, [post.id]: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSendComment(post.id);
                      }
                    }}
                    placeholder="Viết bình luận cho bài đăng này..."
                    className="flex-1 px-3 py-2 bg-white border border-sky-200 rounded-xl text-xs text-sky-950 placeholder-sky-400 focus:outline-none focus:border-sky-400 focus:ring-1 focus:ring-sky-200 shadow-inner"
                  />
                  <button
                    type="button"
                    onClick={() => handleSendComment(post.id)}
                    disabled={submittingCommentPostId === post.id || !commentInputs[post.id]?.trim()}
                    className="px-3.5 py-2 bg-gradient-to-r from-sky-400 via-cyan-400 to-teal-300 hover:from-sky-500 hover:to-teal-400 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition flex items-center space-x-1 shrink-0 shadow-md shadow-sky-200 active:scale-95"
                  >
                    <Send className="w-3 h-3" />
                    <span>Gửi</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}

        {posts.length === 0 && !isLoading && (
          <div className="py-12 text-center space-y-2 bg-white/70 rounded-3xl border-2 border-sky-200 shadow-sm">
            <span className="text-3xl">☕</span>
            <p className="text-xs text-sky-700 font-medium">
              Chưa có bài viết nào trong phòng này. Hãy là người đầu tiên chia sẻ thông báo hoặc ý tưởng! 🫧
            </p>
          </div>
        )}
      </div>

      {/* Lightbox Full Image Modal */}
      {lightboxImageUrl && (
        <div
          onClick={() => setLightboxImageUrl(null)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 cursor-pointer animate-fade-in"
        >
          <div className="relative max-w-4xl max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
            <img src={lightboxImageUrl} alt="Full preview" className="max-w-full max-h-[90vh] rounded-2xl object-contain shadow-2xl" />
            <button
              onClick={() => setLightboxImageUrl(null)}
              className="absolute top-3 right-3 p-2 rounded-full bg-black/70 hover:bg-rose-600 text-white transition"
              title="Đóng xem ảnh"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
