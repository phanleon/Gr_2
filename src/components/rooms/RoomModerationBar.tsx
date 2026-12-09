import React, { useState, useEffect } from 'react';
import {
  Shield,
  UserCheck,
  UserX,
  Mic,
  MicOff,
  Terminal,
  RefreshCw,
  X,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface RoomModerationBarProps {
  roomId: string;
  roomName: string;
  isOpen: boolean;
  onClose: () => void;
}

export const RoomModerationBar: React.FC<RoomModerationBarProps> = ({
  roomId,
  roomName,
  isOpen,
  onClose,
}) => {
  const { token, serverUrl } = useAuth();
  const [members, setMembers] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const fetchMembers = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${serverUrl}/api/rooms/${roomId}/members`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setMembers(data.members || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchMembers();
    }
  }, [isOpen, roomId]);

  const handleAction = async (targetUserId: string, action: string) => {
    try {
      const res = await fetch(`${serverUrl}/api/rooms/${roomId}/moderate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ target_user_id: targetUserId, action }),
      });
      if (res.ok) {
        fetchMembers();
      }
    } catch (err) {
      console.error(err);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="flex flex-col w-full max-w-3xl max-h-[80vh] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-slate-950 border-b border-slate-800">
          <div className="flex items-center space-x-2.5">
            <Shield className="w-5 h-5 text-purple-400" />
            <div>
              <h2 className="text-sm font-bold text-slate-100">Bảng Điều Hành Phòng Ban: {roomName}</h2>
              <p className="text-[11px] text-slate-400">Kiểm soát Whitelist, Kick thành viên, Tắt Mic & Cấp quyền SSH</p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={fetchMembers}
              disabled={isLoading}
              className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Member List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {members.length === 0 ? (
            <div className="text-center py-8 text-slate-500 text-xs">
              Chưa có thành viên nào trong danh sách Whitelist
            </div>
          ) : (
            members.map((m) => (
              <div
                key={m.user_id}
                className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl flex items-center justify-between"
              >
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="font-semibold text-slate-200 text-xs">{m.full_name}</span>
                    <span className="text-[10px] text-slate-400 font-mono">@{m.username}</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        m.status === 'ALLOWED'
                          ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                          : m.status === 'PENDING'
                          ? 'bg-amber-950 text-amber-400 border border-amber-800'
                          : 'bg-rose-950 text-rose-400 border border-rose-800'
                      }`}
                    >
                      {m.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Phòng ban: {m.department} | Vai trò: {m.role}
                  </div>
                </div>

                {/* Moderation Controls */}
                <div className="flex items-center space-x-2">
                  {m.status === 'PENDING' && (
                    <button
                      onClick={() => handleAction(m.user_id, 'ALLOW')}
                      className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[11px] font-medium flex items-center space-x-1 transition"
                    >
                      <UserCheck className="w-3 h-3" />
                      <span>Duyệt vào</span>
                    </button>
                  )}

                  {m.status === 'ALLOWED' && (
                    <>
                      {/* Force Mute / Unmute */}
                      <button
                        onClick={() => handleAction(m.user_id, m.is_muted === 1 ? 'UNMUTE' : 'MUTE')}
                        title={m.is_muted === 1 ? 'Mở Mic' : 'Khóa Mic cưỡng chế'}
                        className={`p-1.5 rounded text-xs transition border ${
                          m.is_muted === 1
                            ? 'bg-rose-950 border-rose-800 text-rose-400'
                            : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                        }`}
                      >
                        {m.is_muted === 1 ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                      </button>

                      {/* Grant / Revoke SSH */}
                      <button
                        onClick={() => handleAction(m.user_id, m.can_ssh === 1 ? 'REVOKE_SSH' : 'GRANT_SSH')}
                        title={m.can_ssh === 1 ? 'Thu hồi quyền SSH' : 'Cấp quyền SSH'}
                        className={`p-1.5 rounded text-xs transition border ${
                          m.can_ssh === 1
                            ? 'bg-purple-950 border-purple-800 text-purple-300'
                            : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <Terminal className="w-3.5 h-3.5" />
                      </button>

                      {/* Kick */}
                      <button
                        onClick={() => handleAction(m.user_id, 'KICK')}
                        title="Đuổi khỏi phòng"
                        className="px-2.5 py-1 bg-rose-950 hover:bg-rose-900 border border-rose-800 text-rose-300 rounded text-[11px] font-medium flex items-center space-x-1 transition"
                      >
                        <UserX className="w-3 h-3" />
                        <span>Kick</span>
                      </button>
                    </>
                  )}

                  {m.status === 'KICKED' && (
                    <button
                      onClick={() => handleAction(m.user_id, 'ALLOW')}
                      className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[11px] font-medium transition"
                    >
                      Bỏ chặn
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

