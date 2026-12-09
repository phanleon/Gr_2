import React, { useState, useEffect } from 'react';
import {
  Users,
  UserPlus,
  Shield,
  Layers,
  Globe,
  Radio,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Key,
  FolderPlus,
  Download,
  KeyRound,
  FileSpreadsheet,
  Eye,
  EyeOff,
  Copy,
  Check,
  FileText,
  Trash2,
  Search,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';

export const AdminDashboard: React.FC = () => {
  const { token, serverUrl } = useAuth();
  const { socket } = useSocket();

  const [users, setUsers] = useState<any[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [visibleUltraPass, setVisibleUltraPass] = useState<Record<string, boolean>>({});
  const [copiedUserId, setCopiedUserId] = useState<string | null>(null);
  const [copiedCredentialsId, setCopiedCredentialsId] = useState<string | null>(null);
  const [copiedUltraKey, setCopiedUltraKey] = useState<string | null>(null);
  const [enrolledFaceUserIds, setEnrolledFaceUserIds] = useState<Set<string>>(new Set());

  // Feed Posts Management State (Server Admin)
  const [adminPosts, setAdminPosts] = useState<any[]>([]);
  const [postSearchQuery, setPostSearchQuery] = useState<string>('');
  const [isLoadingPosts, setIsLoadingPosts] = useState<boolean>(false);
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);

  const fetchAdminPosts = async () => {
    if (!token || !serverUrl) return;
    setIsLoadingPosts(true);
    try {
      const res = await fetch(`${serverUrl}/api/admin/feed/posts`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setAdminPosts(data.posts || []);
      }
    } catch {}
    finally {
      setIsLoadingPosts(false);
    }
  };

  const handleAdminDeletePost = async (postId: string, title: string) => {
    if (!confirm(`Xóa bài viết "${title || 'Không tiêu đề'}" khỏi hệ thống?`)) return;
    setDeletingPostId(postId);
    try {
      const res = await fetch(`${serverUrl}/api/feed/posts/${postId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setAdminPosts((prev) => prev.filter((p) => p.id !== postId));
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.error || 'Không thể xóa bài viết.');
      }
    } catch {
      alert('Lỗi kết nối khi xóa bài viết.');
    } finally {
      setDeletingPostId(null);
    }
  };

  // Permanent Cloudflare Named Tunnel Config State
  const [namedTunnelEnabled, setNamedTunnelEnabled] = useState<boolean>(false);
  const [namedCustomDomain, setNamedCustomDomain] = useState<string>('');
  const [namedTunnelToken, setNamedTunnelToken] = useState<string>('');
  const [namedTokenPreview, setNamedTokenPreview] = useState<string>('');
  const [showTunnelToken, setShowTunnelToken] = useState<boolean>(false);
  const [isSavingTunnel, setIsSavingTunnel] = useState<boolean>(false);
  const [tunnelConfigMsg, setTunnelConfigMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [liveTunnelUrl, setLiveTunnelUrl] = useState<string | null>(null);
  const [showTunnelGuide, setShowTunnelGuide] = useState<boolean>(false);

  const loadNamedTunnelSettings = async () => {
    const api = (window as any).electronAPI;
    if (!api) return;
    try {
      const cfg = await api.getNamedTunnelConfig?.();
      if (cfg) {
        setNamedTunnelEnabled(Boolean(cfg.enabled));
        setNamedCustomDomain(cfg.customDomain || '');
        setNamedTokenPreview(cfg.tokenPreview || '');
      }
      const st = await api.getTunnelStatus?.();
      if (st?.activeUrl) {
        setLiveTunnelUrl(st.activeUrl);
      }
    } catch {}
  };

  const handleSaveNamedTunnel = async (e: React.FormEvent) => {
    e.preventDefault();
    const api = (window as any).electronAPI;
    if (!api?.saveNamedTunnelConfig) {
      setTunnelConfigMsg({ type: 'error', text: 'Vui lòng cấu hình trực tiếp trên ứng dụng Bản Máy Chủ (Server Edition).' });
      return;
    }
    if (!namedCustomDomain.trim()) {
      setTunnelConfigMsg({ type: 'error', text: 'Vui lòng nhập Tên miền cố định (VD: https://workspace.congtyban.com).' });
      return;
    }
    if (!namedTunnelToken.trim() && !namedTokenPreview) {
      setTunnelConfigMsg({ type: 'error', text: 'Vui lòng dán Cloudflare Tunnel Token.' });
      return;
    }
    setIsSavingTunnel(true);
    setTunnelConfigMsg(null);
    try {
      const st = await api.saveNamedTunnelConfig({
        enabled: true,
        customDomain: namedCustomDomain.trim(),
        tunnelToken: namedTunnelToken.trim() || undefined,
      });
      setNamedTunnelEnabled(true);
      setNamedTunnelToken('');
      if (st?.activeUrl) setLiveTunnelUrl(st.activeUrl);
      await loadNamedTunnelSettings();
      setTunnelConfigMsg({
        type: 'success',
        text: `Đã kích hoạt Link Cố Định Vĩnh Viễn: ${st?.activeUrl || namedCustomDomain.trim()}!`,
      });
    } catch (err: any) {
      setTunnelConfigMsg({ type: 'error', text: err?.message || 'Lỗi lưu cấu hình Tunnel.' });
    } finally {
      setIsSavingTunnel(false);
    }
  };

  const handleSwitchToQuickTunnel = async () => {
    const api = (window as any).electronAPI;
    if (!api?.saveNamedTunnelConfig) return;
    setIsSavingTunnel(true);
    setTunnelConfigMsg(null);
    try {
      const st = await api.saveNamedTunnelConfig({ enabled: false, tunnelToken: '', customDomain: '' });
      setNamedTunnelEnabled(false);
      setNamedCustomDomain('');
      setNamedTunnelToken('');
      setNamedTokenPreview('');
      if (st?.activeUrl) setLiveTunnelUrl(st.activeUrl);
      setTunnelConfigMsg({ type: 'success', text: 'Đã chuyển về chế độ Quick Tunnel miễn phí tự động.' });
    } catch (err: any) {
      setTunnelConfigMsg({ type: 'error', text: err?.message || 'Lỗi chuyển chế độ.' });
    } finally {
      setIsSavingTunnel(false);
    }
  };

  const handleResetFaceId = async (u: any) => {
    if (!confirm(`Reset hồ sơ khuôn mặt (Face ID) của nhân viên ${u.full_name} (@${u.username})?\nNhân viên sẽ có thể đăng ký lại khuôn mặt mới.`)) {
      return;
    }
    try {
      const res = await fetch(`${serverUrl}/api/attendance/face/${u.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setEnrolledFaceUserIds((prev) => {
          const next = new Set(prev);
          next.delete(u.id);
          return next;
        });
      }
    } catch (err) {
      console.error('Reset Face ID failed', err);
    }
  };

  const handleCopyAccountCredentials = (u: any) => {
    const passText = u.provisioned_password || '(Chưa có mật khẩu cấp phát)';
    const text = `Tên đăng nhập: ${u.username}\nMật khẩu: ${passText}`;
    navigator.clipboard.writeText(text);
    setCopiedCredentialsId(u.id);
    setTimeout(() => setCopiedCredentialsId(null), 2000);
  };
  const [rooms, setRooms] = useState<any[]>([]);
  const [tunnelStatus, setTunnelStatus] = useState<any>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // New User Form State
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newRole, setNewRole] = useState<'ROOM_OWNER' | 'CLIENT'>('CLIENT');
  const [newDepartment, setNewDepartment] = useState('IT Department');
  const [userMsg, setUserMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // New Room Form State
  const [roomName, setRoomName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [roomPassword, setRoomPassword] = useState('');
  const [roomMsg, setRoomMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Export & Reset Password State
  const [isExporting, setIsExporting] = useState(false);
  const [resettingUser, setResettingUser] = useState<any | null>(null);
  const [adminNewPassword, setAdminNewPassword] = useState('');
  const [resetMsg, setResetMsg] = useState<string | null>(null);

  const handleExportAuditLogs = async () => {
    setIsExporting(true);
    try {
      const res = await fetch(`${serverUrl}/api/admin/audit-logs/export`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `audit_logs_${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error('Export audit logs failed', err);
    } finally {
      setIsExporting(false);
    }
  };

  const handleAdminResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resettingUser || !adminNewPassword) return;
    try {
      const res = await fetch(`${serverUrl}/api/admin/users/${resettingUser.id}/reset-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ new_password: adminNewPassword }),
      });
      const data = await res.json();
      if (res.ok) {
        setResetMsg(`Đã đổi mật khẩu cho ${resettingUser.username} thành công!`);
        setTimeout(() => {
          setResettingUser(null);
          setAdminNewPassword('');
          setResetMsg(null);
        }, 1500);
      } else {
        setResetMsg(data.error || 'Thao tác thất bại');
      }
    } catch (err: any) {
      setResetMsg(err.message);
    }
  };

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [usersRes, roomsRes, statusRes, faceRes] = await Promise.all([
        fetch(`${serverUrl}/api/admin/users`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${serverUrl}/api/rooms/lobby`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${serverUrl}/api/status`),
        fetch(`${serverUrl}/api/attendance/face/enrolled-users`, { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (faceRes.ok) {
        const f = await faceRes.json();
        setEnrolledFaceUserIds(new Set(f.userIds || []));
      }

      if (usersRes.ok) {
        const u = await usersRes.json();
        const userList = u.users || [];
        setUsers(userList);

        // Update online set from server initial status
        const onlineSet = new Set<string>();
        userList.forEach((userItem: any) => {
          if (userItem.is_online) onlineSet.add(userItem.id);
        });
        if (onlineSet.size > 0) {
          setOnlineUserIds((prev) => new Set([...prev, ...onlineSet]));
        }
      }
      if (roomsRes.ok) {
        const r = await roomsRes.json();
        setRooms(r.rooms || []);
      }
      if (statusRes.ok) {
        const s = await statusRes.json();
        setTunnelStatus(s);
      }
    } catch (err) {
      console.error('[AdminDashboard] Fetch error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    fetchAdminPosts();
    loadNamedTunnelSettings();
    const api = (window as any).electronAPI;
    if (api?.onTunnelStatusChanged) {
      api.onTunnelStatusChanged((st: any) => {
        if (st?.activeUrl) setLiveTunnelUrl(st.activeUrl);
      });
    }
  }, [token, serverUrl]);

  // Real-time Presence, User & Feed Posts Sync via Socket.io
  useEffect(() => {
    if (!socket) return;

    const handlePresence = ({ onlineUserIds: ids }: { onlineUserIds: string[] }) => {
      setOnlineUserIds(new Set(ids || []));
    };

    const handleUserChanged = () => {
      fetchData();
    };

    const handlePostCreated = () => {
      fetchAdminPosts();
    };

    const handlePostDeleted = ({ postId }: { postId: string }) => {
      setAdminPosts((prev) => prev.filter((p) => p.id !== postId));
    };

    socket.on('presence:update', handlePresence);
    socket.on('admin:user_created', handleUserChanged);
    socket.on('admin:user_updated', handleUserChanged);
    socket.on('feed:new_post', handlePostCreated);
    socket.on('feed:post_deleted', handlePostDeleted);

    return () => {
      socket.off('feed:new_post', handlePostCreated);
      socket.off('feed:post_deleted', handlePostDeleted);
      socket.off('presence:update', handlePresence);
      socket.off('admin:user_created', handleUserChanged);
      socket.off('admin:user_updated', handleUserChanged);
    };
  }, [socket]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserMsg(null);
    try {
      const res = await fetch(`${serverUrl}/api/admin/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          username: newUsername,
          password: newPassword,
          full_name: newFullName,
          role: newRole,
          department: newDepartment,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setUserMsg({
          type: 'success',
          text: `Cấp tài khoản '${data.user.username}' thành công! (UltraViewer ID: ${data.user.ultra_id || '—'} | PIN: ${data.user.ultra_pass || '—'})`,
        });
        setNewUsername('');
        setNewPassword('');
        setNewFullName('');
        fetchData();
      } else {
        setUserMsg({ type: 'error', text: data.error || 'Lỗi cấp tài khoản' });
      }
    } catch (err: any) {
      setUserMsg({ type: 'error', text: err.message });
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setRoomMsg(null);
    try {
      const res = await fetch(`${serverUrl}/api/rooms`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          room_name: roomName,
          room_code: roomCode,
          room_password: roomPassword,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setRoomMsg({ type: 'success', text: 'Phòng ban đã được tạo thành công!' });
        setRoomName('');
        setRoomCode('');
        setRoomPassword('');
        fetchData();
      } else {
        setRoomMsg({ type: 'error', text: data.error || 'Lỗi tạo phòng ban' });
      }
    } catch (err: any) {
      setRoomMsg({ type: 'error', text: err.message });
    }
  };

  const toggleUserStatus = async (userId: string, currentStatus: number) => {
    try {
      await fetch(`${serverUrl}/api/admin/users/${userId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ is_active: currentStatus === 1 ? 0 : 1 }),
      });
      fetchData();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-3 sm:p-5 md:p-6 space-y-4 sm:space-y-6 bg-slate-950 text-slate-100 scroll-touch">
      {/* Top Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 sm:pb-4 border-b border-slate-800">
        <div className="min-w-0">
          <h1 className="text-base sm:text-xl md:text-2xl font-bold flex items-center space-x-2">
            <Shield className="w-5 h-5 sm:w-7 sm:h-7 text-emerald-400 shrink-0" />
            <span className="truncate">Quản Trị Server &amp; Zero-Trust</span>
          </h1>
          <p className="hidden sm:block text-xs text-slate-400 mt-1">
            Quản trị viên tối cao: Cấp phát tài khoản, kiểm soát phòng ban &amp; giám sát đường hầm
          </p>
        </div>
        <div className="flex items-center space-x-2 shrink-0">
          <button
            onClick={handleExportAuditLogs}
            disabled={isExporting}
            className="px-2.5 sm:px-3.5 py-1.5 bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border border-emerald-800 text-xs rounded-lg flex items-center space-x-1.5 transition shadow-sm"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{isExporting ? 'Đang xuất...' : 'Xuất CSV'}</span>
          </button>
          <button
            onClick={fetchData}
            disabled={isLoading}
            className="px-2.5 sm:px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs rounded-lg flex items-center space-x-1.5 border border-slate-700 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Làm mới</span>
          </button>
        </div>
      </div>

      {/* Metrics Row (Balanced 2x2 on Phone, 4-col on Desktop) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>Tổng người dùng</span>
            <Users className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl font-bold text-slate-100">{users.length}</div>
          <div className="text-[11px] text-slate-500 mt-1">Được quản lý tập trung</div>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>Phòng ban hoạt động</span>
            <Layers className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-2xl font-bold text-slate-100">{rooms.length}</div>
          <div className="text-[11px] text-slate-500 mt-1">Bảo vệ bởi Khóa Kép</div>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>Trạng thái Server</span>
            <Radio className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-sm font-semibold text-emerald-400 flex items-center space-x-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>{tunnelStatus?.status || 'ONLINE'}</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 truncate">
            {tunnelStatus?.mode || 'Zero-Trust Workspace'}
          </div>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>Đường hầm Cloudflare ($0)</span>
            <div className="flex items-center space-x-1.5">
              <Globe className="w-4 h-4 text-cyan-400" />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(liveTunnelUrl || serverUrl);
                  setCopiedUserId('tunnel_url');
                  setTimeout(() => setCopiedUserId(null), 2000);
                }}
                className="text-cyan-400 hover:text-cyan-200 transition"
                title="Sao chép link Cloudflare gửi cho nhân viên"
              >
                {copiedUserId === 'tunnel_url' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
          <div className="text-xs font-mono text-cyan-300 truncate select-all" title={liveTunnelUrl || serverUrl}>
            {liveTunnelUrl || serverUrl}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {namedTunnelEnabled ? '🔒 Link Cố Định Vĩnh Viễn (Named Tunnel)' : '⚡ Quick Tunnel • Tự phát sóng tới Client'}
          </div>
        </div>
      </div>

      {/* Permanent Cloudflare Named Tunnel Config Card */}
      <div className="p-5 bg-slate-900 border border-slate-800 rounded-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center space-x-2.5">
            <Globe className="w-5 h-5 text-sky-400 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-slate-100 flex items-center flex-wrap gap-2">
                <span>Cố Định Địa Chỉ Máy Chủ (Cloudflare Named Tunnel)</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    namedTunnelEnabled
                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  }`}
                >
                  {namedTunnelEnabled ? '🔒 Đang dùng Link Cố Định' : '⚡ Đang dùng Quick Tunnel'}
                </span>
              </h2>
              <p className="text-[11px] text-slate-400">
                Gắn tên miền riêng + Cloudflare Tunnel Token miễn phí để link Server cố định vĩnh viễn dù tắt/mở máy chủ (và tự thu nhỏ xuống khay hệ thống khi bấm X).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowTunnelGuide(!showTunnelGuide)}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 text-xs font-semibold shrink-0"
          >
            {showTunnelGuide ? 'Ẩn hướng dẫn' : '📖 Hướng dẫn lấy Token (2 phút)'}
          </button>
        </div>

        {showTunnelGuide && (
          <div className="p-3.5 bg-slate-950/80 border border-sky-900/50 rounded-xl text-xs text-slate-300 space-y-1.5 leading-relaxed">
            <div className="font-bold text-sky-300">4 bước tạo Link Cố Định miễn phí (\$0/tháng) trên Cloudflare:</div>
            <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-400">
              <li>Đăng nhập <strong className="text-slate-200">dash.cloudflare.com</strong> → gắn 1 tên miền của bạn (tên miền <code className="text-sky-300">.xyz/.site/.click</code> chỉ ~30k/năm).</li>
              <li>Vào mục <strong className="text-slate-200">Zero Trust → Networks → Tunnels → Create a tunnel → Cloudflared</strong>.</li>
              <li>Copy chuỗi <strong className="text-emerald-300">Token</strong> (chuỗi dài bắt đầu bằng <code className="text-emerald-300">eyJ...</code> sau lệnh <code>--token</code>).</li>
              <li>Trong tab <strong className="text-slate-200">Public Hostname</strong>, trỏ tên miền (VD: <code className="text-sky-300">workspace.congtyban.com</code>) về Service <code className="text-amber-300">HTTP://127.0.0.1:8080</code>, rồi dán vào 2 ô bên dưới và bấm Lưu!</li>
            </ol>
          </div>
        )}

        {tunnelConfigMsg && (
          <div
            className={`p-2.5 rounded-lg text-xs flex items-center space-x-2 ${
              tunnelConfigMsg.type === 'success'
                ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800'
                : 'bg-rose-950/80 text-rose-300 border border-rose-800'
            }`}
          >
            {tunnelConfigMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
            <span>{tunnelConfigMsg.text}</span>
          </div>
        )}

        <form onSubmit={handleSaveNamedTunnel} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4 space-y-1">
            <label className="text-[11px] font-semibold text-slate-400 block">Tên miền cố định (Custom Domain)</label>
            <input
              type="text"
              value={namedCustomDomain}
              onChange={(e) => setNamedCustomDomain(e.target.value)}
              placeholder="VD: https://workspace.congtyban.com"
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
            />
          </div>

          <div className="md:col-span-5 space-y-1">
            <label className="text-[11px] font-semibold text-slate-400 block">
              Cloudflare Tunnel Token {namedTokenPreview ? `(Đã lưu: ${namedTokenPreview})` : ''}
            </label>
            <div className="relative">
              <input
                type={showTunnelToken ? 'text' : 'password'}
                value={namedTunnelToken}
                onChange={(e) => setNamedTunnelToken(e.target.value)}
                placeholder={namedTokenPreview ? 'Để trống nếu giữ Token cũ, hoặc dán Token mới...' : 'Dán chuỗi eyJhIjoi... vào đây'}
                className="w-full px-3 py-2 pr-9 bg-slate-950 border border-slate-700 rounded-lg text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
              />
              <button
                type="button"
                onClick={() => setShowTunnelToken(!showTunnelToken)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-sky-300"
              >
                {showTunnelToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
            <button
              type="submit"
              disabled={isSavingTunnel}
              className="flex-1 py-2 px-3 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition shadow-md"
            >
              {isSavingTunnel ? 'Đang kích hoạt...' : '🔒 Lưu & Kích hoạt'}
            </button>
            {namedTunnelEnabled && (
              <button
                type="button"
                onClick={handleSwitchToQuickTunnel}
                disabled={isSavingTunnel}
                title="Hủy Link cố định và quay lại Quick Tunnel"
                className="py-2 px-2.5 bg-slate-800 hover:bg-rose-950 text-slate-300 hover:text-rose-300 border border-slate-700 rounded-lg text-xs font-semibold transition"
              >
                Tắt
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Action Forms Row: User Provisioning + Room Creation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Create User Form */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-xl space-y-4">
          <h2 className="text-base font-semibold text-slate-100 flex items-center space-x-2">
            <UserPlus className="w-5 h-5 text-emerald-400" />
            <span>Cấp tài khoản mới (RBAC)</span>
          </h2>

          {userMsg && (
            <div
              className={`p-2.5 rounded-lg text-xs flex items-center space-x-2 ${
                userMsg.type === 'success'
                  ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800'
                  : 'bg-rose-950/80 text-rose-300 border border-rose-800'
              }`}
            >
              {userMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
              <span>{userMsg.text}</span>
            </div>
          )}

          <form onSubmit={handleCreateUser} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Tên đăng nhập (Username)</label>
                <input
                  type="text"
                  required
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="e.g. it_lead, staff_sarah"
                  className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Mật khẩu khởi tạo</label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Họ và tên nhân viên</label>
              <input
                type="text"
                required
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
                placeholder="e.g. Nguyen Van A"
                className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Phân quyền vai trò</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as any)}
                  className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                >
                  <option value="CLIENT">CLIENT (Nhân viên)</option>
                  <option value="ROOM_OWNER">ROOM_OWNER (Trưởng phòng)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Phòng ban</label>
                <input
                  type="text"
                  value={newDepartment}
                  onChange={(e) => setNewDepartment(e.target.value)}
                  placeholder="e.g. IT, Marketing, Kế toán"
                  className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-medium transition flex items-center justify-center space-x-1"
            >
              <UserPlus className="w-4 h-4" />
              <span>Cấp phát tài khoản</span>
            </button>
          </form>
        </div>

        {/* Create Room Form */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-xl space-y-4">
          <h2 className="text-base font-semibold text-slate-100 flex items-center space-x-2">
            <FolderPlus className="w-5 h-5 text-purple-400" />
            <span>Tạo phòng ban Khóa Kép</span>
          </h2>

          {roomMsg && (
            <div
              className={`p-2.5 rounded-lg text-xs flex items-center space-x-2 ${
                roomMsg.type === 'success'
                  ? 'bg-purple-950/80 text-purple-300 border border-purple-800'
                  : 'bg-rose-950/80 text-rose-300 border border-rose-800'
              }`}
            >
              {roomMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
              <span>{roomMsg.text}</span>
            </div>
          )}

          <form onSubmit={handleCreateRoom} className="space-y-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Tên phòng ban</label>
              <input
                type="text"
                required
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder="e.g. Phòng Công Nghệ Thông Tin & Bảo Mật"
                className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-purple-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Mã phòng (Room Code)</label>
                <input
                  type="text"
                  required
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder="e.g. IT_DEPT, MKT_ROOM"
                  className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 uppercase focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Mật khẩu phòng (Khóa 2)</label>
                <input
                  type="password"
                  required
                  value={roomPassword}
                  onChange={(e) => setRoomPassword(e.target.value)}
                  placeholder="Mật khẩu vào phòng"
                  className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-purple-500"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-lg text-xs font-medium transition flex items-center justify-center space-x-1"
            >
              <FolderPlus className="w-4 h-4" />
              <span>Tạo phòng ban</span>
            </button>
          </form>
        </div>
      </div>

      {/* Users Table (Desktop) & Vertical Card View (Mobile) */}
      <div className="p-4 md:p-5 bg-slate-900 border border-slate-700 rounded-2xl space-y-4">
        <h2 className="text-base font-semibold text-slate-100">Danh sách tài khoản hệ thống</h2>

        {/* Mobile Vertical Card View */}
        <div className="block md:hidden space-y-3">
          {users.map((u) => (
            <div
              key={u.id}
              className="p-4 bg-slate-800 border border-slate-700 rounded-2xl space-y-3 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-sm text-slate-100 truncate">{u.full_name}</div>
                  <div className="font-mono text-xs text-sky-400">@{u.username} • {u.department || '—'}</div>
                </div>
                {onlineUserIds.has(u.id) ? (
                  <span className="shrink-0 inline-flex items-center space-x-1 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span>Online</span>
                  </span>
                ) : (
                  <span className="shrink-0 inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-slate-900 text-slate-400 border border-slate-700 text-[10px]">
                    <span>Offline</span>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span
                  className={`px-2 py-0.5 rounded-full font-semibold ${
                    u.role === 'SERVER_ADMIN'
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                      : u.role === 'ROOM_OWNER'
                      ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                      : 'bg-slate-700 text-slate-200 border border-slate-600'
                  }`}
                >
                  {u.role === 'SERVER_ADMIN' ? '🛡️ Quản trị viên' : u.role === 'ROOM_OWNER' ? '👑 Trưởng phòng' : '💻 Nhân viên'}
                </span>
                <span className={u.is_active === 1 ? 'text-emerald-400' : 'text-rose-400 font-bold'}>
                  {u.is_active === 1 ? '● Hoạt động' : '● Đã khóa'}
                </span>
              </div>

              {/* Copy both Username & Password button on Mobile */}
              <button
                type="button"
                onClick={() => handleCopyAccountCredentials(u)}
                className={`w-full min-h-[44px] px-3 rounded-xl text-xs font-semibold border flex items-center justify-center space-x-1.5 transition ${
                  copiedCredentialsId === u.id
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'
                    : 'bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border-sky-500/30'
                }`}
              >
                {copiedCredentialsId === u.id ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400" />
                    <span>Đã copy Tên đăng nhập & Mật khẩu</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-sky-400" />
                    <span>Copy TK & MK</span>
                  </>
                )}
              </button>

              {u.ultra_id && (
                <div className="p-2.5 bg-slate-900 rounded-xl border border-slate-700 flex items-center justify-between text-xs font-mono">
                  <span className="text-slate-400">Ultra ID: <strong className="text-sky-300">{u.ultra_id}</strong></span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(u.ultra_id);
                      setCopiedUltraKey(`id_${u.id}`);
                      setTimeout(() => setCopiedUltraKey(null), 2000);
                    }}
                    className="min-h-[36px] px-2.5 rounded-lg bg-slate-800 text-sky-300 border border-slate-700 text-[11px] font-sans font-semibold"
                  >
                    {copiedUltraKey === `id_${u.id}` ? 'Đã chép' : 'Copy ID'}
                  </button>
                </div>
              )}

              {u.role !== 'SERVER_ADMIN' && (
                <div className="flex items-center gap-2 pt-2 border-t border-slate-700/80">
                  <button
                    onClick={() => {
                      setResettingUser(u);
                      setAdminNewPassword('');
                      setResetMsg(null);
                    }}
                    className="flex-1 min-h-[44px] px-3 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center justify-center space-x-1.5"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-sky-400" />
                    <span>Đổi Pass</span>
                  </button>
                  <button
                    onClick={() => toggleUserStatus(u.id, u.is_active)}
                    className={`flex-1 min-h-[44px] px-3 rounded-xl text-xs font-semibold border flex items-center justify-center ${
                      u.is_active === 1
                        ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                        : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                    }`}
                  >
                    {u.is_active === 1 ? 'Khóa tài khoản' : 'Mở khóa'}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Desktop Table View */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950 text-slate-400 uppercase border-b border-slate-800">
              <tr>
                <th className="py-2.5 px-3">Họ và tên</th>
                <th className="py-2.5 px-3">Username</th>
                <th className="py-2.5 px-3">Mật khẩu cấp phát</th>
                <th className="py-2.5 px-3">UltraViewer ID & PIN</th>
                <th className="py-2.5 px-3">Vai trò</th>
                <th className="py-2.5 px-3">Phòng ban</th>
                <th className="py-2.5 px-3">Trạng thái thực tế</th>
                <th className="py-2.5 px-3">Tài khoản</th>
                <th className="py-2.5 px-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-800/40 transition">
                  <td className="py-2.5 px-3 font-medium text-slate-200">{u.full_name}</td>
                  <td className="py-2.5 px-3 font-mono text-purple-300 font-semibold">{u.username}</td>

                  {/* Password Column with Eye Toggle & Copy */}
                  <td className="py-2.5 px-3 font-mono">
                    <div className="inline-flex items-center space-x-1.5 bg-slate-950/80 px-2 py-1 rounded-lg border border-slate-800">
                      <span className="text-[11px] text-slate-200 tracking-wider">
                        {visiblePasswords[u.id]
                          ? (u.provisioned_password || '••••••••')
                          : '••••••••'}
                      </span>
                      {u.provisioned_password && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setVisiblePasswords((prev) => ({
                                ...prev,
                                [u.id]: !prev[u.id],
                              }))
                            }
                            className="text-slate-400 hover:text-purple-300 transition"
                            title={visiblePasswords[u.id] ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                          >
                            {visiblePasswords[u.id] ? (
                              <EyeOff className="w-3.5 h-3.5 text-purple-400" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(u.provisioned_password);
                              setCopiedUserId(u.id);
                              setTimeout(() => setCopiedUserId(null), 2000);
                            }}
                            className="text-slate-400 hover:text-emerald-300 transition"
                            title="Sao chép mật khẩu"
                          >
                            {copiedUserId === u.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </>
                      )}
                    </div>
                  </td>

                  {/* UltraViewer ID & PIN Column */}
                  <td className="py-2.5 px-3 font-mono">
                    {u.ultra_id ? (
                      <div className="flex flex-col space-y-1">
                        {/* Ultra ID */}
                        <div className="inline-flex items-center space-x-1.5 bg-slate-950/80 px-2 py-0.5 rounded border border-slate-800">
                          <span className="text-[10px] text-cyan-400 font-bold tracking-wider">ID:</span>
                          <span className="text-[11px] text-cyan-200 font-bold">{u.ultra_id}</span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(u.ultra_id);
                              setCopiedUltraKey(`id_${u.id}`);
                              setTimeout(() => setCopiedUltraKey(null), 2000);
                            }}
                            className="text-slate-400 hover:text-cyan-300 transition"
                            title="Sao chép ID UltraViewer"
                          >
                            {copiedUltraKey === `id_${u.id}` ? (
                              <Check className="w-3 h-3 text-cyan-400" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>

                        {/* Ultra Pass / PIN */}
                        <div className="inline-flex items-center space-x-1.5 bg-slate-950/80 px-2 py-0.5 rounded border border-slate-800">
                          <span className="text-[10px] text-amber-400 font-bold tracking-wider">PIN:</span>
                          <span className="text-[11px] text-amber-200">
                            {visibleUltraPass[u.id] ? (u.ultra_pass || '••••') : '••••'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setVisibleUltraPass((prev) => ({
                                ...prev,
                                [u.id]: !prev[u.id],
                              }))
                            }
                            className="text-slate-400 hover:text-amber-300 transition"
                            title={visibleUltraPass[u.id] ? 'Ẩn PIN' : 'Hiện PIN'}
                          >
                            {visibleUltraPass[u.id] ? (
                              <EyeOff className="w-3 h-3 text-amber-400" />
                            ) : (
                              <Eye className="w-3 h-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(u.ultra_pass || '');
                              setCopiedUltraKey(`pass_${u.id}`);
                              setTimeout(() => setCopiedUltraKey(null), 2000);
                            }}
                            className="text-slate-400 hover:text-amber-300 transition"
                            title="Sao chép PIN UltraViewer"
                          >
                            {copiedUltraKey === `pass_${u.id}` ? (
                              <Check className="w-3 h-3 text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-500 text-[11px]">—</span>
                    )}
                  </td>

                  <td className="py-2.5 px-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        u.role === 'SERVER_ADMIN'
                          ? 'bg-amber-950 text-amber-400 border border-amber-800'
                          : u.role === 'ROOM_OWNER'
                          ? 'bg-purple-950 text-purple-400 border border-purple-800'
                          : 'bg-blue-950 text-blue-400 border border-blue-800'
                      }`}
                    >
                      {u.role === 'SERVER_ADMIN' ? '🛡️ Quản trị viên' : u.role === 'ROOM_OWNER' ? '👑 Trưởng phòng' : '💻 Nhân viên'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-400">{u.department || '—'}</td>

                  {/* Real-time Presence Column */}
                  <td className="py-2.5 px-3">
                    {onlineUserIds.has(u.id) ? (
                      <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                        <span>🟢 Đang hoạt động</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center space-x-1.5 px-2 py-0.5 rounded-full bg-slate-800/60 text-slate-400 border border-slate-700/60 text-[10px]">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                        <span>⚪ Ngoại tuyến</span>
                      </span>
                    )}
                  </td>

                  {/* Account Status Column */}
                  <td className="py-2.5 px-3">
                    <span
                      className={`inline-flex items-center space-x-1 text-[11px] ${
                        u.is_active === 1 ? 'text-slate-300' : 'text-rose-400 font-semibold'
                      }`}
                    >
                      <span>{u.is_active === 1 ? 'Bình thường' : 'Đã khóa'}</span>
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right space-x-1.5 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleCopyAccountCredentials(u)}
                      title="Sao chép cả Tên đăng nhập và Mật khẩu"
                      className={`px-2 py-1 rounded text-[11px] font-medium border transition inline-flex items-center space-x-1 ${
                        copiedCredentialsId === u.id
                          ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                          : 'bg-sky-950/70 hover:bg-sky-900/70 text-sky-300 border-sky-800'
                      }`}
                    >
                      {copiedCredentialsId === u.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span>Đã copy</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 text-sky-400" />
                          <span>Copy TK & MK</span>
                        </>
                      )}
                    </button>
                    {enrolledFaceUserIds.has(u.id) && (
                      <button
                        type="button"
                        onClick={() => handleResetFaceId(u)}
                        title="Reset hồ sơ khuôn mặt Face ID để nhân viên đăng ký lại"
                        className="px-2 py-1 rounded text-[11px] font-medium bg-amber-950/70 hover:bg-amber-900/70 text-amber-300 border border-amber-800 transition inline-flex items-center space-x-1"
                      >
                        <span>Reset Face ID</span>
                      </button>
                    )}
                    {u.role !== 'SERVER_ADMIN' && (
                      <>
                        <button
                          onClick={() => {
                            setResettingUser(u);
                            setAdminNewPassword('');
                            setResetMsg(null);
                          }}
                          title="Đặt lại mật khẩu cho nhân viên"
                          className="px-2 py-1 rounded text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition inline-flex items-center space-x-1"
                        >
                          <KeyRound className="w-3 h-3 text-purple-400" />
                          <span>Đổi Pass</span>
                        </button>
                        <button
                          onClick={() => toggleUserStatus(u.id, u.is_active)}
                          className={`px-2.5 py-1 rounded text-[11px] font-medium transition ${
                            u.is_active === 1
                              ? 'bg-rose-950 text-rose-300 hover:bg-rose-900 border border-rose-800'
                              : 'bg-emerald-950 text-emerald-300 hover:bg-emerald-900 border border-emerald-800'
                          }`}
                        >
                          {u.is_active === 1 ? 'Khóa' : 'Kích hoạt'}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {/* Quản Lý Bài Viết Toàn Hệ Thống (Xóa bài đăng nhầm) */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100 flex items-center space-x-2">
                <span>Quản Lý Bài Viết (Bảng Tin & Phòng Ban)</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-slate-800 text-sky-400 border border-slate-700">
                  {adminPosts.length} bài
                </span>
              </h2>
              <p className="text-[11px] text-slate-400">
                Kiểm duyệt và xóa nhanh các bài đăng nhầm trên toàn hệ thống theo thời gian thực
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={postSearchQuery}
                onChange={(e) => setPostSearchQuery(e.target.value)}
                placeholder="Tìm tiêu đề, người đăng..."
                className="w-full pl-8 pr-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500"
              />
            </div>
            <button
              type="button"
              onClick={fetchAdminPosts}
              disabled={isLoadingPosts}
              className="p-2 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-xl text-slate-400 hover:text-white transition"
              title="Làm mới danh sách bài viết"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingPosts ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
          {(() => {
            const q = postSearchQuery.trim().toLowerCase();
            const filtered = q
              ? adminPosts.filter(
                  (p) =>
                    (p.title || '').toLowerCase().includes(q) ||
                    (p.content || '').toLowerCase().includes(q) ||
                    (p.author_name || '').toLowerCase().includes(q) ||
                    (p.room_name || 'kênh toàn công ty').toLowerCase().includes(q)
                )
              : adminPosts;

            if (filtered.length === 0) {
              return (
                <div className="py-8 text-center text-xs text-slate-500 italic">
                  {isLoadingPosts ? 'Đang tải danh sách bài viết...' : 'Không có bài viết nào phù hợp.'}
                </div>
              );
            }

            return filtered.map((post) => (
              <div
                key={post.id}
                className="p-3 bg-slate-950/70 hover:bg-slate-950 border border-slate-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="font-bold text-slate-100">{post.author_name || 'Ẩn danh'}</span>
                    <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 text-[10px] font-semibold">
                      {post.room_name || 'Kênh Toàn Công Ty'}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      • {new Date(post.created_at).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-200 truncate">{post.title}</div>
                  <div className="text-[11px] text-slate-400 line-clamp-2">{post.content}</div>
                </div>

                <button
                  type="button"
                  disabled={deletingPostId === post.id}
                  onClick={() => handleAdminDeletePost(post.id, post.title)}
                  className="shrink-0 px-3 py-2 bg-rose-500/15 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/40 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{deletingPostId === post.id ? 'Đang xóa...' : 'Xóa bài'}</span>
                </button>
              </div>
            ));
          })()}
        </div>
      </div>

      {/* Admin Reset Password Modal */}
      {resettingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h3 className="text-sm font-bold text-slate-100 flex items-center space-x-2">
                <KeyRound className="w-4 h-4 text-purple-400" />
                <span>Đặt Lại Mật Khẩu</span>
              </h3>
              <button
                onClick={() => setResettingUser(null)}
                className="text-slate-400 hover:text-slate-200"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-400">
              Đặt lại mật khẩu cho tài khoản: <span className="text-purple-400 font-semibold">{resettingUser.username}</span> ({resettingUser.full_name})
            </p>

            {resetMsg && (
              <div className="p-2.5 bg-slate-800 border border-slate-700 rounded-xl text-xs text-purple-300">
                {resetMsg}
              </div>
            )}

            <form onSubmit={handleAdminResetPassword} className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Mật khẩu mới</label>
                <input
                  type="password"
                  required
                  value={adminNewPassword}
                  onChange={(e) => setAdminNewPassword(e.target.value)}
                  placeholder="Nhập mật khẩu mới (>= 6 ký tự)..."
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-1">
                <button
                  type="button"
                  onClick={() => setResettingUser(null)}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded-lg text-xs font-semibold"
                >
                  Lưu mật khẩu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

