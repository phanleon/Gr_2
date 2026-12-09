import React from 'react';
import { AppTheme, useTheme } from '../../context/ThemeContext';

/**
 * Helper to return theme-matched decorative icon for each sidebar utility item
 */
export function getThemedUtilityIcon(themeId: string, key: string, defaultIcon: string): string {
  const map: Record<string, Record<string, string>> = {
    tu_tien: {
      colleagues: '⚔️',
      themes: '☯️',
      room_management: '🏯',
      lunar_calendar: '☯️',
      calendar: '📜',
      approvals: '🧿',
      tasks: '🗡️',
      attendance: '🔮',
      vault: '📿',
      analytics: '☯️',
      whiteboard: '🖌️',
      assets: '⚔️',
      wiki: '📖',
      drive: '🏔️',
      ultraviewer: '⚡',
      ssh: '🔥',
      admin: '👑',
      audit: '👁️',
      backup: '💎',
    },
    noel: {
      colleagues: '🎅',
      themes: '🎄',
      room_management: '🏠',
      lunar_calendar: '🗓️',
      calendar: '🔔',
      approvals: '🎁',
      tasks: '🧦',
      attendance: '⛄',
      vault: '🍬',
      analytics: '⭐',
      whiteboard: '❄️',
      assets: '🦌',
      wiki: '🎄',
      drive: '🎁',
      ultraviewer: '🔔',
      ssh: '❄️',
      admin: '🎅',
      audit: '⭐',
      backup: '🧦',
    },
    gundam: {
      colleagues: '🤖',
      themes: '🛰️',
      room_management: '🚀',
      calendar: '📡',
      approvals: '🎯',
      tasks: '⚙️',
      attendance: '🔋',
      vault: '🛡️',
      analytics: '📊',
      whiteboard: '📐',
      assets: '🔧',
      wiki: '💾',
      drive: '🛰️',
      ultraviewer: '🖥️',
      ssh: '⚡',
      admin: '🤖',
      audit: '🎯',
      backup: '💿',
    },
    avengers: {
      colleagues: '🛡️',
      themes: '💎',
      room_management: '🏢',
      calendar: '⚡',
      approvals: '🔨',
      tasks: '🦾',
      attendance: '🌟',
      vault: '💎',
      analytics: '📡',
      whiteboard: '🕸️',
      assets: '🚀',
      wiki: '📘',
      drive: '⚡',
      ultraviewer: '🦾',
      ssh: '🔥',
      admin: '🛡️',
      audit: '👁️',
      backup: '💎',
    },
    dc: {
      colleagues: '🦇',
      themes: '⚡',
      room_management: '🏛️',
      calendar: '🌟',
      approvals: '🛡️',
      tasks: '⚔️',
      attendance: '🔱',
      vault: '🦇',
      analytics: '🦅',
      whiteboard: '⚡',
      assets: '🗡️',
      wiki: '📜',
      drive: '🏛️',
      ultraviewer: '🦇',
      ssh: '⚡',
      admin: '👑',
      audit: '🦅',
      backup: '🛡️',
    },
    tho_mong: {
      colleagues: '🌸',
      themes: '🎀',
      room_management: '🏰',
      calendar: '🌙',
      approvals: '🦋',
      tasks: '✨',
      attendance: '🌷',
      vault: '💫',
      analytics: '☁️',
      whiteboard: '🎨',
      assets: '🎐',
      wiki: '📖',
      drive: '🌺',
      ultraviewer: '✨',
      ssh: '🌙',
      admin: '🌸',
      audit: '🦋',
      backup: '🎀',
    },
    dao_phat: {
      colleagues: '🪷',
      themes: '☸️',
      room_management: '🏯',
      lunar_calendar: '🌕',
      calendar: '🔔',
      approvals: '🙏',
      tasks: '📿',
      attendance: '🕯️',
      vault: '🪷',
      analytics: '☸️',
      whiteboard: '🌿',
      assets: '🔔',
      wiki: '📜',
      drive: '🌅',
      ultraviewer: '☸️',
      ssh: '🕯️',
      admin: '🪷',
      audit: '🙏',
      backup: '📿',
    },
  };

  return map[themeId]?.[key] || defaultIcon;
}

