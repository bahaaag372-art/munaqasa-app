import React, { useEffect } from 'react';
import {
  ChevronLeft,
  ClipboardList,
  History,
  LifeBuoy,
  MessageSquare,
  Settings,
  User,
  X,
} from 'lucide-react';
import type { CustomerSubView } from './CustomerFlow';

interface CustomerNavDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  isGuest: boolean;
  displayName: string;
  city: string;
  district: string;
  activeSubView: CustomerSubView;
  openRequestsCount: number;
  messagesCount: number;
  historyCount: number;
  onOpenSettingsTab: (tab: 'profile' | 'support') => void;
  onSelectSubView: (subView: CustomerSubView) => void;
}

export const CustomerNavDrawer: React.FC<CustomerNavDrawerProps> = ({
  isOpen,
  onClose,
  isGuest,
  displayName,
  city,
  district,
  activeSubView,
  openRequestsCount,
  messagesCount,
  historyCount,
  onOpenSettingsTab,
  onSelectSubView,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const navItems: Array<{
    id: string;
    label: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    iconToneClass: string;
    active: boolean;
    badge?: number;
    testId: string;
    onClick: () => void;
  }> = [
    {
      id: 'account_settings',
      label: 'الإعدادات والحساب',
      subtitle: 'الملف الشخصي والمنطقة وتفضيلات الإشعارات',
      icon: Settings,
      iconToneClass: 'bg-slate-100 text-slate-700 group-hover:bg-slate-900 group-hover:text-white',
      active: false,
      testId: 'drawer-item-settings',
      onClick: () => {
        onClose();
        onOpenSettingsTab('profile');
      },
    },
    {
      id: 'active_requests',
      label: 'الطلبات النشطة والعروض الواردة',
      subtitle: 'متابعة العداد الزمني ومقارنة عروض التجار',
      icon: ClipboardList,
      iconToneClass:
        'bg-emerald-50 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white',
      active: activeSubView === 'active_requests',
      badge: !isGuest && openRequestsCount > 0 ? openRequestsCount : undefined,
      testId: 'drawer-item-active-requests',
      onClick: () => {
        onClose();
        onSelectSubView('active_requests');
      },
    },
    {
      id: 'messages',
      label: 'المحادثات',
      subtitle: 'الرسائل المباشرة والمحمية مع التجار',
      icon: MessageSquare,
      iconToneClass: 'bg-sky-50 text-sky-700 group-hover:bg-sky-600 group-hover:text-white',
      active: activeSubView === 'messages',
      badge: !isGuest && messagesCount > 0 ? messagesCount : undefined,
      testId: 'drawer-item-messages',
      onClick: () => {
        onClose();
        onSelectSubView('messages');
      },
    },
    {
      id: 'history',
      label: 'سجل الطلبات السابقة',
      subtitle: 'الصفقات المكتملة وأرقام التجار والتقييمات',
      icon: History,
      iconToneClass: 'bg-amber-50 text-amber-700 group-hover:bg-amber-600 group-hover:text-white',
      active: activeSubView === 'history',
      badge: !isGuest && historyCount > 0 ? historyCount : undefined,
      testId: 'drawer-item-history',
      onClick: () => {
        onClose();
        onSelectSubView('history');
      },
    },
    {
      id: 'support',
      label: 'مركز المساعدة والدعم',
      subtitle: 'تقديم شكوى أو اقتراح والتواصل مع الإدارة',
      icon: LifeBuoy,
      iconToneClass:
        'bg-emerald-50 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white',
      active: false,
      testId: 'drawer-item-support',
      onClick: () => {
        onClose();
        onOpenSettingsTab('support');
      },
    },
  ];

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="قائمة الزبون الجانبية"
      data-testid="customer-nav-drawer"
      className="fixed inset-0 z-50 flex justify-start"
    >
      {/* Backdrop overlay (closes drawer on outside click) */}
      <div
        aria-hidden="true"
        data-testid="customer-drawer-backdrop"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs transition-opacity"
      />

      {/* Right-side Slide-Over Panel (start side in RTL = right) */}
      <aside className="relative z-10 flex h-full w-80 max-w-[85vw] flex-col border-l border-slate-200 bg-white shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
              <User className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold text-slate-900">
                {isGuest ? 'وضع التصفح الحر' : displayName || 'حساب الزبون'}
              </div>
              <div className="truncate text-[11px] font-medium text-slate-500">
                {city}
                {district ? ` · ${district}` : ''}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق القائمة الجانبية"
            data-testid="customer-drawer-close"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav aria-label="أقسام حساب الزبون" className="flex-1 space-y-2 overflow-y-auto p-4">
          <div className="px-1 pb-1 text-[11px] font-bold text-slate-400">
            التنقل السريع
          </div>

          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={item.testId}
                onClick={item.onClick}
                className={`group flex w-full items-center gap-3 rounded-2xl border p-3 text-right transition-all ${
                  item.active
                    ? 'border-emerald-500 bg-emerald-50/70 shadow-2xs'
                    : 'border-slate-200/80 bg-white hover:border-emerald-400 hover:bg-slate-50/80'
                }`}
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                    item.active ? 'bg-emerald-600 text-white' : item.iconToneClass
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-extrabold text-slate-900">
                      {item.label}
                    </span>
                    {typeof item.badge === 'number' && (
                      <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 px-1.5 font-mono-tabular text-[10px] font-extrabold text-white">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                    {item.subtitle}
                  </p>
                </div>

                <ChevronLeft className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:-translate-x-0.5 group-hover:text-emerald-700" />
              </button>
            );
          })}
        </nav>

        {/* Subtle Footer */}
        <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-[11px] text-slate-500">
          منصة <strong className="font-extrabold text-slate-800">مناقصة</strong> · طلبات وعروض موثوقة
        </div>
      </aside>
    </div>
  );
};
