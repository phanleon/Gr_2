import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  BarChart3,
  Plus,
  X,
  Lock,
  Users,
  CheckCircle2,
  Circle,
  Square,
  CheckSquare,
  Trash2,
  StopCircle,
  Download,
  Clock,
  Crown,
  EyeOff,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';

interface PollOption {
  index: number;
  text: string;
  votes: number;
  percent: number;
  voters?: Array<{ userId: string; fullName: string; username: string }>;
}

interface Poll {
  id: string;
  roomId: string;
  question: string;
  creatorId: string;
  creatorName: string;
  isAnonymous: boolean;
  allowMultiple: boolean;
  isClosed: boolean;
  expiresAt: string | null;
  createdAt: string;
  totalVotes: number;
  totalVoters: number;
  options: PollOption[];
  myVotes?: number[];
}

interface RoomPollsPanelProps {
  roomId: string;
  isMuted?: boolean;
  /** Called when a poll is created by someone else (used for the unread badge). */
  onNewPoll?: () => void;
}

const DURATION_CHOICES = [
  { label: 'Không giới hạn', value: 0 },
  { label: '5 phút', value: 5 },
  { label: '15 phút', value: 15 },
  { label: '1 giờ', value: 60 },
  { label: '1 ngày', value: 1440 },
  { label: '7 ngày', value: 10080 },
];

const BAR_COLORS = [
  'from-purple-500 to-indigo-500',
  'from-emerald-500 to-teal-500',
  'from-amber-500 to-orange-500',
  'from-sky-500 to-cyan-500',
  'from-pink-500 to-rose-500',
  'from-lime-500 to-green-500',
];

function formatRemaining(expiresAt: string, now: number): string {
  const ms = new Date(expiresAt).getTime() - now;
  if (ms <= 0) return 'Đang đóng...';
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `Còn ${d} ngày ${h} giờ`;
  if (h > 0) return `Còn ${h} giờ ${m} phút`;
  return `Còn ${m}:${String(sec).padStart(2, '0')}`;
}

