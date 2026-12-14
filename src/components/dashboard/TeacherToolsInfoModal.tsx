import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  Megaphone,
  ShieldAlert,
  X,
} from 'lucide-react';
import { TeacherInfoBoardConfig } from '../../services/teacherInfoBoardService';

interface TeacherToolsInfoModalProps {
  isOpen: boolean;
  config: TeacherInfoBoardConfig;
  onAcknowledge: () => void;
  isPreview?: boolean;
}

export const TeacherToolsInfoModal: React.FC<TeacherToolsInfoModalProps> = ({
  isOpen,
  config,
  onAcknowledge,
  isPreview = false,
}) => {
  const [isChecked, setIsChecked] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setIsChecked(false);
    }
  }, [isOpen]);

  const canDismissWithoutAck = isPreview || !config.requireAcknowledgeCheckbox;

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && canDismissWithoutAck) {
        onAcknowledge();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, canDismissWithoutAck, onAcknowledge]);

  if (!isOpen) return null;

  const isButtonDisabled =
    !isPreview && config.requireAcknowledgeCheckbox && !isChecked;

  return (
    <div
      className="fixed inset-0 z-[92] flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/65 backdrop-blur-xs animate-fadeIn font-sans"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && canDismissWithoutAck) {
          onAcknowledge();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="teacher-tools-info-title"
        className="w-full sm:max-w-xl bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[88vh]"
      >
        {/* Header */}
        <div className="relative px-5 py-4 sm:px-6 sm:py-5 bg-gradient-to-br from-amber-50 via-white to-emerald-50/60 border-b border-amber-200/70 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-amber-500 text-white shadow-sm flex items-center justify-center shrink-0 mt-0.5">
                <Megaphone className="w-5 h-5" aria-hidden="true" />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="text-[10.5px] sm:text-[11px] font-extrabold tracking-wider uppercase text-amber-800">
                    {config.badgeText}
                  </span>
                  {isPreview && (
                    <span className="px-2 py-0.5 rounded-md bg-slate-800 text-white text-[10px] font-bold uppercase tracking-wide">
                      Mode Pratinjau Admin
                    </span>
                  )}
                </div>

                <h2
                  id="teacher-tools-info-title"
                  className="font-heading text-base sm:text-xl font-extrabold text-slate-900 tracking-tight leading-snug"
                >
                  {config.title}
                </h2>

                {config.subtitle && (
                  <p className="text-xs sm:text-[13px] text-slate-600 mt-1 leading-relaxed">
                    {config.subtitle}
                  </p>
                )}
              </div>
            </div>

            {canDismissWithoutAck && (
              <button
                type="button"
                onClick={onAcknowledge}
                className="w-8 h-8 rounded-xl bg-white/90 hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                aria-label="Tutup papan informasi"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {/* Highlight Callout Box */}
          <div className="rounded-2xl border-2 border-amber-300/90 bg-amber-50/85 p-3.5 sm:p-4 flex items-start gap-3">
            <div className="w-8 h-8 rounded-xl bg-amber-100 border border-amber-300 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
              <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            </div>
            <p className="text-xs sm:text-[13.5px] font-semibold text-amber-950 leading-relaxed">
              {config.highlightText}
            </p>
          </div>

          {/* Action Points */}
          {config.points.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 px-0.5">
                <ShieldAlert className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>Yang Perlu Bapak/Ibu Lakukan</span>
              </div>

              <ul className="space-y-2">
                {config.points.map((point, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-3 rounded-xl border border-slate-200/90 bg-slate-50/60 px-3.5 py-2.5 text-xs sm:text-[13px] text-slate-700 leading-relaxed"
                  >
                    <span className="w-5 h-5 rounded-md bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      {idx + 1}
                    </span>
                    <span className="flex-1">{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Optional Mandatory Confirmation Checkbox */}
          {config.requireAcknowledgeCheckbox && (
            <label
              className={`flex items-start gap-3 rounded-2xl border p-3.5 cursor-pointer transition-colors select-none ${
                isChecked
                  ? 'border-emerald-400 bg-emerald-50/80 text-emerald-950'
                  : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
              }`}
            >
              <span className="relative flex items-center justify-center shrink-0 mt-0.5">
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={(e) => setIsChecked(e.target.checked)}
                  className="sr-only"
                />
                <span
                  className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                    isChecked
                      ? 'bg-emerald-700 border-emerald-700 text-white'
                      : 'bg-white border-slate-400 text-transparent'
                  }`}
                >
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                </span>
              </span>
              <span className="text-xs sm:text-[13px] font-semibold leading-snug">
                {config.acknowledgeLabel}
              </span>
            </label>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-t border-slate-200 bg-slate-50/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2 text-[11px] sm:text-xs text-slate-500">
            <Download className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>Simpan salinan file di HP, Laptop, atau Google Drive pribadi.</span>
          </div>

          <button
            type="button"
            disabled={isButtonDisabled}
            onClick={onAcknowledge}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{isPreview ? 'Tutup Pratinjau' : config.buttonLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
