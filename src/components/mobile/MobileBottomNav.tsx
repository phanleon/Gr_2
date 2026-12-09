import React from 'react';
import {
  Building2,
  Newspaper,
  MessageSquare,
  LayoutGrid,
  User,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export type MobileTabId = 'feed' | 'chat' | 'hub' | 'rooms' | 'profile';

interface MobileBottomNavProps {
  activeTab: MobileTabId;
  onSelectTab: (tab: MobileTabId) => void;
  canAccessAdmin?: boolean;
  unreadBadge?: number;
  unreadHubBadge?: number;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
  unreadBadge = 0,
  unreadHubBadge = 0,
}) => {
  const { t } = useLanguage();
  const tabs: Array<{
    id: MobileTabId;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
    dotOnly?: boolean;
  }> = [
    { id: 'feed', label: t('nav.feed'), icon: Newspaper },
    { id: 'chat', label: t('nav.chat'), icon: MessageSquare, badge: unreadBadge },
    { id: 'hub', label: t('nav.hub'), icon: LayoutGrid, badge: unreadHubBadge, dotOnly: true },
    { id: 'rooms', label: t('nav.rooms'), icon: Building2 },
    { id: 'profile', label: t('nav.profile'), icon: User },
  ];

  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-900/95 backdrop-blur-lg border-t border-slate-700 pb-safe shadow-2xl"
    >
      <div className="grid grid-cols-5 h-16 px-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`relative flex flex-col items-center justify-center min-h-[44px] min-w-[44px] rounded-xl mx-0.5 my-1 transition ${
                isActive
                  ? 'text-sky-400 bg-slate-800/90'
                  : 'text-slate-400 active:bg-slate-800/50'
              }`}
            >
              <div className="relative">
                <Icon className={`w-5 h-5 ${isActive ? 'text-sky-400' : 'text-slate-400'}`} />
                {tab.badge && tab.badge > 0 ? (
                  tab.dotOnly ? (
                    <span className="absolute -top-0.5 -right-1 flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500" />
                    </span>
                  ) : (
                    <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                      {tab.badge > 9 ? '9+' : tab.badge}
                    </span>
                  )
                ) : null}
              </div>
              <span className={`text-[10px] mt-1 font-semibold ${isActive ? 'text-sky-400' : 'text-slate-400'}`}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
