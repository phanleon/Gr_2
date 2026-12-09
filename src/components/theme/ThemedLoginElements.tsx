import React from 'react';
import { Palette } from 'lucide-react';
import { AppTheme, useTheme } from '../../context/ThemeContext';

/**
 * Animated ambient backdrop per theme for Login screens (Client, Server & Mobile)
 */
export const ThemeLoginBackdrop: React.FC<{ theme: AppTheme }> = ({ theme }) => {
  const style = theme.buttonStyle;

  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
      {/* Primary soft aura */}
      <div
        className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] h-[520px] rounded-full blur-[120px] opacity-40 animate-pulse"
        style={{ background: `radial-gradient(circle, ${theme.colors.accent}, ${theme.colors.accent2}, transparent 70%)` }}
      />

      {/* Tu Tiên: Floating Giant Immortal Sword Silhouette & Jade Mist */}
      {style === 'sword' && (
        <>
          <svg
            viewBox="0 0 200 500"
            className="absolute right-6 md:right-16 top-1/2 -translate-y-1/2 h-[75vh] opacity-15 drop-shadow-[0_0_24px_rgba(234,179,8,0.5)]"
          >
            <path d="M100 10 L118 320 L100 350 L82 320 Z" fill="url(#swordGradBg)" />
            <rect x="52" y="340" width="96" height="16" rx="6" fill="#eab308" />
            <rect x="90" y="356" width="20" height="82" rx="6" fill="#92400e" />
            <circle cx="100" cy="450" r="16" fill="#eab308" />
            <defs>
              <linearGradient id="swordGradBg" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="60%" stopColor="#10b981" />
                <stop offset="100%" stopColor="#eab308" />
              </linearGradient>
            </defs>
          </svg>
        </>
      )}

      {/* Gundam / Avengers: Sci-Fi HUD Grid */}
      {(style === 'mecha' || style === 'reactor') && (
        <div
          className="absolute inset-0 opacity-15"
          style={{
            backgroundImage: `linear-gradient(${theme.colors.accent}33 1px, transparent 1px), linear-gradient(90deg, ${theme.colors.accent}33 1px, transparent 1px)`,
            backgroundSize: '36px 36px',
          }}
        />
      )}

      {/* Noel: Gentle Falling Snowflakes */}
      {style === 'noel' && (
        <div className="absolute inset-0 overflow-hidden">
          {[8, 18, 30, 44, 58, 72, 84, 93].map((left, idx) => (
            <span
              key={idx}
              className="theme-snowflake absolute -top-6 text-white/75 select-none"
              style={{
                left: `${left}%`,
                fontSize: `${12 + (idx % 3) * 5}px`,
                animationDuration: `${6 + (idx % 4) * 2.2}s`,
                animationDelay: `${idx * 0.7}s`,
              }}
            >
              ❄
            </span>
          ))}
        </div>
      )}

      {/* Thơ Mộng: Soft Floating Sakura Petals */}
      {style === 'dreamy' && (
        <div className="absolute inset-0 overflow-hidden">
          {[10, 26, 48, 68, 86].map((left, idx) => (
            <span
              key={idx}
              className="theme-snowflake absolute -top-6 opacity-60 select-none"
              style={{
                left: `${left}%`,
                fontSize: `${14 + (idx % 2) * 6}px`,
                animationDuration: `${8 + idx * 1.6}s`,
                animationDelay: `${idx * 0.9}s`,
              }}
            >
              🌸
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

/**
 * Custom SVG Emblem displayed at top of Login Box for each theme
 */
export const ThemeLoginEmblem: React.FC<{ theme: AppTheme; fallbackIcon?: React.ReactNode }> = ({
  theme,
  fallbackIcon,
}) => {
  const s = theme.buttonStyle;

  if (s === 'default' && fallbackIcon) {
    return <>{fallbackIcon}</>;
  }

  return (
    <div
      className="inline-flex items-center justify-center w-16 h-16 rounded-2xl border-2 shadow-xl gentle-float"
      style={{
        background: `linear-gradient(135deg, ${theme.colors.accent}30, ${theme.colors.accent2}30)`,
        borderColor: theme.colors.accent,
        boxShadow: `0 0 28px ${theme.colors.glow}`,
      }}
    >
      {s === 'sword' ? (
        /* Immortal Xianxia Sword SVG */
        <svg viewBox="0 0 64 64" className="w-10 h-10 drop-shadow-[0_0_10px_rgba(234,179,8,0.8)]">
          <path d="M52 8 L24 36 L28 40 L56 12 Z" fill="#fef08a" stroke="#eab308" strokeWidth="1.5" />
          <path d="M52 8 L46 14 L50 18 L56 12 Z" fill="#10b981" />
          <path d="M18 32 L32 46 L29 49 L15 35 Z" fill="#eab308" />
          <path d="M19 42 L10 51 L13 54 L22 45 Z" fill="#92400e" stroke="#f59e0b" strokeWidth="1.2" />
          <circle cx="10" cy="54" r="3.5" fill="#eab308" />
        </svg>
      ) : s === 'mecha' ? (
        /* Gundam V-Fin Crest SVG */
        <svg viewBox="0 0 64 64" className="w-10 h-10 drop-shadow-[0_0_10px_rgba(59,130,246,0.8)]">
          <path d="M32 34 L6 16 L10 25 L32 42 L54 25 L58 16 Z" fill="#facc15" stroke="#eab308" strokeWidth="1.5" />
          <polygon points="32,20 38,34 32,44 26,34" fill="#ef4444" />
          <path d="M20 44 L32 54 L44 44 L40 38 L24 38 Z" fill="#e2e8f0" stroke="#3b82f6" strokeWidth="1.5" />
        </svg>
      ) : s === 'reactor' ? (
        /* Stark Arc Reactor SVG */
        <svg viewBox="0 0 64 64" className="w-10 h-10 drop-shadow-[0_0_14px_rgba(34,211,238,0.9)]">
          <circle cx="32" cy="32" r="24" fill="none" stroke="#22d3ee" strokeWidth="3" strokeDasharray="8 4" />
          <circle cx="32" cy="32" r="15" fill="#083344" stroke="#67e8f9" strokeWidth="2.5" />
          <polygon points="32,21 42,39 22,39" fill="#22d3ee" opacity="0.9" />
          <circle cx="32" cy="33" r="4" fill="#ffffff" />
        </svg>
      ) : s === 'gotham' ? (
        /* DC Gotham Emblem SVG */
        <svg viewBox="0 0 64 64" className="w-10 h-10 drop-shadow-[0_0_10px_rgba(250,204,21,0.75)]">
          <ellipse cx="32" cy="32" rx="26" ry="16" fill="#facc15" />
          <path
            d="M12 31 C16 24 22 26 26 28 L29 21 L32 26 L35 21 L38 28 C42 26 48 24 52 31 C46 32 43 35 41 39 C38 35 35 36 32 42 C29 36 26 35 23 39 C21 35 18 32 12 31 Z"
            fill="#09090b"
          />
        </svg>
      ) : s === 'lotus' ? (
        /* Sacred Buddhist Lotus SVG */
        <svg viewBox="0 0 64 64" className="w-10 h-10 drop-shadow-[0_0_12px_rgba(245,158,11,0.8)]">
          <path d="M32 12 C38 24 40 34 32 44 C24 34 26 24 32 12 Z" fill="#fde047" />
          <path d="M32 44 C22 36 16 26 16 18 C24 22 28 32 32 44 Z" fill="#f59e0b" />
          <path d="M32 44 C42 36 48 26 48 18 C40 22 36 32 32 44 Z" fill="#f59e0b" />
          <path d="M32 46 C18 46 10 38 8 30 C18 32 24 38 32 46 Z" fill="#d97706" />
          <path d="M32 46 C46 46 54 38 56 30 C46 32 40 38 32 46 Z" fill="#d97706" />
          <ellipse cx="32" cy="49" rx="18" ry="3.5" fill="#fbbf24" opacity="0.6" />
        </svg>
      ) : s === 'noel' ? (
        /* Christmas Tree & Star SVG */
        <svg viewBox="0 0 64 64" className="w-10 h-10 drop-shadow-[0_0_12px_rgba(239,68,68,0.8)]">
          <polygon points="32,8 35,15 42,15 36,19 38,26 32,22 26,26 28,19 22,15 29,15" fill="#facc15" />
          <polygon points="32,18 48,38 16,38" fill="#16a34a" />
          <polygon points="32,28 52,50 12,50" fill="#15803d" />
          <rect x="28" y="50" width="8" height="8" rx="1.5" fill="#92400e" />
          <circle cx="27" cy="35" r="2.5" fill="#ef4444" />
          <circle cx="38" cy="43" r="2.5" fill="#facc15" />
          <circle cx="24" cy="46" r="2.5" fill="#ef4444" />
        </svg>
      ) : (
        <span className="text-3xl">{theme.emoji}</span>
      )}
    </div>
  );
};

/**
 * Custom-shaped Themed Login Button (Sword-shaped for Tu Tiên, Mecha HUD for Gundam, etc.)
 */
export const ThemeLoginButton: React.FC<{
  theme: AppTheme;
  disabled?: boolean;
  isLoading?: boolean;
  label?: string;
}> = ({ theme, disabled, isLoading, label }) => {
  const s = theme.buttonStyle;
  const displayText = isLoading ? 'Đang xác thực...' : label || theme.loginButtonLabel;

  // Tu Tiên: True Sword-Shaped Login Button (Ornate Hilt + Guard + Pointed Glowing Blade!)
  if (s === 'sword') {
    return (
      <button
        type="submit"
        disabled={disabled}
        className="group relative w-full min-h-[54px] flex items-center justify-center disabled:opacity-50 active:scale-[0.98] transition-transform focus:outline-none"
      >
        {/* Sword Pommel & Handle (Left) */}
        <div className="flex items-center shrink-0">
          <span className="w-3.5 h-3.5 rounded-full bg-amber-400 border border-amber-200 shadow-[0_0_10px_rgba(250,204,21,0.8)]" />
          <span className="w-6 h-3.5 bg-gradient-to-b from-amber-700 via-amber-900 to-amber-700 border-y border-amber-400/70 -ml-0.5" />
          {/* Ornate Crossguard */}
          <span className="w-3 h-11 rounded-md bg-gradient-to-b from-yellow-300 via-amber-500 to-yellow-300 border border-yellow-100 shadow-[0_0_14px_rgba(234,179,8,0.85)] -ml-0.5 z-10" />
        </div>

        {/* Glowing Pointed Sword Blade Body */}
        <div
          className="relative flex-1 h-11 -ml-1 flex items-center justify-center pr-6 pl-3 font-black text-xs sm:text-sm tracking-wide uppercase transition-all group-hover:brightness-110"
          style={{
            background: 'linear-gradient(90deg, #facc15 0%, #34d399 45%, #fef08a 100%)',
            color: '#052e16',
            clipPath: 'polygon(0% 8%, 88% 8%, 100% 50%, 88% 92%, 0% 92%)',
            boxShadow: '0 0 24px rgba(234, 179, 8, 0.5)',
          }}
        >
          {/* Center blade fuller line */}
          <span className="pointer-events-none absolute inset-x-4 top-1/2 h-[1.5px] -translate-y-1/2 bg-white/40" />
          <span className="relative z-10 flex items-center space-x-1.5 drop-shadow-sm">
            <span>⚔️</span>
            <span>{displayText}</span>
          </span>
        </div>
      </button>
    );
  }

  // Gundam Mecha: Beveled Cockpit HUD Button
  if (s === 'mecha') {
    return (
      <button
        type="submit"
        disabled={disabled}
        className="w-full min-h-[50px] py-3 px-5 font-black text-xs sm:text-sm tracking-widest uppercase text-white disabled:opacity-50 active:scale-[0.98] transition-all hover:brightness-110"
        style={{
          background: theme.colors.btnBg,
          clipPath: 'polygon(14px 0%, 100% 0%, calc(100% - 14px) 100%, 0% 100%)',
          boxShadow: `0 0 22px ${theme.colors.glow}`,
        }}
      >
        <span className="flex items-center justify-center space-x-2">
          <span>🤖</span>
          <span>{displayText}</span>
        </span>
      </button>
    );
  }

  // All other themes (Avengers, DC, Đạo Phật, Noel, Thơ Mộng, Default, Custom)
  return (
    <button
      type="submit"
      disabled={disabled}
      className="w-full min-h-[48px] py-3 px-5 rounded-2xl text-xs sm:text-sm font-black tracking-wide transition-all disabled:opacity-50 active:scale-[0.98] hover:brightness-110 flex items-center justify-center space-x-2"
      style={{
        background: theme.colors.btnBg,
        color: theme.colors.btnText,
        boxShadow: `0 8px 24px -4px ${theme.colors.glow}`,
      }}
    >
      <span>{theme.emoji}</span>
      <span>{displayText}</span>
    </button>
  );
};

/**
 * Compact Theme Switcher Strip right on the Login Screen
 * Supports `compact` mode: a tiny top-right pill button with a floating dropdown popover.
 */
export const LoginThemeSwitcher: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { theme, allThemes, setThemeById } = useTheme();
  const [open, setOpen] = React.useState(false);

  if (compact) {
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="h-8 px-2.5 rounded-full border backdrop-blur-md flex items-center space-x-1.5 shadow-md active:scale-95 transition"
          style={{
            background: theme.isDark ? 'rgba(15,23,42,0.78)' : 'rgba(255,255,255,0.88)',
            borderColor: theme.colors.border,
            color: theme.colors.text,
          }}
          title="Đổi giao diện Theme"
        >
          <span className="text-sm leading-none">{theme.emoji}</span>
          <Palette className="w-3.5 h-3.5" style={{ color: theme.colors.accent }} />
        </button>

        {open && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setOpen(false)}
            />
            <div
              className="absolute right-0 top-10 z-50 w-56 rounded-2xl border p-2 shadow-2xl backdrop-blur-xl animate-fade-in"
              style={{
                background: theme.isDark ? 'rgba(15,23,42,0.96)' : 'rgba(255,255,255,0.97)',
                borderColor: theme.colors.border,
              }}
            >
              <div
                className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider flex items-center justify-between border-b mb-1.5"
                style={{ color: theme.colors.muted, borderColor: theme.colors.border }}
              >
                <span className="flex items-center space-x-1">
                  <Palette className="w-3 h-3" />
                  <span>Chọn Theme</span>
                </span>
                <span style={{ color: theme.colors.accent }}>{theme.emoji}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 max-h-60 overflow-y-auto scroll-touch">
                {allThemes.map((t) => {
                  const active = t.id === theme.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setThemeById(t.id);
                        setOpen(false);
                      }}
                      className={`px-2 py-1.5 rounded-xl text-[11px] font-bold flex items-center space-x-1.5 transition border text-left truncate ${
                        active ? 'ring-2 ring-offset-1 shadow-sm' : 'opacity-85 hover:opacity-100'
                      }`}
                      style={{
                        background: active ? t.colors.btnBg : t.colors.surfaceAlt,
                        color: active ? t.colors.btnText : t.colors.text,
                        borderColor: active ? t.colors.accent : t.colors.border,
                      }}
                    >
                      <span className="shrink-0">{t.emoji}</span>
                      <span className="truncate">{t.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div
      className="w-full rounded-2xl p-2 border backdrop-blur-md space-y-1.5"
      style={{
        background: theme.isDark ? 'rgba(0,0,0,0.28)' : 'rgba(255,255,255,0.65)',
        borderColor: theme.colors.border,
      }}
    >
      <div className="flex items-center justify-between px-1">
        <span
          className="text-[10px] font-bold uppercase tracking-wider flex items-center space-x-1"
          style={{ color: theme.colors.muted }}
        >
          <Palette className="w-3 h-3" />
          <span>Chọn phong cách Theme</span>
        </span>
        <span className="text-[10px] font-bold truncate max-w-[140px]" style={{ color: theme.colors.accent }}>
          {theme.emoji} {theme.name}
        </span>
      </div>
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scroll-touch">
        {allThemes.map((t) => {
          const active = t.id === theme.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setThemeById(t.id)}
              title={t.name}
              className={`shrink-0 px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center space-x-1 border transition active:scale-95 ${
                active ? 'ring-2 ring-offset-1' : 'opacity-80 hover:opacity-100'
              }`}
              style={{
                background: active ? t.colors.btnBg : t.colors.surface,
                color: active ? t.colors.btnText : t.colors.text,
                borderColor: active ? t.colors.accent : t.colors.border,
              }}
            >
              <span>{t.emoji}</span>
              <span className="whitespace-nowrap">{t.name.split(' ')[0]} {t.name.split(' ')[1] || ''}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
