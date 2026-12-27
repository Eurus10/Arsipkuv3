import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Download,
  FileSpreadsheet,
  Search,
  RefreshCw,
  CheckCircle2,
  FolderArchive,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { AnalysisSession } from '../../types/analysisTypes';
import { AnalysisSubmissionItem } from '../../types/analysisSubmissionTypes';
import {
  fetchSubmissionsFromSupabase,
  fetchSubmissionPayloadById,
  getLocalAnalysisSubmissions,
  subscribeToAnalysisSubmissions,
} from '../../services/analysisSubmissionService';
import {
  exportAnalysisProjectToExcel,
  exportMultiClassSubjectToExcel,
  exportSingleSubjectToExcel,
} from '../../services/analysis/analysisExcelService';
import { getAllExamSessionsMap, normalizeExamTypeKey, normalizeSchoolYearKey } from '../../services/analysis/analysisSessionService';
import { findBestSubjectInSession } from '../../services/analysis/analysisSubjectAliasing';
import { Student, getStoredStudentsLocal, subscribeToStudents } from '../../services/studentStorage';
import { getActiveTeacherSession, normalizeTeacherName } from '../../services/teacherStorage';
import { isAdminLoggedIn } from '../../services/auth';
import {
  isHomeroomTeacherForClass,
  normalizeClassId,
} from '../../services/administrasi/daftarNilaiStorageService';
import { DEFAULT_CLASS_TEACHERS } from '../../types/raporSts';
import { MASTER_CLASSES } from '../../data/masterExamData';
import { useModalNavigation } from '../../utils/modalNavigation';
import { SchoolBookPencilLoader } from '../common/LazyViewLoader';
import {
  isSupabaseConfigured,
  SUPABASE_CONFIG_UPDATED_EVENT,
  syncSupabaseConfigFromCloud,
} from '../../services/supabase';

interface CompletedAnalysisDownloadBoxModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface DownloadableAnalysisEntry {
  key: string;
  source: 'cloud' | 'local';
  title: string;
  classId: string;
  className: string;
  examType: string;
  examGroup: string;
  schoolYear: string;
  teacherName: string;
  subjectCount: number;
  subjectNames: string[];
  completedStudents: number;
  totalStudents: number;
  updatedAt: string;
  isMultiClass: boolean;
  isSingleSubject: boolean;
  cloudSubmission?: AnalysisSubmissionItem;
  localSession?: AnalysisSession;
}

function getExamGroupLabel(examType: string): string {
  const upper = (examType || '').toUpperCase();
  if (upper.includes('STS')) return 'STS';
  if (upper.includes('SAS')) return 'SAS';
  if (upper.includes('SAT')) return 'SAT';
  if (upper.includes('US') || upper.includes('UJIAN SEKOLAH')) return 'Ujian Sekolah';
  return examType || 'Lainnya';
}

function formatDateShort(iso?: string): string {
  if (!iso) return '-';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '-';
  }
}

function isCloudSubmissionComplete(sub: AnalysisSubmissionItem): {
  isComplete: boolean;
  subjectNames: string[];
  completedStudents: number;
  totalStudents: number;
} {
  if (sub.status === 'revisi') {
    return { isComplete: false, subjectNames: [], completedStudents: 0, totalStudents: 0 };
  }

  const statuses = sub.subjectStatuses || {};
  const subjectEntries = Object.entries(statuses);

  if ((sub.submissionType === 'session' || !sub.submissionType) && subjectEntries.length > 0) {
    const allSubjectsComplete = subjectEntries.every(([, st]) => {
      const total = Number(st?.totalStudents || 0);
      const done = Number(st?.completedStudents || 0);
      return total > 0 && done >= total && st?.status !== 'revisi';
    });

    if (!allSubjectsComplete) {
      return { isComplete: false, subjectNames: [], completedStudents: 0, totalStudents: 0 };
    }

    const minTotal = Math.max(
      Number(sub.totalStudents || 0),
      ...subjectEntries.map(([, st]) => Number(st?.totalStudents || 0))
    );
    const minCompleted = Math.min(
      ...subjectEntries.map(([, st]) => Number(st?.completedStudents || 0))
    );

    return {
      isComplete: minTotal > 0 && minCompleted > 0,
      subjectNames: subjectEntries.map(([name]) => name),
      completedStudents: minCompleted,
      totalStudents: minTotal,
    };
  }

  const total = Number(sub.totalStudents || 0);
  const done = Number(sub.completedStudents || 0);
  const isComplete = total > 0 && done >= total;
  return {
    isComplete,
    subjectNames: sub.subjectName ? [sub.subjectName] : [],
    completedStudents: done,
    totalStudents: total,
  };
}

