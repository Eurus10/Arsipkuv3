import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Sparkles,
  BookOpen,
  Plus,
  Download,
  FolderUp,
  Settings2,
  Trash2,
  BarChart3,
  CheckCircle2,
  Clock3,
  Users,
  User,
  RotateCcw,
  GraduationCap,
  Send,
  Printer,
  AlertCircle,
  MessageSquare,
  ArrowRightLeft,
  ArrowRight,
  Copy,
  Check,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  X,
} from 'lucide-react';
import {
  AnalysisSession,
  AnalysisSubject,
} from '../../types/analysisTypes';
import { Student, DEFAULT_SCHOOL_NAME } from '../../services/studentStorage';
import { MasterClass } from '../../data/masterExamData';
import { calculateSubjectSummaryStats } from '../../services/analysis/analysisCalculationService';
import { exportAnalysisProjectToExcel } from '../../services/analysis/analysisExcelService';
import { createTransferCode } from '../../services/analysis/analysisTransferService';
import { SendToPakZakiModal } from './SendToPakZakiModal';
import { AnalysisSubmissionChatModal } from './AnalysisSubmissionChatModal';
import {
  subscribeToAnalysisSubmissions,
  getLocalAnalysisSubmissions,
} from '../../services/analysisSubmissionService';
import { getActiveTeacherSession } from '../../services/teacherStorage';
import { AnalysisSubmissionItem } from '../../types/analysisSubmissionTypes';

interface SessionDashboardProps {
  session: AnalysisSession;
  masterClasses: MasterClass[];
  students: Student[];
  onAddSubject: () => void;
  onEditSubjectConfig: (subject: AnalysisSubject) => void;
  onOpenStudentInput: (subject: AnalysisSubject) => void;
  onOpenSubjectStats: (subject: AnalysisSubject) => void;
  onOpenRekap: () => void;
  onOpenImport: () => void;
  onResetSession: () => void;
  onDeleteSubject: (subjectId: string) => void;
  onSwitchClass?: (classId: string) => void;
}

