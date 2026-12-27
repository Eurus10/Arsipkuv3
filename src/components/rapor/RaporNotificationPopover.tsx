import React, { useEffect, useRef } from 'react';
import {
  Bell,
  AlertTriangle,
  Info,
  CheckCircle2,
  AlertCircle,
  X,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';

export interface RaporNotificationItem {
  id: string;
  type: 'warning' | 'info' | 'success' | 'alert';
  title: string;
  subtitle?: string;
  description: string;
  timestamp?: string;
  classId?: string;
  actionLabel?: string;
}

interface RaporNotificationPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: RaporNotificationItem[];
  onSelectNotification?: (item: RaporNotificationItem) => void;
}

export const RaporNotificationPopover: React.FC<RaporNotificationPopoverProps> = ({
  isOpen,
  onClose,
  notifications,
  onSelectNotification,
}) => {
  const popoverRef = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        onClose();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const actionItemsCount = notifications.filter((n) => n.type !== 'success').length;

  return (
    <>
      <div
        className="sm:hidden fixed inset-0 bg-slate-900/20 backdrop-blur-[1px] z-40"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={popoverRef}
        className="fixed inset-x-3 top-[66px] sm:inset-auto sm:absolute sm:right-0 sm:top-full sm:mt-2.5 w-auto sm:w-[356px] max-w-full rounded-2xl border border-slate-200 bg-white shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Popover Header */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-3 border-b border-slate-200 bg-slate-50/80">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
              <Bell className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-[13px] font-bold text-slate-900 tracking-tight">Notifikasi</h3>
                {actionItemsCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-[10px] font-bold text-rose-600">
                    {actionItemsCount} Info
                  </span>
                )}
              </div>
              <p className="text-[10px] text-slate-500 font-normal truncate">Kelengkapan nilai &amp; informasi sistem</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            title="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

      {/* Notification Items List */}
      <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-100 custom-scrollbar">
        {notifications.length === 0 ? (
          <div className="py-10 px-4 text-center">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto mb-2.5">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <p className="text-xs font-semibold text-slate-800">Semua Terkendali</p>
            <p className="text-[11px] text-slate-500 font-normal mt-0.5 max-w-xs mx-auto">
              Tidak ada peringatan nilai atau kendala pengisian rapor yang memerlukan perhatian.
            </p>
          </div>
        ) : (
          notifications.map((item) => {
            const isAction = item.type !== 'success';

            return (
              <div
                key={item.id}
                onClick={() => onSelectNotification?.(item)}
                className={`p-3.5 transition-colors ${
                  onSelectNotification ? 'cursor-pointer hover:bg-slate-50' : ''
                } ${isAction ? 'bg-amber-50/20' : ''}`}
              >
                <div className="flex items-start gap-3">
                  {/* Icon Indicator */}
                  <div className="shrink-0 mt-0.5">
                    {item.type === 'alert' && (
                      <div className="w-7 h-7 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
                        <AlertCircle className="w-3.5 h-3.5" />
                      </div>
                    )}
                    {item.type === 'warning' && (
                      <div className="w-7 h-7 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
                        <AlertTriangle className="w-3.5 h-3.5" />
                      </div>
                    )}
                    {item.type === 'info' && (
                      <div className="w-7 h-7 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600">
                        <Info className="w-3.5 h-3.5" />
                      </div>
                    )}
                    {item.type === 'success' && (
                      <div className="w-7 h-7 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </div>
                    )}
                  </div>

                  {/* Text Details */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-800 tracking-tight truncate">
                        {item.title}
                      </p>
                      {item.timestamp && (
                        <span className="text-[10px] text-slate-400 shrink-0 font-normal">
                          {item.timestamp}
                        </span>
                      )}
                    </div>

                    {item.subtitle && (
                      <p className="text-[11px] font-medium text-emerald-600 mt-0.5">
                        {item.subtitle}
                      </p>
                    )}

                    <p className="text-xs text-slate-600 font-normal leading-relaxed mt-1">
                      {item.description}
                    </p>
                  </div>

                  {onSelectNotification && isAction && (
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 self-center" />
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Popover Footer */}
      <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-200 text-center">
        <p className="text-[10px] text-slate-500 font-normal">
          Dihitung otomatis berdasarkan data penilaian aktual.
        </p>
      </div>
      </div>
    </>
  );
};
