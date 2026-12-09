import React, { useState } from 'react';
import {
  Server,
  Monitor,
  Key,
  ShieldCheck,
  Lock,
  LogOut,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Shield,
  Video,
  ScanFace,
  Camera,
  Palette,
  Plus,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { ThemeStudioView } from '../theme/ThemeStudioView';
import { LanguageSwitcher } from '../i18n/LanguageSwitcher';

interface MobileProfileViewProps {
  user: any;
  serverUrl: string;
  connectionStatus: 'checking' | 'connected' | 'disconnected';
  latencyMs: number | null;
  onSetCustomServerUrl: (url: string) => void;
  onRecheckConnection: () => Promise<boolean>;
  onOpenUltraViewer: () => void;
  onOpenAttendance?: () => void;
  onOpenAiChat?: () => void;
  onOpenLunarCalendar?: () => void;
  onOpenBuddhaMeditation?: () => void;
  onOpenFaceEnroll?: () => void;
  faceEnrolled?: boolean;
  onOpenChangePassword: () => void;
  onOpen2Fa: () => void;
  onOpenModeration?: () => void;
  onOpenVideoCall?: () => void;
  onLogout: () => void;
}

export const MobileProfileView: React.FC<MobileProfileViewProps> = ({
  user,
  serverUrl,
  connectionStatus,
  latencyMs,
  onSetCustomServerUrl,
  onRecheckConnection,
  onOpenUltraViewer,
  onOpenAttendance,
  onOpenAiChat,
  onOpenLunarCalendar,
  onOpenBuddhaMeditation,
  onOpenFaceEnroll,
  faceEnrolled = false,
  onOpenChangePassword,
  onOpen2Fa,
  onOpenModeration,
  onOpenVideoCall,
  onLogout,
}) => {
  const { theme } = useTheme();
  const [customUrl, setCustomUrl] = useState(serverUrl || '');
  const [isEditingServer, setIsEditingServer] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [themePanelMode, setThemePanelMode] = useState<'closed' | 'picker' | 'creator'>('closed');

  const handleSaveServer = () => {
    if (!customUrl.trim()) return;
    onSetCustomServerUrl(customUrl.trim());
    setIsEditingServer(false);
  };

  const handleRecheck = async () => {
    setIsChecking(true);
    try {
      await onRecheckConnection();
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 pb-24 space-y-4 bg-slate-900 text-slate-100 scroll-touch">
      {/* User Identity Card */}
      <div className="p-4 bg-slate-800 border border-slate-700 rounded-2xl flex items-center space-x-3.5">
        <div className="w-12 h-12 rounded-2xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-lg font-black text-sky-400 shrink-0">
          {user?.full_name?.charAt(0) || 'U'}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-base font-bold text-slate-100 truncate">{user?.full_name}</div>
          <div className="mt-1 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
            {user?.role}
          </div>
        </div>
      </div>

      {/* Server Connection Card (No raw URL shown — pulsing dot indicator only) */}
      <div className="p-3.5 bg-slate-800 border border-slate-700 rounded-2xl space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span
                className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  connectionStatus === 'connected' ? 'bg-emerald-400' : 'bg-rose-400'
                }`}
              />
              <span
                className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                  connectionStatus === 'connected' ? 'bg-emerald-500' : 'bg-rose-500'
                }`}
              />
            </span>
            <span className="text-xs font-bold text-slate-200">
              {connectionStatus === 'connected'
                ? `Đã kết nối${latencyMs ? ` • ${latencyMs}ms` : ''}`
                : 'Chưa kết nối máy chủ'}
            </span>
          </div>
          {!isEditingServer && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleRecheck}
                disabled={isChecking}
                className="h-8 w-8 bg-slate-900 border border-slate-700 text-slate-200 rounded-xl flex items-center justify-center"
                title="Kiểm tra kết nối"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setCustomUrl('');
                  setIsEditingServer(true);
                }}
                className="h-8 px-2.5 bg-slate-900 border border-slate-700 text-sky-400 rounded-xl text-[11px] font-bold"
              >
                Đổi Server
              </button>
            </div>
          )}
        </div>

        {isEditingServer && (
          <div className="space-y-2 pt-1 border-t border-slate-700/70">
            <input
              type="url"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder="Nhập địa chỉ máy chủ mới..."
              className="w-full min-h-[42px] px-3 bg-slate-900 border border-slate-700 rounded-xl font-mono text-xs text-slate-100 focus:outline-none focus:border-sky-500"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveServer}
                className="flex-1 min-h-[40px] bg-sky-500 hover:bg-sky-400 text-white rounded-xl text-xs font-bold"
              >
                Lưu &amp; Kết nối
              </button>
              <button
                type="button"
                onClick={() => setIsEditingServer(false)}
                className="min-h-[40px] px-4 bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold"
              >
                Hủy
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Display Language Card (6 Languages: VI, EN, DE, ZH, JA, KO) */}
      <div className="p-3.5 bg-slate-800 border border-slate-700 rounded-2xl">
        <LanguageSwitcher variant="grid" />
      </div>

      {/* Account & Security Actions (Clean & Focused — Tools now live in App Hub) */}
      <div className="p-2 bg-slate-800 border border-slate-700 rounded-2xl divide-y divide-slate-700/70">
        {onOpenFaceEnroll && (
          <button
            type="button"
            onClick={onOpenFaceEnroll}
            className="w-full min-h-[54px] px-3 py-2.5 flex items-center justify-between text-left active:bg-slate-700/60 rounded-xl"
          >
            <div className="flex items-center space-x-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center shrink-0">
                <Camera className="w-5 h-5 text-sky-400" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-sky-300 truncate">Đăng ký khuôn mặt (Face ID)</div>
                <div className="text-[11px] text-slate-400 truncate">
                  {faceEnrolled ? 'Cập nhật lại 3 góc chuẩn AI 68 điểm' : 'Thiết lập mẫu khuôn mặt để quét vào ca'}
                </div>
              </div>
            </div>
            <span
              className={`shrink-0 ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                faceEnrolled
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
              }`}
            >
              {faceEnrolled ? 'Đã đăng ký' : 'Chưa đăng ký'}
            </span>
          </button>
        )}

        {/* Mục Chọn Giao diện (Theme) trên Điện thoại */}
        <button
          type="button"
          onClick={() => setThemePanelMode((m) => (m === 'picker' ? 'closed' : 'picker'))}
          className="w-full min-h-[52px] px-3 py-2.5 flex items-center justify-between text-left active:bg-slate-700/60 rounded-xl"
        >
          <div className="flex items-center space-x-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-purple-500/20 border border-purple-400/40 flex items-center justify-center shrink-0">
              <Palette className="w-5 h-5 text-purple-300" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-purple-200 truncate">Giao diện &amp; Theme</div>
              <div className="text-[11px] text-slate-400 truncate">
                Đang dùng: {theme.emoji} {theme.name}
              </div>
            </div>
          </div>
          <span className="shrink-0 ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/15 text-purple-300 border border-purple-400/40">
            {themePanelMode === 'picker' ? 'Thu gọn' : 'Đổi'}
          </span>
        </button>

        {/* Mục Thêm Theme Mới ngay trong Cá nhân */}
        <button
          type="button"
          onClick={() => setThemePanelMode((m) => (m === 'creator' ? 'closed' : 'creator'))}
          className="w-full min-h-[50px] px-3 py-2.5 flex items-center justify-between text-left active:bg-slate-700/60 rounded-xl"
        >
          <div className="flex items-center space-x-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
              <Plus className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-amber-200 truncate">Tạo Theme riêng</div>
              <div className="text-[11px] text-slate-400 truncate">
                Tự phối màu sắc &amp; nút đăng nhập
              </div>
            </div>
          </div>
        </button>

        {themePanelMode !== 'closed' && (
          <div className="p-3 bg-slate-900/80 rounded-2xl border border-slate-700/80 my-2">
            <ThemeStudioView
              key={themePanelMode}
              compact
              defaultOpenCreator={themePanelMode === 'creator'}
            />
          </div>
        )}

        {onOpenModeration && (
          <button
            type="button"
            onClick={onOpenModeration}
            className="w-full min-h-[48px] px-3 py-2.5 flex items-center justify-between text-left active:bg-slate-700/60 rounded-xl"
          >
            <div className="flex items-center space-x-3">
              <Shield className="w-5 h-5 text-amber-400" />
              <div>
                <div className="text-sm font-semibold text-slate-100">Điều hành phòng ban</div>
                <div className="text-[11px] text-slate-400">Duyệt Whitelist, Kick &amp; Force Mute</div>
              </div>
            </div>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenChangePassword}
          className="w-full min-h-[48px] px-3 py-2.5 flex items-center space-x-3 text-left active:bg-slate-700/60 rounded-xl"
        >
          <Key className="w-5 h-5 text-slate-300" />
          <span className="text-sm font-semibold text-slate-100">Đổi mật khẩu cá nhân</span>
        </button>

        <button
          type="button"
          onClick={onOpen2Fa}
          className="w-full min-h-[48px] px-3 py-2.5 flex items-center space-x-3 text-left active:bg-slate-700/60 rounded-xl"
        >
          <ShieldCheck className="w-5 h-5 text-emerald-400" />
          <span className="text-sm font-semibold text-slate-100">Bảo mật 2 bước (2FA)</span>
        </button>
      </div>

      {/* Logout Button */}
      <button
        type="button"
        onClick={onLogout}
        className="w-full min-h-[48px] bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/40 text-rose-400 rounded-2xl text-sm font-bold flex items-center justify-center space-x-2"
      >
        <LogOut className="w-4 h-4" />
        <span>Đăng xuất tài khoản</span>
      </button>
    </div>
  );
};
