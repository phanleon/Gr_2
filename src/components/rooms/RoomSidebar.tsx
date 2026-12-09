import React, { useState, useEffect } from 'react';
import {
  Globe,
  Plus,
  Search,
  Lock,
  Unlock,
  Users,
  Shield,
  Layers,
  Sparkles,
  Terminal,
  Monitor,
  Settings,
  Activity,
  Video,
  KeyRound,
  X,
  CheckCircle2,
  FolderPlus,
  ChevronDown,
  ChevronUp,
  GripHorizontal,
  Eye,
  EyeOff,
  Hash,
  LogIn,
  Building2,
  Check,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useTheme } from '../../context/ThemeContext';
import { useIsMobileLayout } from '../../utils/platform';
import { getThemedUtilityIcon } from '../theme/ThemeAmbientDecor';

interface RoomSidebarProps {
  currentRoom: any | null;
  onSelectRoom: (room: any, userState?: any) => void;
  currentView: 'feed' | 'ai_chat' | 'office' | 'colleagues' | 'themes' | 'buddha_meditation' | 'lunar_calendar' | 'calendar' | 'approvals' | 'tasks' | 'attendance' | 'vault' | 'analytics' | 'whiteboard' | 'assets' | 'wiki' | 'backup' | 'admin' | 'audit' | 'video' | 'room_management';
  onViewChange: (view: 'feed' | 'ai_chat' | 'office' | 'colleagues' | 'themes' | 'buddha_meditation' | 'lunar_calendar' | 'calendar' | 'approvals' | 'tasks' | 'attendance' | 'vault' | 'analytics' | 'whiteboard' | 'assets' | 'wiki' | 'backup' | 'admin' | 'audit' | 'video' | 'room_management') => void;
  onOpenSsh: () => void;
  onOpenUltraViewer: () => void;
  onOpenDrive: () => void;
  unreadDmCount?: number;
}

