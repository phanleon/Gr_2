import React, { useState, useEffect, useRef } from 'react';
import {
  Bell,
  Check,
  CheckCheck,
  Calendar,
  MessageSquare,
  ShieldAlert,
  Sparkles,
  Info,
  Clock,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useLanguage } from '../../context/LanguageContext';
import { useIsMobileLayout } from '../../utils/platform';
import { audioNotification } from '../../utils/audioNotification';

interface NotificationBellProps {
  onNavigate: (view: 'feed' | 'calendar' | 'approvals' | 'tasks' | 'admin' | 'audit' | 'video', id?: string) => void;
}

export const NotificationBell: React.FC<NotificationBellProps> = ({ onNavigate }) => {
  const { token, serverUrl } = useAuth();
  const { socket } = useSocket();
  const { t } = useLanguage();
  const isMobile = useIsMobileLayout();

  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = async () => {
    try {
      const res = await fetch(`${serverUrl}/api/notifications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchNotifications();

    if (socket) {
      socket.on('notification:refresh', (payload: any) => {
        fetchNotifications();
        audioNotification.playNotificationPing();
      });
    }

    return () => {
      socket?.off('notification:refresh');
    };
  }, [token, serverUrl, socket]);

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleMarkAsRead = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await fetch(`${serverUrl}/api/notifications/${id}/read`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await fetch(`${serverUrl}/api/notifications/read-all`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
        setUnreadCount(0);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleNotificationClick = (n: any) => {
    if (n.is_read === 0) {
      handleMarkAsRead(n.id, { stopPropagation: () => {} } as any);
    }
    setIsOpen(false);

    if (n.link_view === 'calendar') {
      onNavigate('calendar', n.link_id);
    } else if (n.link_view === 'approvals') {
      onNavigate('approvals', n.link_id);
    } else if (n.link_view === 'tasks') {
      onNavigate('tasks', n.link_id);
    } else if (n.link_view === 'admin') {
      onNavigate('admin');
    } else if (n.link_view === 'audit') {
      onNavigate('audit');
    } else {
      onNavigate('feed', n.link_id);
    }
  };

  const getNotifIcon = (type: string) => {
    switch (type) {
      case 'EVENT':
        return <span className="text-base">🎉</span>;
      case 'POST':
        return <span className="text-base">📢</span>;
      case 'CHAT':
        return <span className="text-base">💬</span>;
      case 'SECURITY':
        return <span className="text-base">🛡️</span>;
      default:
        return <span className="text-base">🔔</span>;
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`h-8 w-8 sm:h-9 sm:w-9 flex items-center justify-center rounded-xl transition relative border ${
          isOpen
            ? 'bg-sky-500/20 text-sky-300 border-sky-400/50'
            : isMobile
            ? 'bg-slate-800 border-slate-700 text-slate-300 active:bg-slate-700'
            : 'border-transparent text-slate-500 hover:text-sky-700 hover:bg-sky-100'
        }`}
        title="Trung tâm thông báo thời gian thực"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 bg-gradient-to-r from-rose-500 to-pink-500 text-white rounded-full text-[9px] font-black flex items-center justify-center shadow-md animate-pulse">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Notifications Panel: Centered Full-Width Sheet on Mobile | Right Popover on Desktop */}
      {isOpen && (
        <>
          {isMobile && (
            <div
              className="fixed inset-0 bg-black/50 backdrop-blur-[2px] z-40"
              onClick={() => setIsOpen(false)}
            />
          )}
          <div
            className={`${
              isMobile
                ? 'fixed inset-x-3 top-14 max-h-[72vh] rounded-3xl z-50'
                : 'absolute right-0 mt-2 w-96 max-h-[460px] rounded-2xl z-50'
            } bg-slate-900 border border-slate-700/90 shadow-2xl flex flex-col overflow-hidden animate-fade-in`}
          >
            {/* Balanced Header */}
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-950/70 shrink-0">
              <div className="flex items-center space-x-2 min-w-0">
                <div className="w-7 h-7 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sm shrink-0">
                  🔔
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-black text-slate-100 truncate">{t('notif.title')}</div>
                  <div className="text-[10px] text-slate-400">
                    {unreadCount > 0 ? t('notif.unread', { count: unreadCount }) : t('notif.markAllRead')}
                  </div>
                </div>
              </div>

              <div className="flex items-center space-x-1.5 shrink-0">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="px-2.5 py-1 rounded-xl bg-sky-500/15 border border-sky-400/30 text-[11px] font-bold text-sky-300 active:scale-95 flex items-center space-x-1 transition"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>{t('notif.markAllRead')}</span>
                  </button>
                )}
                {isMobile && (
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="w-7 h-7 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 flex items-center justify-center"
                    title="Đóng"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable Notifications List */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70 scroll-touch">
              {notifications.length === 0 ? (
                <div className="py-12 px-6 text-center text-xs text-slate-400 space-y-2">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-800/80 border border-slate-700 flex items-center justify-center">
                    <Bell className="w-6 h-6 text-slate-500" />
                  </div>
                  <p className="font-semibold text-slate-300">Chưa có thông báo mới</p>
                  <p className="text-[11px] text-slate-500">Mọi tin nhắn, lịch họp và cập nhật sẽ hiển thị tại đây.</p>
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    onClick={() => handleNotificationClick(n)}
                    className={`px-3.5 py-3 transition cursor-pointer flex items-start space-x-3 text-left active:bg-slate-800/80 ${
                      n.is_read === 0
                        ? 'bg-sky-500/10 hover:bg-sky-500/15'
                        : 'hover:bg-slate-800/40 opacity-75'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-700/80 flex items-center justify-center shrink-0 mt-0.5">
                      {getNotifIcon(n.type)}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span className="text-xs font-bold text-slate-100 truncate">
                          {n.title}
                        </span>
                        {n.is_read === 0 && (
                          <span className="w-2 h-2 rounded-full bg-sky-400 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-300 line-clamp-2 leading-relaxed">
                        {n.message}
                      </p>
                      <span className="text-[10px] text-slate-500 mt-1 block font-mono">
                        {new Date(n.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}{' '}
                        • {new Date(n.created_at).toLocaleDateString('vi-VN')}
                      </span>
                    </div>

                    {n.is_read === 0 && (
                      <button
                        type="button"
                        onClick={(e) => handleMarkAsRead(n.id, e)}
                        className="w-7 h-7 rounded-lg bg-slate-800/80 text-slate-400 hover:text-sky-400 flex items-center justify-center shrink-0 self-center"
                        title="Đánh dấu đã đọc"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

