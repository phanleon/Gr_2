import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar as CalendarIcon,
  Plus,
  Clock,
  Video,
  MapPin,
  Trash2,
  Sparkles,
  X,
  RefreshCw,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useLanguage } from '../../context/LanguageContext';
import { useIsMobileLayout } from '../../utils/platform';

interface CompanyCalendarViewProps {
  onJoinMeetingRoom?: (roomId: string) => void;
}

export const CompanyCalendarView: React.FC<CompanyCalendarViewProps> = ({ onJoinMeetingRoom }) => {
  const { token, serverUrl, user } = useAuth();
  const { socket } = useSocket();
  const { t, dateLocale } = useLanguage();
  const isMobile = useIsMobileLayout();

  const [events, setEvents] = useState<any[]>([]);
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Create Event Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newEventDate, setNewEventDate] = useState('');
  const [newCategory, setNewCategory] = useState<'EVENT' | 'MEETING' | 'DEADLINE' | 'CELEBRATION'>('MEETING');
  const [newRoomId, setNewRoomId] = useState<string>('');
  const [availableRooms, setAvailableRooms] = useState<any[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fetchEvents = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${serverUrl}/api/events`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setEvents(data.events || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchRooms = async () => {
    try {
      const res = await fetch(`${serverUrl}/api/rooms/lobby`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setAvailableRooms(data.rooms || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchEvents();
    fetchRooms();

    if (socket) {
      socket.on('calendar:new_event', () => fetchEvents());
      socket.on('calendar:delete_event', () => fetchEvents());
    }

    return () => {
      socket?.off('calendar:new_event');
      socket?.off('calendar:delete_event');
    };
  }, [token, serverUrl, socket]);

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newEventDate) {
      setFormError('Vui lòng nhập đầy đủ tiêu đề và thời gian.');
      return;
    }

    setIsSubmitting(true);
    setFormError(null);

    try {
      const res = await fetch(`${serverUrl}/api/events`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: newTitle.trim(),
          description: newDescription.trim(),
          event_date: new Date(newEventDate).toISOString(),
          location_room_id: newRoomId || null,
          category: newCategory,
          is_important: 1,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setIsModalOpen(false);
        setNewTitle('');
        setNewDescription('');
        setNewEventDate('');
        setNewRoomId('');
        fetchEvents();
      } else {
        setFormError(data.error || 'Lỗi tạo sự kiện');
      }
    } catch (err: any) {
      setFormError(err.message || 'Lỗi kết nối máy chủ');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    if (!confirm('Bạn có chắc chắn muốn xóa sự kiện này khỏi lịch công ty?')) return;
    try {
      await fetch(`${serverUrl}/api/events/${eventId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchEvents();
    } catch (err) {
      console.error(err);
    }
  };

  const filteredEvents = useMemo(() => {
    return events.filter((e) => {
      if (filterCategory === 'ALL') return true;
      return e.category === filterCategory;
    });
  }, [events, filterCategory]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {
      ALL: events.length,
      EVENT: 0,
      MEETING: 0,
      DEADLINE: 0,
      CELEBRATION: 0,
    };
    for (const e of events) {
      if (counts[e.category] !== undefined) counts[e.category]++;
    }
    return counts;
  }, [events]);

  const nextUpcoming = useMemo(() => {
    if (events.length === 0) return null;
    const now = Date.now() - 60 * 60 * 1000;
    const upcoming = events.find((e) => new Date(e.event_date).getTime() >= now);
    return upcoming || events[0];
  }, [events]);

  const getRelativeDayLabel = (isoDate: string) => {
    const d = new Date(isoDate);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const targetStart = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const diffDays = Math.round((targetStart.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return t('common.today');
    if (diffDays === 1) return t('common.tomorrow');
    if (diffDays > 1) return t('common.daysLeft', { count: diffDays });
    return t('common.past');
  };

  const getWeekdayShort = (d: Date) => {
    try {
      return d.toLocaleDateString(dateLocale, { weekday: 'short' });
    } catch {
      const map = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
      return map[d.getDay()];
    }
  };

  const getCategoryDetails = (cat: string) => {
    switch (cat) {
      case 'MEETING':
        return { label: t('calendar.catMeeting'), fullLabel: t('calendar.catMeetingFull'), emoji: '📹', badge: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30' };
      case 'DEADLINE':
        return { label: t('calendar.catDeadline'), fullLabel: t('calendar.catDeadlineFull'), emoji: '⏰', badge: 'bg-amber-500/20 text-amber-300 border-amber-500/30' };
      case 'CELEBRATION':
        return { label: t('calendar.catCelebration'), fullLabel: t('calendar.catCelebrationFull'), emoji: '🏆', badge: 'bg-pink-500/20 text-pink-300 border-pink-500/30' };
      default:
        return { label: t('calendar.catEvent'), fullLabel: t('calendar.catEventFull'), emoji: '🎉', badge: 'bg-purple-500/20 text-purple-300 border-purple-500/30' };
    }
  };

  const canCreateEvent = user?.role === 'SERVER_ADMIN' || user?.role === 'ROOM_OWNER';

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full bg-slate-950 overflow-y-auto scroll-touch px-3.5 pt-3.5 pb-24 sm:p-5 md:p-6 md:pb-6 space-y-4 sm:space-y-5">
      {/* Top Header & Actions */}
      <div className="flex items-center justify-between gap-2.5 pb-3 border-b border-slate-800/90">
        <div className="flex items-center space-x-2.5 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center text-lg sm:text-xl shrink-0">
            📅
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg md:text-xl font-black text-slate-100 truncate">
                {isMobile ? t('calendar.titleMobile') : t('calendar.titleDesktop')}
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-700 shrink-0">
                {events.length}
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 truncate mt-0.5">
              {isMobile ? t('calendar.subtitleMobile') : t('calendar.subtitleDesktop')}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-1.5 sm:space-x-2 shrink-0">
          <button
            onClick={fetchEvents}
            disabled={isLoading}
            className="w-9 h-9 flex items-center justify-center text-slate-300 hover:text-white bg-slate-900 border border-slate-800 rounded-xl active:scale-95 transition"
            title={t('common.refresh')}
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>

          {canCreateEvent && (
            <button
              onClick={() => setIsModalOpen(true)}
              className="h-9 px-3 sm:px-3.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-lg shadow-purple-900/30 active:scale-95 transition"
            >
              <Plus className="w-4 h-4" />
              <span>{isMobile ? t('calendar.createMobile') : t('calendar.createDesktop')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Hero Highlight Card: Next Upcoming Event */}
      {nextUpcoming && (
        <div className="relative overflow-hidden bg-gradient-to-br from-purple-950/85 via-indigo-950/75 to-slate-900 border border-purple-500/40 rounded-2xl sm:rounded-3xl p-4 sm:p-5 md:p-6 shadow-xl space-y-3">
          {/* Top badges row */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="px-2.5 py-1 rounded-full text-[10px] sm:text-xs font-bold bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow flex items-center space-x-1">
              <Sparkles className="w-3 h-3 shrink-0" />
              <span>{isMobile ? t('calendar.upcomingMobile') : t('calendar.upcomingDesktop')}</span>
            </span>

            <div className="flex items-center gap-1.5 text-[11px] font-semibold">
              <span className="px-2 py-0.5 rounded-lg bg-purple-500/20 text-purple-200 border border-purple-400/30">
                {getRelativeDayLabel(nextUpcoming.event_date)}
              </span>
              <span className="text-purple-200 font-mono">
                {new Date(nextUpcoming.event_date).toLocaleTimeString(dateLocale, { hour: '2-digit', minute: '2-digit' })}
                {' · '}
                {new Date(nextUpcoming.event_date).toLocaleDateString(dateLocale, { day: '2-digit', month: '2-digit' })}
              </span>
            </div>
          </div>

          {/* Title & Description */}
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-black text-white leading-snug">
              {nextUpcoming.title}
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed line-clamp-2 max-w-2xl">
              {nextUpcoming.description || t('calendar.noDesc')}
            </p>
          </div>

          {/* Metadata chips */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 pt-0.5">
            <div className="flex items-center space-x-1.5 text-[11px] sm:text-xs text-slate-200 bg-slate-900/70 px-2.5 py-1.5 rounded-xl border border-slate-700/60 min-w-0">
              <MapPin className="w-3.5 h-3.5 text-purple-400 shrink-0" />
              <span className="truncate">{nextUpcoming.location_name || t('calendar.defaultLoc')}</span>
            </div>

            <div className="flex items-center space-x-1.5 text-[11px] sm:text-xs text-slate-200 bg-slate-900/70 px-2.5 py-1.5 rounded-xl border border-slate-700/60 min-w-0">
              <Users className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span className="truncate">{nextUpcoming.creator_name}</span>
            </div>
          </div>

          {/* Join Meeting CTA */}
          {nextUpcoming.location_room_id && onJoinMeetingRoom && (
            <div className="pt-1">
              <button
                onClick={() => onJoinMeetingRoom(nextUpcoming.location_room_id)}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 shadow-md shadow-emerald-950/60 active:scale-[0.98] transition"
              >
                <Video className="w-4 h-4" />
                <span>{t('calendar.joinNow')}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Horizontal Scrollable Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 -mx-0.5 px-0.5 shrink-0">
        {[
          { key: 'ALL', label: t('calendar.filterAll') },
          { key: 'EVENT', label: t('calendar.filterEvent') },
          { key: 'MEETING', label: t('calendar.filterMeeting') },
          { key: 'DEADLINE', label: t('calendar.filterDeadline') },
          { key: 'CELEBRATION', label: t('calendar.filterCelebration') },
        ].map((f) => {
          const active = filterCategory === f.key;
          const count = categoryCounts[f.key] ?? 0;
          return (
            <button
              key={f.key}
              onClick={() => setFilterCategory(f.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 flex items-center space-x-1.5 active:scale-95 transition ${
                active
                  ? 'bg-purple-600 text-white shadow-md shadow-purple-950/60'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              <span>{f.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  active ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Events Timeline / List */}
      <div className="space-y-3">
        {filteredEvents.length === 0 ? (
          <div className="p-8 sm:p-12 text-center text-xs text-slate-500 bg-slate-900/50 rounded-2xl sm:rounded-3xl border border-slate-800">
            <CalendarIcon className="w-10 h-10 mx-auto text-slate-700 stroke-1 mb-2" />
            <p className="font-semibold text-slate-300">Không có sự kiện nào trong danh mục này</p>
            <p className="text-[11px] text-slate-500 mt-1">
              Các cuộc họp và sự kiện mới tạo sẽ xuất hiện tại đây.
            </p>
          </div>
        ) : (
          filteredEvents.map((evt) => {
            const details = getCategoryDetails(evt.category);
            const dateObj = new Date(evt.event_date);
            const dayStr = dateObj.getDate().toString().padStart(2, '0');
            const monthStr = `Th ${dateObj.getMonth() + 1}`;
            const weekdayStr = getWeekdayShort(dateObj);
            const timeStr = dateObj.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
            const canDelete = user?.role === 'SERVER_ADMIN' || user?.id === evt.creator_id;
            const hasMeetingRoom = Boolean(evt.location_room_id && onJoinMeetingRoom);

            return (
              <div
                key={evt.id}
                className="bg-slate-900/90 border border-slate-800/80 rounded-2xl p-3.5 sm:p-4 transition hover:border-purple-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
              >
                {/* Left Date Badge & Event Details */}
                <div className="flex items-start space-x-3 sm:space-x-4 min-w-0 flex-1">
                  {/* Date Pillar */}
                  <div className="w-12 sm:w-14 py-2 rounded-2xl bg-gradient-to-b from-slate-800 to-slate-950 border border-slate-700/60 flex flex-col items-center justify-center shrink-0 text-center shadow-inner">
                    <span className="text-[9px] font-bold uppercase text-slate-400 leading-none">{weekdayStr}</span>
                    <span className="text-lg sm:text-xl font-black text-purple-300 leading-tight mt-0.5">{dayStr}</span>
                    <span className="text-[9px] font-bold text-slate-400 leading-none">{monthStr}</span>
                  </div>

                  {/* Info */}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${details.badge}`}>
                          {details.emoji} {isMobile ? details.label : details.fullLabel}
                        </span>
                        <span className="text-[11px] text-slate-300 font-mono flex items-center space-x-1 bg-slate-800/80 px-2 py-0.5 rounded-full">
                          <Clock className="w-3 h-3 text-purple-400" />
                          <span>{timeStr}</span>
                        </span>
                      </div>

                      {canDelete && (
                        <button
                          onClick={() => handleDeleteEvent(evt.id)}
                          className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition shrink-0 sm:hidden"
                          title="Xóa sự kiện này"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <h3 className="text-sm font-bold text-slate-100 leading-snug break-words">
                      {evt.title}
                    </h3>

                    {evt.description && (
                      <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                        {evt.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 pt-0.5">
                      <span className="flex items-center space-x-1 min-w-0">
                        <MapPin className="w-3 h-3 text-slate-500 shrink-0" />
                        <span className="truncate">{evt.location_name || 'Toàn công ty'}</span>
                      </span>
                      <span className="flex items-center space-x-1 min-w-0">
                        <Users className="w-3 h-3 text-slate-500 shrink-0" />
                        <span className="truncate">{evt.creator_name}</span>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right / Bottom Actions */}
                {(hasMeetingRoom || canDelete) && (
                  <div
                    className={`flex items-center gap-2 shrink-0 ${
                      hasMeetingRoom ? 'pt-2.5 border-t border-slate-800/70 sm:border-0 sm:pt-0' : 'hidden sm:flex'
                    }`}
                  >
                    {hasMeetingRoom && (
                      <button
                        onClick={() => onJoinMeetingRoom!(evt.location_room_id)}
                        className="w-full sm:w-auto px-3.5 py-2 sm:py-1.5 bg-purple-950/90 hover:bg-purple-900 text-purple-100 border border-purple-700/70 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 active:scale-[0.98] transition"
                      >
                        <Video className="w-3.5 h-3.5 text-purple-300" />
                        <span>Tham Gia Họp</span>
                      </button>
                    )}

                    {canDelete && (
                      <button
                        onClick={() => handleDeleteEvent(evt.id)}
                        className="hidden sm:flex p-2 text-slate-500 hover:text-rose-400 hover:bg-slate-800 rounded-xl transition"
                        title="Xóa sự kiện này"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Create Event Modal (Mobile Bottom-Sheet / Desktop Centered) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-2 sm:p-4">
          <div className="w-full max-w-lg max-h-[88vh] overflow-y-auto scroll-touch bg-slate-900 border border-slate-800 rounded-3xl p-4 sm:p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <span className="text-lg">📅</span>
                <h3 className="text-sm font-bold text-slate-100">Tạo Lịch Sự Kiện / Cuộc Họp</h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 flex items-center justify-center rounded-xl bg-slate-800/80 text-slate-400 hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-rose-950/80 border border-rose-800 rounded-xl text-xs text-rose-300">
                {formError}
              </div>
            )}

            <form onSubmit={handleCreateEvent} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Tiêu đề sự kiện / cuộc họp *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ví dụ: Họp kỹ thuật Q4, Sinh nhật công ty..."
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Thời gian diễn ra *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={newEventDate}
                    onChange={(e) => setNewEventDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Phân loại
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e: any) => setNewCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-purple-500"
                  >
                    <option value="MEETING">📹 Cuộc họp Video</option>
                    <option value="EVENT">🎉 Sự kiện chung</option>
                    <option value="DEADLINE">⏰ Thời hạn hoàn thành</option>
                    <option value="CELEBRATION">🏆 Vinh danh & Khen thưởng</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Địa điểm / Phòng ban liên kết
                </label>
                <select
                  value={newRoomId}
                  onChange={(e) => setNewRoomId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-purple-500"
                >
                  <option value="">Kênh Toàn Thể Công Ty (Trực Tuyến)</option>
                  {availableRooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.room_name} ({r.room_code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Mô tả chi tiết nội dung
                </label>
                <textarea
                  rows={3}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Mô tả mục tiêu cuộc họp, danh sách tài liệu cần chuẩn bị..."
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-purple-500 resize-none"
                />
              </div>

              <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-2.5 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 sm:py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2.5 sm:py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-purple-900/30"
                >
                  {isSubmitting ? 'Đang tạo...' : 'Đăng Lịch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