export const RoomPollsPanel: React.FC<RoomPollsPanelProps> = ({ roomId, isMuted = false, onNewPoll }) => {
  const { user, token, serverUrl } = useAuth();
  const { socket } = useSocket();

  const [polls, setPolls] = useState<Poll[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'active' | 'closed'>('active');
  const [busyPollId, setBusyPollId] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  // Create form
  const [isCreating, setIsCreating] = useState(false);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [allowMultiple, setAllowMultiple] = useState(false);
  const [duration, setDuration] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const authHeaders = useMemo(
    () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }),
    [token]
  );

  const fetchPolls = useCallback(async () => {
    if (!roomId || !token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${serverUrl}/api/rooms/${encodeURIComponent(roomId)}/polls`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) setPolls(data.polls || []);
      else setError(data.error || 'Không tải được danh sách bình chọn');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [roomId, token, serverUrl]);

  useEffect(() => {
    fetchPolls();
  }, [fetchPolls]);

  // Real-time sync
  useEffect(() => {
    if (!socket) return;

    // Make sure this socket is subscribed to the room channel (idempotent on the server)
    const ensureJoined = () => socket.emit('chat:join_room', { roomId });
    ensureJoined();
    socket.on('connect', ensureJoined);

    const mergeKeepingMyVotes = (incoming: Poll) => {
      setPolls((prev) => {
        const existing = prev.find((p) => p.id === incoming.id);
        if (!existing) return [{ ...incoming, myVotes: [] }, ...prev];
        return prev.map((p) => (p.id === incoming.id ? { ...incoming, myVotes: p.myVotes ?? [] } : p));
      });
    };

    const onCreated = (poll: Poll) => {
      if (poll.roomId !== roomId) return;
      mergeKeepingMyVotes(poll);
      if (poll.creatorId !== user?.id) onNewPoll?.();
    };
    const onUpdated = (poll: Poll) => {
      if (poll.roomId === roomId) mergeKeepingMyVotes(poll);
    };
    const onDeleted = (payload: { id: string; roomId: string }) => {
      if (payload.roomId === roomId) setPolls((prev) => prev.filter((p) => p.id !== payload.id));
    };

    socket.on('poll:created', onCreated);
    socket.on('poll:updated', onUpdated);
    socket.on('poll:closed', onUpdated);
    socket.on('poll:deleted', onDeleted);

    return () => {
      socket.off('connect', ensureJoined);
      socket.off('poll:created', onCreated);
      socket.off('poll:updated', onUpdated);
      socket.off('poll:closed', onUpdated);
      socket.off('poll:deleted', onDeleted);
    };
  }, [socket, roomId, user?.id, onNewPoll]);

  // Countdown ticker only while some open poll has a deadline
  const hasTimedPoll = polls.some((p) => !p.isClosed && p.expiresAt);
  useEffect(() => {
    if (!hasTimedPoll) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [hasTimedPoll]);

  const resetForm = () => {
    setQuestion('');
    setOptions(['', '']);
    setIsAnonymous(false);
    setAllowMultiple(false);
    setDuration(0);
    setFormError(null);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cleanOptions = options.map((o) => o.trim()).filter(Boolean);
    if (!question.trim()) return setFormError('Vui lòng nhập câu hỏi');
    if (cleanOptions.length < 2) return setFormError('Cần ít nhất 2 phương án');

    setIsSubmitting(true);
    try {
      const res = await fetch(`${serverUrl}/api/rooms/${encodeURIComponent(roomId)}/polls`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          question: question.trim(),
          options: cleanOptions,
          isAnonymous,
          allowMultiple,
          durationMinutes: duration || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) return setFormError(data.error || 'Không tạo được bình chọn');
      setPolls((prev) => [data.poll, ...prev.filter((p) => p.id !== data.poll.id)]);
      resetForm();
      setIsCreating(false);
      setFilter('active');
    } catch (e: any) {
      setFormError(e.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVote = async (poll: Poll, optionIndex: number) => {
    if (poll.isClosed || busyPollId) return;
    const mine = poll.myVotes ?? [];
    let next: number[];
    if (poll.allowMultiple) {
      next = mine.includes(optionIndex) ? mine.filter((i) => i !== optionIndex) : [...mine, optionIndex];
    } else {
      next = mine.length === 1 && mine[0] === optionIndex ? [] : [optionIndex];
    }

    setBusyPollId(poll.id);
    try {
      const res = await fetch(`${serverUrl}/api/polls/${poll.id}/vote`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ optionIndexes: next }),
      });
      const data = await res.json();
      if (res.ok) {
        setPolls((prev) => prev.map((p) => (p.id === poll.id ? data.poll : p)));
      } else {
        setError(data.error || 'Không gửi được phiếu bầu');
        if (res.status === 409) fetchPolls();
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusyPollId(null);
    }
  };

  const handleClose = async (poll: Poll) => {
    if (!confirm('Kết thúc cuộc bình chọn này? Mọi người sẽ không thể bỏ phiếu thêm.')) return;
    const res = await fetch(`${serverUrl}/api/polls/${poll.id}/close`, { method: 'POST', headers: authHeaders });
    const data = await res.json();
    if (res.ok) setPolls((prev) => prev.map((p) => (p.id === poll.id ? data.poll : p)));
    else setError(data.error);
  };

  const handleDelete = async (poll: Poll) => {
    if (!confirm('Xóa vĩnh viễn cuộc bình chọn và toàn bộ phiếu bầu?')) return;
    const res = await fetch(`${serverUrl}/api/polls/${poll.id}`, { method: 'DELETE', headers: authHeaders });
    const data = await res.json();
    if (res.ok) setPolls((prev) => prev.filter((p) => p.id !== poll.id));
    else setError(data.error);
  };

  const handleExport = async (poll: Poll) => {
    const res = await fetch(`${serverUrl}/api/polls/${poll.id}/export`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return setError('Không xuất được kết quả');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ket_qua_binh_chon_${poll.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const canModerate = (poll: Poll) =>
    poll.creatorId === user?.id || user?.role === 'SERVER_ADMIN' || user?.role === 'ROOM_OWNER';

  const activePolls = polls.filter((p) => !p.isClosed);
  const closedPolls = polls.filter((p) => p.isClosed);
  const visible = filter === 'active' ? activePolls : closedPolls;

  return (
    <div className="flex flex-col h-full min-h-0 bg-white/90">
      {/* Toolbar */}
      <div className="px-3 py-2 border-b border-sky-200/80 flex items-center justify-between shrink-0 bg-sky-50/50">
        <div className="flex bg-white border border-sky-200 rounded-xl p-0.5 text-[11px] font-bold shadow-sm">
          <button
            onClick={() => setFilter('active')}
            className={`px-2.5 py-1 rounded-lg transition ${
              filter === 'active'
                ? 'bg-gradient-to-r from-sky-400 to-cyan-400 text-white shadow-sm shadow-sky-200'
                : 'text-sky-700 hover:text-sky-950 hover:bg-sky-50'
            }`}
          >
            Đang mở ({activePolls.length})
          </button>
          <button
            onClick={() => setFilter('closed')}
            className={`px-2.5 py-1 rounded-lg transition ${
              filter === 'closed'
                ? 'bg-gradient-to-r from-sky-400 to-cyan-400 text-white shadow-sm shadow-sky-200'
                : 'text-sky-700 hover:text-sky-950 hover:bg-sky-50'
            }`}
          >
            Đã kết thúc ({closedPolls.length})
          </button>
        </div>
        {!isCreating && (
          <button
            onClick={() => setIsCreating(true)}
            disabled={isMuted}
            title={isMuted ? 'Bạn đang bị tắt tiếng trong phòng này' : 'Tạo bình chọn mới'}
            className="px-2.5 py-1 bg-gradient-to-r from-sky-400 via-cyan-400 to-teal-300 hover:from-sky-500 hover:to-teal-400 disabled:opacity-40 text-white rounded-xl text-[11px] font-bold flex items-center space-x-1 transition shadow-sm shadow-sky-200 active:scale-95"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tạo mới 🫧</span>
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {error && (
          <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-[11px] text-rose-700 flex items-start space-x-2">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-500" />
            <span className="flex-1">{error}</span>
            <button onClick={() => setError(null)}>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Create form */}
        {isCreating && (
          <form
            onSubmit={handleCreate}
            className="p-3 bg-white/95 border-2 border-sky-200 rounded-2xl space-y-2.5 animate-fade-in shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-sky-950 flex items-center space-x-1.5">
                <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                <span>Bình chọn mới 🫧</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setIsCreating(false);
                }}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={300}
              rows={2}
              autoFocus
              placeholder="Câu hỏi, VD: Team building quý này đi đâu? 🏖️"
              className="w-full px-3 py-2 bg-sky-50/60 border border-sky-200 rounded-xl text-xs text-slate-800 placeholder-sky-400 resize-none focus:outline-none focus:border-sky-400 focus:ring-1 focus:ring-sky-200 shadow-inner"
            />

            <div className="space-y-1.5">
              {options.map((opt, idx) => (
                <div key={idx} className="flex items-center space-x-1.5">
                  <span className="text-[10px] font-mono text-sky-600 w-4 text-right font-bold">{idx + 1}.</span>
                  <input
                    value={opt}
                    maxLength={120}
                    onChange={(e) => setOptions((prev) => prev.map((o, i) => (i === idx ? e.target.value : o)))}
                    placeholder={`Phương án ${idx + 1}`}
                    className="flex-1 px-2.5 py-1.5 bg-sky-50/60 border border-sky-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-sky-400 shadow-inner"
                  />
                  {options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-slate-400 hover:text-rose-500"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {options.length < 10 && (
                <button
                  type="button"
                  onClick={() => setOptions((prev) => [...prev, ''])}
                  className="ml-5 text-[11px] text-sky-600 hover:text-sky-800 font-bold flex items-center space-x-1"
                >
                  <Plus className="w-3 h-3 text-sky-500" />
                  <span>Thêm phương án</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <label className="flex items-center space-x-1.5 px-2 py-1.5 bg-sky-50/70 border border-sky-200 rounded-lg cursor-pointer text-slate-700 font-medium">
                <input type="checkbox" checked={isAnonymous} onChange={(e) => setIsAnonymous(e.target.checked)} />
                <EyeOff className="w-3 h-3 text-amber-500" />
                <span>Bỏ phiếu kín</span>
              </label>
              <label className="flex items-center space-x-1.5 px-2 py-1.5 bg-sky-50/70 border border-sky-200 rounded-lg cursor-pointer text-slate-700 font-medium">
                <input type="checkbox" checked={allowMultiple} onChange={(e) => setAllowMultiple(e.target.checked)} />
                <CheckSquare className="w-3 h-3 text-emerald-500" />
                <span>Chọn nhiều</span>
              </label>
            </div>

            <div className="flex items-center space-x-2 text-[11px] text-slate-600">
              <Clock className="w-3.5 h-3.5 text-sky-500" />
              <span className="font-medium">Thời hạn:</span>
              <select
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="flex-1 px-2 py-1 bg-white border border-sky-200 rounded-lg text-slate-700 focus:outline-none focus:border-sky-400 shadow-sm"
              >
                {DURATION_CHOICES.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            {formError && <div className="text-[11px] text-rose-500 font-medium">{formError}</div>}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2 bg-gradient-to-r from-sky-400 via-cyan-400 to-teal-300 hover:from-sky-500 hover:to-teal-400 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition shadow-sm shadow-sky-200 active:scale-95"
            >
              {isSubmitting ? 'Đang tạo...' : '🚀 Đăng bình chọn 🫧'}
            </button>
          </form>
        )}

        {loading && polls.length === 0 && (
          <div className="text-center text-[11px] text-sky-600/70 py-8">Đang tải bình chọn...</div>
        )}

        {!loading && visible.length === 0 && !isCreating && (
          <div className="text-center py-10 space-y-2">
            <div className="inline-flex p-3 bg-sky-50 border border-sky-200 rounded-2xl shadow-sm">
              <BarChart3 className="w-6 h-6 text-sky-400" />
            </div>
            <p className="text-[11px] text-sky-600/80 font-medium">
              {filter === 'active' ? 'Chưa có cuộc bình chọn nào đang mở ☁️' : 'Chưa có cuộc bình chọn nào kết thúc'}
            </p>
          </div>
        )}

        {/* Poll cards */}
        {visible.map((poll) => {
          const mine = poll.myVotes ?? [];
          const hasVoted = mine.length > 0;
          const maxVotes = Math.max(0, ...poll.options.map((o) => o.votes));
          const showResults = hasVoted || poll.isClosed;

          return (
            <div
              key={poll.id}
              className={`p-3 rounded-2xl border space-y-2.5 transition shadow-sm ${
                poll.isClosed ? 'bg-white/70 border-sky-200/80' : 'bg-white/95 border-2 border-sky-200'
              }`}
            >
              {/* Header */}
              <div className="space-y-1">
                <div className="flex items-center flex-wrap gap-1 text-[10px]">
                  {poll.isClosed ? (
                    <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 font-bold border border-slate-200">ĐÃ KẾT THÚC</span>
                  ) : (
                    <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-600 font-bold border border-emerald-200 flex items-center space-x-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      <span>LIVE</span>
                    </span>
                  )}
                  {poll.isAnonymous && (
                    <span className="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 font-bold border border-amber-200 flex items-center space-x-0.5">
                      <Lock className="w-2.5 h-2.5" />
                      <span>Phiếu kín</span>
                    </span>
                  )}
                  {poll.allowMultiple && (
                    <span className="px-1.5 py-0.5 rounded-md bg-sky-50 text-sky-700 font-bold border border-sky-200">Chọn nhiều</span>
                  )}
                  {!poll.isClosed && poll.expiresAt && (
                    <span className="px-1.5 py-0.5 rounded-md bg-sky-100 text-sky-800 font-bold border border-sky-200 font-mono flex items-center space-x-0.5">
                      <Clock className="w-2.5 h-2.5" />
                      <span>{formatRemaining(poll.expiresAt, now)}</span>
                    </span>
                  )}
                </div>
                <h4 className="text-xs font-black text-sky-950 leading-snug break-words">{poll.question}</h4>
                <p className="text-[10px] text-sky-600/80 font-medium">
                  bởi {poll.creatorId === user?.id ? 'Bạn 🐾' : poll.creatorName} ·{' '}
                  {new Date(poll.createdAt.replace(' ', 'T') + (poll.createdAt.includes('Z') ? '' : 'Z')).toLocaleString('vi-VN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    day: '2-digit',
                    month: '2-digit',
                  })}
                </p>
              </div>

              {/* Options */}
              <div className="space-y-1.5">
                {poll.options.map((opt) => {
                  const selected = mine.includes(opt.index);
                  const isLeader = poll.isClosed && opt.votes > 0 && opt.votes === maxVotes;
                  const color = BAR_COLORS[opt.index % BAR_COLORS.length];
                  const Icon = poll.allowMultiple
                    ? selected
                      ? CheckSquare
                      : Square
                    : selected
                    ? CheckCircle2
                    : Circle;

                  return (
                    <button
                      key={opt.index}
                      onClick={() => handleVote(poll, opt.index)}
                      disabled={poll.isClosed || busyPollId === poll.id}
                      title={
                        !poll.isAnonymous && opt.voters && opt.voters.length > 0
                          ? opt.voters.map((v) => v.fullName).join(', ')
                          : undefined
                      }
                      className={`relative w-full text-left rounded-xl border overflow-hidden transition shadow-sm ${
                        selected
                          ? 'border-sky-400 bg-sky-50/80 ring-1 ring-sky-300 font-bold'
                          : 'border-sky-200 bg-white/80 hover:bg-sky-50/50'
                      } ${poll.isClosed ? 'cursor-default' : 'cursor-pointer'}`}
                    >
                      {showResults && (
                        <div
                          className={`absolute inset-y-0 left-0 bg-gradient-to-r ${color} opacity-20 transition-all duration-700 ease-out`}
                          style={{ width: `${opt.percent}%` }}
                        />
                      )}
                      <div className="relative px-2.5 py-1.5 flex items-center space-x-2">
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${selected ? 'text-sky-600' : 'text-sky-300'}`} />
                        <span className="flex-1 text-[11px] text-slate-800 break-words font-medium">{opt.text}</span>
                        {isLeader && <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                        {showResults && (
                          <span className="text-[10px] font-mono font-bold text-sky-800 shrink-0">
                            {opt.percent}% · {opt.votes}
                          </span>
                        )}
                      </div>
                      {showResults && !poll.isAnonymous && opt.voters && opt.voters.length > 0 && (
                        <div className="relative px-2.5 pb-1.5 -mt-0.5 flex items-center -space-x-1">
                          {opt.voters.slice(0, 6).map((v) => (
                            <span
                              key={v.userId}
                              className="w-4 h-4 rounded-full bg-sky-100 border border-sky-300 text-[7px] font-bold text-sky-800 flex items-center justify-center uppercase shadow-inner"
                            >
                              {(v.fullName || v.username || '?').slice(0, 1)}
                            </span>
                          ))}
                          {opt.voters.length > 6 && (
                            <span className="pl-2 text-[9px] text-sky-600 font-medium">+{opt.voters.length - 6}</span>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between pt-1 border-t border-sky-100">
                <span className="text-[10px] text-sky-600/80 flex items-center space-x-1 font-medium">
                  <Users className="w-3 h-3 text-sky-500" />
                  <span>
                    {poll.totalVoters} người tham gia
                    {!showResults && !poll.isClosed && ' · bỏ phiếu để xem kết quả'}
                  </span>
                </span>
                <div className="flex items-center space-x-0.5">
                  <button
                    onClick={() => handleExport(poll)}
                    className="p-1 text-sky-500 hover:text-sky-800 hover:bg-sky-50 rounded-md transition"
                    title="Xuất kết quả CSV"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  {canModerate(poll) && !poll.isClosed && (
                    <button
                      onClick={() => handleClose(poll)}
                      className="p-1 text-amber-600 hover:text-amber-800 hover:bg-amber-50 rounded-md transition"
                      title="Kết thúc bình chọn"
                    >
                      <StopCircle className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {canModerate(poll) && (
                    <button
                      onClick={() => handleDelete(poll)}
                      className="p-1 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-md transition"
                      title="Xóa bình chọn"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

