import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type ThemeButtonStyle =
  | 'default'
  | 'sword'
  | 'mecha'
  | 'reactor'
  | 'gotham'
  | 'dreamy'
  | 'lotus'
  | 'noel';

export interface AppThemeColors {
  bg: string;
  bgGradient: string;
  surface: string;
  surfaceAlt: string;
  sidebar: string;
  header: string;
  border: string;
  accent: string;
  accent2: string;
  text: string;
  muted: string;
  btnBg: string;
  btnText: string;
  glow: string;
}

export interface AppTheme {
  id: string;
  name: string;
  subtitle: string;
  emoji: string;
  isDark: boolean;
  isCustom?: boolean;
  buttonStyle: ThemeButtonStyle;
  loginTagline: string;
  loginButtonLabel: string;
  colors: AppThemeColors;
}

export const BUILTIN_THEMES: AppTheme[] = [
  {
    id: 'default',
    name: 'Mặc định (Sky Enterprise)',
    subtitle: 'Xanh bầu trời thanh lịch, hiện đại',
    emoji: '☁️',
    isDark: false,
    buttonStyle: 'default',
    loginTagline: 'Kết nối không gian làm việc Zero-Trust bảo mật',
    loginButtonLabel: 'Đăng nhập vào không gian làm việc',
    colors: {
      bg: '#f0f9ff',
      bgGradient: 'radial-gradient(circle at 20% 15%, #e0f2fe 0%, #f0f9ff 45%, #e8f5fd 75%, #f4fbff 100%)',
      surface: 'rgba(255, 255, 255, 0.92)',
      surfaceAlt: '#f0f9ff',
      sidebar: 'rgba(255, 255, 255, 0.88)',
      header: 'rgba(255, 255, 255, 0.9)',
      border: 'rgba(186, 230, 253, 0.85)',
      accent: '#0ea5e9',
      accent2: '#06b6d4',
      text: '#0c4a6e',
      muted: '#0369a1',
      btnBg: 'linear-gradient(90deg, #38bdf8 0%, #06b6d4 55%, #14b8a6 100%)',
      btnText: '#ffffff',
      glow: 'rgba(56, 189, 248, 0.35)',
    },
  },
  {
    id: 'tu_tien',
    name: 'Tu Tiên Kiếm Đạo',
    subtitle: 'Ngọc bích linh khí, vàng kim cổ phong & kiếm tiên',
    emoji: '⚔️',
    isDark: true,
    buttonStyle: 'sword',
    loginTagline: 'Ngự Kiếm Phi Thăng • Linh Khí Hội Tụ',
    loginButtonLabel: 'Xuất Kiếm Nhập Môn',
    colors: {
      bg: '#071a17',
      bgGradient: 'radial-gradient(circle at 50% 10%, #11423a 0%, #092420 45%, #051311 100%)',
      surface: 'rgba(10, 36, 31, 0.92)',
      surfaceAlt: 'rgba(16, 54, 46, 0.85)',
      sidebar: 'rgba(7, 26, 23, 0.96)',
      header: 'rgba(8, 31, 27, 0.95)',
      border: 'rgba(212, 175, 55, 0.45)',
      accent: '#eab308',
      accent2: '#10b981',
      text: '#fef3c7',
      muted: '#6ee7b7',
      btnBg: 'linear-gradient(90deg, #b45309 0%, #eab308 45%, #10b981 100%)',
      btnText: '#051311',
      glow: 'rgba(234, 179, 8, 0.4)',
    },
  },
  {
    id: 'gundam',
    name: 'Gundam RX-78 HUD',
    subtitle: 'Buồng lái Mobile Suit, xanh Cobalt & đỏ Mecha',
    emoji: '🤖',
    isDark: true,
    buttonStyle: 'mecha',
    loginTagline: 'MOBILE SUIT OS v78.2 • NEWTYPE SYSTEM ONLINE',
    loginButtonLabel: 'KHỞI ĐỘNG BUỒNG LÁI',
    colors: {
      bg: '#0a1226',
      bgGradient: 'radial-gradient(circle at 20% 15%, #172a54 0%, #0c1730 50%, #070d1c 100%)',
      surface: 'rgba(15, 28, 56, 0.92)',
      surfaceAlt: 'rgba(23, 42, 84, 0.85)',
      sidebar: 'rgba(10, 19, 40, 0.97)',
      header: 'rgba(12, 24, 52, 0.96)',
      border: 'rgba(59, 130, 246, 0.5)',
      accent: '#ef4444',
      accent2: '#facc15',
      text: '#f8fafc',
      muted: '#93c5fd',
      btnBg: 'linear-gradient(90deg, #1d4ed8 0%, #2563eb 50%, #dc2626 100%)',
      btnText: '#ffffff',
      glow: 'rgba(59, 130, 246, 0.45)',
    },
  },
  {
    id: 'avengers',
    name: 'Avengers Stark Tech',
    subtitle: 'Lò phản ứng Arc Reactor & giáp Iron Man',
    emoji: '🛡️',
    isDark: true,
    buttonStyle: 'reactor',
    loginTagline: 'STARK INDUSTRIES • J.A.R.V.I.S SECURE ACCESS',
    loginButtonLabel: 'KÍCH HOẠT ARC REACTOR',
    colors: {
      bg: '#0b0e1a',
      bgGradient: 'radial-gradient(circle at 50% 0%, #2a1220 0%, #10172c 48%, #070a14 100%)',
      surface: 'rgba(17, 24, 46, 0.92)',
      surfaceAlt: 'rgba(30, 25, 48, 0.85)',
      sidebar: 'rgba(11, 15, 30, 0.97)',
      header: 'rgba(15, 20, 40, 0.96)',
      border: 'rgba(34, 211, 238, 0.45)',
      accent: '#22d3ee',
      accent2: '#e11d48',
      text: '#f1f5f9',
      muted: '#67e8f9',
      btnBg: 'linear-gradient(90deg, #be123c 0%, #e11d48 45%, #06b6d4 100%)',
      btnText: '#ffffff',
      glow: 'rgba(34, 211, 238, 0.45)',
    },
  },
  {
    id: 'dc',
    name: 'DC Gotham Justice',
    subtitle: 'Bóng đêm Gotham huyền bí & ánh kim công lý',
    emoji: '🦇',
    isDark: true,
    buttonStyle: 'gotham',
    loginTagline: 'WAYNE ENTERPRISES • JUSTICE LEAGUE TERMINAL',
    loginButtonLabel: 'TRUY CẬP BATCOMPUTER',
    colors: {
      bg: '#09090b',
      bgGradient: 'radial-gradient(circle at 50% 12%, #27272a 0%, #111115 48%, #050507 100%)',
      surface: 'rgba(20, 20, 25, 0.94)',
      surfaceAlt: 'rgba(32, 32, 40, 0.88)',
      sidebar: 'rgba(12, 12, 16, 0.98)',
      header: 'rgba(16, 16, 22, 0.97)',
      border: 'rgba(250, 204, 21, 0.42)',
      accent: '#facc15',
      accent2: '#60a5fa',
      text: '#fafafa',
      muted: '#fde047',
      btnBg: 'linear-gradient(90deg, #18181b 0%, #a16207 50%, #eab308 100%)',
      btnText: '#ffffff',
      glow: 'rgba(250, 204, 21, 0.35)',
    },
  },
  {
    id: 'tho_mong',
    name: 'Thơ Mộng Hoa Anh Đào',
    subtitle: 'Tím lavender & hồng pastel dịu mắt, lãng mạn',
    emoji: '🌸',
    isDark: false,
    buttonStyle: 'dreamy',
    loginTagline: 'Không gian làm việc dịu êm giữa sắc hoa & mây trời',
    loginButtonLabel: 'Bước Vào Không Gian Mơ',
    colors: {
      bg: '#fdf2f8',
      bgGradient: 'radial-gradient(circle at 18% 15%, #fce7f3 0%, #f5f3ff 48%, #ede9fe 80%, #fdf4ff 100%)',
      surface: 'rgba(255, 255, 255, 0.9)',
      surfaceAlt: 'rgba(252, 231, 243, 0.65)',
      sidebar: 'rgba(255, 250, 253, 0.92)',
      header: 'rgba(255, 248, 252, 0.92)',
      border: 'rgba(244, 114, 182, 0.4)',
      accent: '#ec4899',
      accent2: '#a855f7',
      text: '#4a1d5e',
      muted: '#9d174d',
      btnBg: 'linear-gradient(90deg, #f472b6 0%, #c084fc 55%, #818cf8 100%)',
      btnText: '#ffffff',
      glow: 'rgba(236, 72, 153, 0.32)',
    },
  },
  {
    id: 'dao_phat',
    name: 'Đạo Phật Thiền Tịnh',
    subtitle: 'Hoa sen thanh tịnh, vàng nghệ & gỗ đàn hương',
    emoji: '🪷',
    isDark: true,
    buttonStyle: 'lotus',
    loginTagline: 'Tâm An Trí Sáng • Chánh Niệm Trong Từng Công Việc',
    loginButtonLabel: 'An Lạc Đăng Nhập',
    colors: {
      bg: '#1c1209',
      bgGradient: 'radial-gradient(circle at 50% 10%, #45270e 0%, #26160a 50%, #140b05 100%)',
      surface: 'rgba(42, 24, 11, 0.93)',
      surfaceAlt: 'rgba(62, 35, 16, 0.86)',
      sidebar: 'rgba(28, 16, 8, 0.97)',
      header: 'rgba(34, 19, 9, 0.96)',
      border: 'rgba(245, 158, 11, 0.45)',
      accent: '#f59e0b',
      accent2: '#fbbf24',
      text: '#fef3c7',
      muted: '#fcd34d',
      btnBg: 'linear-gradient(90deg, #b45309 0%, #d97706 50%, #f59e0b 100%)',
      btnText: '#1c1209',
      glow: 'rgba(245, 158, 11, 0.4)',
    },
  },
  {
    id: 'noel',
    name: 'Giáng Sinh Noel',
    subtitle: 'Đỏ Giáng Sinh, thông xanh & tuyết rơi ấm áp',
    emoji: '🎄',
    isDark: true,
    buttonStyle: 'noel',
    loginTagline: 'Merry Christmas • Mùa Lễ Hội An Lành & Ấm Áp',
    loginButtonLabel: 'Mở Quà & Đăng Nhập',
    colors: {
      bg: '#0c1f17',
      bgGradient: 'radial-gradient(circle at 50% 5%, #194230 0%, #0e261c 48%, #1e0b10 100%)',
      surface: 'rgba(18, 42, 31, 0.92)',
      surfaceAlt: 'rgba(26, 58, 43, 0.85)',
      sidebar: 'rgba(12, 30, 22, 0.97)',
      header: 'rgba(15, 36, 27, 0.96)',
      border: 'rgba(248, 113, 113, 0.48)',
      accent: '#ef4444',
      accent2: '#fbbf24',
      text: '#fef2f2',
      muted: '#86efac',
      btnBg: 'linear-gradient(90deg, #b91c1c 0%, #dc2626 50%, #15803d 100%)',
      btnText: '#ffffff',
      glow: 'rgba(239, 68, 68, 0.4)',
    },
  },
];

