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
      <div className="w-full sm:max-w-6xl h-[100dvh] sm:h-auto sm:max-h-[92dvh] flex flex-col bg-white border-0 sm:border sm:border-slate-200/90 rounded-none sm:rounded-3xl shadow-2xl overflow-hidden font-sans text-slate-800">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3 sm:py-4 pt-[max(0.625rem,env(safe-area-inset-top))] bg-slate-50/90 border-b border-slate-200/80 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-700 shadow-xs shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs uppercase tracking-wider text-amber-700 font-semibold">
                  Rekapitulasi Nilai Ujian
                </span>
                <span className="text-[10px] bg-slate-200/70 border border-slate-300 text-slate-700 px-2.5 py-0.5 rounded-full font-semibold">
                  Kelas {session.className} &bull; {session.examType}
                </span>
              </div>
              <h3 className="text-sm sm:text-lg font-bold text-slate-900 truncate">
                Leger &amp; Capaian Hasil Analisis Butir Soal
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExport}
              className="px-3.5 sm:px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm ring-1 ring-amber-300/60 active:scale-98 cursor-pointer transition-all"
              title="Unduh Excel Lengkap"
            >
              <Download className="w-4 h-4 text-white shrink-0" />
              <span className="sm:hidden">Unduh Excel</span>
              <span className="hidden sm:inline">Unduh Excel Lengkap</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-all cursor-pointer shadow-xs"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content (Summary Cards + Rekap Table together so mobile table never gets squished) */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3 sm:p-6 space-y-4 bg-slate-50/40 overscroll-contain">
          {/* Stats Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
            <div className="bg-sky-50/70 border border-sky-200/80 rounded-2xl p-3 sm:p-3.5 shadow-xs">
              <span className="text-[10px] text-sky-700 uppercase tracking-wider font-semibold block">
                Rata-rata Kelas
              </span>
              <span className="text-lg sm:text-2xl font-bold text-sky-800 tabular-nums">
                {rekap.totalClassAverage.toFixed(2)}
              </span>
            </div>

            <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-3 sm:p-3.5 shadow-xs">
              <span className="text-[10px] text-emerald-700 uppercase tracking-wider font-semibold block">
                Siswa Tuntas (&ge; {session.kktp})
              </span>
              <span className="text-lg sm:text-2xl font-bold text-emerald-800 tabular-nums">
                {rekap.totalPassedStudents}{' '}
                <span className="text-xs text-slate-500 font-normal">/ {sortedStudents.length}</span>
              </span>
            </div>

            <div className="bg-rose-50/70 border border-rose-200/80 rounded-2xl p-3 sm:p-3.5 shadow-xs">
              <span className="text-[10px] text-rose-700 uppercase tracking-wider font-semibold block">
                Siswa Remidi (&lt; {session.kktp})
              </span>
              <span className="text-lg sm:text-2xl font-bold text-rose-800 tabular-nums">
                {rekap.totalFailedStudents}{' '}
                <span className="text-xs text-slate-500 font-normal">/ {sortedStudents.length}</span>
              </span>
            </div>

            <div className="bg-purple-50/70 border border-purple-200/80 rounded-2xl p-3 sm:p-3.5 shadow-xs">
              <span className="text-[10px] text-purple-700 uppercase tracking-wider font-semibold block">
                Total Mata Pelajaran
              </span>
              <span className="text-lg sm:text-2xl font-bold text-purple-800 tabular-nums">
                {session.subjects.length} Mapel
              </span>
            </div>
          </div>

          {/* Rekap Table with Sticky Student Column */}
          <div className="border border-slate-200/90 rounded-2xl overflow-x-auto shadow-xs bg-white">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100/90 text-slate-700 border-b border-slate-200/90 font-semibold">
                  <th className="py-3 px-2.5 w-9 text-center font-semibold sticky left-0 z-20 bg-slate-100">No</th>
                  <th className="py-3 px-3 min-w-[155px] sm:min-w-[190px] font-semibold sticky left-9 z-20 bg-slate-100 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">
                    Nama Peserta Didik
                  </th>
                  {session.subjects.map((subj) => (
                    <th
                      key={subj.subjectId}
                      className="py-3 px-3 text-center min-w-[96px] font-semibold text-slate-700"
                    >
                      <div className="truncate max-w-[120px]" title={subj.subjectName}>
                        {subj.subjectName}
                      </div>
                    </th>
                  ))}
                  <th className="py-3 px-3 text-center w-24 font-bold text-sky-800 bg-sky-50">
                    Rata-Rata
                  </th>
                  <th className="py-3 px-3 text-center w-20 font-semibold text-emerald-700">
                    Lulus
                  </th>
                  <th className="py-3 px-3 text-center w-20 font-semibold text-rose-700">
                    Remidi
                  </th>
                  <th className="py-3 px-3 text-center w-24 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {rekap.rows.map((row, idx) => {
                  const isPassed = row.overallStatus === 'L';
                  return (
                    <tr key={row.studentId} className="hover:bg-slate-50 transition-colors group">
                      <td className="py-2.5 px-2.5 text-center text-slate-400 font-mono sticky left-0 z-10 bg-white group-hover:bg-slate-50">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-800 min-w-[155px] sm:min-w-[190px] sticky left-9 z-10 bg-white group-hover:bg-slate-50 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">
                        {row.studentName}
                      </td>
                      {session.subjects.map((subj) => {
                        const grade = row.grades[subj.subjectId];
                        return (
                          <td
                            key={subj.subjectId}
                            className="py-2.5 px-3 text-center tabular-nums"
                          >
                            {grade !== null && grade !== undefined ? (
                              <span
                                className={`font-medium ${
                                  grade >= session.kktp ? 'text-slate-800' : 'text-rose-600 font-semibold'
                                }`}
                              >
                                {grade.toFixed(1)}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="py-2.5 px-3 text-center font-bold text-sky-700 bg-sky-50/50 tabular-nums">
                        {row.averageGrade.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-center text-emerald-700 font-semibold tabular-nums">
                        {row.passedCount}
                      </td>
                      <td className="py-2.5 px-3 text-center text-rose-700 font-semibold tabular-nums">
                        {row.failedCount}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-md text-[10px] font-semibold uppercase border ${
                            isPassed
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                              : 'bg-rose-100 text-rose-800 border-rose-200'
                          }`}
                        >
                          {isPassed ? 'TUNTAS' : 'REMIDI'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {/* Bottom Averages */}
              <tfoot>
                <tr className="bg-slate-100/90 text-slate-800 border-t-2 border-slate-200 font-semibold">
                  <td colSpan={2} className="py-3 px-3 text-right uppercase tracking-wider text-[11px] sticky left-0 z-10 bg-slate-100 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">
                    Rata-rata Mapel:
                  </td>
                  {session.subjects.map((subj) => {
                    const avg = rekap.subjectAverages[subj.subjectId] || 0;
                    return (
                      <td key={subj.subjectId} className="py-3 px-3 text-center text-sky-800 font-mono">
                        {avg > 0 ? avg.toFixed(2) : '-'}
                      </td>
                    );
                  })}
                  <td className="py-3 px-3 text-center text-sky-800 font-bold text-sm bg-sky-100/60">
                    {rekap.totalClassAverage.toFixed(2)}
                  </td>
                  <td className="py-3 px-3 text-center text-emerald-700 font-bold">
                    {rekap.totalPassedStudents}
                  </td>
                  <td className="py-3 px-3 text-center text-rose-700 font-bold">
                    {rekap.totalFailedStudents}
                  </td>
                  <td className="py-3 px-3 text-center text-[11px] text-slate-600 font-semibold">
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
        <div className="px-4 sm:px-6 py-3 sm:py-3.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-slate-50/90 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 shrink-0">
          <span className="text-xs text-slate-600">
            KKTP Standar: <strong className="font-semibold text-slate-800">{session.kktp}</strong> &bull; Guru / Walas:{' '}
            <strong className="font-semibold text-slate-800">{session.teacherName || '-'}</strong>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer transition-all shadow-xs"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
