import React, { useEffect, useMemo, useState } from 'react';
import {
  Users,
  Search,
  PhoneCall,
  Video,
  Building2,
  RefreshCw,
  Wifi,
  MessageCircle,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useIsMobileLayout } from '../../utils/platform';
import { DirectMessengerView, UserCustomStatus } from './DirectMessengerView';

export interface ColleagueInfo {
  id: string;
  username: string;
  full_name: string;
  role: string;
  department: string;
  is_online?: boolean;
}

interface ColleaguesDirectoryViewProps {
  onStartDirectCall: (colleague: ColleagueInfo, callType: 'voice' | 'video') => void;
  unreadDmByUser?: Record<string, number>;
  onClearUnreadDm?: (userId: string) => void;
}

const STATUS_PRESETS: { emoji: string; text: string }[] = [
  { emoji: '🟢', text: 'Đang rảnh, sẵn sàng trao đổi' },
  { emoji: '💻', text: 'Đang tập trung làm việc' },
  { emoji: '🎧', text: 'Đang họp' },
  { emoji: '🚀', text: 'Đang chạy deadline' },
  { emoji: '☕', text: 'Đang nghỉ giải lao' },
  { emoji: '🌙', text: 'Bận — sẽ trả lời sau' },
];

export const ColleaguesDirectoryView: React.FC<ColleaguesDirectoryViewProps> = ({
  onStartDirectCall,
  unreadDmByUser,
  onClearUnreadDm,
}) => {
  const { token, serverUrl, user } = useAuth();
  const { socket, onlineUserIds } = useSocket();
  const isMobile = useIsMobileLayout();

  const [colleagues, setColleagues] = useState<ColleagueInfo[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedDept, setSelectedDept] = useState<string>('ALL');

  // Direct Messenger State
  const [activeChatPeer, setActiveChatPeer] = useState<ColleagueInfo | null>(null);
  const [unreadByUser, setUnreadByUser] = useState<Record<string, number>>({});
  const [statusMap, setStatusMap] = useState<Record<string, UserCustomStatus>>({});
  const [isStatusPickerOpen, setIsStatusPickerOpen] = useState<boolean>(false);
  const [customStatusEmoji, setCustomStatusEmoji] = useState<string>('🟢');
  const [customStatusText, setCustomStatusText] = useState<string>('');

  const fetchColleagues = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${serverUrl}/api/colleagues`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.colleagues)) {
          setColleagues(data.colleagues);
          return;
        }
      }

      const adminRes = await fetch(`${serverUrl}/api/admin/users`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (adminRes.ok) {
        const data = await adminRes.json();
        const usersList = (data.users || [])
          .filter((u: any) => u.is_active !== 0)
          .map((u: any) => ({
            id: u.id,
            username: u.username,
            full_name: u.full_name,
            role: u.role,
            department: u.department || 'Toàn Công Ty',
            is_online: Boolean(u.is_online),
          }));
        setColleagues(usersList);
      }
    } catch (err) {
      console.error('[ColleaguesDirectory] Fetch error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchColleagues();
  }, [serverUrl, token]);

  // Listen for custom statuses & incoming DMs for unread badges
  useEffect(() => {
    if (!socket) return;

    const handleStatusMap = (map: Record<string, UserCustomStatus>) => {
      if (map && typeof map === 'object') {
        setStatusMap(map);
      }
    };

    const handleIncomingDm = (msg: any) => {
      if (msg.sender_id && msg.sender_id !== user?.id && msg.sender_id !== activeChatPeer?.id) {
        setUnreadByUser((prev) => ({
          ...prev,
          [msg.sender_id]: (prev[msg.sender_id] || 0) + 1,
        }));
      }
    };

    socket.on('presence:status_map', handleStatusMap);
    socket.on('chat:direct_message', handleIncomingDm);

    return () => {
      socket.off('presence:status_map', handleStatusMap);
      socket.off('chat:direct_message', handleIncomingDm);
    };
  }, [socket, user?.id, activeChatPeer?.id]);

  const handleSetMyStatus = (emoji: string, text: string) => {
    if (!socket) return;
    socket.emit('user:set_status', { emoji, text });
    setIsStatusPickerOpen(false);
  };

  const openChatWith = (colleague: ColleagueInfo) => {
    setActiveChatPeer(colleague);
    onClearUnreadDm?.(colleague.id);
    setUnreadByUser((prev) => {
      if (!prev[colleague.id]) return prev;
      const next = { ...prev };
      delete next[colleague.id];
      return next;
    });
  };

  const mergedUnreadByUser = useMemo(() => {
    const out: Record<string, number> = { ...(unreadDmByUser || {}) };
    Object.entries(unreadByUser).forEach(([k, v]) => {
      out[k] = Math.max(out[k] || 0, v);
    });
    return out;
  }, [unreadDmByUser, unreadByUser]);

  // Exclude current user's own account from the colleagues list
  const enrichedColleagues = useMemo(() => {
    return colleagues
      .filter((c) => c.id !== user?.id)
      .map((c) => ({
        ...c,
        is_online: onlineUserIds.includes(c.id) || Boolean(c.is_online),
      }));
  }, [colleagues, onlineUserIds, user?.id]);

  // Keep activeChatPeer online state fresh
  const syncedActivePeer = useMemo(() => {
    if (!activeChatPeer) return null;
    return enrichedColleagues.find((c) => c.id === activeChatPeer.id) || activeChatPeer;
  }, [activeChatPeer, enrichedColleagues]);

  const departments = useMemo(() => {
    const set = new Set<string>();
    enrichedColleagues.forEach((c) => {
      if (c.department) set.add(c.department);
    });
    return ['ALL', ...Array.from(set).sort()];
  }, [enrichedColleagues]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return enrichedColleagues
      .filter((c) => {
        if (selectedDept !== 'ALL' && c.department !== selectedDept) return false;
        if (!q) return true;
        return (
          c.full_name.toLowerCase().includes(q) ||
          c.username.toLowerCase().includes(q) ||
          (c.department || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const unreadA = mergedUnreadByUser[a.id] || 0;
        const unreadB = mergedUnreadByUser[b.id] || 0;
        if (unreadA !== unreadB) return unreadB - unreadA;
        if (a.is_online !== b.is_online) return a.is_online ? -1 : 1;
        return a.full_name.localeCompare(b.full_name);
      });
  }, [enrichedColleagues, searchTerm, selectedDept, mergedUnreadByUser]);

  const onlineCount = enrichedColleagues.filter((c) => c.is_online).length;
  const myStatus = user?.id ? statusMap[user.id] : undefined;

  // Mobile: Full-screen Messenger when a peer is active
  if (isMobile && syncedActivePeer) {
    return (
      <DirectMessengerView
        peer={syncedActivePeer}
        peerStatus={statusMap[syncedActivePeer.id]}
        onBack={() => setActiveChatPeer(null)}
        onStartDirectCall={onStartDirectCall}
        isMobile={true}
      />
    );
  }

  // Desktop: Split-pane Messenger when a peer is active
  if (!isMobile && syncedActivePeer) {
    return (
      <div className="flex-1 flex h-full min-h-0 overflow-hidden bg-white">
        {/* Left Compact Colleagues Rail */}
        <div className="w-72 xl:w-80 border-r border-sky-200/80 bg-sky-50/40 flex flex-col shrink-0">
          <div className="p-3 border-b border-sky-200/80 space-y-2 bg-white/90">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-sky-950 flex items-center space-x-1.5">
                <MessageCircle className="w-4 h-4 text-sky-500" />
                <span>Messenger Đồng Nghiệp</span>
              </span>
              <button
                type="button"
                onClick={() => setActiveChatPeer(null)}
                className="text-[11px] font-bold text-sky-600 hover:text-sky-900 px-2 py-1 rounded-lg hover:bg-sky-50 transition"
              >
                Xem lưới
              </button>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-sky-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm đồng nghiệp..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-xs focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {filtered
              .filter((c) => c.id !== user?.id)
              .map((c) => {
                const isSelected = syncedActivePeer.id === c.id;
                const unread = unreadByUser[c.id] || 0;
                const st = statusMap[c.id];
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => openChatWith(c)}
                    className={`w-full p-2.5 rounded-2xl flex items-center space-x-2.5 text-left transition ${
                      isSelected
                        ? 'bg-sky-500 text-white shadow-md'
                        : 'hover:bg-sky-100/70 text-sky-950'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-black ${
                          isSelected ? 'bg-white/20 text-white' : 'bg-sky-500/15 text-sky-700'
                        }`}
                      >
                        {c.full_name?.charAt(0)?.toUpperCase() || 'U'}
                      </div>
                      <span
                        className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 ${
                          isSelected ? 'border-sky-500' : 'border-white'
                        } ${c.is_online ? 'bg-emerald-400' : 'bg-slate-400'}`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">{c.full_name}</div>
                      <div
                        className={`text-[10px] truncate ${
                          isSelected ? 'text-sky-100' : 'text-sky-700/75'
                        }`}
                      >
                        {st?.text ? `${st.emoji} ${st.text}` : c.department}
                      </div>
                    </div>
                    {unread > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black shrink-0">
                        {unread}
                      </span>
                    )}
                  </button>
                );
              })}
          </div>
        </div>

        {/* Right Full Messenger Conversation */}
        <DirectMessengerView
          peer={syncedActivePeer}
          peerStatus={statusMap[syncedActivePeer.id]}
          onStartDirectCall={onStartDirectCall}
          isMobile={false}
        />
      </div>
    );
  }

  return (
    <div
      className={`flex-1 flex flex-col h-full overflow-hidden ${
        isMobile
          ? 'bg-slate-900 text-slate-100'
          : 'bg-gradient-to-b from-[#f0f9ff] via-[#e8f4fc] to-[#f4fbff] text-slate-800'
      }`}
    >
      {/* Ultra-Clean Compact Header */}
      <div
        className={`px-3.5 py-2.5 md:px-5 md:py-3 border-b flex items-center justify-between gap-2 shrink-0 ${
          isMobile
            ? 'bg-slate-900 border-slate-800'
            : 'bg-white/90 backdrop-blur-md border-sky-200/80'
        }`}
      >
        <div className="flex items-center space-x-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-sky-500 to-teal-400 text-white flex items-center justify-center shadow-sm shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div className="flex items-center space-x-2 min-w-0">
            <h1 className={`text-sm md:text-base font-black truncate ${isMobile ? 'text-slate-100' : 'text-sky-950'}`}>
              Đồng Nghiệp
            </h1>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center space-x-1 shrink-0 ${
                isMobile
                  ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>{onlineCount}/{enrichedColleagues.length}</span>
            </span>
          </div>
        </div>

        <div className="flex items-center space-x-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsStatusPickerOpen((v) => !v)}
            className={`h-8 px-2.5 rounded-xl text-[11px] font-bold flex items-center space-x-1 transition border ${
              isMobile
                ? 'bg-slate-800 border-slate-700 text-amber-300'
                : 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-800'
            }`}
            title="Đặt trạng thái hoạt động của bạn"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="max-w-[100px] sm:max-w-[150px] truncate">
              {myStatus?.text ? `${myStatus.emoji} ${myStatus.text}` : 'Trạng thái'}
            </span>
          </button>

          <button
            type="button"
            onClick={fetchColleagues}
            disabled={isLoading}
            className={`h-8 w-8 rounded-xl flex items-center justify-center transition border ${
              isMobile
                ? 'bg-slate-800 border-slate-700 text-sky-400'
                : 'bg-white hover:bg-sky-50 border-sky-200 text-sky-700'
            }`}
            title="Làm mới danh sách"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Custom Status Picker Panel */}
      {isStatusPickerOpen && (
        <div
          className={`px-4 md:px-5 py-3 border-b space-y-2.5 shrink-0 ${
            isMobile ? 'bg-slate-800/95 border-slate-700' : 'bg-amber-50/80 border-amber-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-black">Trạng thái hoạt động của bạn (hiện với mọi đồng nghiệp):</span>
            <button type="button" onClick={() => setIsStatusPickerOpen(false)} className="p-1 opacity-70 hover:opacity-100">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {STATUS_PRESETS.map((st) => (
              <button
                key={st.text}
                type="button"
                onClick={() => handleSetMyStatus(st.emoji, st.text)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition ${
                  isMobile
                    ? 'bg-slate-900 border-slate-700 text-slate-200 hover:border-sky-500'
                    : 'bg-white border-amber-200 text-slate-800 hover:bg-amber-100/70'
                }`}
              >
                {st.emoji} {st.text}
              </button>
            ))}
            {myStatus?.text && (
              <button
                type="button"
                onClick={() => handleSetMyStatus('', '')}
                className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-rose-500/15 text-rose-500 border border-rose-500/30"
              >
                Xóa trạng thái
              </button>
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (customStatusText.trim()) {
                handleSetMyStatus(customStatusEmoji || '💬', customStatusText.trim());
                setCustomStatusText('');
              }
            }}
            className="flex items-center gap-2 max-w-md"
          >
            <input
              type="text"
              value={customStatusEmoji}
              onChange={(e) => setCustomStatusEmoji(e.target.value)}
              className={`w-11 text-center py-1.5 rounded-xl border text-sm ${
                isMobile ? 'bg-slate-900 border-slate-700' : 'bg-white border-amber-200'
              }`}
            />
            <input
              type="text"
              value={customStatusText}
              onChange={(e) => setCustomStatusText(e.target.value)}
              placeholder="Hoặc nhập trạng thái tùy chỉnh..."
              className={`flex-1 px-3 py-1.5 rounded-xl border text-xs ${
                isMobile ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-amber-200 text-slate-800'
              }`}
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-xl bg-sky-500 text-white text-xs font-bold"
            >
              Lưu
            </button>
          </form>
        </div>
      )}

      {/* Search & Department Filter Bar */}
      <div
        className={`px-4 md:px-5 py-3 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0 ${
          isMobile ? 'bg-slate-900/90 border-slate-800' : 'bg-sky-50/70 border-sky-200/70'
        }`}
      >
        <div className="relative flex-1 max-w-md">
          <Search className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${isMobile ? 'text-slate-400' : 'text-sky-400'}`} />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm đồng nghiệp theo tên hoặc phòng ban..."
            className={`w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl text-xs focus:outline-none border ${
              isMobile
                ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder-slate-400 focus:border-sky-500'
                : 'bg-white border-sky-200 text-slate-800 placeholder-sky-400 focus:border-sky-400 shadow-inner'
            }`}
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {departments.map((dept) => (
            <button
              key={dept}
              type="button"
              onClick={() => setSelectedDept(dept)}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition border ${
                selectedDept === dept
                  ? 'bg-sky-500 text-white border-sky-400 shadow-sm'
                  : isMobile
                  ? 'bg-slate-800 text-slate-300 border-slate-700 active:bg-slate-700'
                  : 'bg-white text-sky-700 border-sky-200 hover:bg-sky-50'
              }`}
            >
              {dept === 'ALL' ? `Tất cả (${enrichedColleagues.length})` : dept}
            </button>
          ))}
        </div>
      </div>

      {/* Colleagues Grid */}
      <div className="flex-1 overflow-y-auto p-4 md:p-5 pb-24 md:pb-6 scroll-touch">
        {filtered.length === 0 && !isLoading ? (
          <div className={`py-16 text-center text-sm space-y-2 ${isMobile ? 'text-slate-400' : 'text-sky-600/80'}`}>
            <div className="text-3xl">👥</div>
            <p className="font-medium">Không tìm thấy đồng nghiệp nào khớp với bộ lọc.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {filtered.map((colleague) => {
              const unread = mergedUnreadByUser[colleague.id] || 0;
              const st = statusMap[colleague.id];

              return (
                <div
                  key={colleague.id}
                  className={`p-3.5 sm:p-4 rounded-2xl sm:rounded-3xl transition flex flex-col justify-between space-y-3 ${
                    isMobile
                      ? 'bg-slate-800 border border-slate-700 shadow-md'
                      : 'bg-white/95 border-2 border-sky-200/80 hover:border-sky-300 shadow-sm hover:shadow-md'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center space-x-3 min-w-0">
                      <div className="relative shrink-0">
                        <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-sky-500 via-cyan-400 to-teal-400 p-0.5 shadow-sm">
                          <div
                            className={`w-full h-full rounded-[14px] flex items-center justify-center text-base font-black ${
                              isMobile ? 'bg-slate-900 text-sky-300' : 'bg-white text-sky-700'
                            }`}
                          >
                            {colleague.full_name?.charAt(0)?.toUpperCase() || 'U'}
                          </div>
                        </div>
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 ${
                            isMobile ? 'border-slate-800' : 'border-white'
                          } ${colleague.is_online ? 'bg-emerald-400' : 'bg-slate-500'}`}
                          title={colleague.is_online ? 'Đang trực tuyến' : 'Ngoại tuyến'}
                        />
                        {unread > 0 && (
                          <span className="absolute -top-1 -right-1 flex h-3 w-3" title="Có tin nhắn chưa đọc">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                            <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500 border border-white" />
                          </span>
                        )}
                      </div>

                      <div className="min-w-0">
                        <div
                          className={`text-sm font-black truncate ${
                            isMobile ? 'text-slate-100' : 'text-sky-950'
                          }`}
                        >
                          {colleague.full_name}
                        </div>
                        <div className={`text-[11px] font-medium truncate ${isMobile ? 'text-slate-400' : 'text-sky-700/80'}`}>
                          {colleague.department || 'Toàn Công Ty'}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                        colleague.is_online
                          ? isMobile
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : isMobile
                          ? 'bg-slate-900 text-slate-400 border-slate-700'
                          : 'bg-slate-50 text-slate-500 border-slate-200'
                      }`}
                    >
                      <Wifi className="w-2.5 h-2.5" />
                      <span>{colleague.is_online ? 'Online' : 'Offline'}</span>
                    </span>
                  </div>

                  {/* Custom Live Status Pill */}
                  {st?.text && (
                    <div
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center space-x-1.5 border ${
                        isMobile
                          ? 'bg-slate-900/90 border-amber-500/30 text-amber-300'
                          : 'bg-amber-50/90 border-amber-200 text-amber-900'
                      }`}
                    >
                      <span>{st.emoji}</span>
                      <span className="truncate">{st.text}</span>
                    </div>
                  )}

                  {/* Role Badge */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span
                      className={`px-2 py-0.5 rounded-lg border font-semibold text-[10px] ${
                        isMobile
                          ? 'bg-slate-900 border-slate-700 text-slate-300'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      {colleague.role === 'SERVER_ADMIN'
                        ? '🛡️ Quản trị viên'
                        : colleague.role === 'ROOM_OWNER'
                        ? '👑 Trưởng phòng'
                        : '💻 Nhân viên'}
                    </span>
                  </div>

                  {/* Messenger + Voice + Video Actions */}
                  <div
                    className={`grid grid-cols-3 gap-2 pt-2.5 border-t ${
                      isMobile ? 'border-slate-700/80' : 'border-sky-100'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openChatWith(colleague)}
                      className="relative min-h-[42px] px-2.5 py-2 rounded-2xl text-xs font-bold flex items-center justify-center space-x-1 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white shadow-md transition active:scale-95"
                      title={`Nhắn tin với ${colleague.full_name}`}
                    >
                      <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Nhắn tin</span>
                      {unread > 0 && (
                        <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center shadow">
                          {unread}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartDirectCall(colleague, 'voice')}
                      className="min-h-[42px] px-2.5 py-2 rounded-2xl text-xs font-bold flex items-center justify-center space-x-1 bg-emerald-500 hover:bg-emerald-400 text-white shadow-md shadow-emerald-950/20 transition active:scale-95"
                      title={`Gọi thoại với ${colleague.full_name}`}
                    >
                      <PhoneCall className="w-3.5 h-3.5 shrink-0" />
                      <span>Gọi thoại</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartDirectCall(colleague, 'video')}
                      className="min-h-[42px] px-2.5 py-2 rounded-2xl text-xs font-bold flex items-center justify-center space-x-1 bg-sky-500 hover:bg-sky-400 text-white shadow-md shadow-sky-950/20 transition active:scale-95"
                      title={`Gọi Video với ${colleague.full_name}`}
                    >
                      <Video className="w-3.5 h-3.5 shrink-0" />
                      <span>Video</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