const ACTIVE_THEME_KEY = 'sw_active_theme_id';
const CUSTOM_THEMES_KEY = 'sw_custom_themes_v1';

interface ThemeContextValue {
  theme: AppTheme;
  allThemes: AppTheme[];
  customThemes: AppTheme[];
  setThemeById: (id: string) => void;
  addCustomTheme: (input: {
    name: string;
    subtitle: string;
    emoji: string;
    isDark: boolean;
    buttonStyle: ThemeButtonStyle;
    bgColor: string;
    surfaceColor: string;
    accentColor: string;
    accentColor2: string;
  }) => AppTheme;
  deleteCustomTheme: (id: string) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function loadCustomThemes(): AppTheme[] {
  try {
    const raw = localStorage.getItem(CUSTOM_THEMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [customThemes, setCustomThemes] = useState<AppTheme[]>(() => loadCustomThemes());
  const [activeThemeId, setActiveThemeId] = useState<string>(() => {
    try {
      return localStorage.getItem(ACTIVE_THEME_KEY) || 'default';
    } catch {
      return 'default';
    }
  });

  const allThemes = useMemo(() => [...BUILTIN_THEMES, ...customThemes], [customThemes]);

  const theme = useMemo(
    () => allThemes.find((t) => t.id === activeThemeId) || BUILTIN_THEMES[0],
    [allThemes, activeThemeId]
  );

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme.id);
    root.setAttribute('data-theme-mode', theme.isDark ? 'dark' : 'light');

    const c = theme.colors;
    root.style.setProperty('--theme-bg', c.bg);
    root.style.setProperty('--theme-bg-gradient', c.bgGradient);
    root.style.setProperty('--theme-surface', c.surface);
    root.style.setProperty('--theme-surface-alt', c.surfaceAlt);
    root.style.setProperty('--theme-sidebar', c.sidebar);
    root.style.setProperty('--theme-header', c.header);
    root.style.setProperty('--theme-border', c.border);
    root.style.setProperty('--theme-accent', c.accent);
    root.style.setProperty('--theme-accent-2', c.accent2);
    root.style.setProperty('--theme-text', c.text);
    root.style.setProperty('--theme-muted', c.muted);
    root.style.setProperty('--theme-btn-bg', c.btnBg);
    root.style.setProperty('--theme-btn-text', c.btnText);
    root.style.setProperty('--theme-glow', c.glow);

    try {
      localStorage.setItem(ACTIVE_THEME_KEY, theme.id);
    } catch {}
  }, [theme]);

