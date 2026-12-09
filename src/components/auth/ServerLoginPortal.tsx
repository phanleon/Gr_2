import React, { useState } from 'react';
import { Server, Shield, Check, Copy, Eye, EyeOff, Smartphone, Sparkles } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { LanguageSwitcher } from '../i18n/LanguageSwitcher';
import {
  ThemeLoginBackdrop,
  ThemeLoginEmblem,
  ThemeLoginButton,
  LoginThemeSwitcher,
} from '../theme/ThemedLoginElements';

interface ServerLoginPortalProps {
  tunnelUrl: string | null;
  onLogin: (credentials: { username: string; password?: string }) => void;
  onVerify2Fa: (code: string) => void;
  isLoggingIn: boolean;
  loginError: string | null;
  is2FaChallenge: boolean;
  twoFaError: string | null;
  isVerifying2Fa: boolean;
  onCancel2Fa: () => void;
}

export const ServerLoginPortal: React.FC<ServerLoginPortalProps> = ({
  tunnelUrl,
  onLogin,
  onVerify2Fa,
  isLoggingIn,
  loginError,
  is2FaChallenge,
  twoFaError,
  isVerifying2Fa,
  onCancel2Fa,
}) => {
  const { theme } = useTheme();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [twoFaCode, setTwoFaCode] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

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

  const staffWebLink = tunnelUrl ? `${tunnelUrl}/client` : null;

  return (
    <div
      className="relative flex items-center justify-center min-h-screen p-4 font-sans select-none overflow-hidden"
      style={{ background: theme.colors.bgGradient, color: theme.colors.text }}
    >
      <ThemeLoginBackdrop theme={theme} />

      {/* Main Themed Server Login Card */}
      <div
        className="relative z-10 w-full max-w-md border-2 rounded-[32px] p-6 md:p-7 shadow-2xl space-y-5 animate-fade-in backdrop-blur-2xl"
        style={{
          background: theme.colors.surface,
          borderColor: theme.colors.border,
          boxShadow: `0 20px 50px -12px ${theme.colors.glow}`,
        }}
      >
        {/* Quick Theme & Language Switcher right on Server Login Screen */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex-1 min-w-0">
            <LoginThemeSwitcher />
          </div>
          <LanguageSwitcher variant="compact" />
        </div>

        {/* Server Header */}
        <div className="text-center space-y-2.5 relative z-10">
          <ThemeLoginEmblem
            theme={theme}
            fallbackIcon={
              <div className="inline-flex p-4 rounded-3xl border-2 border-sky-200 bg-gradient-to-br from-sky-400 via-cyan-400 to-teal-300 text-white shadow-lg shadow-sky-300/40 gentle-float">
                <Server className="w-8 h-8" />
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
                <Shield className="w-3.5 h-3.5" />
                <span>BẢN MÁY CHỦ • {theme.emoji} {theme.name}</span>
              </span>
            </div>
            <h1 className="text-2xl font-black tracking-tight" style={{ color: theme.colors.text }}>
              CỔNG QUẢN TRỊ MÁY CHỦ
            </h1>
            <p className="text-xs mt-1 font-medium" style={{ color: theme.colors.muted }}>
              {theme.loginTagline}
            </p>
          </div>

          {/* Clean link box to give to staff */}
          <div className="p-3.5 bg-sky-50/90 border border-sky-200/80 rounded-2xl space-y-2 text-left shadow-sm">
            <div className="flex items-center justify-between text-xs">
              <span className="text-sky-800 font-bold flex items-center space-x-1.5">
                <span className={`w-2.5 h-2.5 rounded-full ${tunnelUrl ? 'bg-emerald-500 shadow-[0_0_8px_rgb(16,185,129)] animate-pulse' : 'bg-amber-500 shadow-[0_0_8px_rgb(245,158,11)] animate-ping'}`} />
                <span>Link cấp cho Nhân Viên làm việc:</span>
              </span>
              {staffWebLink && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(staffWebLink);
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 2000);
                  }}
                  className="text-sky-600 hover:text-sky-800 font-bold transition flex items-center space-x-1 text-xs px-2.5 py-0.5 rounded-xl bg-sky-100 hover:bg-sky-200/70"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'Đã chép link!' : 'Chép link NV'}</span>
                </button>
              )}
            </div>
            <div className="text-xs font-mono text-sky-700 truncate font-bold select-all bg-white px-2.5 py-2 rounded-xl border border-sky-200/70 shadow-inner">
              {staffWebLink || 'Đang kết nối Cloudflare để tạo đường link công khai...'}
            </div>
          </div>
        </div>

        {/* 2FA Challenge Form */}
        {is2FaChallenge ? (
          <form onSubmit={handle2FaSubmit} className="space-y-4 animate-fade-in">
            <div className="p-3.5 bg-sky-50 border border-sky-200 rounded-2xl flex items-center space-x-3">
              <Smartphone className="w-5 h-5 text-sky-500 shrink-0" />
              <div className="text-xs text-sky-800">
                <span className="font-bold block text-sky-900">Xác thực 2FA Quản Trị Viên</span>
                <span className="text-[11px] text-sky-600">Nhập mã 6 số từ Google Authenticator hoặc ứng dụng 2FA</span>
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
              {isVerifying2Fa ? 'Đang xác thực...' : 'Xác thực & Vào Quản trị'}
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
          /* Server Login Form */
          <form onSubmit={handleSubmit} className="space-y-4">
            {loginError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 leading-relaxed shadow-sm">
                {loginError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-sky-800 mb-1.5">
                Tài khoản Server Admin
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                className="w-full px-4 py-2.5 bg-sky-50/50 border-2 border-sky-200/80 rounded-2xl text-xs text-sky-950 placeholder-sky-300 focus:outline-none focus:bg-white focus:border-sky-400 focus:ring-2 focus:ring-sky-200/60 transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-sky-800 mb-1.5">
                Mật khẩu Quản trị viên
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
              disabled={isLoggingIn}
              isLoading={isLoggingIn}
              label={theme.id === 'default' ? 'Đăng nhập Quản Trị Server 🛡️' : theme.loginButtonLabel}
            />
          </form>
        )}
      </div>
    </div>
  );
};