/**
 * Hanging SVG & animated ornaments attached under the top header + corner frames + subtle ambient particles
 * Strictly pointer-events-none so it NEVER blocks any button or click!
 */
export const ThemeAmbientDecor: React.FC<{ isMobile?: boolean }> = ({ isMobile = false }) => {
  const { theme } = useTheme();
  if (theme.id === 'default') return null;

  const style = theme.buttonStyle;
  const topOffset = isMobile ? 'top-[52px]' : 'top-[54px]';

  return (
    <div className="pointer-events-none fixed inset-0 z-[25] overflow-hidden select-none" aria-hidden="true">
      {/* ================================================================
          1. TU TIÊN KIẾM ĐẠO: Bát Quái xoay + Ngọc Bội & Phi Kiếm treo lắc
         ================================================================ */}
      {style === 'sword' && (
        <>
          {/* Hanging Xianxia Sword & Jade Talisman Ornaments under header (positioned away from sidebar titles) */}
          <div className={`absolute ${topOffset} inset-x-0 flex justify-between px-4 md:px-[280px]`}>
            <div className="flex items-start space-x-6 md:space-x-10">
              {/* Hanging Immortal Sword Charm */}
              <div className="theme-swing origin-top flex flex-col items-center opacity-85">
                <div className="w-[1.5px] h-5 bg-gradient-to-b from-amber-400 to-emerald-400" />
                <div className="px-1.5 py-0.5 rounded-full bg-emerald-950/90 border border-amber-400/70 text-xs shadow-[0_0_12px_rgba(234,179,8,0.5)]">
                  ⚔️
                </div>
              </div>
              {/* Hanging Bagua Medallion */}
              <div
                className="theme-swing origin-top hidden sm:flex flex-col items-center opacity-85"
                style={{ animationDelay: '0.8s' }}
              >
                <div className="w-[1.5px] h-7 bg-gradient-to-b from-amber-400 to-amber-200" />
                <div className="w-7 h-7 rounded-full bg-amber-950/90 border border-amber-400 flex items-center justify-center text-sm shadow-[0_0_14px_rgba(234,179,8,0.55)]">
                  ☯️
                </div>
              </div>
            </div>

            <div className="flex items-start space-x-6 md:space-x-10">
              {/* Hanging Daoist Jade Pendant */}
              <div
                className="theme-swing origin-top hidden sm:flex flex-col items-center opacity-85"
                style={{ animationDelay: '1.2s' }}
              >
                <div className="w-[1.5px] h-6 bg-gradient-to-b from-emerald-400 to-amber-400" />
                <div className="px-1.5 py-0.5 rounded-full bg-emerald-950/90 border border-emerald-400/70 text-xs shadow-[0_0_12px_rgba(16,185,129,0.5)]">
                  🧿
                </div>
              </div>
              <div
                className="theme-swing origin-top flex flex-col items-center opacity-85"
                style={{ animationDelay: '0.4s' }}
              >
                <div className="w-[1.5px] h-5 bg-gradient-to-b from-amber-400 to-emerald-400" />
                <div className="px-1.5 py-0.5 rounded-full bg-amber-950/90 border border-amber-400/70 text-xs shadow-[0_0_12px_rgba(234,179,8,0.5)]">
                  🗡️
                </div>
              </div>
            </div>
          </div>

          {/* ==============================================================
              CENTERPIECE ANIMATED BAGUA FORMATION (Đại Trận Pháp Bát Quái Tu Tiên)
             ============================================================== */}
          <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
            <div className="relative w-[340px] h-[340px] sm:w-[460px] sm:h-[460px] md:w-[540px] md:h-[540px] opacity-[0.16] flex items-center justify-center">
              {/* Outer Rotating Bagua Trigram Ring */}
              <svg viewBox="0 0 320 320" className="theme-spin-slow absolute inset-0 w-full h-full">
                <circle cx="160" cy="160" r="150" fill="none" stroke="#eab308" strokeWidth="2" strokeDasharray="8 6" />
                <circle cx="160" cy="160" r="136" fill="none" stroke="#10b981" strokeWidth="1.5" />
                <polygon
                  points="160,16 262,58 304,160 262,262 160,304 58,262 16,160 58,58"
                  fill="none"
                  stroke="#eab308"
                  strokeWidth="2"
                />
                {['☰', '☱', '☲', '☳', '☴', '☵', '☶', '☷'].map((trigram, idx) => (
                  <text
                    key={idx}
                    x="160"
                    y="42"
                    textAnchor="middle"
                    fontSize="22"
                    fill="#facc15"
                    transform={`rotate(${idx * 45} 160 160)`}
                  >
                    {trigram}
                  </text>
                ))}
              </svg>

              {/* Middle Counter-Rotating Sword Array Ring */}
              <svg viewBox="0 0 320 320" className="theme-spin-reverse absolute inset-0 w-full h-full">
                <circle cx="160" cy="160" r="98" fill="none" stroke="#34d399" strokeWidth="1.5" strokeDasharray="4 4" />
                <polygon
                  points="160,64 228,92 256,160 228,228 160,256 92,228 64,160 92,92"
                  fill="none"
                  stroke="#facc15"
                  strokeWidth="1.2"
                />
                {[0, 90, 180, 270].map((deg) => (
                  <g key={deg} transform={`rotate(${deg} 160 160)`}>
                    <path d="M160 64 L165 92 L160 100 L155 92 Z" fill="#fef08a" />
                    <rect x="150" y="96" width="20" height="3.5" rx="1.5" fill="#eab308" />
                  </g>
                ))}
              </svg>

              {/* Center Breathing Taiji Yin-Yang Core */}
              <svg viewBox="0 0 120 120" className="theme-aura-pulse w-28 h-28 sm:w-36 sm:h-36 drop-shadow-[0_0_24px_rgba(234,179,8,0.85)]">
                <circle cx="60" cy="60" r="52" fill="none" stroke="#eab308" strokeWidth="3" />
                <path d="M60,8 A52,52 0 0,1 60,112 A26,26 0 0,1 60,60 A26,26 0 0,0 60,8 Z" fill="#eab308" />
                <path d="M60,8 A52,52 0 0,0 60,112 A26,26 0 0,0 60,60 A26,26 0 0,1 60,8 Z" fill="#064e3b" />
                <circle cx="60" cy="34" r="7" fill="#064e3b" />
                <circle cx="60" cy="86" r="7" fill="#eab308" />
              </svg>
            </div>
          </div>

          {/* Golden Antique Corner Brackets */}
          <div className="absolute bottom-16 md:bottom-2 left-2 w-8 h-8 border-b-2 border-l-2 border-amber-400/50 rounded-bl-xl" />
          <div className="absolute bottom-16 md:bottom-2 right-2 w-8 h-8 border-b-2 border-r-2 border-amber-400/50 rounded-br-xl" />
        </>
      )}

      {/* ================================================================
          2. GIÁNG SINH NOEL: Dây thông + Tất, Kẹo Gậy, Chuông, Cây Thông lắc lư + Tuyết rơi
         ================================================================ */}
      {style === 'noel' && (
        <>
          {/* Festive Pine Garland Ribbon along Header bottom */}
          <div
            className={`absolute ${topOffset} inset-x-0 h-1.5 opacity-90`}
            style={{
              background:
                'repeating-linear-gradient(45deg, #dc2626 0px, #dc2626 10px, #ffffff 10px, #ffffff 18px, #16a34a 18px, #16a34a 28px)',
            }}
          />

          {/* Swinging Christmas Ornaments: Tree, Stocking, Candy Cane, Bell, Gift */}
          <div className={`absolute ${topOffset} inset-x-0 flex justify-around px-2 md:px-[270px]`}>
            {[
              { icon: '🎄', h: 'h-4', delay: '0s', mobile: true },
              { icon: '🧦', h: 'h-6', delay: '0.5s', mobile: true },
              { icon: '🍬', h: 'h-5', delay: '1.1s', mobile: false },
              { icon: '🔔', h: 'h-7', delay: '0.3s', mobile: true },
              { icon: '🎁', h: 'h-5', delay: '0.9s', mobile: false },
              { icon: '🧦', h: 'h-6', delay: '1.4s', mobile: false },
              { icon: '🎄', h: 'h-4', delay: '0.7s', mobile: true },
            ].map((orn, idx) => (
              <div
                key={idx}
                className={`theme-swing origin-top ${orn.mobile ? 'flex' : 'hidden md:flex'} flex-col items-center`}
                style={{ animationDelay: orn.delay }}
              >
                <div className={`w-[1.5px] ${orn.h} bg-gradient-to-b from-amber-300 to-red-400`} />
                <div className="w-7 h-7 rounded-full bg-red-950/90 border border-amber-300/80 flex items-center justify-center text-sm shadow-[0_0_12px_rgba(239,68,68,0.65)]">
                  {orn.icon}
                </div>
              </div>
            ))}
          </div>

          {/* Gentle Falling Snowflakes */}
          {[6, 16, 28, 42, 56, 70, 82, 92].map((left, idx) => (
            <span
              key={idx}
              className="theme-snowflake absolute -top-6 text-white/75"
              style={{
                left: `${left}%`,
                fontSize: `${11 + (idx % 3) * 4}px`,
                animationDuration: `${7 + (idx % 4) * 2.5}s`,
                animationDelay: `${idx * 0.8}s`,
              }}
            >
              ❄
            </span>
          ))}

          {/* Centerpiece Rotating Christmas Snowflake & Wreath Emblem */}
          <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
            <div className="relative w-[320px] h-[320px] sm:w-[440px] sm:h-[440px] opacity-[0.14] flex items-center justify-center">
              <svg viewBox="0 0 300 300" className="theme-spin-slow absolute inset-0 w-full h-full">
                <circle cx="150" cy="150" r="136" fill="none" stroke="#16a34a" strokeWidth="6" strokeDasharray="14 8" />
                <circle cx="150" cy="150" r="122" fill="none" stroke="#ef4444" strokeWidth="2.5" strokeDasharray="6 10" />
                {[0, 60, 120, 180, 240, 300].map((deg) => (
                  <g key={deg} transform={`rotate(${deg} 150 150)`}>
                    <line x1="150" y1="30" x2="150" y2="150" stroke="#fef08a" strokeWidth="2.5" />
                    <path d="M150 62 L134 46 M150 62 L166 46 M150 94 L138 82 M150 94 L162 82" stroke="#ffffff" strokeWidth="2" />
                  </g>
                ))}
              </svg>
              <div className="theme-aura-pulse text-6xl sm:text-7xl drop-shadow-[0_0_20px_rgba(250,204,21,0.7)]">🎄</div>
            </div>
          </div>

          {/* Corner Christmas Trees */}
          <div className="absolute bottom-16 md:bottom-3 left-3 text-2xl opacity-75 drop-shadow-[0_0_10px_rgba(34,197,94,0.6)]">
            🎄
          </div>
          <div className="absolute bottom-16 md:bottom-3 right-3 text-2xl opacity-75 drop-shadow-[0_0_10px_rgba(239,68,68,0.6)]">
            ⛄
          </div>
        </>
      )}

      {/* ================================================================
          3. GUNDAM RX-78 HUD: Thanh quét radar + Góc ngắm Mobile Suit
         ================================================================ */}
      {style === 'mecha' && (
        <>
          <div className={`theme-scanline absolute ${topOffset} inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-blue-400 to-transparent opacity-80`} />
          <div className={`absolute ${topOffset} left-3 mt-2 px-2 py-0.5 rounded bg-blue-950/80 border border-blue-400/50 text-[9px] font-mono font-bold text-blue-300 tracking-widest hidden sm:block`}>
            RX-78-2 // HUD ONLINE
          </div>
          <div className={`absolute ${topOffset} right-3 mt-2 px-2 py-0.5 rounded bg-red-950/80 border border-red-400/50 text-[9px] font-mono font-bold text-red-300 tracking-widest hidden sm:block`}>
            MINOVSKY SYNC: 99.8%
          </div>
          {/* Centerpiece Rotating Mobile Suit Radar & Gundam V-Fin Core */}
          <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
            <div className="relative w-[340px] h-[340px] sm:w-[480px] sm:h-[480px] opacity-[0.15] flex items-center justify-center">
              <svg viewBox="0 0 320 320" className="theme-spin-slow absolute inset-0 w-full h-full">
                <circle cx="160" cy="160" r="148" fill="none" stroke="#3b82f6" strokeWidth="2" strokeDasharray="18 8 4 8" />
                <circle cx="160" cy="160" r="124" fill="none" stroke="#93c5fd" strokeWidth="1" strokeDasharray="2 6" />
                {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                  <line key={deg} x1="160" y1="14" x2="160" y2="30" stroke="#facc15" strokeWidth="2.5" transform={`rotate(${deg} 160 160)`} />
                ))}
              </svg>
              <svg viewBox="0 0 320 320" className="theme-spin-reverse absolute inset-0 w-full h-full">
                <circle cx="160" cy="160" r="92" fill="none" stroke="#ef4444" strokeWidth="2" strokeDasharray="24 14" />
                <polygon points="160,72 236,160 160,248 84,160" fill="none" stroke="#3b82f6" strokeWidth="1.5" />
              </svg>
              <svg viewBox="0 0 100 100" className="theme-aura-pulse w-28 h-28 sm:w-36 sm:h-36">
                <path d="M50 56 L8 26 L16 40 L50 68 L84 40 L92 26 Z" fill="#facc15" />
                <polygon points="50,32 60,54 50,70 40,54" fill="#ef4444" />
              </svg>
            </div>
          </div>

          {/* Cockpit HUD Corner Brackets */}
          <div className="absolute bottom-16 md:bottom-3 left-3 w-7 h-7 border-b-2 border-l-2 border-blue-400/70" />
          <div className="absolute bottom-16 md:bottom-3 right-3 w-7 h-7 border-b-2 border-r-2 border-red-400/70" />
        </>
      )}

      {/* ================================================================
          4. AVENGERS STARK TECH: Arc Reactor xoay + Tia năng lượng Cyan
         ================================================================ */}
      {style === 'reactor' && (
        <>
          <div className={`theme-scanline absolute ${topOffset} inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-400 to-transparent opacity-85`} />
          {/* Centerpiece Rotating Stark Arc Reactor */}
          <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
            <div className="relative w-[340px] h-[340px] sm:w-[460px] sm:h-[460px] opacity-[0.16] flex items-center justify-center">
              <svg viewBox="0 0 320 320" className="theme-spin-slow absolute inset-0 w-full h-full">
                <circle cx="160" cy="160" r="144" fill="none" stroke="#22d3ee" strokeWidth="4" strokeDasharray="16 10" />
                <circle cx="160" cy="160" r="126" fill="none" stroke="#e11d48" strokeWidth="2" />
                {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((deg) => (
                  <rect key={deg} x="155" y="20" width="10" height="22" rx="3" fill="#67e8f9" transform={`rotate(${deg} 160 160)`} />
                ))}
              </svg>
              <svg viewBox="0 0 320 320" className="theme-spin-reverse absolute inset-0 w-full h-full">
                <circle cx="160" cy="160" r="90" fill="none" stroke="#22d3ee" strokeWidth="3" strokeDasharray="10 6" />
              </svg>
              <svg viewBox="0 0 120 120" className="theme-aura-pulse w-28 h-28 sm:w-36 sm:h-36 drop-shadow-[0_0_24px_rgba(34,211,238,0.9)]">
                <polygon points="60,18 102,92 18,92" fill="none" stroke="#22d3ee" strokeWidth="5" />
                <circle cx="60" cy="68" r="14" fill="#67e8f9" />
              </svg>
            </div>
          </div>
        </>
      )}

      {/* ================================================================
          5. DC GOTHAM JUSTICE: Biểu tượng Cánh Dơi treo & Viền vàng Gotham
         ================================================================ */}
      {style === 'gotham' && (
        <>
          <div className={`absolute ${topOffset} right-6 flex items-start space-x-5`}>
            <div className="theme-swing origin-top flex flex-col items-center opacity-80">
              <div className="w-[1.5px] h-5 bg-amber-400/70" />
              <div className="px-2 py-0.5 rounded-full bg-zinc-950/95 border border-amber-400/80 text-xs shadow-[0_0_12px_rgba(250,204,21,0.5)]">
                🦇
              </div>
            </div>
          </div>
          {/* Centerpiece Rotating Gotham Bat-Signal Spotlight */}
          <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
            <div className="relative w-[340px] h-[340px] sm:w-[460px] sm:h-[460px] opacity-[0.14] flex items-center justify-center">
              <svg viewBox="0 0 320 320" className="theme-spin-slow absolute inset-0 w-full h-full">
                <circle cx="160" cy="160" r="144" fill="none" stroke="#facc15" strokeWidth="2.5" strokeDasharray="22 12" />
                <circle cx="160" cy="160" r="120" fill="none" stroke="#60a5fa" strokeWidth="1.5" strokeDasharray="6 10" />
              </svg>
              <svg viewBox="0 0 160 100" className="theme-aura-pulse w-48 sm:w-64 drop-shadow-[0_0_24px_rgba(250,204,21,0.7)]">
                <ellipse cx="80" cy="50" rx="72" ry="42" fill="#facc15" opacity="0.28" stroke="#facc15" strokeWidth="3" />
                <path
                  d="M24 48 C36 30 52 36 62 40 L70 22 L80 35 L90 22 L98 40 C108 36 124 30 136 48 C118 52 110 60 104 72 C96 60 88 64 80 80 C72 64 64 60 56 72 C50 60 42 52 24 48 Z"
                  fill="#facc15"
                />
              </svg>
            </div>
          </div>

          <div className="absolute bottom-16 md:bottom-2 left-2 w-8 h-8 border-b-2 border-l-2 border-amber-400/50" />
          <div className="absolute bottom-16 md:bottom-2 right-2 w-8 h-8 border-b-2 border-r-2 border-amber-400/50" />
        </>
      )}

      {/* ================================================================
          6. THƠ MỘNG HOA ANH ĐÀO: Chuông gió Furin treo lắc & Cánh hoa rơi
         ================================================================ */}
      {style === 'dreamy' && (
        <>
          <div className={`absolute ${topOffset} inset-x-0 flex justify-between px-6 md:px-14`}>
            <div className="theme-swing origin-top flex flex-col items-center opacity-85">
              <div className="w-[1.5px] h-5 bg-pink-300" />
              <div className="px-1.5 py-0.5 rounded-full bg-pink-50/90 border border-pink-300 text-xs shadow-md">
                🎐
              </div>
            </div>
            <div className="theme-swing origin-top flex flex-col items-center opacity-85" style={{ animationDelay: '0.9s' }}>
              <div className="w-[1.5px] h-5 bg-purple-300" />
              <div className="px-1.5 py-0.5 rounded-full bg-purple-50/90 border border-purple-300 text-xs shadow-md">
                🌸
              </div>
            </div>
          </div>
          {/* Centerpiece Rotating Dreamy Sakura & Crescent Moon Halo */}
          <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
            <div className="relative w-[320px] h-[320px] sm:w-[440px] sm:h-[440px] opacity-[0.18] flex items-center justify-center">
              <svg viewBox="0 0 300 300" className="theme-spin-slow absolute inset-0 w-full h-full">
                <circle cx="150" cy="150" r="134" fill="none" stroke="#f472b6" strokeWidth="2" strokeDasharray="10 8" />
                <circle cx="150" cy="150" r="112" fill="none" stroke="#c084fc" strokeWidth="1.5" strokeDasharray="4 6" />
                {[0, 72, 144, 216, 288].map((deg) => (
                  <text key={deg} x="150" y="34" textAnchor="middle" fontSize="22" transform={`rotate(${deg} 150 150)`}>
                    🌸
                  </text>
                ))}
              </svg>
              <div className="theme-aura-pulse text-6xl sm:text-7xl">🌙</div>
            </div>
          </div>

          {[14, 38, 64, 86].map((left, idx) => (
            <span
              key={idx}
              className="theme-snowflake absolute -top-6 opacity-55"
              style={{
                left: `${left}%`,
                fontSize: `${12 + (idx % 2) * 4}px`,
                animationDuration: `${9 + idx * 1.8}s`,
                animationDelay: `${idx * 1.1}s`,
              }}
            >
              🌸
            </span>
          ))}
        </>
      )}

      {/* ================================================================
          7. ĐẠO PHẬT THIỀN TỊNH: Đèn Lồng Hoa Sen treo lắc + Bánh Xe Pháp Luân xoay
         ================================================================ */}
      {style === 'lotus' && (
        <>
          <div className={`absolute ${topOffset} inset-x-0 flex justify-between px-5 md:px-14`}>
            <div className="theme-swing origin-top flex flex-col items-center opacity-85">
              <div className="w-[1.5px] h-6 bg-gradient-to-b from-amber-400 to-amber-600" />
              <div className="w-7 h-7 rounded-full bg-amber-950/90 border border-amber-400 flex items-center justify-center text-sm shadow-[0_0_14px_rgba(245,158,11,0.55)]">
                🪷
              </div>
            </div>
            <div className="theme-swing origin-top flex flex-col items-center opacity-85" style={{ animationDelay: '1s' }}>
              <div className="w-[1.5px] h-6 bg-gradient-to-b from-amber-400 to-amber-600" />
              <div className="w-7 h-7 rounded-full bg-amber-950/90 border border-amber-400 flex items-center justify-center text-sm shadow-[0_0_14px_rgba(245,158,11,0.55)]">
                ☸️
              </div>
            </div>
          </div>

          {/* Centerpiece Rotating Sacred Dharma Wheel & Golden Lotus */}
          <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
            <div className="relative w-[340px] h-[340px] sm:w-[460px] sm:h-[460px] md:w-[520px] md:h-[520px] opacity-[0.16] flex items-center justify-center">
              {/* Outer Rotating 8-Spoke Dharma Wheel */}
              <svg viewBox="0 0 320 320" className="theme-spin-slow absolute inset-0 w-full h-full">
                <circle cx="160" cy="160" r="146" fill="none" stroke="#f59e0b" strokeWidth="4" />
                <circle cx="160" cy="160" r="132" fill="none" stroke="#fbbf24" strokeWidth="1.5" strokeDasharray="8 6" />
                {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                  <g key={deg} transform={`rotate(${deg} 160 160)`}>
                    <line x1="160" y1="20" x2="160" y2="122" stroke="#f59e0b" strokeWidth="3" />
                    <circle cx="160" cy="14" r="5" fill="#fde047" />
                  </g>
                ))}
              </svg>
              {/* Counter-Rotating Lotus Petal Ring */}
              <svg viewBox="0 0 320 320" className="theme-spin-reverse absolute inset-0 w-full h-full">
                <circle cx="160" cy="160" r="88" fill="none" stroke="#fde047" strokeWidth="2" strokeDasharray="6 6" />
              </svg>
              <div className="theme-aura-pulse text-6xl sm:text-7xl drop-shadow-[0_0_24px_rgba(245,158,11,0.85)]">🪷</div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
