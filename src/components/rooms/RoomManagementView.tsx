import React, { useState, useEffect } from 'react';
import {
  Building2,
  Users,
  Shield,
  Key,
  Eye,
  EyeOff,
  Copy,
  Check,
  Plus,
  Search,
  Trash2,
  Edit,
  UserPlus,
  Terminal,
  Mic,
  MicOff,
  UserMinus,
  RefreshCw,
  ExternalLink,
  Crown,
  Activity,
  X,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';

interface MemberInfo {
  user_id: string;
  username: string;
  full_name: string;
  role: string;
  department: string;
  status: 'ALLOWED' | 'PENDING' | 'KICKED';
  is_muted: number;
  can_ssh: number;
  is_online: boolean;
  is_owner: boolean;
}

interface RoomManagementItem {
  id: string;
  room_code: string;
  room_name: string;
  owner_id: string;
  owner_name: string;
  owner_username: string;
  owner_role?: string;
  is_owner_online: boolean;
  is_global: number;
  provisioned_password?: string;
  created_at: string;
  member_count: number;
  members: MemberInfo[];
}

interface RoomManagementViewProps {
  onSelectRoom?: (room: any) => void;
}

export const RoomManagementView: React.FC<RoomManagementViewProps> = ({ onSelectRoom }) => {
  const { user, token, serverUrl } = useAuth();
  const { socket, onlineUserIds } = useSocket();

  const [rooms, setRooms] = useState<RoomManagementItem[]>([]);
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Expanded room IDs
  const [expandedRoomIds, setExpandedRoomIds] = useState<Record<string, boolean>>({});

  // Revealed passwords state { [roomId]: boolean }
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Modals State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomCode, setNewRoomCode] = useState('');
  const [newRoomPassword, setNewRoomPassword] = useState('');
  const [createLoading, setCreateLoading] = useState(false);

  // Edit Room Modal
  const [editingRoom, setEditingRoom] = useState<RoomManagementItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editLoading, setEditLoading] = useState(false);

  // Add Member Modal
  const [addMemberRoom, setAddMemberRoom] = useState<RoomManagementItem | null>(null);
  const [selectedUserIdToAdd, setSelectedUserIdToAdd] = useState('');
  const [addMemberLoading, setAddMemberLoading] = useState(false);

  // Fetch Rooms Management Data
  const fetchRoomsData = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${serverUrl}/api/rooms/management`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setRooms(data.rooms || []);
        // Auto expand all rooms by default if <= 5
        if ((data.rooms || []).length <= 5) {
          const map: Record<string, boolean> = {};
          (data.rooms || []).forEach((r: any) => { map[r.id] = true; });
          setExpandedRoomIds(map);
        }
      } else {
        const err = await res.json().catch(() => ({}));
        setErrorMsg(err.error || 'Lỗi tải danh sách quản lý phòng ban');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi kết nối máy chủ');
    } finally {
      setIsLoading(false);
    }
  };

  // Fetch all users for adding to rooms
  const fetchAllUsers = async () => {
    try {
      const res = await fetch(`${serverUrl}/api/admin/users`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setAllUsers(data.users || []);
      }
    } catch (err) {
      // Ignore if normal room owner doesn't have full admin endpoint
    }
  };

  useEffect(() => {
    fetchRoomsData();
    fetchAllUsers();
  }, [token, serverUrl]);

  // Real-time synchronization via Socket.IO
  useEffect(() => {
    if (!socket) return;

    const onRoomEvent = () => {
      fetchRoomsData();
    };

    socket.on('room:created', onRoomEvent);
    socket.on('room:updated', onRoomEvent);
    socket.on('room:deleted', onRoomEvent);
    socket.on('room:member_joined', onRoomEvent);
    socket.on('room:permission_updated', onRoomEvent);

    return () => {
      socket.off('room:created', onRoomEvent);
      socket.off('room:updated', onRoomEvent);
      socket.off('room:deleted', onRoomEvent);
      socket.off('room:member_joined', onRoomEvent);
      socket.off('room:permission_updated', onRoomEvent);
    };
  }, [socket]);

  const toggleExpand = (roomId: string) => {
    setExpandedRoomIds((prev) => ({ ...prev, [roomId]: !prev[roomId] }));
  };

  const toggleRevealPassword = (roomId: string) => {
    setRevealedPasswords((prev) => ({ ...prev, [roomId]: !prev[roomId] }));
  };

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const copyRoomCredentials = (room: RoomManagementItem) => {
    const text = `Phòng: ${room.room_name}\nMã phòng (Room Code): ${room.room_code}\nMật khẩu: ${room.provisioned_password || '********'}`;
    copyToClipboard(text, `room_cred_${room.id}`);
  };

  // Create Room
  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateLoading(true);
    try {
      const res = await fetch(`${serverUrl}/api/rooms`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          room_name: newRoomName.trim(),
          room_code: newRoomCode.trim().toUpperCase(),
          room_password: newRoomPassword,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setIsCreateOpen(false);
        setNewRoomName('');
        setNewRoomCode('');
        setNewRoomPassword('');
        fetchRoomsData();
      } else {
        alert(data.error || 'Lỗi tạo phòng ban');
      }
    } catch (err: any) {
      alert(err.message || 'Lỗi kết nối máy chủ');
    } finally {
      setCreateLoading(false);
    }
  };

  // Edit Room
  const handleUpdateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRoom) return;
    setEditLoading(true);
    try {
      const body: any = { room_name: editName.trim() };
      if (editPassword.trim()) {
        body.room_password = editPassword.trim();
      }
      const res = await fetch(`${serverUrl}/api/rooms/${editingRoom.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (res.ok) {
        setEditingRoom(null);
        fetchRoomsData();
      } else {
        alert(data.error || 'Lỗi cập nhật phòng');
      }
    } catch (err: any) {
      alert(err.message || 'Lỗi kết nối');
    } finally {
      setEditLoading(false);
    }
  };

  // Delete Room
  const handleDeleteRoom = async (room: RoomManagementItem) => {
    if (room.is_global === 1) {
      alert('Không thể xóa Kênh Truyền Chung Toàn Công Ty.');
      return;
    }
    if (!confirm(`Bạn có chắc chắn muốn xóa vĩnh viễn phòng ban '${room.room_name}' (${room.room_code})?\nTất cả tin nhắn, bài đăng và quyền thành viên trong phòng sẽ bị hủy.`)) {
      return;
    }
    try {
      const res = await fetch(`${serverUrl}/api/rooms/${room.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        fetchRoomsData();
      } else {
        alert(data.error || 'Lỗi xóa phòng ban');
      }
    } catch (err: any) {
      alert(err.message || 'Lỗi kết nối máy chủ');
    }
  };

  // Add Member
  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addMemberRoom || !selectedUserIdToAdd) return;
    setAddMemberLoading(true);
    try {
      const res = await fetch(`${serverUrl}/api/rooms/${addMemberRoom.id}/members`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ user_id: selectedUserIdToAdd }),
      });
      const data = await res.json();
      if (res.ok) {
        setAddMemberRoom(null);
        setSelectedUserIdToAdd('');
        fetchRoomsData();
      } else {
        alert(data.error || 'Lỗi thêm thành viên');
      }
    } catch (err: any) {
      alert(err.message || 'Lỗi kết nối máy chủ');
    } finally {
      setAddMemberLoading(false);
    }
  };

  // Moderate Member (SSH, Mute, Kick)
  const handleModerate = async (roomId: string, targetUserId: string, action: string) => {
    try {
      const res = await fetch(`${serverUrl}/api/rooms/${roomId}/moderate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ target_user_id: targetUserId, action }),
      });
      const data = await res.json();
      if (res.ok) {
        fetchRoomsData();
      } else {
        alert(data.error || 'Lỗi thực hiện thao tác');
      }
    } catch (err: any) {
      alert(err.message || 'Lỗi kết nối');
    }
  };

  // Filtered rooms
  const filteredRooms = rooms.filter(
    (r) =>
      r.room_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.room_code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.owner_name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Compute aggregate stats
  const totalRooms = rooms.length;
  const totalMembers = rooms.reduce((acc, r) => acc + (r.members?.length || 0), 0);
  const uniqueOnlineCount = new Set(
    rooms.flatMap((r) => r.members || []).filter((m) => onlineUserIds.includes(m.user_id) || m.is_online).map((m) => m.user_id)
  ).size;

  return (
    <div className="flex-1 flex flex-col h-full bg-gradient-to-b from-[#f0f9ff] via-[#e8f4fc] to-[#f4fbff] text-slate-800 overflow-hidden">
      {/* Top Header Bar */}
      <div className="p-5 border-b border-sky-200/80 bg-white/80 backdrop-blur-md flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-2xl bg-sky-100 border-2 border-sky-200 flex items-center justify-center text-xl shadow-sm">
            🏢
          </div>
          <div>
            <h1 className="text-lg font-black text-sky-950 flex items-center space-x-2">
              <span>Quản Lý Phòng Ban & Thành Viên 🫧</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 font-bold border border-sky-200">
                {totalRooms} Phòng
              </span>
            </h1>
            <p className="text-xs text-sky-700/80 font-medium">
              Kiểm soát danh sách phòng, mật khẩu, trưởng phòng & trạng thái trực tuyến của tất cả thành viên thời gian thực.
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2.5">
          <button
            onClick={() => fetchRoomsData()}
            disabled={isLoading}
            className="p-2 px-3 rounded-xl bg-white hover:bg-sky-50 text-sky-700 transition flex items-center space-x-1.5 text-xs font-bold border border-sky-200 shadow-sm"
            title="Làm mới danh sách"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-sky-500' : ''}`} />
            <span className="hidden sm:inline">Làm mới</span>
          </button>

          {(user?.role === 'SERVER_ADMIN' || user?.role === 'ROOM_OWNER') && (
            <button
              onClick={() => setIsCreateOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-sky-400 via-cyan-400 to-teal-300 hover:from-sky-500 hover:to-teal-400 text-white font-bold text-xs flex items-center space-x-1.5 shadow-md shadow-sky-200 transition hover:scale-[1.02] active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo Phòng Mới 🫧</span>
            </button>
          )}
        </div>
      </div>

      {/* Stats Summary Cards & Search Bar */}
      <div className="p-4 px-6 border-b border-sky-200/80 bg-sky-50/50 flex flex-col md:flex-row items-center justify-between gap-4 shrink-0">
        <div className="flex items-center space-x-4 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
          <div className="flex items-center space-x-2.5 px-3 py-1.5 rounded-xl bg-white border border-sky-200 text-xs shadow-sm">
            <span className="text-sky-700 font-medium">Tổng phòng:</span>
            <span className="font-bold text-sky-950 font-mono text-sm">{totalRooms}</span>
          </div>
          <div className="flex items-center space-x-2.5 px-3 py-1.5 rounded-xl bg-white border border-sky-200 text-xs shadow-sm">
            <span className="text-sky-700 font-medium">Lượt thành viên:</span>
            <span className="font-bold text-cyan-800 font-mono text-sm">{totalMembers}</span>
          </div>
          <div className="flex items-center space-x-2.5 px-3 py-1.5 rounded-xl bg-white border border-sky-200 text-xs shadow-sm">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span className="text-sky-700 font-medium">Đang trực tuyến:</span>
            <span className="font-bold text-emerald-600 font-mono text-sm">{uniqueOnlineCount} online</span>
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative w-full md:w-72">
          <Search className="w-3.5 h-3.5 text-sky-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo tên, mã phòng, trưởng phòng..."
            className="w-full pl-8 pr-3 py-1.5 bg-white border border-sky-200 rounded-xl text-xs text-slate-800 placeholder-sky-400 focus:outline-none focus:border-sky-400 transition shadow-inner"
          />
        </div>
      </div>

      {/* Main Content Area: Scrollable Rooms List */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4">
        {errorMsg && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 flex items-center justify-between">
            <span>{errorMsg}</span>
            <button onClick={() => setErrorMsg(null)} className="text-rose-500 hover:text-rose-700">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {filteredRooms.length === 0 && !isLoading && (
          <div className="py-16 text-center text-sky-600 text-sm space-y-2">
            <div className="text-3xl">🔍</div>
            <div>Không tìm thấy phòng ban nào phù hợp với từ khóa tìm kiếm. ☁️</div>
          </div>
        )}

        {filteredRooms.map((room) => {
          const isExpanded = !!expandedRoomIds[room.id];
          const isRevealed = !!revealedPasswords[room.id];
          const isOwnerOnline = onlineUserIds.includes(room.owner_id) || room.is_owner_online;
          const membersList = room.members || [];
          const onlineMembersInRoom = membersList.filter(
            (m) => onlineUserIds.includes(m.user_id) || m.is_online
          ).length;

          return (
            <div
              key={room.id}
              className={`rounded-3xl border-2 transition-all duration-150 ${
                isExpanded
                  ? 'bg-white/95 border-sky-300 shadow-md shadow-sky-100'
                  : 'bg-white/80 border-sky-200/80 hover:border-sky-300 shadow-sm'
              }`}
            >
              {/* Room Card Header */}
              <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                {/* Left: Room Icon, Name & Code */}
                <div
                  onClick={() => toggleExpand(room.id)}
                  className="flex items-center space-x-3 min-w-0 cursor-pointer select-none"
                >
                  <div className="w-10 h-10 rounded-2xl bg-sky-100 border border-sky-200 flex items-center justify-center text-xl shrink-0">
                    {room.is_global === 1 ? '📢' : '💻'}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center space-x-2">
                      <h3 className="text-sm font-black text-sky-950 truncate hover:text-sky-700 transition">
                        {room.room_name}
                      </h3>
                      {room.is_global === 1 ? (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 font-bold border border-sky-200">
                          Toàn Công Ty
                        </span>
                      ) : (
                        <span className="text-[10px] px-2 py-0.5 rounded-lg bg-sky-50 text-sky-800 font-mono font-bold border border-sky-200">
                          {room.room_code}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-sky-600/80 flex items-center space-x-2 mt-0.5 truncate font-medium">
                      <span>ID: <code className="text-sky-900 font-mono font-bold">{room.id}</code></span>
                      <span>•</span>
                      <span>{membersList.length} thành viên ({onlineMembersInRoom} online)</span>
                    </div>
                  </div>
                </div>

                {/* Center / Right: Password Box & Trưởng Phòng info */}
                <div className="flex flex-wrap items-center gap-3">
                  {/* Room Password Tag (Reveal & Copy) */}
                  <div className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-xs">
                    <Key className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span className="text-slate-600 font-medium">Mật khẩu:</span>
                    <span className="font-mono font-bold text-amber-700 tracking-wider">
                      {isRevealed ? room.provisioned_password : '••••••••'}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleRevealPassword(room.id)}
                      className="p-1 rounded text-slate-400 hover:text-slate-200 transition"
                      title={isRevealed ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    >
                      {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => copyRoomCredentials(room)}
                      className="p-1 rounded text-slate-400 hover:text-purple-300 transition"
                      title="Sao chép Mã phòng & Mật khẩu để gửi cho nhân viên"
                    >
                      {copiedKey === `room_cred_${room.id}` ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {/* Trưởng phòng Badge */}
                  <div className="flex items-center space-x-2 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                    <Crown className="w-3.5 h-3.5 text-yellow-400 shrink-0" />
                    <span className="text-slate-400">Trưởng phòng:</span>
                    <span className="font-semibold text-slate-200">{room.owner_name}</span>
                    <span
                      className={`inline-block w-2 h-2 rounded-full ${
                        isOwnerOnline ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'
                      }`}
                      title={isOwnerOnline ? 'Trưởng phòng đang Online' : 'Trưởng phòng đang Offline'}
                    />
                  </div>

                  {/* Action Buttons for this Room */}
                  <div className="flex items-center space-x-1.5">
                    {onSelectRoom && (
                      <button
                        onClick={() => onSelectRoom(room)}
                        className="px-2.5 py-1.5 rounded-xl bg-purple-600/30 hover:bg-purple-600/50 text-purple-200 text-xs font-semibold flex items-center space-x-1 border border-purple-500/40 transition"
                        title="Vào bảng tin phòng này"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Vào</span>
                      </button>
                    )}

                    {(user?.role === 'SERVER_ADMIN' || user?.id === room.owner_id) && (
                      <>
                        <button
                          onClick={() => {
                            setAddMemberRoom(room);
                            setSelectedUserIdToAdd('');
                          }}
                          className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-blue-300 border border-slate-700 transition"
                          title="Thêm thành viên vào phòng này"
                        >
                          <UserPlus className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => {
                            setEditingRoom(room);
                            setEditName(room.room_name);
                            setEditPassword(room.provisioned_password || '');
                          }}
                          className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
                          title="Chỉnh sửa tên / mật khẩu phòng"
                        >
                          <Edit className="w-4 h-4" />
                        </button>

                        {room.is_global !== 1 && (
                          <button
                            onClick={() => handleDeleteRoom(room)}
                            className="p-1.5 rounded-xl bg-slate-800 hover:bg-rose-900/40 text-rose-400 border border-slate-700 transition"
                            title="Xóa phòng ban này"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </>
                    )}

                    <button
                      onClick={() => toggleExpand(room.id)}
                      className="px-2 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 text-xs font-medium border border-slate-700 transition"
                    >
                      {isExpanded ? 'Ẩn DS' : 'Xem TV'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Collapsible Members Section */}
              {isExpanded && (
                <div className="p-4 pt-2 border-t border-slate-800/80 bg-slate-950/60 rounded-b-2xl animate-in fade-in duration-150">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800/60">
                    <div className="text-xs font-bold text-slate-300 flex items-center space-x-2">
                      <Users className="w-3.5 h-3.5 text-purple-400" />
                      <span>Danh Sách Thành Viên Phòng ({membersList.length})</span>
                      <span className="text-[11px] font-normal text-emerald-400">
                        • {onlineMembersInRoom} đang hoạt động
                      </span>
                    </div>

                    {(user?.role === 'SERVER_ADMIN' || user?.id === room.owner_id) && (
                      <button
                        onClick={() => {
                          setAddMemberRoom(room);
                          setSelectedUserIdToAdd('');
                        }}
                        className="text-xs text-purple-400 hover:text-purple-300 flex items-center space-x-1 font-semibold"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Thêm thành viên</span>
                      </button>
                    )}
                  </div>

                  {membersList.length === 0 ? (
                    <div className="py-4 text-center text-xs text-slate-500">
                      Chưa có thành viên nào trong phòng ban này.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {membersList.map((m) => {
                        const isOnline = onlineUserIds.includes(m.user_id) || m.is_online;
                        const isOwner = m.user_id === room.owner_id;

                        return (
                          <div
                            key={m.user_id}
                            className={`p-3 rounded-xl border flex items-center justify-between text-xs transition ${
                              isOwner
                                ? 'bg-purple-950/20 border-purple-800/40'
                                : 'bg-slate-900/80 border-slate-800 hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center space-x-2.5 min-w-0">
                              {/* Avatar & Online status indicator */}
                              <div className="relative shrink-0">
                                <div className="w-8 h-8 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-slate-200">
                                  {m.full_name?.charAt(0) || 'U'}
                                </div>
                                <span
                                  className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-slate-900 ${
                                    isOnline ? 'bg-emerald-400 ring-2 ring-emerald-950 animate-pulse' : 'bg-slate-600'
                                  }`}
                                  title={isOnline ? 'Trực tuyến (Online)' : 'Ngoại tuyến (Offline)'}
                                />
                              </div>

                              <div className="min-w-0">
                                <div className="font-semibold text-slate-200 truncate flex items-center space-x-1">
                                  <span>{m.full_name}</span>
                                  {isOwner && (
                                    <span title="Trưởng phòng">
                                      <Crown className="w-3 h-3 text-yellow-400 shrink-0" />
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-400 truncate flex items-center space-x-1">
                                  <span>@{m.username}</span>
                                  <span>•</span>
                                  <span
                                    className={
                                      isOnline ? 'text-emerald-400 font-semibold' : 'text-slate-500'
                                    }
                                  >
                                    {isOnline ? 'Trực tuyến' : 'Ngoại tuyến'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Member Rights & Action Controls */}
                            <div className="flex items-center space-x-1 shrink-0 ml-2">
                              {m.can_ssh === 1 && (
                                <span
                                  className="p-1 rounded bg-emerald-950/60 border border-emerald-800/60 text-emerald-400"
                                  title="Đã cấp quyền SSH Terminal"
                                >
                                  <Terminal className="w-3 h-3" />
                                </span>
                              )}

                              {m.is_muted === 1 && (
                                <span
                                  className="p-1 rounded bg-rose-950/60 border border-rose-800/60 text-rose-400"
                                  title="Đang bị Tắt mic (Muted)"
                                >
                                  <MicOff className="w-3 h-3" />
                                </span>
                              )}

                              {/* Moderation Dropdown / Buttons */}
                              {(user?.role === 'SERVER_ADMIN' || user?.id === room.owner_id) && !isOwner && (
                                <div className="flex items-center space-x-0.5">
                                  <button
                                    onClick={() =>
                                      handleModerate(
                                        room.id,
                                        m.user_id,
                                        m.can_ssh === 1 ? 'REVOKE_SSH' : 'GRANT_SSH'
                                      )
                                    }
                                    className={`p-1 rounded hover:bg-slate-800 transition ${
                                      m.can_ssh === 1 ? 'text-emerald-400' : 'text-slate-500 hover:text-slate-300'
                                    }`}
                                    title={m.can_ssh === 1 ? 'Thu hồi quyền SSH' : 'Cấp quyền SSH'}
                                  >
                                    <Terminal className="w-3.5 h-3.5" />
                                  </button>

                                  <button
                                    onClick={() =>
                                      handleModerate(
                                        room.id,
                                        m.user_id,
                                        m.is_muted === 1 ? 'UNMUTE' : 'MUTE'
                                      )
                                    }
                                    className={`p-1 rounded hover:bg-slate-800 transition ${
                                      m.is_muted === 1 ? 'text-rose-400' : 'text-slate-500 hover:text-slate-300'
                                    }`}
                                    title={m.is_muted === 1 ? 'Mở lại micro' : 'Tắt mic thành viên'}
                                  >
                                    {m.is_muted === 1 ? (
                                      <MicOff className="w-3.5 h-3.5" />
                                    ) : (
                                      <Mic className="w-3.5 h-3.5" />
                                    )}
                                  </button>

                                  <button
                                    onClick={() => {
                                      if (confirm(`Mời thành viên '${m.full_name}' ra khỏi phòng ban?`)) {
                                        handleModerate(room.id, m.user_id, 'KICK');
                                      }
                                    }}
                                    className="p-1 rounded hover:bg-rose-950/40 text-slate-500 hover:text-rose-400 transition"
                                    title="Mời ra khỏi phòng (Kick)"
                                  >
                                    <UserMinus className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Modal: Tạo phòng ban mới */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <span className="text-xl">✨</span>
                <h3 className="text-sm font-bold text-slate-100">Tạo Phòng Ban Doanh Nghiệp Mới</h3>
              </div>
              <button onClick={() => setIsCreateOpen(false)} className="text-slate-400 hover:text-slate-200">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateRoom} className="space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">Tên phòng ban:</label>
                <input
                  type="text"
                  required
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  placeholder="VD: Phòng Công Nghệ & Hạ Tầng IT"
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">Mã phòng (Room Code):</label>
                <input
                  type="text"
                  required
                  value={newRoomCode}
                  onChange={(e) => setNewRoomCode(e.target.value.toUpperCase())}
                  placeholder="VD: IT_INFRA"
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 uppercase font-mono focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">Mật khẩu phòng:</label>
                <input
                  type="password"
                  required
                  value={newRoomPassword}
                  onChange={(e) => setNewRoomPassword(e.target.value)}
                  placeholder="Nhập mật khẩu bí mật cho phòng..."
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={createLoading}
                  className="px-5 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-purple-900/30"
                >
                  {createLoading ? 'Đang tạo...' : 'Tạo Phòng Ngay'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Chỉnh sửa phòng ban */}
      {editingRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <Edit className="w-4 h-4 text-purple-400" />
                <h3 className="text-sm font-bold text-slate-100">
                  Chỉnh Sửa Phòng: {editingRoom.room_code}
                </h3>
              </div>
              <button onClick={() => setEditingRoom(null)} className="text-slate-400 hover:text-slate-200">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateRoom} className="space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">Tên phòng ban:</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Đổi mật khẩu mới (để trống nếu không đổi):
                </label>
                <input
                  type="password"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Nhập mật khẩu mới..."
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingRoom(null)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={editLoading}
                  className="px-5 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-purple-900/30"
                >
                  {editLoading ? 'Đang lưu...' : 'Lưu Thay Đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Thêm thành viên vào phòng ban */}
      {addMemberRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <UserPlus className="w-4 h-4 text-blue-400" />
                <h3 className="text-sm font-bold text-slate-100">
                  Thêm Thành Viên Vào '{addMemberRoom.room_name}'
                </h3>
              </div>
              <button onClick={() => setAddMemberRoom(null)} className="text-slate-400 hover:text-slate-200">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddMember} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Chọn nhân viên / tài khoản:
                </label>
                <select
                  required
                  value={selectedUserIdToAdd}
                  onChange={(e) => setSelectedUserIdToAdd(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-purple-500"
                >
                  <option value="">-- Chọn tài khoản --</option>
                  {allUsers
                    .filter((u) => !(addMemberRoom.members || []).some((m) => m.user_id === u.id))
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name} (@{u.username}) - {u.role}
                      </option>
                    ))}
                </select>
                <p className="text-[11px] text-slate-400 mt-1">
                  Nhân viên được thêm vào sẽ tự động có quyền vào phòng vĩnh viễn mà không cần nhập mật khẩu.
                </p>
              </div>

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddMemberRoom(null)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={addMemberLoading || !selectedUserIdToAdd}
                  className="px-5 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-blue-900/30"
                >
                  {addMemberLoading ? 'Đang thêm...' : 'Thêm Vào Phòng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
