import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Megaphone,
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
        className="w-full sm:max-w-md bg-white border border-slate-200 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85dvh]"
      >
        {/* Header */}
        <div className="relative px-4 py-3.5 sm:px-5 bg-amber-50/80 border-b border-amber-200/70 shrink-0">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-500 text-white shadow-xs flex items-center justify-center shrink-0 mt-0.5">
                <Megaphone className="w-4 h-4" aria-hidden="true" />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                  <span className="text-[10px] font-semibold tracking-wider uppercase text-amber-800">
                    {config.badgeText}
                  </span>
                  {isPreview && (
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-white text-[9.5px] font-bold uppercase tracking-wide">
                      Pratinjau
                    </span>
                  )}
                </div>

                <h2
                  id="teacher-tools-info-title"
                  className="font-heading text-sm sm:text-base font-bold text-slate-900 tracking-tight leading-snug"
                >
                  {config.title}
                </h2>

                {config.subtitle && (
                  <p className="text-[11.5px] text-slate-600 mt-0.5 leading-snug">
                    {config.subtitle}
                  </p>
                )}
              </div>
            </div>

            {canDismissWithoutAck && (
              <button
                type="button"
                onClick={onAcknowledge}
                className="w-7 h-7 rounded-lg bg-white/90 hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                aria-label="Tutup papan informasi"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-5 space-y-3 overflow-y-auto flex-1">
          {/* Highlight Callout Box */}
          <div className="rounded-xl border border-amber-300/90 bg-amber-50/75 p-3 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-xs font-semibold text-amber-950 leading-relaxed">
              {config.highlightText}
            </p>
          </div>

          {/* Action Points */}
          {config.points.length > 0 && (
            <ul className="space-y-1.5">
              {config.points.map((point, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 rounded-lg bg-slate-50/80 border border-slate-200/80 px-3 py-2 text-xs text-slate-700 leading-snug"
                >
                  <span className="w-4.5 h-4.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    {idx + 1}
                  </span>
                  <span className="flex-1">{point}</span>
                </li>
              ))}
            </ul>
          )}

          {/* Optional Mandatory Confirmation Checkbox */}
          {config.requireAcknowledgeCheckbox && (
            <label
              className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition-colors select-none ${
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
                  className={`w-4.5 h-4.5 rounded border flex items-center justify-center transition-colors ${
                    isChecked
                      ? 'bg-emerald-700 border-emerald-700 text-white'
                      : 'bg-white border-slate-400 text-transparent'
                  }`}
                >
                  <Check className="w-3 h-3 stroke-[3]" />
                </span>
              </span>
              <span className="text-xs font-semibold leading-snug">
                {config.acknowledgeLabel}
              </span>
            </label>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 border-t border-slate-200 bg-slate-50/90 shrink-0">
          <button
            type="button"
            disabled={isButtonDisabled}
            onClick={onAcknowledge}
            className="w-full h-10 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-xs sm:text-[13px] font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer whitespace-nowrap"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{isPreview ? 'Tutup Pratinjau' : config.buttonLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
