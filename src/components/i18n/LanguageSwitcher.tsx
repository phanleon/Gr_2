import React, { useState, useRef, useEffect } from 'react';
import { Globe, Check, ChevronDown } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { SUPPORTED_LANGUAGES } from '../../i18n/languages';

interface LanguageSwitcherProps {
  variant?: 'compact' | 'grid' | 'sidebar';
  align?: 'left' | 'right';
  className?: string;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  variant = 'compact',
  align = 'right',
  className = '',
}) => {
  const { language, setLanguage, langMeta, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  // Grid variant for Mobile Profile card (2x3 touch-friendly grid)
  if (variant === 'grid') {
    return (
      <div data-no-translate="true" className={`space-y-2.5 ${className}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <Globe className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-100">{t('profile.language')}</div>
              <div className="text-[10px] text-slate-400">{t('profile.languageHint')}</div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
            {langMeta.flag} {langMeta.shortCode}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {SUPPORTED_LANGUAGES.map((item) => {
            const active = item.code === language;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => setLanguage(item.code)}
                className={`flex items-center justify-between px-3 py-2.5 rounded-xl border text-left transition active:scale-[0.98] ${
                  active
                    ? 'bg-sky-500/20 border-sky-400/60 text-white shadow-sm'
                    : 'bg-slate-900/70 border-slate-700/70 text-slate-300 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center space-x-2 min-w-0">
                  <span className="text-base leading-none shrink-0">{item.flag}</span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{item.nativeName}</div>
                    <div className="text-[9px] text-slate-400 truncate">{item.shortCode}</div>
                  </div>
                </div>
                {active && <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // Sidebar variant for Desktop RoomSidebar
  if (variant === 'sidebar') {
    return (
      <div ref={containerRef} data-no-translate="true" className={`relative ${className}`}>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 text-xs font-semibold text-slate-200 transition"
          title={t('common.selectLanguage')}
        >
          <span className="flex items-center space-x-2 min-w-0">
            <Globe className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="truncate">
              {langMeta.flag} {langMeta.nativeName}
            </span>
          </span>
          <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>

        {open && (
          <div className="absolute bottom-full left-0 right-0 mb-2 z-[70] bg-slate-900/98 backdrop-blur-xl border border-slate-700 rounded-2xl p-1.5 shadow-2xl space-y-0.5">
            {SUPPORTED_LANGUAGES.map((item) => {
              const active = item.code === language;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => {
                    setLanguage(item.code);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-semibold transition ${
                    active
                      ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center space-x-2">
                    <span className="text-sm leading-none">{item.flag}</span>
                    <span>{item.nativeName}</span>
                  </span>
                  {active && <Check className="w-3.5 h-3.5 text-sky-400" />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // Default: Compact pill for Login top-right & Mobile/Desktop headers
  return (
    <div ref={containerRef} data-no-translate="true" className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="h-9 px-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-100 text-xs font-bold flex items-center space-x-1.5 shadow-sm active:scale-95 transition"
        title={t('common.selectLanguage')}
      >
        <span className="text-sm leading-none">{langMeta.flag}</span>
        <span>{langMeta.shortCode}</span>
        <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          className={`absolute top-full mt-2 z-[80] w-48 bg-slate-900/98 backdrop-blur-xl border border-slate-700/90 rounded-2xl p-1.5 shadow-2xl space-y-0.5 ${
            align === 'left' ? 'left-0' : 'right-0'
          }`}
        >
          <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center space-x-1.5">
            <Globe className="w-3 h-3 text-sky-400" />
            <span>{t('common.selectLanguage')}</span>
          </div>
          {SUPPORTED_LANGUAGES.map((item) => {
            const active = item.code === language;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => {
                  setLanguage(item.code);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-semibold transition ${
                  active
                    ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40'
                    : 'text-slate-200 hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center space-x-2">
                  <span className="text-sm leading-none">{item.flag}</span>
                  <span>{item.nativeName}</span>
                </span>
                {active && <Check className="w-3.5 h-3.5 text-sky-400" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
