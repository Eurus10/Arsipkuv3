import React, { useMemo } from 'react';
import {
  X,
  FileSpreadsheet,
  Download,
  Award,
  Users,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
} from 'lucide-react';
import { AnalysisSession } from '../../types/analysisTypes';
import { Student } from '../../services/studentStorage';
import { calculateSessionRekap } from '../../services/analysis/analysisCalculationService';
import { exportAnalysisProjectToExcel } from '../../services/analysis/analysisExcelService';
import { useModalNavigation } from '../../utils/modalNavigation';

interface SessionRekapModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: AnalysisSession;
  students: Student[];
}

export const SessionRekapModal: React.FC<SessionRekapModalProps> = ({
  isOpen,
  onClose,
  session,
  students,
}) => {
  // Intercept phone back button so modal closes gracefully without leaving web
  useModalNavigation('session-rekap', isOpen, onClose);

  const sortedStudents = useMemo(() => {
    return [...students].sort((a, b) =>
      a.name.localeCompare(b.name, 'id', { sensitivity: 'base' })
    );
  }, [students]);

  const rekap = useMemo(() => {
    if (!isOpen) return null;
    return calculateSessionRekap(session, sortedStudents);
  }, [isOpen, session, sortedStudents]);

  if (!isOpen || !rekap) return null;

  const handleExport = () => {
    exportAnalysisProjectToExcel(session, sortedStudents);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-slate-900/60 sm:items-center sm:justify-center sm:p-4 backdrop-blur-none sm:backdrop-blur-sm animate-[fadeIn_150ms_ease-out]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-6xl h-[100dvh] sm:h-auto sm:max-h-[92dvh] flex flex-col bg-white border-0 sm:border sm:border-slate-200/90 rounded-none sm:rounded-2xl shadow-xl overflow-hidden font-sans text-slate-800">
        {/* Header */}
        <div className="px-3.5 sm:px-5 py-2.5 sm:py-3 pt-[max(0.625rem,env(safe-area-inset-top))] bg-slate-50/90 border-b border-slate-200/80 flex items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-100 border border-amber-200/90 flex items-center justify-center text-amber-700 shrink-0">
              <Award className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs sm:text-[13px] font-bold text-slate-900 truncate leading-tight">
                Rekap Leger Kelas {session.className}
              </h3>
              <p className="text-[11px] text-slate-500 truncate mt-0.5 tabular-nums">
                {session.examType} &bull; {session.subjects.length} Mapel &bull; KKTP {session.kktp}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleExport}
              className="h-8 sm:h-9 px-3 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-semibold text-xs flex items-center gap-1.5 shadow-2xs active:scale-[0.98] cursor-pointer transition-colors"
              title="Unduh Excel Lengkap"
            >
              <Download className="w-3.5 h-3.5 text-white shrink-0" />
              <span className="sm:hidden">Excel</span>
              <span className="hidden sm:inline">Unduh Excel</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Tutup rekap"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3 sm:p-4 space-y-3 bg-slate-50/40 overscroll-contain">
          {/* Stats Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
            <div className="bg-sky-50/70 border border-sky-200/80 rounded-xl px-3 py-2.5">
              <span className="text-[11px] text-sky-700 font-medium block truncate">
                Rata-rata Kelas
              </span>
              <span className="text-base sm:text-lg font-bold text-sky-800 tabular-nums leading-tight mt-0.5 block">
                {rekap.totalClassAverage.toFixed(2)}
              </span>
            </div>

            <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl px-3 py-2.5">
              <span className="text-[11px] text-emerald-700 font-medium block truncate">
                Tuntas (&ge; {session.kktp})
              </span>
              <span className="text-base sm:text-lg font-bold text-emerald-800 tabular-nums leading-tight mt-0.5 block">
                {rekap.totalPassedStudents}{' '}
                <span className="text-[11px] text-slate-500 font-normal">/ {sortedStudents.length}</span>
              </span>
            </div>

            <div className="bg-rose-50/70 border border-rose-200/80 rounded-xl px-3 py-2.5">
              <span className="text-[11px] text-rose-700 font-medium block truncate">
                Remidi (&lt; {session.kktp})
              </span>
              <span className="text-base sm:text-lg font-bold text-rose-800 tabular-nums leading-tight mt-0.5 block">
                {rekap.totalFailedStudents}{' '}
                <span className="text-[11px] text-slate-500 font-normal">/ {sortedStudents.length}</span>
              </span>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-xl px-3 py-2.5">
              <span className="text-[11px] text-slate-500 font-medium block truncate">
                Total Mapel
              </span>
              <span className="text-base sm:text-lg font-bold text-slate-800 tabular-nums leading-tight mt-0.5 block">
                {session.subjects.length} <span className="text-[11px] text-slate-500 font-normal">Mapel</span>
              </span>
            </div>
          </div>

          {/* Rekap Table with Sticky Student Column */}
          <div className="border border-slate-200/90 rounded-xl overflow-x-auto bg-white">
            <table className="w-full text-left border-collapse text-[11px] sm:text-xs">
              <thead>
                <tr className="bg-slate-100/90 text-slate-700 border-b border-slate-200/90 font-semibold">
                  <th className="py-2 px-2 w-8 text-center font-semibold sticky left-0 z-20 bg-slate-100">No</th>
                  <th className="py-2 px-2.5 min-w-[140px] sm:min-w-[180px] font-semibold sticky left-8 z-20 bg-slate-100 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">
                    Nama Siswa
                  </th>
                  {session.subjects.map((subj) => (
                    <th
                      key={subj.subjectId}
                      className="py-2 px-2.5 text-center min-w-[84px] font-semibold text-slate-700"
                    >
                      <div className="truncate max-w-[110px]" title={subj.subjectName}>
                        {subj.subjectName}
                      </div>
                    </th>
                  ))}
                  <th className="py-2 px-2.5 text-center w-20 font-semibold text-sky-800 bg-sky-50">
                    Rata-Rata
                  </th>
                  <th className="py-2 px-2 text-center w-16 font-semibold text-emerald-700">
                    Lulus
                  </th>
                  <th className="py-2 px-2 text-center w-16 font-semibold text-rose-700">
                    Remidi
                  </th>
                  <th className="py-2 px-2.5 text-center w-20 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {rekap.rows.map((row, idx) => {
                  const isPassed = row.overallStatus === 'L';
                  return (
                    <tr key={row.studentId} className="hover:bg-slate-50 transition-colors group">
                      <td className="py-2 px-2 text-center text-slate-400 tabular-nums sticky left-0 z-10 bg-white group-hover:bg-slate-50">
                        {idx + 1}
                      </td>
                      <td className="py-2 px-2.5 font-medium text-slate-800 min-w-[140px] sm:min-w-[180px] sticky left-8 z-10 bg-white group-hover:bg-slate-50 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">
                        {row.studentName}
                      </td>
                      {session.subjects.map((subj) => {
                        const grade = row.grades[subj.subjectId];
                        return (
                          <td
                            key={subj.subjectId}
                            className="py-2 px-2.5 text-center tabular-nums"
                          >
                            {grade !== null && grade !== undefined ? (
                              <span
                                className={
                                  grade >= session.kktp ? 'text-slate-700 font-medium' : 'text-rose-600 font-semibold'
                                }
                              >
                                {grade.toFixed(1)}
                              </span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="py-2 px-2.5 text-center font-semibold text-sky-700 bg-sky-50/40 tabular-nums">
                        {row.averageGrade.toFixed(2)}
                      </td>
                      <td className="py-2 px-2 text-center text-emerald-700 font-medium tabular-nums">
                        {row.passedCount}
                      </td>
                      <td className="py-2 px-2 text-center text-rose-700 font-medium tabular-nums">
                        {row.failedCount}
                      </td>
                      <td className="py-2 px-2.5 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                            isPassed
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {isPassed ? 'Tuntas' : 'Remidi'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {/* Bottom Averages */}
              <tfoot>
                <tr className="bg-slate-100/90 text-slate-800 border-t border-slate-200 font-semibold">
                  <td colSpan={2} className="py-2.5 px-2.5 text-right text-[11px] text-slate-600 sticky left-0 z-10 bg-slate-100 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">
                    Rata-rata Mapel
                  </td>
                  {session.subjects.map((subj) => {
                    const avg = rekap.subjectAverages[subj.subjectId] || 0;
                    return (
                      <td key={subj.subjectId} className="py-2.5 px-2.5 text-center text-sky-800 tabular-nums">
                        {avg > 0 ? avg.toFixed(2) : '-'}
                      </td>
                    );
                  })}
                  <td className="py-2.5 px-2.5 text-center text-sky-800 font-bold bg-sky-100/60 tabular-nums">
                    {rekap.totalClassAverage.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-2 text-center text-emerald-700 tabular-nums">
                    {rekap.totalPassedStudents}
                  </td>
                  <td className="py-2.5 px-2 text-center text-rose-700 tabular-nums">
                    {rekap.totalFailedStudents}
                  </td>
                  <td className="py-2.5 px-2.5 text-center text-[11px] text-slate-600 tabular-nums">
                    {sortedStudents.length > 0
                      ? `${Math.round((rekap.totalPassedStudents / sortedStudents.length) * 100)}% Lulus`
                      : '-'}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div className="px-3.5 sm:px-5 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] bg-slate-50/90 border-t border-slate-200/80 flex items-center justify-between gap-2.5 shrink-0">
          <span className="text-[11px] text-slate-500 truncate">
            Wali Kelas: <strong className="font-semibold text-slate-700">{session.teacherName || '-'}</strong>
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