export const RoomSidebar: React.FC<RoomSidebarProps> = ({
  currentRoom,
  onSelectRoom,
  currentView,
  onViewChange,
  onOpenSsh,
  onOpenUltraViewer,
  onOpenDrive,
  unreadDmCount = 0,
}) => {
  const { user, token, serverUrl } = useAuth();
  const { socket } = useSocket();
  const { theme } = useTheme();
  const isMobile = useIsMobileLayout();
  const iconOf = (key: string, fallback: string) => getThemedUtilityIcon(theme.id, key, fallback);
  const [rooms, setRooms] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Room Unlock Password Modal State
  const [targetRoomToEnter, setTargetRoomToEnter] = useState<any | null>(null);
  const [roomPasswordInput, setRoomPasswordInput] = useState('');
  const [passError, setPassError] = useState<string | null>(null);
  const [isVerifyingPass, setIsVerifyingPass] = useState(false);
  const [showRoomPass, setShowRoomPass] = useState(false);

  // Join Room by Code Modal State
  const [isJoinByCodeOpen, setIsJoinByCodeOpen] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinPassInput, setJoinPassInput] = useState('');
  const [isJoiningByCode, setIsJoiningByCode] = useState(false);
  const [joinCodeError, setJoinCodeError] = useState<string | null>(null);
  const [showJoinPass, setShowJoinPass] = useState(false);

  // Create Room Modal State
  const [isCreateRoomOpen, setIsCreateRoomOpen] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomCode, setNewRoomCode] = useState('');
  const [newRoomPassword, setNewRoomPassword] = useState('');
  const [createRoomMsg, setCreateRoomMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);

  // Utilities Collapsible & Resizable Drag State ("Cục kéo lên kéo xuống")
  const [isUtilitiesCollapsed, setIsUtilitiesCollapsed] = useState<boolean>(() => {
    const saved = localStorage.getItem('sidebar_utilities_collapsed');
    if (saved !== null) return saved === 'true';
    return typeof window !== 'undefined' && window.innerHeight < 720;
  });

  const [utilitiesHeight, setUtilitiesHeight] = useState<number>(() => {
    const saved = localStorage.getItem('sidebar_utilities_height');
    if (saved) {
      const parsed = parseInt(saved, 10);
      if (!isNaN(parsed)) return Math.max(120, Math.min(600, parsed));
    }
    return 240;
  });

  const [isDragging, setIsDragging] = useState(false);
  const isDraggingRef = React.useRef(false);
  const startYRef = React.useRef(0);
  const startHeightRef = React.useRef(0);
  const utilitiesHeightRef = React.useRef(utilitiesHeight);

  useEffect(() => {
    utilitiesHeightRef.current = utilitiesHeight;
  }, [utilitiesHeight]);

  const toggleCollapse = () => {
    setIsUtilitiesCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('sidebar_utilities_collapsed', String(next));
      return next;
    });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    isDraggingRef.current = true;
    setIsDragging(true);
    startYRef.current = e.clientY;
    startHeightRef.current = isUtilitiesCollapsed ? 40 : utilitiesHeightRef.current;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!isDraggingRef.current) return;
      const delta = startYRef.current - moveEvent.clientY;
      const maxHeight = Math.max(200, window.innerHeight * 0.7);
      const newHeight = Math.round(Math.max(100, Math.min(maxHeight, startHeightRef.current + delta)));

      setUtilitiesHeight(newHeight);
      utilitiesHeightRef.current = newHeight;

      if (delta > 20) {
        setIsUtilitiesCollapsed(false);
        localStorage.setItem('sidebar_utilities_collapsed', 'false');
      }
    };

    const handleMouseUp = () => {
      isDraggingRef.current = false;
      setIsDragging(false);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      localStorage.setItem('sidebar_utilities_height', String(utilitiesHeightRef.current));
    };

    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  useEffect(() => {
    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, []);

  const fetchRooms = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${serverUrl}/api/rooms/lobby`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setRooms(data.rooms || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchRooms();
  }, [token, serverUrl]);

  // Real-time synchronization via Socket.IO
  // When server creates, updates, deletes or members join, update rooms immediately!
  useEffect(() => {
    if (!socket) return;

    const handleRoomChanged = () => {
      fetchRooms();
    };

    socket.on('room:created', handleRoomChanged);
    socket.on('room:updated', handleRoomChanged);
    socket.on('room:deleted', handleRoomChanged);
    socket.on('room:member_joined', handleRoomChanged);
    socket.on('room:permission_updated', handleRoomChanged);

    return () => {
      socket.off('room:created', handleRoomChanged);
      socket.off('room:updated', handleRoomChanged);
      socket.off('room:deleted', handleRoomChanged);
      socket.off('room:member_joined', handleRoomChanged);
      socket.off('room:permission_updated', handleRoomChanged);
    };
  }, [socket]);

  // Pick cute icon for room
  const getRoomIcon = (code: string, name: string) => {
    const text = (code + ' ' + name).toLowerCase();
    if (text.includes('it') || text.includes('tech') || text.includes('ha tang') || text.includes('infra')) return '💻';
    if (text.includes('bao mat') || text.includes('sec') || text.includes('an ninh')) return '🛡️';
    if (text.includes('mkt') || text.includes('marketing') || text.includes('truyen thong')) return '🎨';
    if (text.includes('hr') || text.includes('nhan su')) return '👥';
    if (text.includes('ke toan') || text.includes('tai chinh') || text.includes('finance')) return '📊';
    if (text.includes('kinh doanh') || text.includes('sales')) return '🚀';
    if (text.includes('cafe') || text.includes('relax') || text.includes('thu gian')) return '☕';
    return '💬';
  };

  const handleRoomClick = (room: any) => {
    // If Global channel, Server Admin, Room Owner, or User is already ALLOWED: Enter Directly!
    const isAllowed =
      room.is_global === 1 ||
      room.owner_id === user?.id ||
      user?.role === 'SERVER_ADMIN' ||
      room.user_access?.status === 'ALLOWED';

    if (isAllowed) {
      onSelectRoom(room, {
        is_allowed: true,
        is_moderator: room.owner_id === user?.id || user?.role === 'SERVER_ADMIN',
      });
      onViewChange('feed');
      return;
    }

    if (room.user_access?.status === 'KICKED') {
      alert(`Bạn đã bị cấm vào phòng ban '${room.room_name}'.`);
      return;
    }

    // Room is not yet unlocked for this user -> Open Password Unlock Modal!
    setTargetRoomToEnter(room);
    setRoomPasswordInput('');
    setPassError(null);
    setShowRoomPass(false);
  };

  const handleVerifyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetRoomToEnter) return;
    setIsVerifyingPass(true);
    setPassError(null);

    try {
      const res = await fetch(`${serverUrl}/api/rooms/${targetRoomToEnter.id}/enter`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ room_password: roomPasswordInput }),
      });
      const data = await res.json();
      if (res.ok) {
        onSelectRoom(targetRoomToEnter, data.user_state);
        onViewChange('feed');
        setTargetRoomToEnter(null);
        fetchRooms();
      } else {
        setPassError(data.error || 'Mật khẩu phòng không chính xác');
      }
    } catch (err: any) {
      setPassError(err.message || 'Lỗi kết nối máy chủ');
    } finally {
      setIsVerifyingPass(false);
    }
  };

  const handleJoinByCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCodeInput.trim() || !joinPassInput) return;
    setIsJoiningByCode(true);
    setJoinCodeError(null);

    try {
      const res = await fetch(`${serverUrl}/api/rooms/join-by-code`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          room_code: joinCodeInput.trim().toUpperCase(),
          room_password: joinPassInput,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        onSelectRoom(data.room, data.user_state);
        onViewChange('feed');
        setIsJoinByCodeOpen(false);
        setJoinCodeInput('');
        setJoinPassInput('');
        fetchRooms();
      } else {
        setJoinCodeError(data.error || 'Kết nối phòng thất bại');
      }
    } catch (err: any) {
      setJoinCodeError(err.message || 'Lỗi kết nối máy chủ');
    } finally {
      setIsJoiningByCode(false);
    }
  };

  const handleCreateRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreatingRoom(true);
    setCreateRoomMsg(null);
    try {
      const res = await fetch(`${serverUrl}/api/rooms`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          room_name: newRoomName,
          room_code: newRoomCode.toUpperCase(),
          room_password: newRoomPassword,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setCreateRoomMsg({ type: 'success', text: 'Tạo phòng thành công!' });
        setTimeout(() => {
          setIsCreateRoomOpen(false);
          setNewRoomName('');
          setNewRoomCode('');
          setNewRoomPassword('');
          setCreateRoomMsg(null);
          fetchRooms();
        }, 800);
      } else {
        setCreateRoomMsg({ type: 'error', text: data.error || 'Lỗi tạo phòng' });
      }
    } catch (err: any) {
      setCreateRoomMsg({ type: 'error', text: err.message });
    } finally {
      setIsCreatingRoom(false);
    }
  };

  const globalRoom = rooms.find((r) => r.is_global === 1);
  const departmentRooms = rooms.filter(
    (r) =>
      r.is_global !== 1 &&
      (r.room_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.room_code.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const isServerAdmin = user?.role === 'SERVER_ADMIN';
  const isRoomOwner = user?.role === 'ROOM_OWNER';
  const utilityCount = 11 + 2 + (isServerAdmin || isRoomOwner ? 2 : 0) + (isServerAdmin ? 3 : 0);

  const utilityNames: Record<string, string> = {
    ai_chat: 'Trợ Lý AI',
    colleagues: 'Đồng Nghiệp',
    themes: 'Giao Diện / Theme',
    buddha_meditation: 'Lạy Phật 3D',
    lunar_calendar: 'Lịch Âm Dương',
    room_management: 'QL Phòng',
    calendar: 'Lịch & Họp',
    approvals: 'Trình Ký',
    tasks: 'Kanban',
    attendance: 'Chấm Công',
    vault: 'Vault',
    analytics: 'Báo Cáo AI',
    whiteboard: 'Bảng Vẽ',
    assets: 'Tài Sản IT',
    wiki: 'Cẩm Nang',
    admin: 'Quản Trị',
    audit: 'Giám Sát AI',
    backup: 'Sao Lưu',
  };
  const activeUtilityName = currentView !== 'feed' ? utilityNames[currentView] : undefined;

  return (
    <div className="w-full md:w-72 h-full bg-white/80 backdrop-blur-xl border-r border-sky-200/80 flex flex-col shrink-0 select-none shadow-sm">
      {/* Top Header of Room List */}
      <div className="p-3.5 border-b border-sky-200/80 flex items-center justify-between bg-sky-50/60">
        <div className="flex items-center space-x-2">
          <span className="text-lg">🏢</span>
          <span className="text-xs font-black text-sky-950 tracking-wider uppercase">
            Phòng Ban & Kênh
          </span>
        </div>

        <div className="flex items-center space-x-1.5">
          {/* Button: Kết nối phòng bằng Mã & Mật khẩu */}
          <button
            onClick={() => {
              setIsJoinByCodeOpen(true);
              setJoinCodeInput('');
              setJoinPassInput('');
              setJoinCodeError(null);
              setShowJoinPass(false);
            }}
            className="p-1 px-2.5 bg-white hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-xl text-[11px] font-bold flex items-center space-x-1 shadow-sm transition"
            title="Kết nối vào phòng bằng Mã phòng & Mật khẩu"
          >
            <KeyRound className="w-3 h-3 text-sky-500" />
            <span>Kết Nối</span>
          </button>

          {(user?.role === 'SERVER_ADMIN' || user?.role === 'ROOM_OWNER') && (
            <button
              onClick={() => setIsCreateRoomOpen(true)}
              className="p-1 px-2.5 bg-gradient-to-r from-sky-400 via-cyan-400 to-teal-300 hover:from-sky-500 hover:to-teal-400 text-white rounded-xl text-[11px] font-bold flex items-center space-x-1 shadow-sm shadow-sky-200 transition"
              title="Tạo phòng ban mới"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tạo</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick Search Bar */}
      <div className="px-3 pt-3 pb-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-sky-400 absolute left-2.5 top-2.5" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm kiếm phòng..."
            className="w-full pl-8 pr-3 py-1.5 bg-sky-50/80 border border-sky-200 rounded-xl text-xs text-sky-950 placeholder-sky-400/70 focus:outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100 transition shadow-inner"
          />
        </div>
      </div>

      {/* Rooms Scrollable List */}
      <div className="flex-1 overflow-y-auto px-2 space-y-1 py-1">
        {/* GLOBAL COMPANY BROADCAST CHANNEL */}
        {globalRoom && (
          <button
            onClick={() => {
              onSelectRoom(globalRoom, { is_allowed: true });
              onViewChange('feed');
            }}
            className={`w-full p-2.5 rounded-2xl flex items-center justify-between text-left transition group ${
              currentRoom?.id === globalRoom.id && currentView === 'feed'
                ? 'bg-gradient-to-r from-sky-100 to-cyan-50 border border-sky-300 text-sky-950 font-bold shadow-sm shadow-sky-100'
                : 'hover:bg-sky-50 text-slate-700 hover:text-sky-950'
            }`}
          >
            <div className="flex items-center space-x-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-sky-100 border border-sky-200 flex items-center justify-center text-lg shrink-0 group-hover:scale-105 transition shadow-sm">
                📢
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-sky-950 truncate flex items-center space-x-1">
                  <span>Kênh Toàn Thể</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-sky-100 text-sky-700 border border-sky-200 font-bold">
                    Chung
                  </span>
                </div>
                <div className="text-[11px] text-sky-600/80 truncate">
                  Bảng tin & sự kiện công ty
                </div>
              </div>
            </div>
            <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_6px_rgb(16,185,129)] shrink-0"></span>
          </button>
        )}

        {/* Section Divider */}
        <div className="pt-3 pb-1 px-2 flex items-center justify-between text-[10px] font-bold text-sky-700/80 uppercase tracking-wider">
          <span>Phòng ban chuyên môn</span>
          <span className="text-sky-500 font-normal">({departmentRooms.length})</span>
        </div>

        {/* Department Room Items */}
        {departmentRooms.map((room) => {
          const isSelected = currentRoom?.id === room.id && currentView === 'feed';
          const icon = getRoomIcon(room.room_code, room.room_name);
          const isAllowed =
            room.is_global === 1 ||
            room.owner_id === user?.id ||
            user?.role === 'SERVER_ADMIN' ||
            room.user_access?.status === 'ALLOWED';

          return (
            <button
              key={room.id}
              onClick={() => handleRoomClick(room)}
              className={`w-full p-2.5 rounded-2xl flex items-center justify-between text-left transition group ${
                isSelected
                  ? 'bg-gradient-to-r from-sky-100 to-cyan-50 border border-sky-300 text-sky-950 font-bold shadow-sm shadow-sky-100'
                  : 'hover:bg-sky-50 text-slate-700 hover:text-sky-950'
              }`}
            >
              <div className="flex items-center space-x-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-white border border-sky-200/90 flex items-center justify-center text-base shrink-0 group-hover:scale-105 transition shadow-sm">
                  {icon}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-800 truncate group-hover:text-sky-950 transition">
                    {room.room_name}
                  </div>
                  <div className="text-[10px] text-sky-600/70 truncate flex items-center space-x-1">
                    <span className="font-mono text-sky-600 font-bold">{room.room_code}</span>
                    <span>•</span>
                    <span>{room.member_count || 1} tv</span>
                  </div>
                </div>
              </div>

              {/* Status Badge */}
              <div className="shrink-0 ml-1">
                {isAllowed ? (
                  <span className="text-[10px] text-emerald-700 font-bold px-1.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200">
                    Vào
                  </span>
                ) : (
                  <span
                    className="p-1 rounded-md bg-amber-50 border border-amber-200 text-amber-600 flex items-center space-x-1 group-hover:bg-amber-100 transition"
                    title="Phòng đang khóa - Nhấp để nhập mật khẩu mở khóa"
                  >
                    <Lock className="w-3 h-3" />
                  </span>
                )}
              </div>
            </button>
          );
        })}

        {departmentRooms.length === 0 && (
          <div className="py-6 text-center text-xs text-sky-400">
            Không tìm thấy phòng ban nào
          </div>
        )}
      </div>

      {/* Bottom Utilities Drawer: Desktop only (Mobile uses dedicated 3-column App Hub tab) */}
      {!isMobile && (
      <>
      {/* Draggable Divider ("Cục kéo lên kéo xuống") */}
      <div
        onMouseDown={handleMouseDown}
        onDoubleClick={toggleCollapse}
        className={`group relative h-2.5 w-full cursor-row-resize flex items-center justify-center transition-colors select-none shrink-0 ${
          isDragging
            ? 'bg-sky-200'
            : 'hover:bg-sky-100 bg-sky-50 border-t border-sky-200/80'
        }`}
        title="Kéo lên / xuống để chỉnh độ cao • Nhấp đúp để thu gọn / mở rộng"
      >
        <div
          className={`h-1 rounded-full transition-all flex items-center justify-center space-x-1 ${
            isDragging
              ? 'w-20 bg-sky-400 shadow-md shadow-sky-300'
              : 'w-12 bg-sky-300 group-hover:w-20 group-hover:bg-sky-400'
          }`}
        >
          <div className="w-1 h-1 rounded-full bg-white opacity-90" />
          <div className="w-1 h-1 rounded-full bg-white opacity-90" />
          <div className="w-1 h-1 rounded-full bg-white opacity-90" />
        </div>
      </div>

      {/* Bottom Utilities Container (Collapsible & Resizable) */}
      <div
        style={isUtilitiesCollapsed ? undefined : { height: `${utilitiesHeight}px` }}
        className={`border-t border-sky-200/80 bg-white/95 flex flex-col shrink-0 transition-[height] duration-75 overflow-hidden ${
          isUtilitiesCollapsed ? 'h-auto' : ''
        }`}
      >
        {/* Header with Title and Collapse/Expand Toggle */}
        <div
          onClick={toggleCollapse}
          className="p-2.5 px-3 flex items-center justify-between cursor-pointer hover:bg-sky-50 transition select-none shrink-0 group border-b border-sky-200/70 bg-sky-50/50"
          title={isUtilitiesCollapsed ? 'Nhấp để mở rộng tiện ích' : 'Nhấp để thu gọn tiện ích'}
        >
          <div className="flex items-center space-x-2 min-w-0">
            <span className="text-[10px] font-black text-sky-900 uppercase tracking-wider truncate">
              Tiện ích làm việc
            </span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-sky-100 text-sky-700 font-bold border border-sky-200 shrink-0">
              {utilityCount}
            </span>
            {isUtilitiesCollapsed && activeUtilityName && (
              <span className="text-[9px] px-1.5 py-0.2 rounded bg-sky-100 text-sky-800 font-bold truncate max-w-[90px] border border-sky-200">
                {activeUtilityName}
              </span>
            )}
          </div>

          <div className="flex items-center space-x-1.5 shrink-0">
            <span className="text-[10px] text-sky-600 group-hover:text-sky-900 transition font-bold">
              {isUtilitiesCollapsed ? 'Mở' : 'Thu gọn'}
            </span>
            <div className="p-0.5 rounded text-sky-600 group-hover:text-sky-900">
              {isUtilitiesCollapsed ? (
                <ChevronUp className="w-3.5 h-3.5 text-sky-500 animate-pulse" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-sky-400 group-hover:text-sky-600" />
              )}
            </div>
          </div>
        </div>

        {/* Scrollable list of utilities (grouped scientifically on Desktop) */}
        {!isUtilitiesCollapsed && (
          <div className="flex-1 overflow-y-auto p-2 space-y-1 overscroll-contain">
            <div className="px-2 pt-0.5 pb-1 text-[9px] font-black uppercase tracking-wider text-sky-500/90">
              💼 Công việc &amp; AI
            </div>
            {/* Mục ĐẶC QUYỀN chỉ xuất hiện khi đổi sang Theme Đạo Phật Thiền Tịnh */}
            {theme.id === 'dao_phat' && (
              <button
                onClick={() => onViewChange('buddha_meditation')}
                className={`w-full px-2.5 py-2 rounded-xl text-xs font-bold flex items-center justify-between transition border ${
                  currentView === 'buddha_meditation'
                    ? 'bg-amber-500/25 text-amber-200 border-amber-400 shadow-[0_0_14px_rgba(245,158,11,0.35)]'
                    : 'bg-amber-950/60 text-amber-200 border-amber-500/40 hover:border-amber-400'
                }`}
              >
                <span className="flex items-center space-x-2 min-w-0">
                  <span className="text-base">🪷</span>
                  <span className="truncate">Lạy Phật & Tọa Thiền 3D</span>
                </span>
                <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-amber-500 text-amber-950 font-black shrink-0">
                  3D
                </span>
              </button>
            )}

            {/* Mục Trợ Lý AI Chatbox: Nói chuyện & Hỗ trợ người dùng */}
            <button
              onClick={() => onViewChange('ai_chat')}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition ${
                currentView === 'ai_chat'
                  ? 'bg-indigo-100 text-indigo-950 font-bold border border-indigo-300 shadow-sm'
                  : 'text-slate-700 hover:text-indigo-950 hover:bg-indigo-50'
              }`}
            >
              <span className="flex items-center space-x-2.5 min-w-0">
                <span className="text-base">{iconOf('ai_chat', '🤖')}</span>
                <span className="font-bold text-indigo-900 truncate">Trợ Lý AI Chatbox</span>
              </span>
              <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-indigo-500 text-white font-black shrink-0">
                AI
              </span>
            </button>

            {/* Mục Bộ Văn Phòng Office AI (Word, Excel, PowerPoint) */}
            <button
              onClick={() => onViewChange('office')}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition ${
                currentView === 'office'
                  ? 'bg-blue-100 text-blue-950 font-bold border border-blue-300 shadow-sm'
                  : 'text-slate-700 hover:text-blue-950 hover:bg-blue-50'
              }`}
            >
              <span className="flex items-center space-x-2.5 min-w-0">
                <span className="text-base">{iconOf('office', '📑')}</span>
                <span className="font-bold text-blue-900 truncate">Office AI (Word • Excel • PPT)</span>
              </span>
              <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-blue-600 text-white font-black shrink-0">
                PRO
              </span>
            </button>

            {/* Mục Đồng Nghiệp: Danh bạ toàn hệ thống + Đàm thoại & Gọi thấy mặt */}
            <button
              onClick={() => onViewChange('colleagues')}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition ${
                currentView === 'colleagues'
                  ? 'bg-sky-100 text-sky-950 font-bold border border-sky-300 shadow-sm'
                  : 'text-slate-700 hover:text-sky-950 hover:bg-sky-50'
              }`}
            >
              <span className="flex items-center space-x-2.5 min-w-0">
                <span className="text-base">{iconOf('colleagues', '👥')}</span>
                <span className="font-bold text-sky-900 truncate">Đồng Nghiệp</span>
              </span>
              {unreadDmCount > 0 && (
                <span className="relative flex items-center space-x-1 shrink-0">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500" />
                  </span>
                </span>
              )}
            </button>

            {/* Mục Giao Diện & Phong Cách Theme (Tu Tiên, Gundam, Avengers, DC, Thơ Mộng, Đạo Phật, Noel...) */}
            <button
              onClick={() => onViewChange('themes')}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center space-x-2.5 transition ${
                currentView === 'themes'
                  ? 'bg-sky-100 text-sky-950 font-bold border border-sky-300 shadow-sm'
                  : 'text-slate-700 hover:text-sky-950 hover:bg-sky-50'
              }`}
            >
              <span className="text-base">{iconOf('themes', '🎨')}</span>
              <span className="font-bold text-sky-900">Giao Diện & Theme</span>
            </button>

            {/* Chức năng Quản Lý Các Phòng (Dành cho Server Admin & Room Owner) */}
            {(user?.role === 'SERVER_ADMIN' || user?.role === 'ROOM_OWNER') && (
              <button
                onClick={() => onViewChange('room_management')}
                className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center space-x-2.5 transition ${
                  currentView === 'room_management'
                    ? 'bg-sky-100 text-sky-950 font-bold border border-sky-300 shadow-sm'
                    : 'text-slate-700 hover:text-sky-950 hover:bg-sky-50'
                }`}
              >
                <span className="text-base">{iconOf('room_management', '🏢')}</span>
                <span className="font-bold text-sky-900">Quản Lý Các Phòng</span>
              </button>
            )}

            <div className="px-2 pt-2 pb-1 text-[9px] font-black uppercase tracking-wider text-sky-500/90 border-t border-sky-100 mt-1.5">
              🤝 Cộng tác &amp; Tiện ích
            </div>
            <button
              onClick={() => onViewChange('lunar_calendar')}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center space-x-2.5 transition ${
                currentView === 'lunar_calendar'
                  ? 'bg-sky-100 text-sky-950 font-bold border border-sky-300 shadow-sm'
                  : 'text-slate-700 hover:text-sky-950 hover:bg-sky-50'
              }`}
            >
              <span className="text-base">{iconOf('lunar_calendar', '🗓️')}</span>
              <span className="font-bold text-sky-900">Lịch Vạn Niên (Âm – Dương)</span>
            </button>

            <button
              onClick={() => onViewChange('calendar')}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center space-x-2.5 transition ${
                currentView === 'calendar'
                  ? 'bg-sky-100 text-sky-950 font-bold border border-sky-300 shadow-sm'
                  : 'text-slate-700 hover:text-sky-950 hover:bg-sky-50'
              }`}
            >
              <span className="text-base">{iconOf('calendar', '📅')}</span>
              <span>Lịch Sự Kiện & Họp</span>
            </button>

            <button
              onClick={() => onViewChange('approvals')}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center space-x-2.5 transition ${
                currentView === 'approvals'
                  ? 'bg-sky-100 text-sky-950 font-bold border border-sky-300 shadow-sm'
                  : 'text-slate-700 hover:text-sky-950 hover:bg-sky-50'
              }`}
            >
              <span className="text-base">{iconOf('approvals', '📋')}</span>
              <span>Trình Ký & Đề Xuất</span>
            </button>

            <button
              onClick={() => onViewChange('tasks')}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center space-x-2.5 transition ${
                currentView === 'tasks'
                  ? 'bg-sky-100 text-sky-950 font-bold border border-sky-300 shadow-sm'
                  : 'text-slate-700 hover:text-sky-950 hover:bg-sky-50'
              }`}
            >
              <span className="text-base">{iconOf('tasks', '🎯')}</span>
              <span>Bảng Kanban Dự Án</span>
            </button>

            <button
              onClick={() => onViewChange('attendance')}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center space-x-2.5 transition ${
                currentView === 'attendance'
                  ? 'bg-sky-100 text-sky-950 font-bold border border-sky-300 shadow-sm'
                  : 'text-slate-700 hover:text-sky-950 hover:bg-sky-50'
              }`}
            >
              <span className="text-base">{iconOf('attendance', '⏰')}</span>
              <span>Điểm Danh Chấm Công</span>
            </button>

            <button
              onClick={() => onViewChange('vault')}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center space-x-2.5 transition ${
                currentView === 'vault'
                  ? 'bg-sky-100 text-sky-950 font-bold border border-sky-300 shadow-sm'
                  : 'text-slate-700 hover:text-sky-950 hover:bg-sky-50'
              }`}
            >
              <span className="text-base">{iconOf('vault', '🔐')}</span>
              <span>Két Mật Khẩu (Vault)</span>
            </button>

            <button
              onClick={() => onViewChange('analytics')}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center space-x-2.5 transition ${
                currentView === 'analytics'
                  ? 'bg-sky-100 text-sky-950 font-bold border border-sky-300 shadow-sm'
                  : 'text-slate-700 hover:text-sky-950 hover:bg-sky-50'
              }`}
            >
              <span className="text-base">{iconOf('analytics', '📊')}</span>
              <span>Báo Cáo Điều Hành AI</span>
            </button>

            <button
              onClick={() => onViewChange('whiteboard')}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center space-x-2.5 transition ${
                currentView === 'whiteboard'
                  ? 'bg-sky-100 text-sky-950 font-bold border border-sky-300 shadow-sm'
                  : 'text-slate-700 hover:text-sky-950 hover:bg-sky-50'
              }`}
            >
              <span className="text-base">{iconOf('whiteboard', '🎨')}</span>
              <span>Bảng Vẽ Ý Tưởng Họp</span>
            </button>

            <button
              onClick={() => onViewChange('assets')}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center space-x-2.5 transition ${
                currentView === 'assets'
                  ? 'bg-sky-100 text-sky-950 font-bold border border-sky-300 shadow-sm'
                  : 'text-slate-700 hover:text-sky-950 hover:bg-sky-50'
              }`}
            >
              <span className="text-base">{iconOf('assets', '💻')}</span>
              <span>Tài Sản & License IT</span>
            </button>

            <button
              onClick={() => onViewChange('wiki')}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center space-x-2.5 transition ${
                currentView === 'wiki'
                  ? 'bg-sky-100 text-sky-950 font-bold border border-sky-300 shadow-sm'
                  : 'text-slate-700 hover:text-sky-950 hover:bg-sky-50'
              }`}
            >
              <span className="text-base">{iconOf('wiki', '📚')}</span>
              <span>Cẩm Nang Doanh Nghiệp</span>
            </button>

            <button
              onClick={onOpenDrive}
              className="w-full px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:text-sky-950 hover:bg-sky-50 flex items-center space-x-2.5 transition"
            >
              <span className="text-base">{iconOf('drive', '📁')}</span>
              <span>Kho Tệp Tin (Drive)</span>
            </button>

            <button
              onClick={onOpenUltraViewer}
              className="w-full px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:text-sky-950 hover:bg-sky-50 flex items-center space-x-2.5 transition"
            >
              <span className="text-base">🖥️</span>
              <span>UltraViewer Pro</span>
            </button>

            {(user?.role === 'SERVER_ADMIN' || user?.role === 'ROOM_OWNER') && (
              <div className="px-2 pt-2 pb-1 text-[9px] font-black uppercase tracking-wider text-amber-600/90 border-t border-sky-100 mt-1.5">
                🛡️ Quản trị &amp; Hệ thống
              </div>
            )}
            {(user?.role === 'SERVER_ADMIN' || user?.role === 'ROOM_OWNER') && (
              <button
                onClick={onOpenSsh}
                className="w-full px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:text-sky-950 hover:bg-sky-50 flex items-center space-x-2.5 transition"
              >
                <span className="text-base">💻</span>
                <span>SSH WebTerminal</span>
              </button>
            )}

            {user?.role === 'SERVER_ADMIN' && (
              <>
                <button
                  onClick={() => onViewChange('admin')}
                  className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center space-x-2.5 transition ${
                    currentView === 'admin'
                      ? 'bg-sky-100 text-sky-950 font-bold border border-sky-300 shadow-sm'
                      : 'text-slate-700 hover:text-sky-950 hover:bg-sky-50'
                  }`}
                >
                  <span className="text-base">⚙️</span>
                  <span>Quản Trị Server</span>
                </button>

                <button
                  onClick={() => onViewChange('audit')}
                  className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center space-x-2.5 transition ${
                    currentView === 'audit'
                      ? 'bg-sky-100 text-sky-950 font-bold border border-sky-300 shadow-sm'
                      : 'text-slate-700 hover:text-sky-950 hover:bg-sky-50'
                  }`}
                >
                  <span className="text-base">📊</span>
                  <span>Giám Sát An Ninh AI</span>
                </button>

                <button
                  onClick={() => onViewChange('backup')}
                  className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center space-x-2.5 transition ${
                    currentView === 'backup'
                      ? 'bg-sky-100 text-sky-950 font-bold border border-sky-300 shadow-sm'
                      : 'text-slate-700 hover:text-sky-950 hover:bg-sky-50'
                  }`}
                >
                  <span className="text-base">💾</span>
                  <span>Sao Lưu & Phục Hồi</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
      </>
      )}

      {/* Modal 1: Mở Khóa & Tham Gia Phòng Ban Khi Click Phòng Khóa */}
      {targetRoomToEnter && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm bg-white border-2 border-sky-200 rounded-[32px] p-6 shadow-2xl shadow-sky-200/50 space-y-4 animate-in fade-in zoom-in-95 chibi-card">
            <div className="flex items-center justify-between pb-2 border-b border-sky-200">
              <div className="flex items-center space-x-2">
                <span className="text-xl">🔐</span>
                <h3 className="text-sm font-black text-sky-950">Mở Khóa & Tham Gia Phòng</h3>
              </div>
              <button
                onClick={() => setTargetRoomToEnter(null)}
                className="text-sky-500 hover:text-sky-800 p-1 rounded-lg hover:bg-sky-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-sky-50 border border-sky-200 space-y-1">
              <div className="text-xs font-bold text-sky-950 flex items-center space-x-1.5">
                <span>{targetRoomToEnter.room_name}</span>
              </div>
              <div className="text-[11px] text-sky-700 flex items-center space-x-2">
                <span>Mã phòng: <strong className="text-sky-600 font-mono font-bold">{targetRoomToEnter.room_code}</strong></span>
                <span>•</span>
                <span>ID: <code className="text-sky-800 font-mono">{targetRoomToEnter.id}</code></span>
              </div>
            </div>

            <p className="text-xs text-sky-700 leading-relaxed">
              Nhập mật khẩu phòng để kết nối. Sau khi mở khóa thành công, quyền vào phòng sẽ được <strong>lưu vĩnh viễn</strong> cho tài khoản của bạn.
            </p>

            {passError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-600 font-medium">
                {passError}
              </div>
            )}

            <form onSubmit={handleVerifyPassword} className="space-y-4">
              <div className="relative">
                <input
                  type={showRoomPass ? 'text' : 'password'}
                  required
                  autoFocus
                  value={roomPasswordInput}
                  onChange={(e) => setRoomPasswordInput(e.target.value)}
                  placeholder="Nhập mật khẩu phòng..."
                  className="w-full pl-3.5 pr-10 py-2.5 bg-sky-50/50 border border-sky-200 rounded-2xl text-xs text-sky-950 focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100 placeholder-sky-400"
                />
                <button
                  type="button"
                  onClick={() => setShowRoomPass(!showRoomPass)}
                  className="absolute right-3 top-2.5 text-sky-400 hover:text-sky-600"
                >
                  {showRoomPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <div className="flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setTargetRoomToEnter(null)}
                  className="px-4 py-2 bg-sky-100 hover:bg-sky-200 text-sky-800 rounded-2xl text-xs font-bold transition"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isVerifyingPass}
                  className="px-4 py-2 bg-gradient-to-r from-sky-400 via-cyan-400 to-teal-300 hover:from-sky-500 hover:to-teal-400 text-white rounded-2xl text-xs font-bold transition shadow-md shadow-sky-200"
                >
                  {isVerifyingPass ? 'Đang mở...' : 'Mở Khóa & Vào Phòng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Kết Nối Phòng Ban Bằng Mã & Mật Khẩu */}
      {isJoinByCodeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm bg-white border-2 border-sky-200 rounded-[32px] p-6 shadow-2xl shadow-sky-200/50 space-y-4 animate-in fade-in zoom-in-95 chibi-card">
            <div className="flex items-center justify-between pb-2 border-b border-sky-200">
              <div className="flex items-center space-x-2">
                <KeyRound className="w-4 h-4 text-sky-500" />
                <h3 className="text-sm font-black text-sky-950">Kết Nối Phòng Bằng Mã & Pass</h3>
              </div>
              <button
                onClick={() => setIsJoinByCodeOpen(false)}
                className="text-sky-500 hover:text-sky-800 p-1 rounded-lg hover:bg-sky-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-sky-700 leading-relaxed">
              Nhập Mã phòng (hoặc ID phòng) do Trưởng phòng chia sẻ để tham gia và lưu quyền vĩnh viễn:
            </p>

            {joinCodeError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-600 font-medium">
                {joinCodeError}
              </div>
            )}

            <form onSubmit={handleJoinByCodeSubmit} className="space-y-3.5">
              <div>
                <label className="text-xs font-bold text-sky-900 block mb-1">Mã phòng / ID:</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  placeholder="VD: IT_95444 hoặc room_..."
                  className="w-full px-3.5 py-2.5 bg-sky-50/50 border border-sky-200 rounded-2xl text-xs text-sky-950 uppercase font-mono focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100 placeholder-sky-400"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-sky-900 block mb-1">Mật khẩu phòng:</label>
                <div className="relative">
                  <input
                    type={showJoinPass ? 'text' : 'password'}
                    required
                    value={joinPassInput}
                    onChange={(e) => setJoinPassInput(e.target.value)}
                    placeholder="Mật khẩu vào phòng..."
                    className="w-full pl-3.5 pr-10 py-2.5 bg-sky-50/50 border border-sky-200 rounded-2xl text-xs text-sky-950 focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100 placeholder-sky-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowJoinPass(!showJoinPass)}
                    className="absolute right-3 top-2.5 text-sky-400 hover:text-sky-600"
                  >
                    {showJoinPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsJoinByCodeOpen(false)}
                  className="px-4 py-2 bg-sky-100 hover:bg-sky-200 text-sky-800 rounded-2xl text-xs font-bold transition"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isJoiningByCode}
                  className="px-4 py-2 bg-gradient-to-r from-sky-400 via-cyan-400 to-teal-300 hover:from-sky-500 hover:to-teal-400 text-white rounded-2xl text-xs font-bold transition shadow-md shadow-sky-200"
                >
                  {isJoiningByCode ? 'Đang kết nối...' : 'Kết Nối & Vào Phòng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Tạo Phòng Ban Mới */}
      {isCreateRoomOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm bg-white border-2 border-sky-200 rounded-[32px] p-6 shadow-2xl shadow-sky-200/50 space-y-4 animate-in fade-in zoom-in-95 chibi-card">
            <div className="flex items-center justify-between pb-2 border-b border-sky-200">
              <div className="flex items-center space-x-2">
                <span className="text-xl">✨</span>
                <h3 className="text-sm font-black text-sky-950">Tạo Phòng Ban Mới</h3>
              </div>
              <button
                onClick={() => setIsCreateRoomOpen(false)}
                className="text-sky-500 hover:text-sky-800 p-1 rounded-lg hover:bg-sky-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createRoomMsg && (
              <div
                className={`p-3 rounded-2xl text-xs font-medium ${
                  createRoomMsg.type === 'success'
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                    : 'bg-rose-50 border border-rose-200 text-rose-600'
                }`}
              >
                {createRoomMsg.text}
              </div>
            )}

            <form onSubmit={handleCreateRoomSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-sky-900 mb-1">
                  Tên phòng ban
                </label>
                <input
                  type="text"
                  required
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  placeholder="e.g. Phòng Thiết Kế Sáng Tạo"
                  className="w-full px-3.5 py-2.5 bg-sky-50/50 border border-sky-200 rounded-2xl text-xs text-sky-950 focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100 placeholder-sky-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-sky-900 mb-1">
                  Mã phòng (Viết tắt)
                </label>
                <input
                  type="text"
                  required
                  value={newRoomCode}
                  onChange={(e) => setNewRoomCode(e.target.value.toUpperCase())}
                  placeholder="e.g. DESIGN_TEAM"
                  className="w-full px-3.5 py-2.5 bg-sky-50/50 border border-sky-200 rounded-2xl text-xs text-sky-950 uppercase font-mono focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100 placeholder-sky-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-sky-900 mb-1">
                  Mật khẩu phòng
                </label>
                <input
                  type="password"
                  required
                  value={newRoomPassword}
                  onChange={(e) => setNewRoomPassword(e.target.value)}
                  placeholder="Mật khẩu vào phòng..."
                  className="w-full px-3.5 py-2.5 bg-sky-50/50 border border-sky-200 rounded-2xl text-xs text-sky-950 focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100 placeholder-sky-400"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateRoomOpen(false)}
                  className="px-4 py-2 bg-sky-100 hover:bg-sky-200 text-sky-800 rounded-2xl text-xs font-bold transition"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isCreatingRoom}
                  className="px-4 py-2 bg-gradient-to-r from-sky-400 via-cyan-400 to-teal-300 hover:from-sky-500 hover:to-teal-400 text-white rounded-2xl text-xs font-bold transition shadow-md shadow-sky-200"
                >
                  {isCreatingRoom ? 'Đang tạo...' : 'Tạo phòng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
