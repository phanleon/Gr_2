import React, { useState } from 'react';
import { Palette, Plus, Check, Trash2, Sparkles, X } from 'lucide-react';
import { ThemeButtonStyle, useTheme } from '../../context/ThemeContext';
import { ThemeLoginEmblem } from './ThemedLoginElements';

const BUTTON_STYLES: Array<{ id: ThemeButtonStyle; label: string }> = [
  { id: 'default', label: 'Chuẩn hiện đại' },
  { id: 'sword', label: '⚔️ Thanh Kiếm Tu Tiên' },
  { id: 'mecha', label: '🤖 Mecha Gundam HUD' },
  { id: 'reactor', label: '🛡️ Avengers Arc Reactor' },
  { id: 'gotham', label: '🦇 DC Gotham' },
  { id: 'dreamy', label: '🌸 Thơ Mộng Pastel' },
  { id: 'lotus', label: '🪷 Hoa Sen Đạo Phật' },
  { id: 'noel', label: '🎄 Giáng Sinh Noel' },
];

interface ThemeStudioViewProps {
  compact?: boolean;
  defaultOpenCreator?: boolean;
}

export const ThemeStudioView: React.FC<ThemeStudioViewProps> = ({
  compact = false,
  defaultOpenCreator = false,
}) => {
  const { theme, allThemes, setThemeById, addCustomTheme, deleteCustomTheme } = useTheme();
  const [showCreator, setShowCreator] = useState<boolean>(defaultOpenCreator);

  const [customName, setCustomName] = useState('');
  const [customSubtitle, setCustomSubtitle] = useState('');
  const [customEmoji, setCustomEmoji] = useState('✨');
  const [customIsDark, setCustomIsDark] = useState(true);
  const [customButtonStyle, setCustomButtonStyle] = useState<ThemeButtonStyle>('sword');
  const [customBg, setCustomBg] = useState('#0f172a');
  const [customSurface, setCustomSurface] = useState('#1e293b');
  const [customAccent, setCustomAccent] = useState('#38bdf8');
  const [customAccent2, setCustomAccent2] = useState('#a855f7');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;
    addCustomTheme({
      name: customName,
      subtitle: customSubtitle || 'Theme tùy chỉnh cá nhân',
      emoji: customEmoji || '🎨',
      isDark: customIsDark,
      buttonStyle: customButtonStyle,
      bgColor: customBg,
      surfaceColor: customSurface,
      accentColor: customAccent,
      accentColor2: customAccent2,
    });
    setCustomName('');
    setCustomSubtitle('');
    setShowCreator(false);
  };

  return (
    <div
      className={
        compact
          ? 'space-y-4'
          : 'flex-1 h-full overflow-y-auto p-4 md:p-6 pb-24 md:pb-6 space-y-5'
      }
      style={compact ? undefined : { background: theme.colors.bgGradient, color: theme.colors.text }}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center space-x-3">
          <div
            className="p-2.5 rounded-2xl border shadow-md"
            style={{
              background: `${theme.colors.accent}20`,
              borderColor: theme.colors.border,
              color: theme.colors.accent,
            }}
          >
            <Palette className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base md:text-lg font-black" style={{ color: theme.colors.text }}>
              Kho Giao Diện & Phong Cách (Theme)
            </h2>
            <p className="text-xs opacity-80" style={{ color: theme.colors.muted }}>
              Đổi đồng bộ nền, thanh menu, nút bấm & cả màn hình đăng nhập
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowCreator((v) => !v)}
          className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-md active:scale-95 transition"
          style={{
            background: theme.colors.btnBg,
            color: theme.colors.btnText,
          }}
        >
          {showCreator ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{showCreator ? 'Đóng tạo Theme' : 'Thêm Theme mới'}</span>
        </button>
      </div>

      {/* Custom Theme Creator Panel */}
      {showCreator && (
        <form
          onSubmit={handleCreate}
          className="p-4 rounded-2xl border-2 space-y-3 shadow-xl animate-fade-in"
          style={{
            background: theme.colors.surface,
            borderColor: theme.colors.accent,
            color: theme.colors.text,
          }}
        >
          <div className="text-xs font-black flex items-center space-x-1.5" style={{ color: theme.colors.accent }}>
            <Sparkles className="w-4 h-4" />
            <span>Tự Tạo Theme Mới (Lưu trực tiếp trên thiết bị)</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold mb-1 opacity-80">Tên Theme</label>
              <input
                type="text"
                required
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="VD: Kiếm Hiệp Bạch Ngọc, Cyberpunk 2077..."
                className="w-full px-3 py-2 rounded-xl text-xs border bg-black/10 focus:outline-none"
                style={{ borderColor: theme.colors.border, color: theme.colors.text }}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1 opacity-80">Biểu tượng (Emoji)</label>
              <input
                type="text"
                value={customEmoji}
                onChange={(e) => setCustomEmoji(e.target.value)}
                placeholder="🔥"
                className="w-full px-3 py-2 rounded-xl text-xs border bg-black/10 text-center focus:outline-none"
                style={{ borderColor: theme.colors.border, color: theme.colors.text }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold mb-1 opacity-80">Mô tả / Khẩu hiệu đăng nhập</label>
              <input
                type="text"
                value={customSubtitle}
                onChange={(e) => setCustomSubtitle(e.target.value)}
                placeholder="Khẩu hiệu hiện trên trang đăng nhập..."
                className="w-full px-3 py-2 rounded-xl text-xs border bg-black/10 focus:outline-none"
                style={{ borderColor: theme.colors.border, color: theme.colors.text }}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1 opacity-80">Kiểu nút & biểu tượng đăng nhập</label>
              <select
                value={customButtonStyle}
                onChange={(e) => setCustomButtonStyle(e.target.value as ThemeButtonStyle)}
                className="w-full px-3 py-2 rounded-xl text-xs border bg-slate-900 text-slate-100 focus:outline-none"
                style={{ borderColor: theme.colors.border }}
              >
                {BUTTON_STYLES.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <label className="flex items-center justify-between p-2 rounded-xl border text-[11px] font-semibold" style={{ borderColor: theme.colors.border }}>
              <span>Nền chính</span>
              <input type="color" value={customBg} onChange={(e) => setCustomBg(e.target.value)} className="w-7 h-7 rounded cursor-pointer bg-transparent" />
            </label>
            <label className="flex items-center justify-between p-2 rounded-xl border text-[11px] font-semibold" style={{ borderColor: theme.colors.border }}>
              <span>Nền thẻ</span>
              <input type="color" value={customSurface} onChange={(e) => setCustomSurface(e.target.value)} className="w-7 h-7 rounded cursor-pointer bg-transparent" />
            </label>
            <label className="flex items-center justify-between p-2 rounded-xl border text-[11px] font-semibold" style={{ borderColor: theme.colors.border }}>
              <span>Màu chính</span>
              <input type="color" value={customAccent} onChange={(e) => setCustomAccent(e.target.value)} className="w-7 h-7 rounded cursor-pointer bg-transparent" />
            </label>
            <label className="flex items-center justify-between p-2 rounded-xl border text-[11px] font-semibold" style={{ borderColor: theme.colors.border }}>
              <span>Màu nhấn</span>
              <input type="color" value={customAccent2} onChange={(e) => setCustomAccent2(e.target.value)} className="w-7 h-7 rounded cursor-pointer bg-transparent" />
            </label>
          </div>

          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center space-x-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={customIsDark}
                onChange={(e) => setCustomIsDark(e.target.checked)}
                className="rounded"
              />
              <span>Chế độ nền tối (Chữ sáng)</span>
            </label>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-xs font-bold shadow-md active:scale-95 transition"
              style={{ background: theme.colors.btnBg, color: theme.colors.btnText }}
            >
              Lưu & Áp dụng ngay
            </button>
          </div>
        </form>
      )}

      {/* Theme Gallery Grid */}
      <div className={`grid gap-3 ${compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'}`}>
        {allThemes.map((item) => {
          const isActive = item.id === theme.id;
          return (
            <div
              key={item.id}
              onClick={() => setThemeById(item.id)}
              className={`relative cursor-pointer rounded-2xl p-4 border-2 transition-all active:scale-[0.98] flex flex-col justify-between space-y-3 overflow-hidden ${
                isActive ? 'scale-[1.01] shadow-2xl' : 'hover:scale-[1.01] opacity-95'
              }`}
              style={{
                background: item.colors.bgGradient,
                borderColor: isActive ? item.colors.accent : item.colors.border,
                color: item.colors.text,
                boxShadow: isActive ? `0 0 24px ${item.colors.glow}` : undefined,
              }}
            >
              {/* Top Row: Emblem + Active Badge */}
              <div className="flex items-start justify-between gap-2">
                <div className="scale-75 origin-top-left -mb-3 -mr-3">
                  <ThemeLoginEmblem theme={item} />
                </div>
                <div className="flex items-center space-x-1">
                  {isActive && (
                    <span
                      className="px-2.5 py-1 rounded-full text-[10px] font-black flex items-center space-x-1 shadow"
                      style={{ background: item.colors.btnBg, color: item.colors.btnText }}
                    >
                      <Check className="w-3 h-3" />
                      <span>Đang dùng</span>
                    </span>
                  )}
                  {item.isCustom && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteCustomTheme(item.id);
                      }}
                      className="p-1.5 rounded-lg bg-rose-600/80 text-white hover:bg-rose-500"
                      title="Xóa theme tùy chỉnh"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Info */}
              <div className="space-y-0.5">
                <div className="text-sm font-black flex items-center space-x-1.5">
                  <span>{item.emoji}</span>
                  <span className="truncate">{item.name}</span>
                </div>
                <p className="text-[11px] opacity-80 line-clamp-2" style={{ color: item.colors.muted }}>
                  {item.subtitle}
                </p>
              </div>

              {/* Mini Color Palette & Button Preview */}
              <div className="pt-1 flex items-center justify-between gap-2">
                <div className="flex items-center space-x-1">
                  <span className="w-4 h-4 rounded-full border border-white/30" style={{ background: item.colors.bg }} />
                  <span className="w-4 h-4 rounded-full border border-white/30" style={{ background: item.colors.accent }} />
                  <span className="w-4 h-4 rounded-full border border-white/30" style={{ background: item.colors.accent2 }} />
                </div>
                <span
                  className="px-2.5 py-1 rounded-lg text-[10px] font-bold truncate max-w-[140px]"
                  style={{ background: item.colors.btnBg, color: item.colors.btnText }}
                >
                  {item.loginButtonLabel}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
