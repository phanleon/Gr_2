import React, { useState } from 'react';
import { Briefcase, Eye, EyeOff, Smartphone, Sparkles, Wifi } from 'lucide-react';
import { useIsMobileLayout } from '../../utils/platform';
import { useTheme } from '../../context/ThemeContext';
import { LanguageSwitcher } from '../i18n/LanguageSwitcher';
import {
  ThemeLoginBackdrop,
  ThemeLoginEmblem,
  ThemeLoginButton,
  LoginThemeSwitcher,
} from '../theme/ThemedLoginElements';

interface ClientLoginPortalProps {
  serverUrl: string;
  connectionStatus: 'connected' | 'checking' | 'disconnected';
  onSetCustomServerUrl: (url: string) => void;
  onLogin: (credentials: { username: string; password?: string }) => void;
  onVerify2Fa: (code: string) => void;
  isLoggingIn: boolean;
  loginError: string | null;
  is2FaChallenge: boolean;
  twoFaError: string | null;
  isVerifying2Fa: boolean;
  onCancel2Fa: () => void;
}

export const ClientLoginPortal: React.FC<ClientLoginPortalProps> = ({
  serverUrl,
  connectionStatus,
  onSetCustomServerUrl,
  onLogin,
  onVerify2Fa,
  isLoggingIn,
  loginError,
  is2FaChallenge,
  twoFaError,
  isVerifying2Fa,
  onCancel2Fa,
}) => {
  const isMobile = useIsMobileLayout();
  const { theme } = useTheme();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [twoFaCode, setTwoFaCode] = useState('');
  const [showAdvancedUrl, setShowAdvancedUrl] = useState(false);
  const [customInput, setCustomInput] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onLogin({ username, password });
  };

  const handle2FaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (twoFaCode.trim()) {
      onVerify2Fa(twoFaCode.trim());
    }
  };

  if (isMobile) {
    return (
      <div
        className="relative min-h-screen w-full flex flex-col justify-center p-4 pt-safe pb-safe overflow-y-auto scroll-touch"
        style={{ background: theme.colors.bgGradient, color: theme.colors.text }}
      >
        <ThemeLoginBackdrop theme={theme} />

        {/* Compact Top Bar: Pulsing Connection Dot (Left) + Compact Theme Button (Top-Right) */}
        <div className="fixed top-3 inset-x-3 pt-safe z-30 flex items-center justify-between pointer-events-none">
          <button
            type="button"
            onClick={() => setShowAdvancedUrl((v) => !v)}
            className="pointer-events-auto h-8 px-2.5 rounded-full border backdrop-blur-md flex items-center space-x-1.5 shadow-md active:scale-95 transition"
            style={{
              background: theme.isDark ? 'rgba(15,23,42,0.78)' : 'rgba(255,255,255,0.88)',
              borderColor: theme.colors.border,
            }}
            title={
              connectionStatus === 'connected'
                ? 'Đã kết nối máy chủ (chạm để đổi server)'
                : connectionStatus === 'checking'
                ? 'Đang kết nối...'
                : 'Chưa kết nối (chạm để nhập server)'
            }
          >
            <span className="relative flex h-2.5 w-2.5">
              <span
                className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  connectionStatus === 'connected'
                    ? 'bg-emerald-400'
                    : connectionStatus === 'checking'
                    ? 'bg-amber-400'
                    : 'bg-rose-400'
                }`}
              />
              <span
                className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                  connectionStatus === 'connected'
                    ? 'bg-emerald-500'
                    : connectionStatus === 'checking'
                    ? 'bg-amber-500'
                    : 'bg-rose-500'
                }`}
              />
            </span>
          </button>

          <div className="pointer-events-auto flex items-center gap-1.5">
            <LanguageSwitcher variant="compact" />
            <LoginThemeSwitcher compact />
          </div>
        </div>

        <div
          className="relative z-10 w-full max-w-md mx-auto border-2 rounded-3xl p-5 shadow-2xl space-y-4 backdrop-blur-xl mt-8"
          style={{
            background: theme.colors.surface,
            borderColor: theme.colors.border,
            boxShadow: `0 16px 40px -10px ${theme.colors.glow}`,
          }}
        >
          {/* Header */}
          <div className="text-center space-y-2">
            <ThemeLoginEmblem
              theme={theme}
              fallbackIcon={
                <div className="inline-flex p-3.5 rounded-2xl bg-sky-500/15 border border-sky-500/30 text-sky-400">
                  <Briefcase className="w-7 h-7" />
                </div>
              }
            />
            <div>
              <h1 className="text-xl font-black mt-1" style={{ color: theme.colors.text }}>
                Secure Workspace
              </h1>
              <p className="text-xs mt-0.5" style={{ color: theme.colors.muted }}>
                {theme.loginTagline}
              </p>
            </div>

            {/* Hidden Server Input — Only opens when tapping the pulsing dot or when disconnected */}
            {(showAdvancedUrl || connectionStatus === 'disconnected') && (
              <div className="p-3 bg-slate-900/90 border border-slate-700 rounded-2xl space-y-2 text-left">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Nhập địa chỉ Máy Chủ (nếu cần đổi):</span>
                  {connectionStatus === 'connected' && (
                    <button
                      type="button"
                      onClick={() => setShowAdvancedUrl(false)}
                      className="text-sky-400 font-bold"
                    >
                      Đóng
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 min-h-[42px] px-3 bg-slate-800 border border-slate-700 rounded-xl text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (customInput.trim()) {
                        onSetCustomServerUrl(customInput.trim());
                        setShowAdvancedUrl(false);
                      }
                    }}
                    className="min-h-[42px] px-3.5 bg-sky-500 hover:bg-sky-400 text-white rounded-xl text-xs font-bold shrink-0"
                  >
                    Kết nối
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 2FA or Login Form */}
          {is2FaChallenge ? (
            <form onSubmit={handle2FaSubmit} className="space-y-4">
              {twoFaError && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/40 rounded-xl text-xs text-rose-400">
                  {twoFaError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Mã xác thực 2FA (6 chữ số)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  autoFocus
                  value={twoFaCode}
                  onChange={(e) => setTwoFaCode(e.target.value)}
                  placeholder="123456"
                  className="w-full min-h-[48px] px-4 bg-slate-900 border border-slate-700 rounded-xl text-lg font-mono tracking-widest text-center text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </div>
              <button
                type="submit"
                disabled={isVerifying2Fa || !twoFaCode.trim()}
                className="w-full min-h-[48px] bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-white rounded-xl text-sm font-bold"
              >
                {isVerifying2Fa ? 'Đang xác thực...' : 'Xác thực 2FA'}
              </button>
              <button
                type="button"
                onClick={onCancel2Fa}
                className="w-full min-h-[44px] bg-slate-900 border border-slate-700 text-slate-300 rounded-xl text-xs font-semibold"
              >
                ← Quay lại đăng nhập
              </button>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {loginError && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/40 rounded-xl text-xs text-rose-400 leading-relaxed">
                  {loginError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Tên đăng nhập
                </label>
                <input
                  type="text"
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="VD: staff_bob, it_head"
                  className="w-full min-h-[48px] px-4 bg-slate-900 border border-slate-700 rounded-xl text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Mật khẩu
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu..."
                    className="w-full min-h-[48px] px-4 pr-12 bg-slate-900 border border-slate-700 rounded-xl text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-sky-400"
                    title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    {showPassword ? <EyeOff className="w-5 h-5 text-sky-400" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>
              <ThemeLoginButton
                theme={theme}
                disabled={isLoggingIn || connectionStatus === 'checking'}
                isLoading={isLoggingIn}
                label={connectionStatus === 'checking' ? 'Đang dò tìm Máy Chủ...' : theme.loginButtonLabel}
              />
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative flex items-center justify-center min-h-screen p-4 font-sans select-none overflow-hidden"
      style={{ background: theme.colors.bgGradient, color: theme.colors.text }}
    >
      <ThemeLoginBackdrop theme={theme} />

      {/* Main Themed Login Card */}
      <div
        className="relative z-10 w-full max-w-md border-2 rounded-[32px] p-6 md:p-7 shadow-2xl space-y-5 animate-fade-in backdrop-blur-2xl"
        style={{
          background: theme.colors.surface,
          borderColor: theme.colors.border,
          boxShadow: `0 20px 50px -12px ${theme.colors.glow}`,
        }}
      >
        {/* Quick Theme & Language Switcher right on Login Screen */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex-1 min-w-0">
            <LoginThemeSwitcher />
          </div>
          <LanguageSwitcher variant="compact" />
        </div>

        {/* Client Header */}
        <div className="text-center space-y-2.5 relative z-10">
          <ThemeLoginEmblem
            theme={theme}
            fallbackIcon={
              <div className="inline-flex p-4 rounded-3xl border-2 border-sky-200 bg-gradient-to-br from-sky-400 via-cyan-400 to-teal-300 text-white shadow-lg shadow-sky-300/40 gentle-float">
                <Briefcase className="w-8 h-8" />
              </div>
            }
          />

          <div>
            <div className="mb-1.5">
              <span
                className="inline-flex items-center space-x-1.5 px-3.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider border shadow-sm"
                style={{
                  background: theme.colors.surfaceAlt,
                  borderColor: theme.colors.border,
                  color: theme.colors.accent,
                }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{theme.emoji} {theme.name}</span>
              </span>
            </div>
            <h1 className="text-2xl font-black tracking-tight" style={{ color: theme.colors.text }}>
              CỔNG LÀM VIỆC DOANH NGHIỆP
            </h1>
            <p className="text-xs mt-1 font-medium" style={{ color: theme.colors.muted }}>
              {theme.loginTagline}
            </p>
          </div>

          {/* Connection Status Box */}
          <div className="p-3.5 bg-sky-50/90 border border-sky-200/80 rounded-2xl space-y-2 text-left shadow-sm">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center space-x-2 font-medium">
                <span
                  className={`w-2.5 h-2.5 rounded-full transition-all ${
                    connectionStatus === 'connected'
                      ? 'bg-emerald-500 shadow-[0_0_8px_rgb(16,185,129)] animate-pulse'
                      : connectionStatus === 'checking'
                      ? 'bg-amber-500 shadow-[0_0_8px_rgb(245,158,11)] animate-pulse'
                      : 'bg-rose-500 shadow-[0_0_8px_rgb(244,63,94)]'
                  }`}
                />
                <span
                  className={
                    connectionStatus === 'connected'
                      ? 'text-emerald-700 font-bold'
                      : connectionStatus === 'checking'
                      ? 'text-amber-700 font-medium'
                      : 'text-rose-600 font-bold'
                  }
                >
                  {connectionStatus === 'connected'
                    ? 'Đã kết nối Máy Chủ Doanh Nghiệp'
                    : connectionStatus === 'checking'
                    ? 'Đang dò tìm Máy Chủ...'
                    : 'Chưa kết nối được Máy Chủ'}
                </span>
              </span>

              <button
                type="button"
                onClick={() => setShowAdvancedUrl(!showAdvancedUrl)}
                className="text-sky-600 hover:text-sky-800 text-[11px] font-bold transition px-2.5 py-0.5 rounded-xl bg-sky-100 hover:bg-sky-200/70"
              >
                {showAdvancedUrl ? 'Ẩn' : 'Đổi Server'}
              </button>
            </div>

            {!showAdvancedUrl && (
              <div className="text-[11px] font-mono text-sky-700 truncate bg-white px-2.5 py-1.5 rounded-xl border border-sky-200/70 shadow-inner">
                {connectionStatus === 'connected'
                  ? serverUrl
                  : connectionStatus === 'checking'
                  ? '🔍 Đang tự động dò tìm Máy Chủ mới...'
                  : serverUrl || 'Chưa kết nối Máy Chủ'}
              </div>
            )}

            {(showAdvancedUrl || connectionStatus === 'disconnected') && (
              <div className="space-y-2 pt-2 border-t border-sky-200/60 animate-fade-in">
                {connectionStatus === 'disconnected' && (
                  <div className="p-2.5 rounded-xl bg-sky-100/90 border border-sky-200 text-[11px] text-sky-800 space-y-1">
                    <div className="font-bold text-sky-900 flex items-center space-x-1.5">
                      <span>💡 Hướng dẫn kết nối:</span>
                    </div>
                    <p className="text-[10px] text-sky-700 leading-relaxed">
                      1. Kiểm tra <strong>Bản Máy Chủ (Server Edition)</strong> đã mở chưa.<br />
                      2. Copy đường link Cloudflare trên màn hình Máy Chủ.<br />
                      3. Dán link vào ô bên dưới rồi nhấn <strong>"Kết nối"</strong>.
                    </p>
                  </div>
                )}
                <label className="text-[10px] text-sky-700 font-semibold block">
                  Dán link Máy Chủ mới (Cloudflare hoặc IP LAN):
                </label>
                <div className="flex items-center space-x-1.5">
                  <input
                    type="text"
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    placeholder={serverUrl || "VD: https://xxx.trycloudflare.com"}
                    className="flex-1 px-3 py-1.5 bg-white border-2 border-sky-200 rounded-xl text-xs font-mono text-sky-900 focus:outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200 placeholder:text-sky-300"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (customInput.trim()) {
                        onSetCustomServerUrl(customInput.trim());
                        setShowAdvancedUrl(false);
                      }
                    }}
                    className="px-3.5 py-1.5 bg-gradient-to-r from-sky-400 to-cyan-400 hover:from-sky-500 hover:to-cyan-500 text-white rounded-xl text-xs font-bold transition shrink-0 shadow-sm shadow-sky-300/40"
                  >
                    Kết nối
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 2FA Challenge Form */}
        {is2FaChallenge ? (
          <form onSubmit={handle2FaSubmit} className="space-y-4 animate-fade-in">
            <div className="p-3.5 bg-sky-50 border border-sky-200 rounded-2xl flex items-center space-x-3">
              <Smartphone className="w-5 h-5 text-sky-500 shrink-0" />
              <div className="text-xs text-sky-800">
                <span className="font-bold block text-sky-900">Xác thực 2FA Nhân Viên</span>
                <span className="text-[11px] text-sky-600">Nhập mã 6 số từ ứng dụng Authenticator</span>
              </div>
            </div>

            {twoFaError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 leading-relaxed shadow-sm">
                {twoFaError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-sky-800 mb-1.5">Mã xác thực 2FA</label>
              <input
                type="text"
                required
                autoFocus
                value={twoFaCode}
                onChange={(e) => setTwoFaCode(e.target.value)}
                placeholder="VD: 123456"
                className="w-full px-4 py-2.5 bg-white border-2 border-sky-200 rounded-2xl text-base font-mono tracking-widest text-center text-sky-900 focus:outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200"
              />
            </div>

            <button
              type="submit"
              disabled={isVerifying2Fa || !twoFaCode.trim()}
              className="w-full py-3 bg-gradient-to-r from-sky-400 via-cyan-400 to-teal-400 hover:from-sky-500 hover:via-cyan-500 hover:to-teal-400 disabled:opacity-50 text-white rounded-2xl text-xs font-bold transition shadow-lg shadow-sky-300/40 active:scale-[0.99]"
            >
              {isVerifying2Fa ? 'Đang xác thực...' : 'Xác thực & Vào làm việc'}
            </button>

            <button
              type="button"
              onClick={onCancel2Fa}
              className="w-full py-2 bg-sky-50 hover:bg-sky-100 text-sky-700 rounded-2xl text-xs font-semibold transition"
            >
              ← Quay lại đăng nhập
            </button>
          </form>
        ) : (
          /* Client Login Form */
          <form onSubmit={handleSubmit} className="space-y-4">
            {loginError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 leading-relaxed shadow-sm">
                {loginError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-sky-800 mb-1.5">
                Tên đăng nhập
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="VD: staff_bob, it_head"
                className="w-full px-4 py-2.5 bg-sky-50/50 border-2 border-sky-200/80 rounded-2xl text-xs text-sky-950 placeholder-sky-300 focus:outline-none focus:bg-white focus:border-sky-400 focus:ring-2 focus:ring-sky-200/60 transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-sky-800 mb-1.5">
                Mật khẩu
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mật khẩu của bạn..."
                  className="w-full px-4 py-2.5 pr-10 bg-sky-50/50 border-2 border-sky-200/80 rounded-2xl text-xs text-sky-950 placeholder-sky-300 focus:outline-none focus:bg-white focus:border-sky-400 focus:ring-2 focus:ring-sky-200/60 font-mono transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-sky-400 hover:text-sky-600 transition p-1"
                  title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4 text-sky-500" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <ThemeLoginButton
              theme={theme}
              disabled={isLoggingIn || connectionStatus === 'checking'}
              isLoading={isLoggingIn}
              label={
                connectionStatus === 'checking'
                  ? 'Đang dò tìm Máy Chủ...'
                  : theme.loginButtonLabel
              }
            />
          </form>
        )}
      </div>
    </div>
  );
};
