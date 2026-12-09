import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Clock,
  RefreshCw,
  ArrowRight,
  ArrowLeft,
  Trash2,
  Calendar,
  X,
  Search,
  UserCheck,
  CheckCircle2,
  AlertTriangle,
  Layers,
  Filter,
  Briefcase,
  Flag,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';

interface ProjectTask {
  id: string;
  room_id: string | null;
  room_name?: string | null;
  creator_id: string;
  creator_name?: string;
  assignee_id: string | null;
  assignee_name?: string | null;
  title: string;
  description?: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  status: 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE';
  due_date: string | null;
  created_at: string;
  completed_at?: string | null;
}

const COLUMNS: {
  key: 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE';
  label: string;
  shortLabel: string;
  emoji: string;
  topAccent: string;
  badgeStyle: string;
  borderStyle: string;
}[] = [
  {
    key: 'TODO',
    label: 'Cần Làm (To-Do)',
    shortLabel: 'Cần làm',
    emoji: '📌',
    topAccent: 'from-slate-400 to-slate-500',
    badgeStyle: 'bg-slate-500/20 text-slate-300 border-slate-500/40',
    borderStyle: 'border-slate-700/80',
  },
  {
    key: 'IN_PROGRESS',
    label: 'Đang Triển Khai',
    shortLabel: 'Đang làm',
    emoji: '⚡',
    topAccent: 'from-sky-400 to-indigo-500',
    badgeStyle: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    borderStyle: 'border-sky-500/40',
  },
  {
    key: 'REVIEW',
    label: 'Chờ Nghiệm Thu',
    shortLabel: 'Nghiệm thu',
    emoji: '🔍',
    topAccent: 'from-amber-400 to-orange-500',
    badgeStyle: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    borderStyle: 'border-amber-500/40',
  },
  {
    key: 'DONE',
    label: 'Hoàn Thành',
    shortLabel: 'Hoàn thành',
    emoji: '✅',
    topAccent: 'from-emerald-400 to-teal-500',
    badgeStyle: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    borderStyle: 'border-emerald-500/40',
  },
];

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function getDueInfo(task: ProjectTask) {
  if (!task.due_date) return null;
  const due = startOfLocalDay(new Date(task.due_date));
  if (isNaN(due.getTime())) return null;
  const today = startOfLocalDay(new Date());
  const diffDays = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  const created = task.created_at ? startOfLocalDay(new Date(task.created_at)) : today;
  const totalSpan = Math.max(1, Math.round((due.getTime() - created.getTime()) / (1000 * 60 * 60 * 24)));
  const elapsed = Math.max(0, Math.round((today.getTime() - created.getTime()) / (1000 * 60 * 60 * 24)));
  const progressPct = task.status === 'DONE' ? 100 : Math.min(100, Math.max(6, Math.round((elapsed / totalSpan) * 100)));

  if (task.status === 'DONE') {
    return {
      label: 'Đã hoàn thành',
      tone: 'emerald' as const,
      diffDays,
      progressPct,
      dueStr: due.toLocaleDateString('vi-VN'),
    };
  }
  if (diffDays < 0) {
    return {
      label: `Quá hạn ${Math.abs(diffDays)} ngày`,
      tone: 'rose' as const,
      diffDays,
      progressPct: 100,
      dueStr: due.toLocaleDateString('vi-VN'),
    };
  }
  if (diffDays === 0) {
    return {
      label: 'Hết hạn hôm nay',
      tone: 'amber' as const,
      diffDays,
      progressPct: 95,
      dueStr: due.toLocaleDateString('vi-VN'),
    };
  }
  if (diffDays <= 2) {
    return {
      label: `Còn ${diffDays} ngày`,
      tone: 'amber' as const,
      diffDays,
      progressPct,
      dueStr: due.toLocaleDateString('vi-VN'),
    };
  }
  return {
    label: `Còn ${diffDays} ngày`,
    tone: 'sky' as const,
    diffDays,
    progressPct,
    dueStr: due.toLocaleDateString('vi-VN'),
  };
}