export const CompletedAnalysisDownloadBoxModal: React.FC<
  CompletedAnalysisDownloadBoxModalProps
> = ({ isOpen, onClose }) => {
  useModalNavigation('completed-analysis-download-box', isOpen, onClose);

  const [submissions, setSubmissions] = useState<AnalysisSubmissionItem[]>(() =>
    getLocalAnalysisSubmissions()
  );
  const [students, setStudents] = useState<Student[]>(() => getStoredStudentsLocal());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [examFilter, setExamFilter] = useState<string>('ALL');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [expandedEntryKey, setExpandedEntryKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const isAdmin = useMemo(() => (isOpen ? isAdminLoggedIn() : false), [isOpen]);
  const activeTeacher = useMemo(() => (isOpen ? getActiveTeacherSession() : null), [isOpen]);

  const homeroomClassLabel = useMemo(() => {
    if (!activeTeacher) return null;
    for (const cls of Object.keys(DEFAULT_CLASS_TEACHERS)) {
      if (isHomeroomTeacherForClass(activeTeacher, cls)) return cls;
    }
    const roleMatch = (activeTeacher.roleTitle || '').match(/\b([1-6][A-Z])\b/i);
    return roleMatch ? normalizeClassId(roleMatch[1]) : null;
  }, [activeTeacher]);

  const [isSupabaseReady, setIsSupabaseReady] = useState<boolean>(() => isSupabaseConfigured());

  const refreshSubmissionsWithCloudSync = async () => {
    setIsRefreshing(true);
    try {
      await syncSupabaseConfigFromCloud();
      const ready = isSupabaseConfigured();
      setIsSupabaseReady(ready);
      const items = await fetchSubmissionsFromSupabase(true);
      setSubmissions(items);
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    setIsSupabaseReady(isSupabaseConfigured());

    const unsubSubs = subscribeToAnalysisSubmissions((items) => {
      setSubmissions(items);
    });
    const unsubStudents = subscribeToStudents(
      (list) => setStudents(list),
      () => {}
    );

    const handleConfigUpdated = () => {
      setIsSupabaseReady(isSupabaseConfigured());
      void refreshSubmissionsWithCloudSync();
    };
    window.addEventListener(SUPABASE_CONFIG_UPDATED_EVENT, handleConfigUpdated);

    void refreshSubmissionsWithCloudSync();

    return () => {
      window.removeEventListener(SUPABASE_CONFIG_UPDATED_EVENT, handleConfigUpdated);
      unsubSubs();
      unsubStudents();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const completedEntries = useMemo<DownloadableAnalysisEntry[]>(() => {
    const entries: DownloadableAnalysisEntry[] = [];
    const cloudSessionKeys = new Set<string>();

    // 1. Berkas lengkap dari server / setoran analisis
    submissions.forEach((sub) => {
      const check = isCloudSubmissionComplete(sub);
      if (!check.isComplete) return;

      const isMultiClass =
        sub.submissionType === 'multi_class' || sub.payload?.mode === 'multi_class';
      const isSingleSubject =
        sub.submissionType === 'single_class' ||
        isMultiClass;

      if (!isSingleSubject && sub.classId) {
        cloudSessionKeys.add(
          `${sub.classId.toLowerCase().trim()}__${normalizeExamTypeKey(
            sub.examType
          )}__${normalizeSchoolYearKey(sub.schoolYear)}`
        );
      }

      const title = isSingleSubject
        ? `${sub.subjectName || 'Mata Pelajaran'} — ${
            isMultiClass ? 'Semua Kelas Diampu' : `Kelas ${sub.className || sub.classId}`
          }`
        : `Rekap Lengkap Kelas ${sub.className || sub.classId}`;

      entries.push({
        key: `cloud_${sub.id}`,
        source: 'cloud',
        title,
        classId: sub.classId,
        className: sub.className || sub.classId,
        examType: sub.examType || 'STS',
        examGroup: getExamGroupLabel(sub.examType),
        schoolYear: sub.schoolYear || '-',
        teacherName: sub.teacherName || '-',
        subjectCount: check.subjectNames.length || 1,
        subjectNames: check.subjectNames,
        completedStudents: check.completedStudents,
        totalStudents: check.totalStudents,
        updatedAt: sub.updatedAt || sub.submittedAt || '',
        isMultiClass,
        isSingleSubject,
        cloudSubmission: sub,
      });
    });

    // 2. Berkas lengkap yang tersimpan di perangkat ini (jika belum dikirim ke server)
    const localSessionsMap = getAllExamSessionsMap(true);
    Object.values(localSessionsMap).forEach((sess) => {
      if (!sess || !sess.classId || !Array.isArray(sess.subjects) || sess.subjects.length === 0) {
        return;
      }
      const dedupKey = `${sess.classId.toLowerCase().trim()}__${normalizeExamTypeKey(
        sess.examType
      )}__${normalizeSchoolYearKey(sess.schoolYear)}`;
      if (cloudSessionKeys.has(dedupKey)) return;

      const classStudentsCount =
        students.filter((s) => s.classId.toLowerCase() === sess.classId.toLowerCase()).length ||
        sess.studentSnapshot?.length ||
        0;

      if (classStudentsCount === 0) return;

      const allComplete = sess.subjects.every((subj) => {
        const filled = Object.keys(subj.studentResults || {}).length;
        return filled >= classStudentsCount;
      });
      if (!allComplete) return;

      entries.push({
        key: `local_${sess.sessionId || dedupKey}`,
        source: 'local',
        title: `Rekap Lengkap Kelas ${sess.className || sess.classId}`,
        classId: sess.classId,
        className: sess.className || sess.classId,
        examType: sess.examType || 'STS',
        examGroup: getExamGroupLabel(sess.examType),
        schoolYear: sess.schoolYear || '-',
        teacherName: sess.teacherName || '-',
        subjectCount: sess.subjects.length,
        subjectNames: sess.subjects.map((s) => s.subjectName),
        completedStudents: classStudentsCount,
        totalStudents: classStudentsCount,
        updatedAt: sess.updatedAt || sess.createdAt || '',
        isMultiClass: false,
        isSingleSubject: false,
        localSession: sess,
      });
    });

    const sorted = entries.sort((a, b) => {
      const timeA = new Date(a.updatedAt || 0).getTime();
      const timeB = new Date(b.updatedAt || 0).getTime();
      return timeB - timeA;
    });

    if (isAdmin) return sorted;
    if (!activeTeacher) return [];

    const teacherNormTargets = Array.from(
      new Set(
        [activeTeacher.name, ...(activeTeacher.loginAliases || [])]
          .map((n) => normalizeTeacherName(n || ''))
          .filter(Boolean)
      )
    );

    const doesEntryMatchTeacher = (entry: DownloadableAnalysisEntry): boolean => {
      const entryTeacherId =
        entry.cloudSubmission?.teacherId || (entry.localSession as any)?.teacherId;
      if (entryTeacherId && activeTeacher.id && entryTeacherId === activeTeacher.id) {
        return true;
      }
      const entryTeacherNorm = normalizeTeacherName(entry.teacherName || '');
      if (!entryTeacherNorm) return false;
      return teacherNormTargets.some(
        (target) =>
          entryTeacherNorm === target ||
          (target.length >= 4 && entryTeacherNorm.includes(target)) ||
          (entryTeacherNorm.length >= 4 && target.includes(entryTeacherNorm))
      );
    };

    const doesEntryMatchHomeroom = (entry: DownloadableAnalysisEntry): boolean => {
      const candidates = new Set<string>();
      [entry.classId, entry.className].forEach((raw) => {
        if (!raw) return;
        raw
          .split(/[,;/]+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .forEach((s) => candidates.add(s));
      });
      const selectedIds = entry.cloudSubmission?.payload?.selectedClassIds;
      if (Array.isArray(selectedIds)) {
        selectedIds.forEach((id) => {
          if (id) candidates.add(id);
        });
      }
      return Array.from(candidates).some((clsToken) =>
        isHomeroomTeacherForClass(activeTeacher, clsToken)
      );
    };

    return sorted.filter(
      (entry) => doesEntryMatchTeacher(entry) || doesEntryMatchHomeroom(entry)
    );
  }, [submissions, students, isAdmin, activeTeacher]);

  const examOptions = useMemo(() => {
    const groups = new Set<string>();
    completedEntries.forEach((e) => groups.add(e.examGroup));
    return ['ALL', ...Array.from(groups)];
  }, [completedEntries]);

  const yearOptions = useMemo(() => {
    const years = new Set<string>();
    completedEntries.forEach((e) => {
      if (e.schoolYear && e.schoolYear !== '-') years.add(e.schoolYear);
    });
    return ['ALL', ...Array.from(years)];
  }, [completedEntries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return completedEntries.filter((entry) => {
      if (examFilter !== 'ALL' && entry.examGroup !== examFilter) return false;
      if (yearFilter !== 'ALL' && entry.schoolYear !== yearFilter) return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.className.toLowerCase().includes(q) ||
        entry.teacherName.toLowerCase().includes(q) ||
        entry.examType.toLowerCase().includes(q) ||
        entry.subjectNames.some((n) => n.toLowerCase().includes(q))
      );
    });
  }, [completedEntries, examFilter, yearFilter, searchQuery]);

  const resolveStudentsForClass = (classId: string, fallbackList?: Student[]): Student[] => {
    if (Array.isArray(fallbackList) && fallbackList.length > 0) {
      return fallbackList;
    }
    return students.filter((s) => s.classId.toLowerCase() === (classId || '').toLowerCase());
  };

  const handleDownloadEntry = async (
    entry: DownloadableAnalysisEntry,
    specificSubjectName?: string
  ) => {
    const dlKey = specificSubjectName ? `${entry.key}::${specificSubjectName}` : entry.key;
    if (downloadingKey) return;
    setDownloadingKey(dlKey);
    setFeedback(null);

    try {
      // A. Lokal
      if (entry.source === 'local' && entry.localSession) {
        const stuList = resolveStudentsForClass(
          entry.localSession.classId,
          entry.localSession.studentSnapshot as Student[]
        );
        if (specificSubjectName) {
          const targetSubj = findBestSubjectInSession(entry.localSession, specificSubjectName);
          if (!targetSubj) {
            throw new Error(`Data mapel "${specificSubjectName}" tidak ditemukan.`);
          }
          exportSingleSubjectToExcel(entry.localSession, targetSubj, stuList);
          setFeedback({
            type: 'success',
            message: `File Excel ${specificSubjectName} (Kelas ${entry.className}) berhasil diunduh.`,
          });
        } else {
          exportAnalysisProjectToExcel(entry.localSession, stuList);
          setFeedback({
            type: 'success',
            message: `File Excel rekap lengkap Kelas ${entry.className} (${entry.examType}) berhasil diunduh.`,
          });
        }
        return;
      }

      // B. Cloud Submission (ambil payload on-demand agar hemat kuota)
      const sub = entry.cloudSubmission;
      if (!sub) throw new Error('Data berkas tidak ditemukan.');

      let payload = sub.payload;
      let fetchedFresh = false;
      if (!payload || Object.keys(payload).length === 0) {
        const loaded = await fetchSubmissionPayloadById(sub.id);
        fetchedFresh = true;
        if (loaded) payload = loaded;
      }

      if (!payload || Object.keys(payload).length === 0) {
        throw new Error('Isi file berkas ini belum tersedia untuk diunduh.');
      }

      if (
        !fetchedFresh &&
        sub.submissionType === 'session' &&
        payload.session?.subjects &&
        specificSubjectName &&
        !findBestSubjectInSession(payload.session, specificSubjectName)
      ) {
        const fresh = await fetchSubmissionPayloadById(sub.id);
        if (fresh && Object.keys(fresh).length > 0) payload = fresh;
      }

      if (payload.mode === 'single_class' || sub.submissionType === 'single_class') {
        if (payload.activeClassSession && payload.activeSubjectInSession) {
          const stuList = resolveStudentsForClass(sub.classId, payload.activeClassStudents);
          exportSingleSubjectToExcel(
            payload.activeClassSession,
            payload.activeSubjectInSession,
            stuList
          );
          setFeedback({
            type: 'success',
            message: `File Excel ${sub.subjectName} (Kelas ${sub.className}) berhasil diunduh.`,
          });
          return;
        }
      }

      if (payload.mode === 'multi_class' || sub.submissionType === 'multi_class') {
        exportMultiClassSubjectToExcel({
          subjectName: payload.subjectName || sub.subjectName,
          teacherName: payload.teacherName || sub.teacherName,
          examType: payload.examType || sub.examType,
          schoolYear: payload.schoolYear || sub.schoolYear,
          kktp: payload.kktp || sub.kktp,
          classSessionsMap: payload.classSessionsMap || {},
          allStudents:
            payload.allStudents && payload.allStudents.length > 0
              ? payload.allStudents
              : students,
          masterClasses:
            payload.masterClasses && payload.masterClasses.length > 0
              ? payload.masterClasses
              : MASTER_CLASSES,
          selectedClassIds: payload.selectedClassIds || [sub.classId],
        });
        setFeedback({
          type: 'success',
          message: `File Excel ${sub.subjectName} (Semua Kelas) berhasil diunduh.`,
        });
        return;
      }

      if (payload.session) {
        const stuList = resolveStudentsForClass(
          payload.session.classId || sub.classId,
          payload.students
        );

        if (specificSubjectName) {
          const targetSubj = findBestSubjectInSession(payload.session, specificSubjectName);
          if (!targetSubj) {
            throw new Error(`Data mapel "${specificSubjectName}" tidak ditemukan di file ini.`);
          }
          exportSingleSubjectToExcel(payload.session, targetSubj, stuList);
          setFeedback({
            type: 'success',
            message: `File Excel ${specificSubjectName} (Kelas ${entry.className}) berhasil diunduh.`,
          });
        } else {
          exportAnalysisProjectToExcel(payload.session, stuList);
          setFeedback({
            type: 'success',
            message: `File Excel rekap lengkap Kelas ${entry.className} (${entry.examType}) berhasil diunduh.`,
          });
        }
        return;
      }

      throw new Error('Format berkas belum dikenali untuk diunduh sebagai Excel.');
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Gagal mengunduh file Excel.',
      });
    } finally {
      setDownloadingKey(null);
    }
  };

  if (!isOpen) return null;

  const modalNode = (
    <div
      className="fixed inset-0 z-[95] flex flex-col sm:items-center sm:justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-none sm:backdrop-blur-xs animate-[fadeIn_150ms_ease-out]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="completed-analysis-box-title"
        className="w-full sm:max-w-5xl h-[100dvh] sm:h-auto sm:max-h-[90dvh] flex flex-col bg-white border-0 sm:border sm:border-slate-200 rounded-none sm:rounded-3xl shadow-2xl overflow-hidden font-sans text-slate-800"
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 pt-[max(0.875rem,env(safe-area-inset-top))] bg-amber-50/70 border-b border-amber-200/80 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <FolderArchive className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3
                id="completed-analysis-box-title"
                className="text-base sm:text-lg font-bold text-slate-900 font-heading truncate"
              >
                Kotak Unduhan Berkas Analisis Lengkap
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 truncate">
                {isAdmin
                  ? 'Pilih dan unduh langsung file Excel STS / SAS yang sudah selesai 100%, tanpa perlu membuka sesi kerja.'
                  : activeTeacher
                  ? homeroomClassLabel
                    ? `Menampilkan berkas milik ${activeTeacher.name} dan semua mapel di Kelas ${homeroomClassLabel} yang sudah lengkap.`
                    : `Menampilkan berkas milik ${activeTeacher.name} yang sudah selesai 100%, siap langsung diunduh.`
                  : 'Pilih dan unduh langsung file Excel STS / SAS yang sudah selesai 100%.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                void refreshSubmissionsWithCloudSync();
              }}
              disabled={isRefreshing}
              className="h-9 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="Periksa daftar berkas terbaru"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Segarkan</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup kotak unduhan"
              className="w-9 h-9 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="px-4 sm:px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {examOptions.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setExamFilter(opt)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  examFilter === opt
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt === 'ALL' ? 'Semua Ujian' : opt}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {yearOptions.length > 2 && (
              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="h-9 px-2.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 outline-none cursor-pointer"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y === 'ALL' ? 'Semua Tahun' : y}
                  </option>
                ))}
              </select>
            )}

            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kelas, mapel, guru..."
                className="w-full h-9 pl-8 pr-3 rounded-xl bg-white border border-slate-200 focus:border-emerald-600 text-xs text-slate-800 outline-none"
              />
            </div>
          </div>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`mx-4 sm:mx-6 mt-3 px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 shrink-0 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <span className="flex items-center gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="opacity-60 hover:opacity-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* List Area */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-3 bg-white">
          {isRefreshing && completedEntries.length === 0 ? (
            <SchoolBookPencilLoader
              compact
              title="Membuka Kotak Unduhan Berkas"
              subtitle="Memeriksa berkas analisis yang sudah lengkap..."
            />
          ) : filteredEntries.length === 0 ? (
            <div className="py-12 px-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 text-center space-y-2.5">
              <FileSpreadsheet className="w-9 h-9 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-800">
                {!isSupabaseReady
                  ? 'Koneksi Server Berkas Belum Tersambung'
                  : 'Belum Ada Berkas Analisis yang Lengkap 100%'}
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                {!isSupabaseReady
                  ? 'Domain ini belum menerima pengaturan database Supabase sekolah. Tekan tombol "Segarkan" di kanan atas atau minta Admin menyimpan ulang Pengaturan Supabase di menu Antrean Setoran Analisis.'
                  : !isAdmin && activeTeacher
                  ? homeroomClassLabel
                    ? `Belum ada berkas analisis lengkap 100% milik ${activeTeacher.name} maupun mapel lain di Kelas ${homeroomClassLabel}.${submissions.length > 0 ? ` (Terdapat ${submissions.length} setoran lain di server yang belum 100% selesai, berstatus revisi, atau milik kelas lain.)` : ''}`
                    : `Belum ada berkas analisis lengkap 100% atas nama ${activeTeacher.name}.${submissions.length > 0 ? ` (Terdapat ${submissions.length} setoran lain di server yang belum 100% selesai atau berstatus revisi.)` : ''}`
                  : submissions.length > 0
                  ? `Terdapat ${submissions.length} setoran di server, namun belum ada yang berstatus lengkap 100% tanpa revisi.`
                  : 'Berkas akan otomatis tampil di kotak unduhan ini setelah semua siswa pada mata pelajaran atau kelas tersebut selesai dianalisis dan tidak berstatus revisi.'}
              </p>
            </div>
          ) : (
            filteredEntries.map((entry) => {
              const isDownloadingMain = downloadingKey === entry.key;
              const isExpanded = expandedEntryKey === entry.key;
              const canExpandSubjects = !entry.isSingleSubject && entry.subjectNames.length > 1;

              return (
                <div
                  key={entry.key}
                  className="p-4 rounded-2xl border border-slate-200 hover:border-emerald-300 bg-white transition-colors space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm sm:text-base font-bold text-slate-900">
                          {entry.title}
                        </h4>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 tabular-nums">
                        <span className="font-semibold text-emerald-700">
                          Lengkap {entry.completedStudents}/{entry.totalStudents} Siswa
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{entry.examType}</span>
                        <span aria-hidden="true">·</span>
                        <span>{entry.schoolYear}</span>
                        <span aria-hidden="true">·</span>
                        <span>{entry.subjectCount} Mapel</span>
                        <span aria-hidden="true">·</span>
                        <span>Guru: {entry.teacherName}</span>
                        {entry.updatedAt && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{formatDateShort(entry.updatedAt)}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {canExpandSubjects && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedEntryKey(isExpanded ? null : entry.key)
                          }
                          className="h-10 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>Per Mapel</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void handleDownloadEntry(entry)}
                        disabled={Boolean(downloadingKey)}
                        className="h-10 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        {isDownloadingMain ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Download className="w-4 h-4" />
                        )}
                        <span>
                          {isDownloadingMain ? 'Menyiapkan...' : 'Unduh Excel (.xlsx)'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {canExpandSubjects && isExpanded && (
                    <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {entry.subjectNames.map((subjName) => {
                        const subjKey = `${entry.key}::${subjName}`;
                        const isDlSubj = downloadingKey === subjKey;
                        return (
                          <button
                            key={subjName}
                            type="button"
                            disabled={Boolean(downloadingKey)}
                            onClick={() => void handleDownloadEntry(entry, subjName)}
                            className="px-3 py-2 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-left flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 cursor-pointer disabled:opacity-50"
                          >
                            <span className="truncate">{subjName}</span>
                            {isDlSubj ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600 shrink-0" />
                            ) : (
                              <Download className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 text-xs text-slate-500 shrink-0">
          <span className="tabular-nums">
            Menampilkan {filteredEntries.length} berkas siap unduh
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-xs cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalNode, document.body);
  }
  return modalNode;
};
