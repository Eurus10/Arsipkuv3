import React, { useEffect } from 'react';
import {
  X,
  BookOpen,
  ExternalLink,
  BookOpenCheck,
  ArrowRight,
  Settings2,
  GraduationCap,
} from 'lucide-react';
import { ExamUploadConfig } from '../types';

interface RaporTypeSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  isAdmin?: boolean;
  examConfig?: ExamUploadConfig;
  onSelectRaporSts: () => void;
  onSelectRaporAgama: () => void;
  onOpenEditLinkModal?: () => void;
}

export const RaporTypeSelectionModal: React.FC<RaporTypeSelectionModalProps> = ({
  isOpen,
  onClose,
  isAdmin = false,
  examConfig,
  onSelectRaporSts,
  onSelectRaporAgama,
  onOpenEditLinkModal,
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

  const customWebLinkUrl = (examConfig?.customWebLinkUrl || '').trim();
  const customWebLinkTitle =
    (examConfig?.customWebLinkTitle || '').trim() || 'Rapor Semester Akhir';

  const handleOpenExternalErapor = () => {
    if (customWebLinkUrl) {
      let finalUrl = customWebLinkUrl;
      if (!/^https?:\/\//i.test(finalUrl)) {
        finalUrl = 'https://' + finalUrl;
      }
      window.open(finalUrl, '_blank', 'noopener,noreferrer');
      onClose();
      return;
    }

    if (isAdmin && onOpenEditLinkModal) {
      onClose();
      onOpenEditLinkModal();
      return;
    }

    window.alert(
      'Link Rapor Semester Akhir belum diatur oleh Admin. Silakan hubungi Admin sekolah.'
    );
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn font-sans"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rapor-type-modal-title"
        className="w-full max-w-3xl bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="px-5 py-4 sm:px-6 sm:py-5 border-b border-slate-200/80 flex items-center justify-between gap-4 bg-slate-50/70">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="rapor-type-modal-title"
                className="font-heading text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate"
              >
                Pilih Jenis Rapor
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                Pilih modul penilaian atau tautan rapor yang ingin Anda buka
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Tutup pilihan jenis rapor"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3 Pilihan Rapor */}
        <div className="p-4 sm:p-6 overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-4 items-stretch">
            {/* 1. Rapor Tengah Semester */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                onClose();
                onSelectRaporSts();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onClose();
                  onSelectRaporSts();
                }
              }}
              className="group flex flex-col justify-between p-4 sm:p-5 rounded-2xl border border-slate-200 hover:border-amber-400 bg-white hover:bg-amber-50/30 transition-all duration-150 cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-700 flex items-center justify-center shrink-0">
                    <BookOpen className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <span className="text-[11px] font-semibold text-amber-800">
                    Internal Aplikasi
                  </span>
                </div>

                <h3 className="font-heading text-sm sm:text-[15px] font-bold text-slate-900 group-hover:text-amber-900 transition-colors">
                  Rapor Tengah Semester
                </h3>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  Input nilai formatif, sumatif tengah semester (STS), karakter, leger, &amp; cetak rapor.
                </p>
              </div>

              <div className="pt-4 mt-4 border-t border-slate-100">
                <span className="w-full py-2 px-3 rounded-xl bg-amber-50 group-hover:bg-amber-600 border border-amber-200 group-hover:border-amber-600 text-amber-900 group-hover:text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap">
                  <span>Buka Rapor STS</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </div>

            {/* 2. Rapor Semester Akhir (Link e-Rapor) */}
            <div
              role="button"
              tabIndex={0}
              onClick={handleOpenExternalErapor}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleOpenExternalErapor();
                }
              }}
              className="group flex flex-col justify-between p-4 sm:p-5 rounded-2xl border border-slate-200 hover:border-sky-400 bg-white hover:bg-sky-50/30 transition-all duration-150 cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200/80 text-sky-700 flex items-center justify-center shrink-0">
                    <ExternalLink className="w-5 h-5" aria-hidden="true" />
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-sky-800">
                      Link Eksternal
                    </span>
                    {isAdmin && onOpenEditLinkModal && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onClose();
                          onOpenEditLinkModal();
                        }}
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-sky-100 text-slate-500 hover:text-sky-800 border border-slate-200 transition-colors cursor-pointer"
                        title="Atur Link Rapor Semester Akhir"
                        aria-label="Atur Link Rapor Semester Akhir"
                      >
                        <Settings2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <h3 className="font-heading text-sm sm:text-[15px] font-bold text-slate-900 group-hover:text-sky-900 transition-colors">
                  Link Rapor Semester Akhir
                </h3>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  {customWebLinkUrl
                    ? `Akses portal ${customWebLinkTitle} untuk pengisian rapor semester akhir.`
                    : 'Tautan portal e-Rapor semester akhir (tautan belum diatur Admin).'}
                </p>
              </div>

              <div className="pt-4 mt-4 border-t border-slate-100">
                <span className="w-full py-2 px-3 rounded-xl bg-sky-50 group-hover:bg-sky-600 border border-sky-200 group-hover:border-sky-600 text-sky-900 group-hover:text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap">
                  <span>{customWebLinkUrl ? 'Buka Link e-Rapor' : isAdmin ? 'Atur Link Sekarang' : 'Link Belum Diatur'}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </span>
              </div>
            </div>

            {/* 3. Rapor Agama */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                onClose();
                onSelectRaporAgama();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onClose();
                  onSelectRaporAgama();
                }
              }}
              className="group flex flex-col justify-between p-4 sm:p-5 rounded-2xl border border-slate-200 hover:border-emerald-400 bg-white hover:bg-emerald-50/35 transition-all duration-150 cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 flex items-center justify-center shrink-0">
                    <BookOpenCheck className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-800">
                    Cetak A4 Resmi
                  </span>
                </div>

                <h3 className="font-heading text-sm sm:text-[15px] font-bold text-slate-900 group-hover:text-emerald-900 transition-colors">
                  Rapor Agama
                </h3>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  Tahfidz Juz 30, Do&apos;a Harian, Ibadah &apos;Amaliyah, Surah Pilihan, &amp; Hadits Pilihan.
                </p>
              </div>

              <div className="pt-4 mt-4 border-t border-slate-100">
                <span className="w-full py-2 px-3 rounded-xl bg-emerald-50 group-hover:bg-emerald-700 border border-emerald-200 group-hover:border-emerald-700 text-emerald-900 group-hover:text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap">
                  <span>Buka Rapor Agama</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
