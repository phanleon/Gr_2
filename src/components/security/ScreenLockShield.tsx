import React, { useState, useEffect, useRef } from 'react';
import { Lock, Unlock, Shield, AlertCircle, LogOut, Clock, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface ScreenLockShieldProps {
  isManuallyLocked: boolean;
  onManualLockChange: (locked: boolean) => void;
  inactivityTimeoutMinutes?: number; // 0 means disabled
}

export const ScreenLockShield: React.FC<ScreenLockShieldProps> = ({
  isManuallyLocked,
  onManualLockChange,
  inactivityTimeoutMinutes = 5,
}) => {
  const { user, serverUrl, logout } = useAuth();
  const [isLocked, setIsLocked] = useState<boolean>(isManuallyLocked);
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<string>('');

  const lastActivityRef = useRef<number>(Date.now());
  const timerRef = useRef<any>(null);

  // Sync prop changes
  useEffect(() => {
    if (isManuallyLocked !== isLocked) {
      setIsLocked(isManuallyLocked);
    }
  }, [isManuallyLocked]);

  // Clock ticker for lock screen
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Inactivity detection
  useEffect(() => {
    if (inactivityTimeoutMinutes <= 0) return;

    const resetTimer = () => {
      lastActivityRef.current = Date.now();
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }));

    const checkInterval = setInterval(() => {
      if (!isLocked) {
        const elapsedMinutes = (Date.now() - lastActivityRef.current) / (1000 * 60);
        if (elapsedMinutes >= inactivityTimeoutMinutes) {
          setIsLocked(true);
          onManualLockChange(true);
        }
      }
    }, 10000);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, resetTimer));
      clearInterval(checkInterval);
    };
  }, [inactivityTimeoutMinutes, isLocked, onManualLockChange]);

  // Keyboard shortcut Ctrl + L to lock immediately
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'l' || e.key === 'L')) {
        e.preventDefault();
        setIsLocked(true);
        onManualLockChange(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onManualLockChange]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) return;

    setIsVerifying(true);
    setError(null);

    try {
      // Re-verify user credentials with server
      const res = await fetch(`${serverUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: user?.username,
          password: password.trim(),
        }),
      });

      const data = await res.json();
      if (res.ok && (data.token || data.requires2Fa)) {
        // Successful password verification unlocks screen
        setIsLocked(false);
        onManualLockChange(false);
        setPassword('');
      } else {
        setError(data.error || 'Mật khẩu mở khóa không chính xác');
      }
    } catch (err: any) {
      setError(err.message || 'Lỗi kết nối khi xác thực mở khóa');
    } finally {
      setIsVerifying(false);
    }
  };

  if (!isLocked || !user) return null;

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center p-4 bg-slate-950/85 backdrop-blur-2xl animate-fade-in select-none">
      <div className="w-full max-w-sm bg-slate-900/90 border border-slate-800 rounded-3xl p-8 shadow-2xl flex flex-col items-center text-center space-y-6 relative overflow-hidden">
        {/* Subtle decorative glow */}
        <div className="absolute -top-16 -left-16 w-32 h-32 bg-purple-600/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -right-16 w-32 h-32 bg-indigo-600/20 rounded-full blur-3xl pointer-events-none" />

        {/* Lock Shield Icon */}
        <div className="p-3.5 bg-gradient-to-tr from-purple-600 to-indigo-600 text-white rounded-2xl shadow-xl shadow-purple-900/40 relative">
          <Lock className="w-7 h-7" />
        </div>

        {/* Real-time Clock & Shield Status */}
        <div className="space-y-1">
          <span className="font-mono text-3xl font-black text-slate-100 tracking-wider">
            {currentTime}
          </span>
          <p className="text-xs font-semibold text-purple-400 flex items-center justify-center space-x-1.5">
            <Shield className="w-3.5 h-3.5" />
            <span>Màn hình đang khóa chống nhìn trộm</span>
          </p>
        </div>

        {/* User Card */}
        <div className="w-full px-4 py-2.5 bg-slate-950/60 border border-slate-800 rounded-2xl flex items-center justify-center space-x-3">
          <div className="w-7 h-7 rounded-xl bg-purple-600/30 text-purple-300 font-bold text-xs flex items-center justify-center border border-purple-500/40 uppercase">
            {(user?.username || "?").slice(0, 2)}
          </div>
          <div className="text-left">
            <div className="text-xs font-bold text-slate-100 truncate max-w-[160px]">
              {user?.full_name}
            </div>
            <div className="text-[10px] text-slate-400 font-mono">
              @{user?.username} • {user?.role}
            </div>
          </div>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="w-full p-2.5 bg-rose-950/80 border border-rose-800 rounded-xl text-xs text-rose-300 flex items-center space-x-2 text-left">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span className="truncate">{error}</span>
          </div>
        )}

        {/* Unlock Form */}
        <form onSubmit={handleUnlock} className="w-full space-y-3">
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nhập mật khẩu để mở khóa..."
              className="w-full px-3.5 py-2.5 pr-10 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-purple-500 transition font-sans"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-200 transition"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <button
            type="submit"
            disabled={isVerifying || !password}
            className="w-full py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-purple-900/30 flex items-center justify-center space-x-2"
          >
            <Unlock className="w-4 h-4" />
            <span>{isVerifying ? 'Đang mở khóa...' : 'Mở khóa màn hình'}</span>
          </button>
        </form>

        {/* Logout Fallback */}
        <button
          onClick={logout}
          className="text-xs text-slate-500 hover:text-rose-400 flex items-center space-x-1.5 transition pt-2"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Đăng xuất khỏi tài khoản</span>
        </button>
      </div>
    </div>
  );
};

