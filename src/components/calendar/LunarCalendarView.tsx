import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Moon,
  Sun,
  Sparkles,
  Clock,
  CheckCircle2,
  Flag,
  Target,
  UserCheck,
  Users,
  RefreshCw,
} from 'lucide-react';
import { solarToLunar } from '../../utils/vietnameseLunar';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';

interface AssignedTask {
  id: string;
  title: string;
  description?: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  status: 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE';
  assignee_id: string | null;
  assignee_name?: string | null;
  room_name?: string | null;
  due_date: string | null;
  created_at: string;
}

interface NormalizedTask extends AssignedTask {
  startDate: Date;
  endDate: Date;
  endLunar: ReturnType<typeof solarToLunar>;
  diffDays: number;
  progressPct: number;
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const WEEKDAY_FULL = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function sameLocalDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export const LunarCalendarView: React.FC = () => {
  const { token, serverUrl, user } = useAuth();
  const { socket } = useSocket();

  const today = new Date();
  const todayMidnight = startOfLocalDay(today);

  const [viewYear, setViewYear] = useState<number>(today.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(today.getMonth()); // 0..11
  const [selectedDate, setSelectedDate] = useState<{ d: number; m: number; y: number }>({
    d: today.getDate(),
    m: today.getMonth() + 1,
    y: today.getFullYear(),
  });

  // Received Tasks synced from Kanban Board
  const [rawTasks, setRawTasks] = useState<AssignedTask[]>([]);
  const [taskScope, setTaskScope] = useState<'mine' | 'all'>('mine');
  const [isLoadingTasks, setIsLoadingTasks] = useState<boolean>(false);

  const fetchAssignedTasks = async () => {
    if (!token || !serverUrl) return;
    setIsLoadingTasks(true);
    try {
      const res = await fetch(`${serverUrl}/api/tasks`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setRawTasks(data.tasks || []);
      }
    } catch (err) {
      console.error('Failed to load tasks for Lunar Calendar:', err);
    } finally {
      setIsLoadingTasks(false);
    }
  };

  useEffect(() => {
    fetchAssignedTasks();
    if (!socket) return;
    const reload = () => fetchAssignedTasks();
    socket.on('task:new', reload);
    socket.on('task:status_changed', reload);
    socket.on('task:updated', reload);
    socket.on('task:deleted', reload);
    return () => {
      socket.off('task:new', reload);
      socket.off('task:status_changed', reload);
      socket.off('task:updated', reload);
      socket.off('task:deleted', reload);
    };
  }, [token, serverUrl, socket]);

  const handleMarkDone = async (taskId: string) => {
    try {
      await fetch(`${serverUrl}/api/tasks/${taskId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: 'DONE' }),
      });
      fetchAssignedTasks();
    } catch (err) {
      console.error(err);
    }
  };

  // Normalize all received (assigned) tasks with startDate -> endDate span
  const receivedTasks: NormalizedTask[] = useMemo(() => {
    return rawTasks
      .filter((t) => {
        if (!t.assignee_id) return false;
        if (taskScope === 'mine') return t.assignee_id === user?.id;
        return true;
      })
      .map((t) => {
        const rawStart = t.created_at ? startOfLocalDay(new Date(t.created_at)) : todayMidnight;
        const rawEnd = t.due_date ? startOfLocalDay(new Date(t.due_date)) : rawStart;
        const endDate = isNaN(rawEnd.getTime()) ? todayMidnight : rawEnd;
        const startDate = isNaN(rawStart.getTime()) || rawStart > endDate ? endDate : rawStart;

        const diffDays = Math.round((endDate.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24));
        const totalSpan = Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)));
        const elapsed = Math.max(0, Math.round((todayMidnight.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)));
        const progressPct =
          t.status === 'DONE'
            ? 100
            : Math.min(100, Math.max(8, Math.round((elapsed / totalSpan) * 100)));

        const endLunar = solarToLunar(endDate.getDate(), endDate.getMonth() + 1, endDate.getFullYear());

        return {
          ...t,
          startDate,
          endDate,
          endLunar,
          diffDays,
          progressPct,
        };
      })
      .sort((a, b) => {
        // Active tasks first, then nearest endDate
        if (a.status === 'DONE' && b.status !== 'DONE') return 1;
        if (a.status !== 'DONE' && b.status === 'DONE') return -1;
        return a.endDate.getTime() - b.endDate.getTime();
      });
  }, [rawTasks, taskScope, user?.id]);

  // Helper: tasks active on a specific calendar date (from startDate through endDate)
  const getTasksForDate = (y: number, m: number, d: number) => {
    const dt = new Date(y, m - 1, d);
    const tMs = dt.getTime();
    return receivedTasks.filter((t) => t.startDate.getTime() <= tMs && tMs <= t.endDate.getTime());
  };

  const selectedDateObj = useMemo(
    () => new Date(selectedDate.y, selectedDate.m - 1, selectedDate.d),
    [selectedDate]
  );

  const selectedDayTasks = useMemo(
    () => getTasksForDate(selectedDate.y, selectedDate.m, selectedDate.d),
    [receivedTasks, selectedDate]
  );

  const selectedLunar = useMemo(
    () => solarToLunar(selectedDate.d, selectedDate.m, selectedDate.y),
    [selectedDate]
  );

  const selectedWeekday = WEEKDAY_FULL[selectedDateObj.getDay()];

  // Build monthly grid (Monday first)
  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();
    const startOffset = (firstOfMonth.getDay() + 6) % 7;

    const cells: Array<{
      d: number;
      m: number;
      y: number;
      inCurrentMonth: boolean;
      lunar: ReturnType<typeof solarToLunar>;
    }> = [];

    const prevMonth = viewMonth === 0 ? 12 : viewMonth;
    const prevYear = viewMonth === 0 ? viewYear - 1 : viewYear;
    for (let i = startOffset - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      cells.push({ d, m: prevMonth, y: prevYear, inCurrentMonth: false, lunar: solarToLunar(d, prevMonth, prevYear) });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ d, m: viewMonth + 1, y: viewYear, inCurrentMonth: true, lunar: solarToLunar(d, viewMonth + 1, viewYear) });
    }

    const targetLen = cells.length <= 35 ? 35 : 42;
    const nextMonth = viewMonth === 11 ? 1 : viewMonth + 2;
    const nextYear = viewMonth === 11 ? viewYear + 1 : viewYear;
    let nextDay = 1;
    while (cells.length < targetLen) {
      cells.push({
        d: nextDay,
        m: nextMonth,
        y: nextYear,
        inCurrentMonth: false,
        lunar: solarToLunar(nextDay, nextMonth, nextYear),
      });
      nextDay++;
    }

    return cells;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDate({ d: now.getDate(), m: now.getMonth() + 1, y: now.getFullYear() });
  };

  const jumpToDate = (dt: Date) => {
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth());
    setSelectedDate({ d: dt.getDate(), m: dt.getMonth() + 1, y: dt.getFullYear() });
  };

  const isTodayCell = (d: number, m: number, y: number) =>
    d === today.getDate() && m === today.getMonth() + 1 && y === today.getFullYear();

  const isSelectedCell = (d: number, m: number, y: number) =>
    d === selectedDate.d && m === selectedDate.m && y === selectedDate.y;

  const getStatusMeta = (status: string) => {
    switch (status) {
      case 'DONE':
        return { label: 'Hoàn thành', cls: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/40' };
      case 'REVIEW':
        return { label: 'Chờ nghiệm thu', cls: 'bg-amber-500/15 text-amber-500 border-amber-500/40' };
      case 'IN_PROGRESS':
        return { label: 'Đang triển khai', cls: 'bg-sky-500/15 text-sky-500 border-sky-500/40' };
      default:
        return { label: 'Cần làm', cls: 'bg-slate-500/15 text-slate-400 border-slate-500/40' };
    }
  };

  const activeTaskCount = receivedTasks.filter((t) => t.status !== 'DONE').length;

  return (
    <div className="flex-1 min-h-0 h-full overflow-y-auto scroll-touch p-3 sm:p-4 md:p-6 pb-24 md:pb-6 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-sky-200">
        <div className="flex items-center space-x-2.5">
          <div className="w-10 h-10 rounded-2xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center text-xl">
            🗓️
          </div>
          <div>
            <h1 className="text-base md:text-lg font-black text-sky-950 flex items-center flex-wrap gap-2">
              <span>Lịch Vạn Niên (Âm – Dương Lịch Việt Nam)</span>
              {activeTaskCount > 0 && (
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-500 border border-indigo-400/40">
                  🎯 {activeTaskCount} nhiệm vụ đang chạy
                </span>
              )}
            </h1>
            <p className="text-[11px] text-sky-700">
              Tra cứu ngày Âm – Dương, Can Chi, Giờ Hoàng Đạo & theo dõi Nhiệm vụ đã nhận đến ngày kết thúc
            </p>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-1.5">
          {/* Task Scope Toggle */}
          <div className="inline-flex rounded-xl bg-sky-50 border border-sky-200 p-0.5">
            <button
              type="button"
              onClick={() => setTaskScope('mine')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center space-x-1 transition ${
                taskScope === 'mine' ? 'bg-sky-500 text-white shadow-sm' : 'text-sky-700'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Việc của tôi</span>
            </button>
            <button
              type="button"
              onClick={() => setTaskScope('all')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center space-x-1 transition ${
                taskScope === 'all' ? 'bg-sky-500 text-white shadow-sm' : 'text-sky-700'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Tất cả đã nhận</span>
            </button>
          </div>

          <button
            type="button"
            onClick={fetchAssignedTasks}
            disabled={isLoadingTasks}
            className="p-2 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 transition"
            title="Đồng bộ nhiệm vụ"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingTasks ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={goToday}
            className="px-3 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold shadow-sm active:scale-95 transition flex items-center space-x-1.5"
          >
            <CalendarIcon className="w-3.5 h-3.5" />
            <span>Hôm nay</span>
          </button>
        </div>
      </div>

      {/* Main Layout: Daily Detail Card + Monthly Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Selected Day Detailed Card */}
        <div className="lg:col-span-4 space-y-3">
          <div className="p-4 sm:p-5 rounded-3xl bg-white/95 border-2 border-sky-200 shadow-lg space-y-4">
            {/* Solar & Lunar Hero */}
            <div className="grid grid-cols-2 gap-3">
              {/* Dương Lịch */}
              <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 text-center space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-sky-600 flex items-center justify-center space-x-1">
                  <Sun className="w-3.5 h-3.5 text-amber-500" />
                  <span>Dương Lịch</span>
                </div>
                <div className="text-4xl font-black text-sky-950 font-mono leading-none">
                  {selectedDate.d}
                </div>
                <div className="text-[11px] font-bold text-sky-700">
                  Tháng {selectedDate.m}/{selectedDate.y}
                </div>
                <div className="text-[10px] font-semibold text-sky-600">{selectedWeekday}</div>
              </div>

              {/* Âm Lịch */}
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/35 text-center space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-500 flex items-center justify-center space-x-1">
                  <Moon className="w-3.5 h-3.5" />
                  <span>Âm Lịch</span>
                </div>
                <div className="text-4xl font-black text-amber-500 font-mono leading-none">
                  {selectedLunar.day}
                </div>
                <div className="text-[11px] font-bold text-amber-600">
                  Tháng {selectedLunar.month}
                  {selectedLunar.leap ? ' (Nhuận)' : ''}/{selectedLunar.year}
                </div>
                <div className="text-[10px] font-semibold text-amber-600">
                  Năm {selectedLunar.canChiYear}
                </div>
              </div>
            </div>

            {/* Special Festival / Rằm / Mùng 1 Banner */}
            {(selectedLunar.festival || selectedLunar.day === 1 || selectedLunar.day === 15) && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs font-bold text-rose-500 text-center flex items-center justify-center space-x-1.5">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>
                  {selectedLunar.festival ||
                    (selectedLunar.day === 1 ? '🌑 Ngày Mùng 1 Âm Lịch' : '🌕 Ngày Rằm (15 Âm Lịch)')}
                </span>
              </div>
            )}

            {/* Can Chi Info */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2 rounded-xl bg-sky-50 border border-sky-200">
                <div className="text-[9px] uppercase font-bold text-sky-600">Ngày</div>
                <div className="text-xs font-black text-sky-950 mt-0.5">{selectedLunar.canChiDay}</div>
              </div>
              <div className="p-2 rounded-xl bg-sky-50 border border-sky-200">
                <div className="text-[9px] uppercase font-bold text-sky-600">Tháng</div>
                <div className="text-xs font-black text-sky-950 mt-0.5">{selectedLunar.canChiMonth}</div>
              </div>
              <div className="p-2 rounded-xl bg-sky-50 border border-sky-200">
                <div className="text-[9px] uppercase font-bold text-sky-600">Năm</div>
                <div className="text-xs font-black text-sky-950 mt-0.5">{selectedLunar.canChiYear}</div>
              </div>
            </div>

            {/* Giờ Hoàng Đạo */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-sky-800 flex items-center space-x-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-500" />
                <span>Giờ Hoàng Đạo (Tốt) trong ngày:</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selectedLunar.hoangDaoHours.map((h, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[10px] font-bold text-amber-600"
                  >
                    {h}
                  </span>
                ))}
              </div>
            </div>

            {/* Tasks active on Selected Day */}
            <div className="pt-3 border-t border-sky-200/80 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black text-sky-900 flex items-center space-x-1.5">
                  <Target className="w-3.5 h-3.5 text-indigo-500" />
                  <span>
                    Nhiệm vụ ngày {selectedDate.d}/{selectedDate.m}
                  </span>
                </span>
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-500">
                  {selectedDayTasks.length}
                </span>
              </div>

              {selectedDayTasks.length === 0 ? (
                <div className="p-2.5 rounded-xl bg-sky-50/70 border border-sky-200/70 text-[11px] text-sky-700/80 text-center italic">
                  Không có nhiệm vụ nào đang chạy trong ngày này
                </div>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                  {selectedDayTasks.map((t) => {
                    const isEndDay = sameLocalDay(t.endDate, selectedDateObj);
                    const st = getStatusMeta(t.status);
                    return (
                      <div
                        key={t.id}
                        className={`p-2.5 rounded-xl border text-left space-y-1 ${
                          isEndDay
                            ? 'bg-rose-500/10 border-rose-500/40'
                            : 'bg-indigo-500/10 border-indigo-400/35'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-bold text-sky-950 truncate">{t.title}</span>
                          {isEndDay && (
                            <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-rose-500 text-white shrink-0">
                              🏁 Hạn chót
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-sky-700">
                          <span className="truncate">👤 {t.assignee_name}</span>
                          <span className={`px-1.5 py-0.5 rounded border font-bold ${st.cls}`}>
                            {st.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Monthly Solar + Lunar Calendar Grid */}
        <div className="lg:col-span-8 p-3.5 sm:p-5 rounded-3xl bg-white/95 border-2 border-sky-200 shadow-lg space-y-3">
          {/* Month / Year Switcher */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={goPrevMonth}
              className="w-9 h-9 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-800 active:scale-95 transition"
              title="Tháng trước"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="flex items-center space-x-2">
              <select
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-xs sm:text-sm font-black text-sky-950 focus:outline-none"
              >
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i} value={i}>
                    Tháng {i + 1}
                  </option>
                ))}
              </select>
              <select
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-xs sm:text-sm font-black text-sky-950 focus:outline-none font-mono"
              >
                {Array.from({ length: 31 }, (_, i) => 2010 + i).map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={goNextMonth}
              className="w-9 h-9 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-800 active:scale-95 transition"
              title="Tháng sau"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">
            {WEEKDAYS.map((wd, idx) => (
              <div
                key={wd}
                className={`py-1.5 text-[11px] font-black uppercase rounded-lg ${
                  idx === 6 ? 'text-rose-500' : idx === 5 ? 'text-amber-500' : 'text-sky-700'
                }`}
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Calendar Days Grid */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {calendarCells.map((cell, idx) => {
              const isToday = isTodayCell(cell.d, cell.m, cell.y);
              const isSelected = isSelectedCell(cell.d, cell.m, cell.y);
              const isSunday = idx % 7 === 6;
              const isSpecialLunar = cell.lunar.day === 1 || cell.lunar.day === 15;
              const lunarLabel =
                cell.lunar.day === 1
                  ? `${cell.lunar.day}/${cell.lunar.month}${cell.lunar.leap ? 'N' : ''}`
                  : `${cell.lunar.day}`;

              const cellDateObj = new Date(cell.y, cell.m - 1, cell.d);
              const dayTasks = getTasksForDate(cell.y, cell.m, cell.d);
              const hasDeadline = dayTasks.some((t) => t.status !== 'DONE' && sameLocalDay(t.endDate, cellDateObj));
              const hasActiveTask = dayTasks.some((t) => t.status !== 'DONE');

              return (
                <button
                  key={`${cell.y}-${cell.m}-${cell.d}`}
                  type="button"
                  onClick={() => {
                    setSelectedDate({ d: cell.d, m: cell.m, y: cell.y });
                    if (!cell.inCurrentMonth) {
                      setViewYear(cell.y);
                      setViewMonth(cell.m - 1);
                    }
                  }}
                  className={`relative min-h-[60px] sm:min-h-[72px] p-1 sm:p-1.5 rounded-xl border text-center flex flex-col items-center justify-between transition active:scale-95 ${
                    isSelected
                      ? 'bg-sky-500 text-white border-sky-400 shadow-md ring-2 ring-sky-300/60'
                      : isToday
                      ? 'bg-amber-500/15 border-amber-400 text-sky-950 font-black'
                      : hasDeadline
                      ? 'bg-rose-500/10 border-rose-400/60 text-sky-950'
                      : hasActiveTask
                      ? 'bg-indigo-500/10 border-indigo-400/45 text-sky-950'
                      : cell.inCurrentMonth
                      ? 'bg-sky-50/50 hover:bg-sky-100/70 border-sky-200/70 text-sky-950'
                      : 'bg-transparent border-transparent opacity-40 text-slate-400'
                  }`}
                >
                  {/* Top dot if Festival */}
                  {cell.lunar.festival && (
                    <span
                      className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full ${
                        isSelected ? 'bg-yellow-200' : 'bg-rose-500'
                      }`}
                      title={cell.lunar.festival}
                    />
                  )}

                  {/* Solar Day */}
                  <span
                    className={`text-sm sm:text-base font-black leading-tight ${
                      isSelected ? 'text-white' : isSunday ? 'text-rose-500' : ''
                    }`}
                  >
                    {cell.d}
                  </span>

                  {/* Lunar Day */}
                  <span
                    className={`text-[10px] font-mono leading-none ${
                      isSelected
                        ? 'text-yellow-100 font-bold'
                        : isSpecialLunar
                        ? 'text-rose-500 font-black'
                        : 'text-amber-600/90 font-semibold'
                    }`}
                  >
                    {cell.lunar.day === 15 ? '🌕' : ''}
                    {lunarLabel}
                  </span>

                  {/* Task Span / Deadline Indicator */}
                  <div className="w-full min-h-[14px] flex items-center justify-center mt-0.5">
                    {dayTasks.length > 0 && (
                      <span
                        className={`text-[8px] sm:text-[9px] font-black px-1 py-0.2 rounded-md truncate max-w-full leading-tight ${
                          isSelected
                            ? 'bg-white/25 text-white'
                            : hasDeadline
                            ? 'bg-rose-500 text-white'
                            : hasActiveTask
                            ? 'bg-indigo-500/20 text-indigo-600'
                            : 'bg-emerald-500/20 text-emerald-600'
                        }`}
                        title={dayTasks.map((t) => t.title).join(' • ')}
                      >
                        {hasDeadline ? `🏁 ${dayTasks.length}` : `🎯 ${dayTasks.length}`}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[10px] text-sky-700 border-t border-sky-200/60">
            <div className="flex items-center flex-wrap gap-3">
              <span className="flex items-center space-x-1">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" />
                <span>Hôm nay</span>
              </span>
              <span className="flex items-center space-x-1">
                <span className="px-1 rounded bg-indigo-500/20 text-indigo-600 font-bold">🎯</span>
                <span>Đang làm nhiệm vụ</span>
              </span>
              <span className="flex items-center space-x-1">
                <span className="px-1 rounded bg-rose-500 text-white font-bold">🏁</span>
                <span>Ngày kết thúc (Hạn chót)</span>
              </span>
              <span className="flex items-center space-x-1">
                <span className="text-rose-500 font-black">1/M, 🌕15</span>
                <span>Mùng 1 & Rằm</span>
              </span>
            </div>
            <span className="font-mono opacity-80">Âm lịch chuẩn VN (UTC+7)</span>
          </div>
        </div>
      </div>

      {/* Dedicated Section: Nhiệm Vụ Đã Nhận (Hiển thị đến ngày kết thúc) */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white/95 border-2 border-sky-200 shadow-lg space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-sky-200/80">
          <div className="flex items-center space-x-2">
            <span className="text-lg">🎯</span>
            <div>
              <h2 className="text-sm sm:text-base font-black text-sky-950">
                Nhiệm Vụ Đã Nhận ({receivedTasks.length})
              </h2>
              <p className="text-[11px] text-sky-700">
                Tự động đồng bộ từ Bảng Kanban — hiển thị liên tục trên lịch từ ngày nhận đến ngày kết thúc
              </p>
            </div>
          </div>

          <span className="text-[11px] font-bold px-2.5 py-1 rounded-xl bg-sky-50 border border-sky-200 text-sky-800">
            {taskScope === 'mine' ? 'Đang xem: Nhiệm vụ của bạn' : 'Đang xem: Tất cả nhiệm vụ đã nhận'}
          </span>
        </div>

        {receivedTasks.length === 0 ? (
          <div className="p-6 rounded-2xl bg-sky-50/70 border border-dashed border-sky-200 text-center space-y-1">
            <div className="text-sm font-bold text-sky-900">Chưa có nhiệm vụ nào được nhận</div>
            <p className="text-xs text-sky-700">
              Vào <strong>Bảng Kanban Dự Án</strong> và bấm <strong>Nhận việc</strong> (hoặc gán cho thành viên) để hiển thị ngay tại đây.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {receivedTasks.map((t) => {
              const st = getStatusMeta(t.status);
              const isOverdue = t.status !== 'DONE' && t.diffDays < 0;
              const isDueToday = t.status !== 'DONE' && t.diffDays === 0;

              return (
                <div
                  key={t.id}
                  className={`p-3.5 rounded-2xl border space-y-2.5 transition ${
                    t.status === 'DONE'
                      ? 'bg-emerald-500/5 border-emerald-500/35'
                      : isOverdue
                      ? 'bg-rose-500/10 border-rose-500/45'
                      : isDueToday
                      ? 'bg-amber-500/10 border-amber-500/45'
                      : 'bg-sky-50/60 border-sky-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-xs sm:text-sm font-black text-sky-950 leading-snug line-clamp-2">
                      {t.title}
                    </h3>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border shrink-0 ${st.cls}`}>
                      {st.label}
                    </span>
                  </div>

                  {/* Start Date -> End Date (Solar & Lunar) */}
                  <div className="p-2 rounded-xl bg-white/80 border border-sky-200/80 space-y-1 text-[11px]">
                    <div className="flex items-center justify-between text-sky-800">
                      <span className="font-semibold">Bắt đầu:</span>
                      <span className="font-mono font-bold">{t.startDate.toLocaleDateString('vi-VN')}</span>
                    </div>
                    <div className="flex items-center justify-between text-sky-950">
                      <span className="font-bold flex items-center space-x-1">
                        <Flag className="w-3 h-3 text-rose-500" />
                        <span>Kết thúc:</span>
                      </span>
                      <span className="font-mono font-black">
                        {t.endDate.toLocaleDateString('vi-VN')}{' '}
                        <span className="text-amber-600">
                          (ÂL {t.endLunar.day}/{t.endLunar.month})
                        </span>
                      </span>
                    </div>
                  </div>

                  {/* Progress & Countdown */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-bold">
                      <span className="text-sky-700 truncate">👤 {t.assignee_name || 'Thành viên'}</span>
                      <span
                        className={
                          t.status === 'DONE'
                            ? 'text-emerald-600'
                            : isOverdue
                            ? 'text-rose-500'
                            : isDueToday
                            ? 'text-amber-600'
                            : 'text-indigo-600'
                        }
                      >
                        {t.status === 'DONE'
                          ? '✅ Đã hoàn thành'
                          : isOverdue
                          ? `⚠️ Quá hạn ${Math.abs(t.diffDays)} ngày`
                          : isDueToday
                          ? '🔥 Kết thúc hôm nay'
                          : `⏳ Còn ${t.diffDays} ngày đến kết thúc`}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-sky-200/70 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          t.status === 'DONE'
                            ? 'bg-emerald-500'
                            : isOverdue
                            ? 'bg-rose-500'
                            : isDueToday
                            ? 'bg-amber-500'
                            : 'bg-indigo-500'
                        }`}
                        style={{ width: `${t.progressPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Action Footer */}
                  <div className="pt-1 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => jumpToDate(t.endDate)}
                      className="px-2.5 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-800 text-[10px] font-bold transition flex items-center space-x-1"
                    >
                      <CalendarIcon className="w-3 h-3" />
                      <span>Xem ngày kết thúc</span>
                    </button>

                    {t.status !== 'DONE' && t.assignee_id === user?.id && (
                      <button
                        type="button"
                        onClick={() => handleMarkDone(t.id)}
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-700 text-[10px] font-bold transition flex items-center space-x-1"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Hoàn thành</span>
                      </button>
                    )}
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