export const ProjectTaskBoardView: React.FC = () => {
  const { token, serverUrl, user } = useAuth();
  const { socket } = useSocket();

  const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'mine' | 'unassigned'>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [availableRooms, setAvailableRooms] = useState<any[]>([]);
  const [availableUsers, setAvailableUsers] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Create Task Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newPriority, setNewPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'>('MEDIUM');
  const [newAssigneeId, setNewAssigneeId] = useState('');
  const [newRoomId, setNewRoomId] = useState('');
  const [newDueDate, setNewDueDate] = useState(() => {
    const d = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const fetchTasks = async () => {
    setIsLoading(true);
    try {
      const endpoint = selectedRoomId
        ? `${serverUrl}/api/tasks?roomId=${selectedRoomId}`
        : `${serverUrl}/api/tasks`;
      const res = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setTasks(data.tasks || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchMeta = async () => {
    try {
      const [roomsRes, colleaguesRes] = await Promise.all([
        fetch(`${serverUrl}/api/rooms/lobby`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${serverUrl}/api/colleagues`, { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (roomsRes.ok) {
        const roomsData = await roomsRes.json();
        setAvailableRooms(roomsData.rooms || []);
      }
      if (colleaguesRes.ok) {
        const colleaguesData = await colleaguesRes.json();
        setAvailableUsers(colleaguesData.colleagues || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchTasks();
    fetchMeta();

    if (socket) {
      const reload = () => fetchTasks();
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
    }
  }, [selectedRoomId, token, serverUrl, socket]);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      setFormError('Vui lòng nhập tiêu đề nhiệm vụ.');
      return;
    }

    setIsSubmitting(true);
    setFormError(null);

    try {
      const res = await fetch(`${serverUrl}/api/tasks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: newTitle.trim(),
          description: newDescription.trim(),
          priority: newPriority,
          room_id: newRoomId || null,
          assignee_id: newAssigneeId || null,
          due_date: newDueDate ? new Date(`${newDueDate}T23:59:59`).toISOString() : null,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setIsModalOpen(false);
        setNewTitle('');
        setNewDescription('');
        setNewAssigneeId('');
        setNewRoomId('');
        showToast('✅ Đã tạo nhiệm vụ mới & đồng bộ lên Lịch Vạn Niên!');
        fetchTasks();
      } else {
        setFormError(data.error || 'Lỗi tạo nhiệm vụ');
      }
    } catch (err: any) {
      setFormError(err.message || 'Lỗi kết nối máy chủ');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateStatus = async (taskId: string, newStatus: 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE') => {
    setBusyTaskId(taskId);
    try {
      await fetch(`${serverUrl}/api/tasks/${taskId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: newStatus }),
      });
      fetchTasks();
    } catch (err) {
      console.error(err);
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleAssignTask = async (taskId: string, assigneeId: string | null, notifyLabel?: string) => {
    setBusyTaskId(taskId);
    try {
      const res = await fetch(`${serverUrl}/api/tasks/${taskId}/assign`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ assignee_id: assigneeId }),
      });
      if (res.ok) {
        showToast(notifyLabel || '🗓️ Đã nhận nhiệm vụ! Nhiệm vụ sẽ hiển thị trên Lịch Vạn Niên đến ngày kết thúc.');
        fetchTasks();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!confirm('Bạn có chắc chắn muốn xóa nhiệm vụ này?')) return;
    setBusyTaskId(taskId);
    try {
      await fetch(`${serverUrl}/api/tasks/${taskId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      showToast('🗑️ Đã xóa nhiệm vụ');
      fetchTasks();
    } catch (err) {
      console.error(err);
    } finally {
      setBusyTaskId(null);
    }
  };

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (scopeFilter === 'mine' && t.assignee_id !== user?.id) return false;
      if (scopeFilter === 'unassigned' && t.assignee_id) return false;
      if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) return false;
      if (q) {
        const hay = `${t.title} ${t.description || ''} ${t.assignee_name || ''} ${t.room_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, scopeFilter, priorityFilter, searchQuery, user?.id]);

  // KPI Metrics
  const stats = useMemo(() => {
    const total = tasks.length;
    const mine = tasks.filter((t) => t.assignee_id === user?.id).length;
    const inProgress = tasks.filter((t) => t.status === 'IN_PROGRESS' || t.status === 'REVIEW').length;
    const done = tasks.filter((t) => t.status === 'DONE').length;
    const overdue = tasks.filter((t) => {
      if (t.status === 'DONE' || !t.due_date) return false;
      const d = getDueInfo(t);
      return d && d.diffDays < 0;
    }).length;
    const completionPct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, mine, inProgress, done, overdue, completionPct };
  }, [tasks, user?.id]);

  const getPriorityStyle = (pr: string) => {
    switch (pr) {
      case 'URGENT':
        return {
          bar: 'bg-rose-500',
          badge: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
          label: '⚡ Khẩn cấp',
        };
      case 'HIGH':
        return {
          bar: 'bg-orange-500',
          badge: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
          label: '🔥 Cao',
        };
      case 'LOW':
        return {
          bar: 'bg-slate-400',
          badge: 'bg-slate-500/15 text-slate-300 border-slate-500/40',
          label: 'Thấp',
        };
      default:
        return {
          bar: 'bg-indigo-500',
          badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40',
          label: 'Trung bình',
        };
    }
  };

  const getInitials = (name?: string | null) => {
    if (!name) return '?';
    const parts = name.trim().split(/\s+/);
    return parts.length >= 2
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : name.slice(0, 2).toUpperCase();
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 h-full overflow-y-auto scroll-touch p-3 sm:p-5 pb-24 md:pb-6 space-y-4 bg-slate-950/90 text-slate-100">
      {/* Live Toast */}
      {toastMsg && (
        <div className="fixed bottom-20 md:bottom-6 right-4 z-50 px-4 py-2.5 rounded-2xl bg-slate-900/95 border border-emerald-500/50 text-emerald-300 text-xs font-bold shadow-2xl backdrop-blur-md">
          {toastMsg}
        </div>
      )}

      {/* Top Executive Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-800/90">
        <div className="flex items-start space-x-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500/25 to-purple-500/25 border border-indigo-400/40 flex items-center justify-center text-2xl shrink-0 shadow-inner">
            🎯
          </div>
          <div>
            <h1 className="text-base sm:text-xl font-black text-slate-100 tracking-tight flex items-center flex-wrap gap-2">
              <span>Quản Lý Dự Án & Nhiệm Vụ (Agile Kanban)</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-400/35">
                Đồng bộ Lịch Vạn Niên
              </span>
            </h1>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
              Nhận việc hoặc phân công trực tiếp — mọi nhiệm vụ đã nhận tự động hiển thị trên Lịch Vạn Niên đến ngày kết thúc
            </p>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <button
            type="button"
            onClick={fetchTasks}
            disabled={isLoading}
            className="h-9 px-3 text-slate-300 hover:text-white bg-slate-900 border border-slate-700/80 hover:border-slate-600 rounded-xl transition flex items-center space-x-1.5 text-xs font-semibold"
            title="Làm mới danh sách nhiệm vụ"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Làm mới</span>
          </button>

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="h-9 px-4 bg-gradient-to-r from-indigo-600 via-purple-600 to-fuchsia-600 hover:from-indigo-500 hover:to-fuchsia-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-lg shadow-indigo-900/40 active:scale-95 transition"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm Nhiệm Vụ</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="p-3 sm:p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 flex items-center justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Tổng nhiệm vụ</div>
            <div className="text-xl sm:text-2xl font-black text-slate-100 mt-0.5 font-mono">{stats.total}</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-sky-400">
            <Layers className="w-4 h-4" />
          </div>
        </div>

        <div className="p-3 sm:p-3.5 rounded-2xl bg-slate-900/90 border border-indigo-500/30 flex items-center justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-wider font-bold text-indigo-300">Việc tôi đã nhận</div>
            <div className="text-xl sm:text-2xl font-black text-indigo-300 mt-0.5 font-mono">{stats.mine}</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/35 flex items-center justify-center text-indigo-300">
            <UserCheck className="w-4 h-4" />
          </div>
        </div>

        <div className="p-3 sm:p-3.5 rounded-2xl bg-slate-900/90 border border-emerald-500/30 flex items-center justify-between">
          <div className="min-w-0 flex-1 pr-2">
            <div className="text-[10px] uppercase tracking-wider font-bold text-emerald-300">Hoàn thành</div>
            <div className="flex items-baseline space-x-1.5 mt-0.5">
              <span className="text-xl sm:text-2xl font-black text-emerald-300 font-mono">{stats.done}</span>
              <span className="text-[11px] font-bold text-emerald-400/80">({stats.completionPct}%)</span>
            </div>
            <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                style={{ width: `${stats.completionPct}%` }}
              />
            </div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-300 shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>

        <div
          className={`p-3 sm:p-3.5 rounded-2xl bg-slate-900/90 border flex items-center justify-between ${
            stats.overdue > 0 ? 'border-rose-500/45' : 'border-slate-800'
          }`}
        >
          <div>
            <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
              {stats.overdue > 0 ? 'Cần chú ý (Quá hạn)' : 'Đang triển khai'}
            </div>
            <div
              className={`text-xl sm:text-2xl font-black mt-0.5 font-mono ${
                stats.overdue > 0 ? 'text-rose-400' : 'text-amber-300'
              }`}
            >
              {stats.overdue > 0 ? stats.overdue : stats.inProgress}
            </div>
          </div>
          <div
            className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
              stats.overdue > 0
                ? 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
            }`}
          >
            {stats.overdue > 0 ? <AlertTriangle className="w-4 h-4" /> : <Briefcase className="w-4 h-4" />}
          </div>
        </div>
      </div>

      {/* Professional Filter & Search Bar */}
      <div className="p-2.5 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        <div className="flex items-center flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: `Tất cả (${tasks.length})` },
              { id: 'mine', label: `👤 Việc của tôi (${stats.mine})` },
              { id: 'unassigned', label: `🙋 Chưa ai nhận (${tasks.filter((t) => !t.assignee_id).length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setScopeFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                scopeFilter === tab.id
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-950/70 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <div className="relative flex-1 min-w-[170px] sm:w-52">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm nhiệm vụ, người nhận..."
              className="w-full pl-8 pr-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex items-center space-x-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
            >
              <option value="ALL">Mọi ưu tiên</option>
              <option value="URGENT">⚡ Khẩn cấp</option>
              <option value="HIGH">🔥 Cao</option>
              <option value="MEDIUM">Trung bình</option>
              <option value="LOW">Thấp</option>
            </select>

            <select
              value={selectedRoomId}
              onChange={(e) => setSelectedRoomId(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500 max-w-[160px]"
            >
              <option value="">Tất cả phòng ban</option>
              {availableRooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.room_name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Kanban 4-Column Board Grid (with Drag & Drop) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5 flex-1 items-start">
        {COLUMNS.map((col, colIdx) => {
          const colTasks = filteredTasks.filter((t) => t.status === col.key);
          const isDropTarget = dragOverCol === col.key;

          return (
            <div
              key={col.key}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragOverCol !== col.key) setDragOverCol(col.key);
              }}
              onDragLeave={() => {
                if (dragOverCol === col.key) setDragOverCol(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverCol(null);
                const tId = e.dataTransfer.getData('text/plain') || draggedTaskId;
                if (tId) {
                  const found = tasks.find((x) => x.id === tId);
                  if (found && found.status !== col.key) {
                    handleUpdateStatus(tId, col.key);
                  }
                }
                setDraggedTaskId(null);
              }}
              className={`rounded-2xl bg-slate-900/85 border overflow-hidden flex flex-col min-h-[380px] transition-all ${
                isDropTarget
                  ? 'border-indigo-400 ring-2 ring-indigo-500/40 bg-slate-900'
                  : col.borderStyle
              }`}
            >
              {/* Colored Top Bar */}
              <div className={`h-1 w-full bg-gradient-to-r ${col.topAccent}`} />

              {/* Column Header */}
              <div className="px-3.5 py-3 flex items-center justify-between border-b border-slate-800/80 bg-slate-900/95">
                <div className="flex items-center space-x-2 min-w-0">
                  <span className="text-sm">{col.emoji}</span>
                  <span className="text-xs font-black text-slate-100 tracking-wide truncate">
                    {col.label}
                  </span>
                </div>
                <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${col.badgeStyle}`}>
                  {colTasks.length}
                </span>
              </div>

              {/* Tasks List */}
              <div className="p-2.5 space-y-2.5 flex-1 overflow-y-auto">
                {colTasks.length === 0 ? (
                  <div className="py-10 px-4 text-center rounded-xl border border-dashed border-slate-800 text-[11px] text-slate-500">
                    {isDropTarget ? 'Thả nhiệm vụ vào đây' : 'Chưa có nhiệm vụ trong cột này'}
                  </div>
                ) : (
                  colTasks.map((task) => {
                    const pr = getPriorityStyle(task.priority);
                    const dueInfo = getDueInfo(task);
                    const isMine = task.assignee_id === user?.id;
                    const isBusy = busyTaskId === task.id;

                    return (
                      <div
                        key={task.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggedTaskId(task.id);
                          e.dataTransfer.setData('text/plain', task.id);
                        }}
                        onDragEnd={() => {
                          setDraggedTaskId(null);
                          setDragOverCol(null);
                        }}
                        className={`relative pl-3.5 pr-3 py-3 rounded-xl bg-slate-950/90 border transition group shadow-sm cursor-grab active:cursor-grabbing ${
                          isMine
                            ? 'border-indigo-500/45 hover:border-indigo-400/70'
                            : 'border-slate-800/90 hover:border-slate-600'
                        } ${isBusy ? 'opacity-60 pointer-events-none' : ''}`}
                      >
                        {/* Left Priority Accent Bar */}
                        <div className={`absolute left-0 top-2 bottom-2 w-1 rounded-r-full ${pr.bar}`} />

                        {/* Card Top Meta */}
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center flex-wrap gap-1">
                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md border ${pr.badge}`}>
                              {pr.label}
                            </span>
                            {task.room_name && (
                              <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-slate-700 truncate max-w-[110px]">
                                {task.room_name}
                              </span>
                            )}
                          </div>

                          {(user?.role === 'SERVER_ADMIN' || user?.id === task.creator_id) && (
                            <button
                              type="button"
                              onClick={() => handleDeleteTask(task.id)}
                              className="text-slate-500 hover:text-rose-400 p-1 rounded-lg hover:bg-rose-500/10 transition"
                              title="Xóa nhiệm vụ"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Title & Description */}
                        <h4 className="mt-2 text-xs font-bold text-slate-100 leading-snug">
                          {task.title}
                        </h4>
                        {task.description && (
                          <p className="mt-1 text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                            {task.description}
                          </p>
                        )}

                        {/* Due Date & Progress Timeline */}
                        {dueInfo && (
                          <div className="mt-2.5 p-2 rounded-lg bg-slate-900/90 border border-slate-800/80 space-y-1.5">
                            <div className="flex items-center justify-between text-[10px]">
                              <span className="text-slate-400 flex items-center space-x-1 font-mono">
                                <Calendar className="w-3 h-3 text-slate-500" />
                                <span>Hạn: {dueInfo.dueStr}</span>
                              </span>
                              <span
                                className={`font-bold px-1.5 py-0.5 rounded ${
                                  dueInfo.tone === 'emerald'
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : dueInfo.tone === 'rose'
                                    ? 'bg-rose-500/15 text-rose-300'
                                    : dueInfo.tone === 'amber'
                                    ? 'bg-amber-500/15 text-amber-300'
                                    : 'bg-sky-500/15 text-sky-300'
                                }`}
                              >
                                {dueInfo.label}
                              </span>
                            </div>
                            <div className="h-1 w-full rounded-full bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  dueInfo.tone === 'emerald'
                                    ? 'bg-emerald-400'
                                    : dueInfo.tone === 'rose'
                                    ? 'bg-rose-500'
                                    : dueInfo.tone === 'amber'
                                    ? 'bg-amber-400'
                                    : 'bg-sky-400'
                                }`}
                                style={{ width: `${dueInfo.progressPct}%` }}
                              />
                            </div>
                          </div>
                        )}

                        {/* Assignee & Claim Action */}
                        <div className="mt-2.5 pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                          {task.assignee_name ? (
                            <div className="flex items-center space-x-1.5 min-w-0">
                              <div
                                className={`w-5 h-5 rounded-full text-[9px] font-black flex items-center justify-center shrink-0 ${
                                  isMine
                                    ? 'bg-indigo-500 text-white'
                                    : 'bg-slate-700 text-slate-200'
                                }`}
                              >
                                {getInitials(task.assignee_name)}
                              </div>
                              <span
                                className={`text-[10px] truncate font-semibold ${
                                  isMine ? 'text-indigo-300' : 'text-slate-300'
                                }`}
                              >
                                {isMine ? 'Bạn đang nhận' : task.assignee_name}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-500 italic">Chưa ai nhận</span>
                          )}

                          {!isMine ? (
                            <button
                              type="button"
                              onClick={() => handleAssignTask(task.id, user?.id || null)}
                              className="px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold flex items-center space-x-1 transition shrink-0"
                              title="Nhận nhiệm vụ này (sẽ hiện trên Lịch Vạn Niên đến ngày kết thúc)"
                            >
                              <UserCheck className="w-3 h-3" />
                              <span>Nhận việc</span>
                            </button>
                          ) : (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 shrink-0">
                              🗓️ Trên lịch
                            </span>
                          )}
                        </div>

                        {/* Quick Status Move Buttons */}
                        <div className="mt-2 flex items-center justify-between text-[10px] gap-1.5">
                          {colIdx > 0 ? (
                            <button
                              type="button"
                              onClick={() => handleUpdateStatus(task.id, COLUMNS[colIdx - 1].key)}
                              className="px-2 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 rounded-lg flex items-center space-x-1 transition"
                            >
                              <ArrowLeft className="w-3 h-3" />
                              <span>{COLUMNS[colIdx - 1].shortLabel}</span>
                            </button>
                          ) : (
                            <span />
                          )}

                          {colIdx < COLUMNS.length - 1 && (
                            <button
                              type="button"
                              onClick={() => handleUpdateStatus(task.id, COLUMNS[colIdx + 1].key)}
                              className="px-2.5 py-1 bg-indigo-600/25 hover:bg-indigo-600/40 border border-indigo-500/40 text-indigo-200 rounded-lg flex items-center space-x-1 transition ml-auto font-bold"
                            >
                              <span>{COLUMNS[colIdx + 1].shortLabel}</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Create Task Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-700/80 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center text-lg">
                  🎯
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-100">Tạo Nhiệm Vụ Mới</h3>
                  <p className="text-[11px] text-slate-400">Tự động đồng bộ sang Lịch Vạn Niên của người nhận</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-rose-950/80 border border-rose-800 rounded-xl text-xs text-rose-300">
                {formError}
              </div>
            )}

            <form onSubmit={handleCreateTask} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Tiêu đề nhiệm vụ *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ví dụ: Hoàn thiện báo cáo tuần, Triển khai tính năng mới..."
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Mức độ ưu tiên
                  </label>
                  <select
                    value={newPriority}
                    onChange={(e: any) => setNewPriority(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="MEDIUM">Trung bình</option>
                    <option value="HIGH">🔥 Cao</option>
                    <option value="URGENT">⚡ Khẩn cấp</option>
                    <option value="LOW">Thấp</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1 flex items-center space-x-1">
                    <Flag className="w-3 h-3 text-amber-400" />
                    <span>Ngày kết thúc (Hạn chót)</span>
                  </label>
                  <input
                    type="date"
                    value={newDueDate}
                    onChange={(e) => setNewDueDate(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-300">Người nhận nhiệm vụ</label>
                    {user?.id && (
                      <button
                        type="button"
                        onClick={() => setNewAssigneeId(user.id)}
                        className="text-[10px] font-bold text-indigo-400 hover:text-indigo-300"
                      >
                        + Giao cho tôi
                      </button>
                    )}
                  </div>
                  <select
                    value={newAssigneeId}
                    onChange={(e) => setNewAssigneeId(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="">Chưa gán (Ai cũng có thể nhận)</option>
                    {availableUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name} ({u.username})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Thuộc phòng ban
                  </label>
                  <select
                    value={newRoomId}
                    onChange={(e) => setNewRoomId(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="">Toàn Công Ty / Chung</option>
                    {availableRooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.room_name} ({r.room_code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Mô tả chi tiết
                </label>
                <textarea
                  rows={3}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Yêu cầu công việc, tiêu chí hoàn thành..."
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800 rounded-xl transition"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-xl text-xs font-bold shadow-lg disabled:opacity-50 flex items-center space-x-1.5"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'Đang lưu...' : 'Tạo Nhiệm Vụ'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