export const SessionDashboard: React.FC<SessionDashboardProps> = ({
  session,
  masterClasses,
  students,
  onAddSubject,
  onEditSubjectConfig,
  onOpenStudentInput,
  onOpenSubjectStats,
  onOpenRekap,
  onOpenImport,
  onResetSession,
  onDeleteSubject,
  onSwitchClass,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showAllSubjects, setShowAllSubjects] = useState<boolean>(false);
  const [isSessionSettingsOpen, setIsSessionSettingsOpen] = useState<boolean>(false);
  const [isSendToPakZakiOpen, setIsSendToPakZakiOpen] = useState<boolean>(false);
  const [isChatModalOpen, setIsChatModalOpen] = useState<boolean>(false);
  const [transferCodeData, setTransferCodeData] = useState<{ code: string; expiresAt: string } | null>(null);
  const [isGeneratingCode, setIsGeneratingCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [submissions, setSubmissions] = useState<AnalysisSubmissionItem[]>(() =>
    getLocalAnalysisSubmissions()
  );

  const handleGenerateTransferCode = async () => {
    setIsGeneratingCode(true);
    try {
      const res = await createTransferCode(session);
      setTransferCodeData(res);
    } catch (err: any) {
      alert('Gagal membuat kode tarik: ' + (err?.message || 'Error'));
    } finally {
      setIsGeneratingCode(false);
    }
  };

  React.useEffect(() => {
    const unsubscribe = subscribeToAnalysisSubmissions((items) => {
      setSubmissions(items);
    });
    return () => unsubscribe();
  }, []);

  const classSubmission = useMemo(() => {
    const activeTeacher = getActiveTeacherSession();
    const currentName = (activeTeacher?.name || session.teacherName || '').trim().toLowerCase();
    const currentId = (activeTeacher?.id || '').trim().toLowerCase();

    return submissions.find((s) => {
      const matchClass =
        s.classId.toLowerCase().includes(session.classId.toLowerCase()) &&
        (!s.examType || s.examType.toLowerCase() === session.examType.toLowerCase());
      if (!matchClass) return false;

      // Prioritize active teacher if available
      if (currentId && s.teacherId) {
        return s.teacherId.toLowerCase() === currentId;
      }
      if (currentName && s.teacherName) {
        const subTeacher = s.teacherName.toLowerCase();
        return subTeacher.includes(currentName) || currentName.includes(subTeacher);
      }
      return true;
    });
  }, [submissions, session.classId, session.examType, session.teacherName]);

  // Filter students for the active class & school
  const classStudents = students.filter(
    (s) =>
      s.classId.toLowerCase() === session.classId.toLowerCase() &&
      (!session.schoolName || (s.schoolName || DEFAULT_SCHOOL_NAME).toLowerCase() === session.schoolName.toLowerCase())
  );
  const totalStudents =
    classStudents.length > 0 ? classStudents.length : session.studentSnapshot.length || 0;

  const handleExportAll = () => {
    const studentsToUse = classStudents.length > 0 ? classStudents : (session.studentSnapshot as Student[]);
    exportAnalysisProjectToExcel(session, studentsToUse);
  };

  // Memoize statistik ringkasan per mapel agar tidak menghitung ulang berulang kali
  const subjectStatsMap = useMemo(() => {
    const map = new Map<string, { stats: ReturnType<typeof calculateSubjectSummaryStats>; progressPct: number }>();
    const studentsToUse = classStudents.length > 0 ? classStudents : (session.studentSnapshot as Student[]);
    session.subjects.forEach((subj) => {
      const stats = calculateSubjectSummaryStats(subj, studentsToUse, session.kktp);
      const progressPct =
        stats.totalStudents > 0
          ? Math.round((stats.completedStudents / stats.totalStudents) * 100)
          : 0;
      map.set(subj.subjectId, { stats, progressPct });
    });
    return map;
  }, [session.subjects, classStudents, session.kktp, session.studentSnapshot]);

  const visibleSubjects = showAllSubjects
    ? session.subjects
    : session.subjects.slice(0, 3);

  return (
    <div className="space-y-3 animate-[fadeIn_150ms_ease-out] font-sans text-slate-800">
      {/* 1. IDENTITY CARD */}
      <div className="relative bg-white border border-slate-200/90 rounded-2xl p-3.5 sm:p-4 shadow-xs overflow-hidden">
        {/* Subtle top-right green accent */}
        <div className="pointer-events-none absolute -top-6 -right-6 w-28 h-20 rounded-full bg-emerald-100/50 blur-2xl" />

        {/* Top Row: Guru + Mode/Exam/Year badges */}
        <div className="relative flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-700 shrink-0">
              <User className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <span className="inline-block text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md leading-none">
                Wali Kelas
              </span>
              <h3 className="text-[13px] sm:text-sm font-bold text-slate-900 truncate mt-1">
                {session.teacherName || 'Wali Kelas'}
              </h3>
            </div>
          </div>

          <span className="px-2 py-1 rounded-full bg-slate-100 border border-slate-200 text-[10.5px] font-semibold text-slate-600 tabular-nums shrink-0">
            {session.examType} · {session.schoolYear}
          </span>
        </div>

        {/* Bottom 2-Col Split: Kelas & Jumlah Siswa */}
        <div className="relative pt-2.5 grid grid-cols-2 divide-x divide-slate-200/80 items-center">
          <div className="flex items-center gap-2 pr-2 min-w-0">
            <div className="w-8 h-8 rounded-full bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-700 shrink-0">
              <GraduationCap className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="block text-[10.5px] font-medium text-slate-500 truncate leading-tight">
                Kelas
              </span>
              <span className="block text-xs sm:text-[13px] font-bold text-slate-900 truncate">
                Kelas {session.className}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 pl-3 min-w-0">
            <div className="w-8 h-8 rounded-full bg-amber-50 border border-amber-200/80 flex items-center justify-center text-amber-600 shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="block text-[10.5px] font-medium text-slate-500 truncate leading-tight">
                Jumlah Siswa
              </span>
              <span className="block text-xs sm:text-[13px] font-bold text-slate-900 truncate tabular-nums">
                {totalStudents} Siswa
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* COMPACT STATUS BANNER DARI PAK ZAKI */}
      {classSubmission && (
        <div className="animate-[fadeIn_150ms_ease-out]">
          {classSubmission.status === 'revisi' && (
            <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 space-y-2.5 shadow-2xs">
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-amber-900">
                    Ada Catatan Revisi dari Pak Zaki
                  </p>
                  <p className="text-xs text-slate-700 mt-0.5 leading-relaxed">
                    &quot;{classSubmission.adminNote || 'Coba dicek lagi ya kelengkapan skor siswanya.'}&quot;
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setIsChatModalOpen(true)}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-amber-100/60 border border-amber-300 text-amber-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Chat {classSubmission.messages?.length ? `(${classSubmission.messages.length})` : ''}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsSendToPakZakiOpen(true)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Kirim Ulang</span>
                </button>
              </div>
            </div>
          )}

          {classSubmission.status === 'telah_diprint' && (
            <div className="bg-cyan-50 border border-cyan-200 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Printer className="w-4 h-4 text-cyan-700 shrink-0" />
                <span className="text-xs font-bold text-cyan-900 truncate">
                  Sudah Diprint Pak Zaki
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsChatModalOpen(true)}
                className="px-2.5 py-1 rounded-lg bg-white border border-cyan-200 text-cyan-800 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <MessageSquare className="w-3 h-3" />
                <span>Chat</span>
              </button>
            </div>
          )}

          {classSubmission.status === 'disetujui' && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="text-xs font-bold text-emerald-900 truncate">
                  Sudah Disetujui Pak Zaki
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsChatModalOpen(true)}
                className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-emerald-800 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <MessageSquare className="w-3 h-3" />
                <span>Chat</span>
              </button>
            </div>
          )}

          {classSubmission.status === 'menunggu' && (
            <div className="bg-sky-50 border border-sky-200 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Clock3 className="w-4 h-4 text-sky-700 shrink-0" />
                <span className="text-xs font-bold text-sky-900 truncate">
                  Lagi Dicek Pak Zaki
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsChatModalOpen(true)}
                className="px-2.5 py-1 rounded-lg bg-white border border-sky-200 text-sky-800 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <MessageSquare className="w-3 h-3" />
                <span>Chat</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* 2. PRIMARY ACTIONS: 2 TOMBOL SEJAJAR DALAM 1 BARIS */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onAddSubject}
          className="w-full min-h-[46px] sm:min-h-[52px] py-2 px-2.5 sm:px-3.5 rounded-xl sm:rounded-2xl bg-gradient-to-r from-[#0B8A53] to-[#057343] hover:from-[#097A49] hover:to-[#04643A] active:scale-[0.99] text-white flex items-center justify-between gap-1.5 sm:gap-2.5 shadow-sm cursor-pointer transition-all"
        >
          <div className="flex items-center gap-2 min-w-0 text-left">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-white/20 border border-white/25 flex items-center justify-center shrink-0">
              <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white" />
            </div>
            <div className="min-w-0">
              <span className="block text-[11.5px] sm:text-[13px] font-bold tracking-tight leading-tight truncate">
                <span className="sm:hidden">Tambah Mapel</span>
                <span className="hidden sm:inline">Tambah Mapel Baru</span>
              </span>
              <span className="hidden sm:block text-[10px] font-medium text-emerald-100 leading-tight truncate mt-0.5">
                Buat mapel untuk input nilai
              </span>
            </div>
          </div>
          <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-white/85 hidden sm:block" />
        </button>

        <button
          type="button"
          onClick={handleExportAll}
          className="w-full min-h-[46px] sm:min-h-[52px] py-2 px-2.5 sm:px-3.5 rounded-xl sm:rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 active:scale-[0.99] text-white flex items-center justify-between gap-1.5 sm:gap-2.5 shadow-sm cursor-pointer transition-all"
          title="Unduh semua mapel kelas ini ke 1 file Excel agar arsip aman di perangkat Anda"
        >
          <div className="flex items-center gap-2 min-w-0 text-left">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-white/20 border border-white/25 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white" />
            </div>
            <div className="min-w-0">
              <span className="block text-[11.5px] sm:text-[13px] font-bold tracking-tight leading-tight truncate">
                <span className="sm:hidden">Unduh Excel</span>
                <span className="hidden sm:inline">Unduh File Excel (.xlsx)</span>
              </span>
              <span className="hidden sm:block text-[10px] font-medium text-amber-100 leading-tight truncate mt-0.5">
                Simpan cadangan ke perangkat
              </span>
            </div>
          </div>
          <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-white/85 hidden sm:block" />
        </button>
      </div>

      {/* 3. 3-COLUMN QUICK ACTION ROW */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={onOpenImport}
          className="py-2.5 px-1.5 sm:px-2.5 rounded-xl bg-[#F0FBF5] hover:bg-[#E2F7EC] border border-[#CBEEDF] active:scale-[0.98] text-slate-800 flex flex-col items-center justify-center gap-1 text-center transition-all cursor-pointer"
          title="Masukkan file Excel nilai dari guru mapel ke kelas ini"
        >
          <FolderUp className="w-4 h-4 text-emerald-700" />
          <span className="text-[11px] font-semibold leading-tight truncate max-w-full">
            Buka Excel
          </span>
        </button>

        <button
          type="button"
          onClick={() => setIsSendToPakZakiOpen(true)}
          className="py-2.5 px-1.5 sm:px-2.5 rounded-xl bg-[#F0FBF5] hover:bg-[#E2F7EC] border border-[#CBEEDF] active:scale-[0.98] text-slate-800 flex flex-col items-center justify-center gap-1 text-center transition-all cursor-pointer"
          title="Kirim analisis kelas ini ke Pak Zaki"
        >
          <Send className="w-4 h-4 text-emerald-700" />
          <span className="text-[11px] font-semibold leading-tight truncate max-w-full">
            Kirim Admin
          </span>
        </button>

        <button
          type="button"
          onClick={handleGenerateTransferCode}
          disabled={isGeneratingCode}
          className="py-2.5 px-1.5 sm:px-2.5 rounded-xl bg-[#F0FBF5] hover:bg-[#E2F7EC] border border-[#CBEEDF] active:scale-[0.98] text-slate-800 flex flex-col items-center justify-center gap-1 text-center transition-all cursor-pointer disabled:opacity-50"
          title="Buat kode 6-digit untuk lanjut kerja di HP atau laptop lain"
        >
          <ArrowRightLeft className="w-4 h-4 text-emerald-700" />
          <span className="text-[11px] font-semibold leading-tight truncate max-w-full">
            {isGeneratingCode ? 'Proses...' : 'Pindah HP'}
          </span>
        </button>
      </div>

      {/* 4. 2-COLUMN SECONDARY ACTION ROW */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onOpenRekap}
          className="h-10 px-3 rounded-xl bg-[#FFF9EC] hover:bg-[#FFF2D6] border border-[#FBE3B3] active:scale-[0.98] text-slate-900 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
        >
          <BarChart3 className="w-4 h-4 text-amber-600 shrink-0" />
          <span className="truncate">Rekap Kelas</span>
        </button>

        <button
          type="button"
          onClick={() => setIsSessionSettingsOpen(true)}
          className="h-10 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 active:scale-[0.98] text-slate-900 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
        >
          <Settings2 className="w-4 h-4 text-slate-600 shrink-0" />
          <span className="truncate">Atur Kelas &amp; Soal</span>
        </button>
      </div>

      {/* 5. BOTTOM EXPANDABLE LIST CARD: DAFTAR MAPEL KELAS INI */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 sm:p-4 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[13px] sm:text-sm font-bold text-slate-900 truncate">
            Daftar Mapel Kelas Ini
          </h3>
          <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10.5px] font-semibold tabular-nums shrink-0">
            {session.subjects.length} Mapel
          </span>
        </div>

        {session.subjects.length === 0 ? (
          <div className="border-2 border-dashed border-slate-200 rounded-2xl p-6 text-center flex flex-col items-center justify-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-800">
                Belum Ada Mapel di Kelas Ini
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Silakan klik Tambah Mapel untuk mulai input nilai, atau buka file Excel yang sudah ada.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={onAddSubject}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Mapel</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-2">
              {visibleSubjects.map((subj) => {
                const item = subjectStatsMap.get(subj.subjectId);
                const stats = item?.stats || {
                  totalStudents: 0,
                  completedStudents: 0,
                  averageGrade: 0,
                  highestGrade: 0,
                  lowestGrade: 0,
                  passedCount: 0,
                  failedCount: 0,
                  passedPercentage: 0,
                  itemAnalysis: [],
                };
                const progressPct = item?.progressPct ?? 0;
                const isCompleted =
                  stats.totalStudents > 0 &&
                  stats.completedStudents >= stats.totalStudents;

                return (
                  <button
                    key={subj.subjectId}
                    type="button"
                    onClick={() => onOpenStudentInput(subj)}
                    className={`w-full text-left rounded-xl border p-3 flex items-center justify-between gap-2.5 transition-all cursor-pointer ${
                      isCompleted
                        ? 'bg-[#F1FBF6] border-[#BBEAD2] hover:border-emerald-400'
                        : 'bg-white border-slate-200 hover:border-emerald-300 hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="block text-xs sm:text-[13px] font-bold text-slate-900 truncate">
                        {subj.subjectName}
                      </span>
                      <span className="block text-[11px] text-slate-500 truncate mt-0.5">
                        {subj.teacherName || session.teacherName || '-'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isCompleted ? (
                        <span className="px-2 py-0.5 rounded-full bg-[#D8F5E5] text-[#047857] text-[11px] font-semibold inline-flex items-center gap-1">
                          <Check className="w-3 h-3 stroke-[2.5]" />
                          <span>Selesai</span>
                        </span>
                      ) : (
                        <div className="text-right space-y-1">
                          <span className="block text-[11px] font-bold text-slate-700 tabular-nums">
                            {stats.completedStudents} / {stats.totalStudents} ({progressPct}%)
                          </span>
                          <div className="w-16 sm:w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-600 rounded-full transition-all"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>
                      )}
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </div>
                  </button>
                );
              })}
            </div>

            {session.subjects.length > 3 && (
              <button
                type="button"
                onClick={() => setShowAllSubjects((prev) => !prev)}
                className="w-full py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer transition-all"
              >
                <span>
                  {showAllSubjects
                    ? 'Tutup Sebagian'
                    : 'Lihat Semua Mapel'}
                </span>
                {showAllSubjects ? (
                  <ChevronUp className="w-4 h-4 text-slate-500" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500" />
                )}
              </button>
            )}

            <div className="pt-1 flex justify-center">
              <button
                type="button"
                onClick={onAddSubject}
                className="h-9 px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/90 active:scale-[0.98] text-emerald-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Tambah mata pelajaran baru ke kelas ini"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Tambah Mapel Baru</span>
              </button>
            </div>
          </>
        )}
      </div>

      {typeof document !== 'undefined' &&
        createPortal(
          <>
            {/* MODAL PENGATURAN KELAS & SOAL WALI KELAS */}
            {isSessionSettingsOpen && (
              <div
                className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-none sm:backdrop-blur-sm animate-[fadeIn_150ms_ease-out] font-sans"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setIsSessionSettingsOpen(false);
                }}
              >
                <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl sm:rounded-3xl shadow-xl max-h-[88dvh] flex flex-col overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        Atur Kelas &amp; Soal
                      </h3>
                      <p className="text-xs text-slate-500">
                        Kelas {session.className} · {session.examType} · KKTP {session.kktp}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsSessionSettingsOpen(false)}
                      className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4">
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => {
                          setIsSessionSettingsOpen(false);
                          onResetSession();
                        }}
                        className="w-full p-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100/80 border border-slate-200 text-left flex items-center justify-between gap-3 cursor-pointer transition-all"
                      >
                        <div className="flex items-center gap-3">
                          <RotateCcw className="w-4 h-4 text-slate-600 shrink-0" />
                          <div>
                            <span className="block text-sm font-bold text-slate-900">
                              Pindah Kelas / Buat Ujian Baru
                            </span>
                            <span className="block text-xs text-slate-500">
                              Buka analisis kelas lain atau mulai ujian baru (data lama aman)
                            </span>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </button>
                    </div>

                    {session.subjects.length > 0 ? (
                      <div className="space-y-2 pt-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="block text-xs font-semibold text-slate-700">
                            Atur Jumlah &amp; Bobot Soal per Mapel ({session.subjects.length})
                          </span>
                        </div>
                        <div className="space-y-2">
                          {session.subjects.map((subj) => (
                            <div
                              key={subj.subjectId}
                              className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                            >
                              <div className="min-w-0">
                                <span className="block text-xs font-semibold text-slate-900 truncate">
                                  {subj.subjectName}
                                </span>
                                <span className="block text-[11px] text-slate-500 truncate tabular-nums">
                                  {subj.config.pgCount} PG (×{subj.config.pgWeight}) · {subj.config.isianCount} Isian (×{subj.config.isianWeight}) · {subj.config.cCount} {subj.config.cType || 'Uraian'} (×{subj.config.cWeight})
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsSessionSettingsOpen(false);
                                    onOpenSubjectStats(subj);
                                  }}
                                  className="p-2 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 text-emerald-700 cursor-pointer"
                                  title="Statistik butir soal"
                                >
                                  <BarChart3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsSessionSettingsOpen(false);
                                    onEditSubjectConfig(subj);
                                  }}
                                  className="px-2.5 py-2 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-700 hover:text-emerald-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                                  title="Ubah jumlah soal PG/Isian/Uraian & bobot"
                                >
                                  <Settings2 className="w-3.5 h-3.5" />
                                  <span>Soal &amp; Bobot</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (confirmDeleteId === subj.subjectId) {
                                      onDeleteSubject(subj.subjectId);
                                      setConfirmDeleteId(null);
                                    } else {
                                      setConfirmDeleteId(subj.subjectId);
                                      setTimeout(() => setConfirmDeleteId(null), 3000);
                                    }
                                  }}
                                  className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                                    confirmDeleteId === subj.subjectId
                                      ? 'bg-rose-600 border-rose-600 text-white text-[11px] font-semibold px-2.5'
                                      : 'bg-white hover:bg-rose-50 border-slate-200 hover:border-rose-200 text-rose-600'
                                  }`}
                                  title="Hapus mapel"
                                >
                                  {confirmDeleteId === subj.subjectId ? (
                                    'Yakin?'
                                  ) : (
                                    <Trash2 className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                        Tambahkan mata pelajaran terlebih dahulu untuk mengatur jumlah soal PG, Isian, Uraian, dan bobot nilainya.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Modal Kirim ke Pak Zaki */}
            <SendToPakZakiModal
              isOpen={isSendToPakZakiOpen}
              onClose={() => setIsSendToPakZakiOpen(false)}
              submissionType="session"
              subjectName={
                session.subjects.length > 0
                  ? session.subjects.map((s) => s.subjectName).join(', ')
                  : 'Rekap Analisis Kelas'
              }
              classId={session.classId}
              className={`Kelas ${session.className}`}
              examType={session.examType}
              schoolYear={session.schoolYear}
              teacherName={session.teacherName}
              kktp={session.kktp}
              totalStudents={totalStudents}
              completedStudents={
                session.subjects.reduce(
                  (acc, subj) => acc + Object.keys(subj.studentResults || {}).length,
                  0
                )
              }
              payload={{
                session,
                students: classStudents,
              }}
            />

            {/* Analysis Submission Chat / Discussion Modal for Walas */}
            {classSubmission && (
              <AnalysisSubmissionChatModal
                isOpen={isChatModalOpen}
                onClose={() => setIsChatModalOpen(false)}
                submission={classSubmission}
                currentUserRole="guru"
                currentUserName={
                  getActiveTeacherSession()?.name ||
                  session.teacherName ||
                  `Wali Kelas ${session.className}`
                }
              />
            )}

            {/* ====================================================
                MODAL KODE TARIK ANALISIS (PINDAH HP ↔ LAPTOP)
                ==================================================== */}
            {transferCodeData && (
              <div
                className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-none sm:backdrop-blur-md animate-[fadeIn_150ms_ease-out]"
                onClick={(e) => {
                  if (e.target === e.currentTarget) {
                    setTransferCodeData(null);
                    setCopiedCode(false);
                  }
                }}
              >
                <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6 shadow-2xl text-slate-800 space-y-4 max-h-[90dvh] overflow-y-auto overscroll-contain">
                  {/* Header */}
                  <div className="flex items-start justify-between pb-3 border-b border-slate-100 gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-2xl bg-sky-50 border border-sky-200 text-sky-600 flex items-center justify-center shrink-0 shadow-xs">
                        <ArrowRightLeft className="w-5 h-5 stroke-[2.2]" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-slate-900 tracking-tight">
                          Pindah HP / Laptop
                        </h3>
                        <p className="text-xs text-slate-500 font-medium">
                          Kelas {session.className} • {session.examType}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setTransferCodeData(null);
                        setCopiedCode(false);
                      }}
                      className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer transition-all"
                      title="Tutup"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Display Box for 6-Digit Code */}
                  <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-b from-sky-50/70 to-slate-50 border-2 border-sky-200/90 text-center space-y-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-sky-900">
                      Masukkan Kode 6-Digit Ini di HP / Laptop Lain
                    </p>

                    {/* Big spaced 6-digit number */}
                    <div className="py-2.5 px-4 bg-white rounded-2xl border border-sky-200/80 shadow-xs inline-block">
                      <span className="font-mono text-3xl sm:text-4xl font-bold text-sky-600 tracking-[0.35em] pl-[0.35em] select-all">
                        {transferCodeData.code}
                      </span>
                    </div>

              {/* Copy Button */}
              <div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(transferCodeData.code);
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 2500);
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-xs ${
                    copiedCode
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white hover:bg-sky-50 text-sky-700 border border-sky-200'
                  }`}
                >
                  {copiedCode ? (
                    <>
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>✓ Kode Berhasil Disalin!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin Kode</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 3 Step Instruction Guide */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs">
              <p className="font-bold text-slate-800 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Cara Buka di HP / Laptop Lain:</span>
              </p>
              <ol className="list-decimal list-inside space-y-1 text-slate-600 text-[11px] font-medium leading-relaxed">
                <li>Buka menu Analisis Soal di HP / laptop tujuan.</li>
                <li>
                  Klik kartu <strong className="text-slate-800">&quot;Buka / Pindah HP&quot;</strong> di menu atas.
                </li>
                <li>
                  Pilih tab <strong className="text-sky-700">&quot;Tarik Kode&quot;</strong> lalu masukkan 6 digit angka di atas.
                </li>
              </ol>
            </div>

            {/* Meta info: Expiry & light payload */}
            <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium px-1">
              <span className="flex items-center gap-1 text-slate-600">
                <Clock3 className="w-3.5 h-3.5 text-slate-400" />
                Berlaku selama 24 Jam
              </span>
              <span className="text-emerald-700 font-semibold">Tersimpan Aman</span>
            </div>

            {/* Action button */}
            <div className="pt-2 border-t border-slate-100 flex items-center justify-end">
              <button
                type="button"
                onClick={() => {
                  setTransferCodeData(null);
                  setCopiedCode(false);
                }}
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer transition-all shadow-xs"
              >
                Selesai / Tutup
              </button>
            </div>
          </div>
        </div>
            )}
          </>,
          document.body
        )}
    </div>
  );
};
