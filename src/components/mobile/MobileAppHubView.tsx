import React, { useState } from 'react';
import {
  FileText,
  ScanFace,
  Monitor,
  Bot,
  Kanban,
  ClipboardCheck,
  Calendar,
  HardDrive,
  Users,
  Terminal,
  PenTool,
  CalendarDays,
  BookOpen,
  Lock,
  ShieldAlert,
  Settings,
  Building2,
  BarChart3,
  DatabaseBackup,
  Search,
  Laptop,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

export interface MobileAppHubViewProps {
  userRole: string;
  unreadDmCount?: number;
  onNavigateView: (view: string) => void;
  onOpenUltraViewer: () => void;
  onOpenDrive: () => void;
  onOpenSsh: () => void;
}

interface HubItem {
  id: string;
  label: string;
  sub?: string;
  icon: React.FC<{ className?: string }>;
  emoji?: string;
  colorClass: string;
  badge?: string;
  action: () => void;
}

export const MobileAppHubView: React.FC<MobileAppHubViewProps> = ({
  userRole,
  unreadDmCount = 0,
  onNavigateView,
  onOpenUltraViewer,
  onOpenDrive,
  onOpenSsh,
}) => {
  const { theme } = useTheme();
  const [query, setQuery] = useState('');
  const isAdmin = userRole === 'SERVER_ADMIN';
  const isManager = isAdmin || userRole === 'ROOM_OWNER';

  // Top 4 pinned flagship tools
  const pinnedTools: HubItem[] = [
    {
      id: 'office',
      label: 'Office AI',
      sub: 'Word • Excel • PPT',
      icon: FileText,
      colorClass: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
      badge: 'PRO',
      action: () => onNavigateView('office'),
    },
    {
      id: 'attendance',
      label: 'Face ID',
      sub: 'Điểm danh ca',
      icon: ScanFace,
      colorClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
      action: () => onNavigateView('attendance'),
    },
    {
      id: 'ultraviewer',
      label: 'UltraViewer',
      sub: 'Điều khiển từ xa',
      icon: Monitor,
      colorClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
      action: onOpenUltraViewer,
    },
    {
      id: 'ai_chat',
      label: 'Trợ lý AI',
      sub: 'Hỏi đáp thông minh',
      icon: Bot,
      colorClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
      badge: 'AI',
      action: () => onNavigateView('ai_chat'),
    },
  ];

  const groups: Array<{ title: string; items: HubItem[] }> = [
    {
      title: 'Công việc hàng ngày',
      items: [
        {
          id: 'office_g',
          label: 'Office AI',
          icon: FileText,
          colorClass: 'bg-blue-500/15 text-blue-400 border-blue-500/25',
          action: () => onNavigateView('office'),
        },
        {
          id: 'tasks',
          label: 'Kanban',
          icon: Kanban,
          colorClass: 'bg-violet-500/15 text-violet-400 border-violet-500/25',
          action: () => onNavigateView('tasks'),
        },
        {
          id: 'approvals',
          label: 'Trình ký',
          icon: ClipboardCheck,
          colorClass: 'bg-amber-500/15 text-amber-400 border-amber-500/25',
          action: () => onNavigateView('approvals'),
        },
        {
          id: 'attendance_g',
          label: 'Chấm công',
          icon: ScanFace,
          colorClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25',
          action: () => onNavigateView('attendance'),
        },
        {
          id: 'calendar',
          label: 'Lịch họp',
          icon: Calendar,
          colorClass: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/25',
          action: () => onNavigateView('calendar'),
        },
        {
          id: 'drive',
          label: 'Kho Drive',
          icon: HardDrive,
          colorClass: 'bg-sky-500/15 text-sky-400 border-sky-500/25',
          action: onOpenDrive,
        },
      ],
    },
    {
      title: 'Cộng tác & Kết nối',
      items: [
        {
          id: 'colleagues',
          label: 'Đồng nghiệp',
          icon: Users,
          colorClass: 'bg-teal-500/15 text-teal-400 border-teal-500/25',
          badge: unreadDmCount > 0 ? String(unreadDmCount > 9 ? '9+' : unreadDmCount) : undefined,
          action: () => onNavigateView('colleagues'),
        },
        {
          id: 'ultra_g',
          label: 'UltraViewer',
          icon: Monitor,
          colorClass: 'bg-sky-500/15 text-sky-400 border-sky-500/25',
          action: onOpenUltraViewer,
        },
        {
          id: 'whiteboard',
          label: 'Bảng vẽ',
          icon: PenTool,
          colorClass: 'bg-pink-500/15 text-pink-400 border-pink-500/25',
          action: () => onNavigateView('whiteboard'),
        },
        ...(isManager
          ? [
              {
                id: 'ssh',
                label: 'SSH Remote',
                icon: Terminal,
                colorClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25',
                action: onOpenSsh,
              },
            ]
          : []),
      ],
    },
    {
      title: 'Tri thức & Tiện ích',
      items: [
        {
          id: 'ai_g',
          label: 'Trợ lý AI',
          icon: Bot,
          colorClass: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/25',
          action: () => onNavigateView('ai_chat'),
        },
        {
          id: 'lunar',
          label: 'Lịch Âm-Dương',
          icon: CalendarDays,
          colorClass: 'bg-amber-500/15 text-amber-400 border-amber-500/25',
          action: () => onNavigateView('lunar_calendar'),
        },
        {
          id: 'wiki',
          label: 'Cẩm nang',
          icon: BookOpen,
          colorClass: 'bg-lime-500/15 text-lime-400 border-lime-500/25',
          action: () => onNavigateView('wiki'),
        },
        {
          id: 'vault',
          label: 'Két mật khẩu',
          icon: Lock,
          colorClass: 'bg-rose-500/15 text-rose-400 border-rose-500/25',
          action: () => onNavigateView('vault'),
        },
        {
          id: 'assets',
          label: 'Tài sản IT',
          icon: Laptop,
          colorClass: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
          action: () => onNavigateView('assets'),
        },
        ...(theme.id === 'dao_phat'
          ? [
              {
                id: 'buddha',
                label: 'Lạy Phật 3D',
                icon: CalendarDays,
                emoji: '🪷',
                colorClass: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
                action: () => onNavigateView('buddha_meditation'),
              },
            ]
          : []),
      ],
    },
    ...(isManager
      ? [
          {
            title: 'Quản trị & Giám sát',
            items: [
              {
                id: 'room_mgmt',
                label: 'Quản lý Phòng',
                icon: Building2,
                colorClass: 'bg-sky-500/15 text-sky-400 border-sky-500/25',
                action: () => onNavigateView('room_management'),
              },
              {
                id: 'audit',
                label: 'An ninh AI',
                icon: ShieldAlert,
                colorClass: 'bg-rose-500/15 text-rose-400 border-rose-500/25',
                action: () => onNavigateView('audit'),
              },
              ...(isAdmin
                ? [
                    {
                      id: 'admin',
                      label: 'Quản trị User',
                      icon: Settings,
                      colorClass: 'bg-amber-500/15 text-amber-400 border-amber-500/25',
                      action: () => onNavigateView('admin'),
                    },
                    {
                      id: 'analytics',
                      label: 'Báo cáo AI',
                      icon: BarChart3,
                      colorClass: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/25',
                      action: () => onNavigateView('analytics'),
                    },
                    {
                      id: 'backup',
                      label: 'Sao lưu',
                      icon: DatabaseBackup,
                      colorClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25',
                      action: () => onNavigateView('backup'),
                    },
                  ]
                : []),
            ],
          },
        ]
      : []),
  ];

  const q = query.trim().toLowerCase();
  const filteredGroups = groups
    .map((g) => ({
      ...g,
      items: q ? g.items.filter((it) => it.label.toLowerCase().includes(q)) : g.items,
    }))
    .filter((g) => g.items.length > 0);

  return (
    <div className="flex-1 overflow-y-auto p-3.5 pb-24 space-y-4 bg-slate-900 text-slate-100 scroll-touch">
      {/* Compact Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm nhanh công cụ (Office, Face ID, Kanban...)"
          className="w-full h-10 pl-10 pr-4 rounded-2xl bg-slate-800/90 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500 transition"
        />
      </div>

      {/* Pinned Top 4 Flagship Shortcuts (2x2 Balanced Cards) */}
      {!q && (
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
            Truy cập nhanh
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {pinnedTools.map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={tool.action}
                  className="relative p-3 rounded-2xl bg-slate-800/90 border border-slate-700/80 active:scale-[0.97] transition text-left flex items-center space-x-3 shadow-sm"
                >
                  <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${tool.colorClass}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-slate-100 truncate">{tool.label}</div>
                    {tool.sub && (
                      <div className="text-[10px] text-slate-400 truncate mt-0.5">{tool.sub}</div>
                    )}
                  </div>
                  {tool.badge && (
                    <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-full text-[8px] font-black bg-sky-500/20 text-sky-300 border border-sky-400/30">
                      {tool.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Categorized 3-Column Balanced Grid */}
      {filteredGroups.map((group) => (
        <div key={group.title} className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
            {group.title}
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.action}
                  className="relative p-3 rounded-2xl bg-slate-800/80 border border-slate-700/70 active:scale-[0.95] active:bg-slate-700/80 transition flex flex-col items-center justify-center text-center space-y-2 min-h-[88px]"
                >
                  {item.badge && (
                    <span className="absolute top-2 right-2 flex items-center justify-center">
                      <span className="animate-ping absolute inline-flex h-3 w-3 rounded-full bg-rose-400 opacity-75" />
                      <span className="relative min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center shadow">
                        {item.badge}
                      </span>
                    </span>
                  )}
                  <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${item.colorClass}`}>
                    {item.emoji ? (
                      <span className="text-lg leading-none">{item.emoji}</span>
                    ) : (
                      <Icon className="w-5 h-5" />
                    )}
                  </div>
                  <span className="text-[11px] font-semibold text-slate-200 leading-tight line-clamp-1">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
};
