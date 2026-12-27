import React, { useMemo } from 'react';
import {
  X,
  BarChart3,
  TrendingUp,
  Award,
  Users,
  CheckCircle2,
  AlertCircle,
  Download,
} from 'lucide-react';
import {
  AnalysisSubject,
  AnalysisSession,
} from '../../types/analysisTypes';
import { Student } from '../../services/studentStorage';
import { calculateSubjectSummaryStats } from '../../services/analysis/analysisCalculationService';
import { exportSingleSubjectToExcel } from '../../services/analysis/analysisExcelService';
import { useModalNavigation } from '../../utils/modalNavigation';

interface SubjectStatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: AnalysisSession;
  subject: AnalysisSubject;
  students: Student[];
}

export const SubjectStatsModal: React.FC<SubjectStatsModalProps> = ({
  isOpen,
  onClose,
  session,
  subject,
  students,
}) => {
  // Intercept phone back button so modal closes gracefully without leaving web
  useModalNavigation('subject-stats', isOpen, onClose);

  const stats = useMemo(() => {
    if (!isOpen) return null;
    return calculateSubjectSummaryStats(subject, students, session.kktp);
  }, [isOpen, subject, students, session.kktp]);

  if (!isOpen || !stats) return null;

  const handleExportSingle = () => {
    exportSingleSubjectToExcel(session, subject, students);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-slate-900/60 sm:items-center sm:justify-center sm:p-4 backdrop-blur-none sm:backdrop-blur-sm animate-[fadeIn_150ms_ease-out]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-5xl h-[100dvh] sm:h-auto sm:max-h-[92dvh] flex flex-col bg-white border-0 sm:border sm:border-slate-200/90 rounded-none sm:rounded-2xl shadow-xl overflow-hidden font-sans text-slate-800">
        {/* Header */}
        <div className="px-3.5 sm:px-5 py-2.5 sm:py-3 pt-[max(0.625rem,env(safe-area-inset-top))] bg-slate-50/90 border-b border-slate-200/80 flex items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-sky-100 border border-sky-200/90 flex items-center justify-center text-sky-600 shrink-0">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs sm:text-[13px] font-bold text-slate-900 truncate leading-tight">
                Statistik · {subject.subjectName}
              </h3>
              <p className="text-[11px] text-slate-500 truncate mt-0.5">
                Kelas {session.className} &bull; {subject.teacherName || session.teacherName || '-'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleExportSingle}
              className="h-8 sm:h-9 px-3 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
              title="Unduh Excel Khusus Mapel Ini"
            >
              <Download className="w-3.5 h-3.5 text-white shrink-0" />
              <span className="sm:hidden">Excel</span>
              <span className="hidden sm:inline">Unduh Excel</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Tutup statistik"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3 sm:p-4 space-y-3 overscroll-contain bg-slate-50/40">
          {/* Stats Grid Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
            <div className="bg-sky-50/70 border border-sky-200/80 rounded-xl px-3 py-2.5">
              <span className="text-[11px] text-sky-700 font-medium block truncate">
                Rata-rata Nilai
              </span>
              <span className="text-base sm:text-lg font-bold text-sky-800 tabular-nums leading-tight mt-0.5 block">
                {stats.averageGrade.toFixed(2)}
              </span>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-xl px-3 py-2.5">
              <span className="text-[11px] text-slate-500 font-medium block truncate">
                Tertinggi / Terendah
              </span>
              <span className="text-base sm:text-lg font-bold text-slate-800 tabular-nums leading-tight mt-0.5 block">
                <span className="text-emerald-700">{stats.highestGrade}</span>
                <span className="text-slate-300 mx-1">/</span>
                <span className="text-rose-700">{stats.lowestGrade}</span>
              </span>
            </div>

            <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl px-3 py-2.5">
              <span className="text-[11px] text-emerald-700 font-medium block truncate">
                Kelulusan
              </span>
              <span className="text-base sm:text-lg font-bold text-emerald-800 tabular-nums leading-tight mt-0.5 block">
                {stats.passedPercentage}%
              </span>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-xl px-3 py-2.5">
              <span className="text-[11px] text-slate-500 font-medium block truncate">
                Data Terisi
              </span>
              <span className="text-base sm:text-lg font-bold text-slate-800 tabular-nums leading-tight mt-0.5 block">
                {stats.completedStudents}{' '}
                <span className="text-[11px] text-slate-500 font-normal">/ {stats.totalStudents}</span>
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 pt-0.5">
            <h4 className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-sky-600" />
              Daya Serap per Nomor Soal
            </h4>
            <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-medium">
              <span className="flex items-center gap-1 text-emerald-700">
                <span className="w-2 h-2 rounded-full bg-emerald-500" /> &gt;70% Mudah
              </span>
              <span className="flex items-center gap-1 text-amber-700">
                <span className="w-2 h-2 rounded-full bg-amber-500" /> 50–70% Sedang
              </span>
              <span className="flex items-center gap-1 text-rose-700">
                <span className="w-2 h-2 rounded-full bg-rose-500" /> &lt;50% Sulit
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {stats.itemAnalysis.map((item) => {
              const pct = item.percentage;
              let barColor = 'bg-emerald-500';
              let textColor = 'text-emerald-700';
              if (pct < 50) {
                barColor = 'bg-rose-500';
                textColor = 'text-rose-700';
              } else if (pct <= 70) {
                barColor = 'bg-amber-500';
                textColor = 'text-amber-700';
              }

              return (
                <div
                  key={item.label}
                  className="p-2.5 sm:p-3 rounded-xl bg-white border border-slate-200/90"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-xs font-medium text-slate-800 truncate">{item.label}</span>
                    <span className={`text-[11px] font-semibold tabular-nums shrink-0 ${textColor}`}>
                      {item.correctCount} ({pct}%)
                    </span>
                  </div>

                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${barColor} transition-all duration-300`}
                      style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-3.5 sm:px-5 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] bg-slate-50/90 border-t border-slate-200/80 flex items-center justify-between gap-2.5 shrink-0">
          <span className="text-[11px] text-slate-500 tabular-nums">
            KKTP <strong className="font-semibold text-slate-700">{session.kktp}</strong> &bull; Skor Maks{' '}
            <strong className="font-semibold text-slate-700">{subject.maxScore}</strong>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer transition-colors shrink-0"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