  const setThemeById = (id: string) => {
    setActiveThemeId(id);
  };

  const addCustomTheme: ThemeContextValue['addCustomTheme'] = (input) => {
    const id = `custom_${Date.now()}`;
    const textCol = input.isDark ? '#f8fafc' : '#1e293b';
    const mutedCol = input.isDark ? '#cbd5e1' : '#475569';
    const newTheme: AppTheme = {
      id,
      name: input.name.trim() || 'Theme Tùy Chỉnh',
      subtitle: input.subtitle.trim() || 'Giao diện cá nhân hóa riêng của bạn',
      emoji: input.emoji.trim() || '🎨',
      isDark: input.isDark,
      isCustom: true,
      buttonStyle: input.buttonStyle,
      loginTagline: input.subtitle.trim() || 'Không gian làm việc phong cách riêng',
      loginButtonLabel: 'Đăng nhập ngay',
      colors: {
        bg: input.bgColor,
        bgGradient: `radial-gradient(circle at 25% 15%, ${input.surfaceColor} 0%, ${input.bgColor} 70%)`,
        surface: input.surfaceColor,
        surfaceAlt: input.bgColor,
        sidebar: input.surfaceColor,
        header: input.surfaceColor,
        border: `${input.accentColor}66`,
        accent: input.accentColor,
        accent2: input.accentColor2,
        text: textCol,
        muted: mutedCol,
        btnBg: `linear-gradient(90deg, ${input.accentColor} 0%, ${input.accentColor2} 100%)`,
        btnText: '#ffffff',
        glow: `${input.accentColor}55`,
      },
    };

    setCustomThemes((prev) => {
      const next = [...prev, newTheme];
      try {
        localStorage.setItem(CUSTOM_THEMES_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
    setActiveThemeId(id);
    return newTheme;
  };

  const deleteCustomTheme = (id: string) => {
    setCustomThemes((prev) => {
      const next = prev.filter((t) => t.id !== id);
      try {
        localStorage.setItem(CUSTOM_THEMES_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
    if (activeThemeId === id) {
      setActiveThemeId('default');
    }
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        allThemes,
        customThemes,
        setThemeById,
        addCustomTheme,
        deleteCustomTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
};
