import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  FileSpreadsheet,
  X,
  BookOpen,
  Users,
  FolderOpen,
  AlertTriangle,
  Download,
  CheckCircle2,
  HelpCircle,
  FolderArchive,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { subscribeToStudents, getStoredStudentsLocal, Student } from '../services/studentStorage';
import { getStoredMasterClasses } from '../services/storage';
import { MasterClass, MASTER_CLASSES } from '../data/masterExamData';
import {
  AnalysisSession,
  AnalysisSubject,
  ExamType,
  AnalysisQuestionConfig,
  AnalysisImportContext,
} from '../types/analysisTypes';
import {
  getActiveSession,
  createNewSession,
  addSubjectToSession,
  removeSubjectFromSession,
  saveStudentSubjectResult,
  saveSessionForClass,
  getSessionForClass,
  getOrCreateSessionForClass,
} from '../services/analysis/analysisSessionService';
import { resolveSmartAnalysisDefaults } from '../services/analysis/analysisPeriodDefaults';
import { SessionSetupCard } from './analysis/SessionSetupCard';
import { SessionDashboard } from './analysis/SessionDashboard';
import { SubjectTeacherWorkspace } from './analysis/SubjectTeacherWorkspace';
import { SubjectConfigModal } from './analysis/SubjectConfigModal';
import { StudentAnswerInputModal } from './analysis/StudentAnswerInputModal';
import { SessionRekapModal } from './analysis/SessionRekapModal';
import { SubjectStatsModal } from './analysis/SubjectStatsModal';
import { ImportAnalysisModal } from './analysis/ImportAnalysisModal';
import { AnalysisSessionManagerModal } from './analysis/AnalysisSessionManagerModal';
import { RestoreAnalysisModal } from './analysis/RestoreAnalysisModal';
import { CompletedAnalysisDownloadBoxModal } from './analysis/CompletedAnalysisDownloadBoxModal';
import { QuickHelpModal } from './common/QuickHelpModal';
import {
  findBestSubjectInSession,
  getStudentResultSafely,
} from '../services/analysis/analysisSubjectAliasing';
import {
  exportSingleSubjectToExcel,
  exportAnalysisProjectToExcel,
} from '../services/analysis/analysisExcelService';
import { verifyActiveTokenRealtime } from '../services/tokenAuthService';
import { isAdminLoggedIn } from '../services/auth';
import { useModalNavigation } from '../utils/modalNavigation';
import {
  getEraporHomeroomMap,
  getEraporHomeroomForClass,
  syncEraporHomeroomFromCloud,
} from '../services/analysis/eraporHomeroomBridge';

interface AnalisisSoalGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AnalisisSoalGeneratorModal: React.FC<AnalisisSoalGeneratorModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [masterClasses, setMasterClasses] = useState<MasterClass[]>(() => {
    const homeroomMap = getEraporHomeroomMap();
    return MASTER_CLASSES.map((c) => ({
      ...c,
      waliKelas: getEraporHomeroomForClass(c.id, homeroomMap) || c.waliKelas,
    }));
  });
  const [students, setStudents] = useState<Student[]>([]);
  const [isLoadingStudents, setIsLoadingStudents] = useState<boolean>(true);

  // Active Session state (khusus Mode Wali Kelas)
  const [activeSession, setActiveSession] = useState<AnalysisSession | null>(null);

  // Persona Mode: strictly 'WALI_KELAS' | 'GURU_BIDANG'
  const [personaMode, setPersonaMode] = useState<'WALI_KELAS' | 'GURU_BIDANG'>('WALI_KELAS');

  // Sub-modal states
  const [isSubjectConfigOpen, setIsSubjectConfigOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<AnalysisSubject | null>(null);
  const [showEntryDownloadWarning, setShowEntryDownloadWarning] = useState(false);
  const [isDownloadBoxOpen, setIsDownloadBoxOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  const [studentInputTarget, setStudentInputTarget] = useState<{
    session: AnalysisSession;
    subject: AnalysisSubject;
    sourceMode: 'WALI_KELAS' | 'GURU_BIDANG';
  } | null>(null);
  const [completedSubjectPrompt, setCompletedSubjectPrompt] = useState<{
    session: AnalysisSession;
    subject: AnalysisSubject;
    students: Student[];
    sourceMode: 'WALI_KELAS' | 'GURU_BIDANG';
  } | null>(null);
  const pendingCompletedSubjectRef = useRef<{
    session: AnalysisSession;
    subject: AnalysisSubject;
    students: Student[];
    sourceMode: 'WALI_KELAS' | 'GURU_BIDANG';
  } | null>(null);
  const [teacherWorkspaceRefreshKey, setTeacherWorkspaceRefreshKey] = useState(0);
  const [externalTeacherSelection, setExternalTeacherSelection] = useState<{
    subjectName: string;
    examType: ExamType;
    schoolYear: string;
    classId: string;
    seq: number;
  } | null>(null);

  const [isRekapOpen, setIsRekapOpen] = useState(false);

  const [statsTarget, setStatsTarget] = useState<{
    session: AnalysisSession;
    subject: AnalysisSubject;
  } | null>(null);

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importContext, setImportContext] = useState<AnalysisImportContext | null>(null);
  const [isSessionPickerOpen, setIsSessionPickerOpen] = useState(false);
  const [isRestoreModalOpen, setIsRestoreModalOpen] = useState(false);

  // Load master classes & sync with e-Rapor homeroom data
  useEffect(() => {
    try {
      const homeroomMap = getEraporHomeroomMap();
      const classes = getStoredMasterClasses();
      const base = classes && classes.length > 0 ? classes : MASTER_CLASSES;
      const updated = base.map((c) => ({
        ...c,
        waliKelas: getEraporHomeroomForClass(c.id, homeroomMap) || c.waliKelas,
      }));

      setMasterClasses(updated);

      // Background cloud sync from e-Rapor
      syncEraporHomeroomFromCloud().then((cloudMap) => {
        if (cloudMap && Object.keys(cloudMap).length > 0) {
          setMasterClasses((prev) =>
            prev.map((c) => ({
              ...c,
              waliKelas: getEraporHomeroomForClass(c.id, cloudMap) || c.waliKelas,
            }))
          );
        }
      });
    } catch (err) {
      console.error('Error loading master classes with e-Rapor homeroom bridge:', err);
    }

    // Muat sesi aktif hanya jika sesi tersebut memang dibuat di mode Wali Kelas (atau data lama tanpa tag guru bidang)
    const saved = getActiveSession();
    if (saved && saved.createdInMode !== 'GURU_BIDANG') {
      setActiveSession(saved);
    }
  }, []);

  // Tampilkan warning wajib unduh file Excel setiap kali menu Generator Analisis dibuka
  useEffect(() => {
    if (isOpen) {
      setShowEntryDownloadWarning(true);
    }
  }, [isOpen]);

  // Subscribe to students in realtime (hanya saat modal terbuka untuk hemat memori & CPU)
  useEffect(() => {
    if (!isOpen) return;
    setIsLoadingStudents(true);
    const unsubscribe = subscribeToStudents(
      (data) => {
        setStudents(data);
        setIsLoadingStudents(false);
      },
      (err) => {
        console.warn('Gagal memuat data siswa via cloud, menggunakan cache lokal:', err);
        const cached = getStoredStudentsLocal();
        if (cached && cached.length > 0) {
          setStudents(cached);
        }
        setIsLoadingStudents(false);
      }
    );
    return () => unsubscribe();
  }, [isOpen]);

  // Real-time security watchdog: if admin revokes token or removes device while modal is open, auto close modal
  useEffect(() => {
    if (!isOpen) return;
    if (isAdminLoggedIn()) return; // Admin is exempt

    const checkInterval = setInterval(async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const { isValid, message } = await verifyActiveTokenRealtime('analysis', false);
        if (!isValid) {
          alert(`Sesi akses berakhir: ${message || 'Lisensi token telah dinonaktifkan atau masa aktif habis.'}`);
          onClose();
        }
      } catch (err) {
        console.error('Error during token watchdog check:', err);
      }
    }, 180000); // Check every 3 minutes when tab is active

    return () => clearInterval(checkInterval);
  }, [isOpen, onClose]);

  // Intercept phone back button so modal closes gracefully without leaving the web
  useModalNavigation('analisis-soal-generator', isOpen, onClose);

  if (!isOpen) return null;

  // Active class object
  const currentActiveClass = masterClasses.find(
    (c) => c.id.toLowerCase() === (activeSession?.classId || '').toLowerCase()
  ) || null;

  // Handler: Start New Session from Setup Card
  const handleStartSession = (data: {
    schoolName?: string;
    classId: string;
    className: string;
    examType: ExamType;
    schoolYear: string;
    teacherName: string;
    analysisDate: string;
    kktp: number;
  }) => {
    const classStudents = students.filter(
      (s) =>
        s.classId.toLowerCase() === data.classId.toLowerCase() &&
        (!data.schoolName || !s.schoolName || s.schoolName.toLowerCase() === data.schoolName.toLowerCase())
    );
    const newSession = createNewSession({
      ...data,
      students: classStudents,
      createdInMode: 'WALI_KELAS',
    });
    setActiveSession(newSession);
  };

  // Handler: Add / Update Subject in Session
  const handleSaveSubjectConfig = (data: {
    subjectId: string;
    subjectName: string;
    teacherName?: string;
    config: AnalysisQuestionConfig;
  }) => {
    if (!activeSession) return;
    const classStudents = students.filter(
      (s) => s.classId.toLowerCase() === activeSession.classId.toLowerCase()
    );
    const updated = addSubjectToSession(activeSession, {
      ...data,
      students: classStudents,
      createdInMode: 'WALI_KELAS',
    });
    setActiveSession(updated);
    setIsSubjectConfigOpen(false);
    setEditingSubject(null);
  };

  // Handler: Save Student Result (strictly respects sourceMode)
  const handleSaveStudentResult = (
    subjectId: string,
    result: {
      studentId: string;
      studentName: string;
      answers: import('../types/analysisTypes').StudentAnswers;
    }
  ) => {
    if (!studentInputTarget) return;

    const updated = saveStudentSubjectResult(
      studentInputTarget.session,
      subjectId,
      result,
      { skipActiveSessionSync: studentInputTarget.sourceMode === 'GURU_BIDANG' }
    );

    if (studentInputTarget.sourceMode === 'WALI_KELAS') {
      setActiveSession(updated);
    } else {
      setTeacherWorkspaceRefreshKey((prev) => prev + 1);
    }

    let updatedSubject = updated.subjects.find(
      (s) => s.subjectId === subjectId
    );
    if (!updatedSubject) {
      updatedSubject =
        findBestSubjectInSession(updated, studentInputTarget.subject.subjectName, subjectId) ||
        undefined;
    }

    if (updatedSubject) {
      setStudentInputTarget((prev) =>
        prev ? { ...prev, session: updated, subject: updatedSubject } : null
      );

      // Tandai jika mapel ini sudah selesai 100% agar popup pengingat unduh muncul saat selesai input
      const classStudents = students.filter(
        (s) => s.classId.toLowerCase() === updated.classId.toLowerCase()
      );
      if (classStudents.length > 0) {
        const completedCount = classStudents.filter(
          (s) => !!getStudentResultSafely(updatedSubject.studentResults, s)
        ).length;
        if (completedCount >= classStudents.length) {
          pendingCompletedSubjectRef.current = {
            session: updated,
            subject: updatedSubject,
            students: classStudents,
            sourceMode: studentInputTarget.sourceMode,
          };
        }
      }
    }
  };

  // Handler: Delete Subject
  const handleDeleteSubject = (subjectId: string) => {
    if (!activeSession) return;
    const updated = removeSubjectFromSession(activeSession, subjectId);
    setActiveSession(updated);
  };

  // Handler: Buka Modal Kelola & Pilih Sesi Analisis (Non-Destruktif)
  const handleResetSession = () => {
    setIsSessionPickerOpen(true);
  };

  // Handler: Unduh Template Kosong dari Modal Buka / Pulihkan
  const handleDownloadBlankExcelFromModal = (params: {
    classId: string;
    pgCount: number;
    isianCount: number;
    cType: 'Essay/Uraian' | 'Menjodohkan';
    cCount: number;
  }) => {
    const classStudents = students.filter(
      (s) => s.classId.toLowerCase() === params.classId.toLowerCase()
    );
    if (classStudents.length === 0) {
      alert('Belum ada data siswa untuk kelas ini di menu Data Siswa.');
      return;
    }

    try {
      const sortedStudents = [...classStudents].sort((a, b) =>
        a.name.localeCompare(b.name, 'id', { sensitivity: 'base' })
      );
      const foundCls = masterClasses.find((cls) => cls.id === params.classId);
      const className = foundCls ? foundCls.name : params.classId;
      const todayStr = new Date().toISOString().split('T')[0];
      const filename = `Template_Analisis_Kosong_Kelas_${className}_${todayStr}.xlsx`;

      const wsData: any[][] = [];
      wsData.push(['YAYASAN DAARUL FIKRI TIGARAKSA']);
      wsData.push(['SEKOLAH DASAR ISLAM TERPADU (SDIT) AL FIKRI']);
      wsData.push(['LEMBAR ANALISIS BUTIR SOAL & CAPAIAN UJIAN']);
      wsData.push([]);
      const fallbackYear = resolveSmartAnalysisDefaults(null).schoolYear;
      wsData.push(['Mata Pelajaran', ':', '', '', 'Kelas', ':', className]);
      wsData.push(['Guru Pengampu', ':', '', '', 'Tahun Pelajaran', ':', fallbackYear]);
      wsData.push(['Jenis Ujian', ':', '', '', 'Tanggal', ':', todayStr]);
      wsData.push([]);

      const headerRow: string[] = ['No', 'Nama Peserta Didik'];
      for (let i = 1; i <= params.pgCount; i++) headerRow.push(`PG ${i}`);
      for (let i = 1; i <= params.isianCount; i++) headerRow.push(`IS ${i}`);
      const partCLabel = params.cType === 'Essay/Uraian' ? 'UR' : 'MJ';
      for (let i = 1; i <= params.cCount; i++) headerRow.push(`${partCLabel} ${i}`);
      headerRow.push('Jml Benar', 'Total Skor', 'Nilai Akhir', 'Keterangan');
      wsData.push(headerRow);

      const totalQ = params.pgCount + params.isianCount + params.cCount;
      const startRow = 10;

      sortedStudents.forEach((student, index) => {
        const rowNum = startRow + index;
        const row: any[] = [index + 1, student.name];
        for (let q = 0; q < totalQ; q++) row.push('');

        const firstCol = XLSX.utils.encode_col(2);
        const lastCol = XLSX.utils.encode_col(2 + totalQ - 1);
        const formulaSum = `=SUM(${firstCol}${rowNum}:${lastCol}${rowNum})`;

        row.push({ t: 'n', f: formulaSum, v: '' });
        row.push({ t: 'n', f: formulaSum, v: '' });
        row.push({ t: 'n', f: `=ROUND((${XLSX.utils.encode_col(2 + totalQ + 1)}${rowNum}/${totalQ})*100, 2)`, v: '' });
        row.push({ t: 's', f: `=IF(${XLSX.utils.encode_col(2 + totalQ + 2)}${rowNum}>=70, "L", "TL")`, v: '' });

        wsData.push(row);
      });

      const ws = XLSX.utils.aoa_to_sheet(wsData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, `Analisis ${className}`);
      XLSX.writeFile(wb, filename);
    } catch (err: any) {
      console.error('Error generating blank Excel:', err);
      alert('Gagal membuat file template Excel: ' + (err.message || 'Error'));
    }
  };

  // Handler: Switch Class in Mode Wali Kelas
  const handleSwitchClass = (targetClassId: string) => {
    const existing = getSessionForClass(targetClassId);
    if (existing && existing.createdInMode !== 'GURU_BIDANG') {
      setActiveSession(existing);
    } else {
      const smartDefaults = resolveSmartAnalysisDefaults(null);
      const found = masterClasses.find(
        (c) => c.id.toLowerCase() === targetClassId.toLowerCase()
      );
      const classStudents = students.filter(
        (s) => s.classId.toLowerCase() === targetClassId.toLowerCase()
      );
      const newSess = getOrCreateSessionForClass({
        classId: targetClassId,
        className: found ? found.name : targetClassId,
        examType: activeSession?.examType || smartDefaults.examType,
        schoolYear: activeSession?.schoolYear || smartDefaults.schoolYear,
        teacherName: found?.waliKelas || '',
        kktp: activeSession?.kktp || 70,
        students: classStudents,
        createdInMode: 'WALI_KELAS',
      });
      setActiveSession(newSess);
    }
  };

  // Handler: Open Student Input from Mode Guru Bidang (terisolasi, tidak menyentuh activeSession Wali Kelas)
  const handleOpenStudentInputFromTeacher = (
    session: AnalysisSession,
    subject: AnalysisSubject
  ) => {
    pendingCompletedSubjectRef.current = null;
    setStudentInputTarget({
      session,
      subject,
      sourceMode: 'GURU_BIDANG',
    });
  };

  // Handler: Open Subject Stats from Mode Guru Bidang (terisolasi)
  const handleOpenSubjectStatsFromTeacher = (
    session: AnalysisSession,
    subject: AnalysisSubject
  ) => {
    setStatsTarget({
      session,
      subject,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-900/60 sm:items-center sm:justify-center sm:p-4 backdrop-blur-none sm:backdrop-blur-sm animate-[fadeIn_200ms_ease-out] font-sans"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full mobile-modal-full sm:h-[92vh] sm:max-h-[94vh] sm:max-w-6xl flex flex-col bg-[#F8FAFC] border-0 sm:border sm:border-slate-200/90 rounded-none sm:rounded-3xl shadow-2xl overflow-hidden text-slate-800">
        {/* TOP MODAL HEADER */}
        <div className="px-3.5 sm:px-5 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] sm:py-3 bg-white border-b border-slate-200/80 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <h2 className="text-[13px] sm:text-base font-bold text-slate-900 tracking-tight truncate">
              Olah Nilai &amp; Analisis Soal
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsDownloadBoxOpen(true)}
              title="Unduh langsung file rekap analisis yang sudah 100% selesai tanpa membuka sesi"
              className="h-8 sm:h-9 px-2.5 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FolderArchive className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Berkas Lengkap</span>
              <span className="sm:hidden">Berkas</span>
            </button>

            <button
              type="button"
              onClick={() => setIsHelpOpen(true)}
              title="Panduan singkat cara memakai menu Olah Nilai & Analisis Soal"
              className="h-8 sm:h-9 px-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Cara Pakai</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup analisis soal"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-all cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* MODAL BODY */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3 sm:p-4 overscroll-contain pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3">
          {/* 3 COMPACT MODE CARDS */}
          <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
            {/* KARTU 1: WALI KELAS */}
            <button
              type="button"
              onClick={() => setPersonaMode('WALI_KELAS')}
              className={`relative min-h-[60px] sm:min-h-[70px] py-2 px-1.5 sm:py-2.5 sm:px-3 rounded-xl sm:rounded-2xl border transition-all cursor-pointer flex flex-col items-center justify-center text-center gap-1 ${
                personaMode === 'WALI_KELAS'
                  ? 'bg-emerald-50/80 border-emerald-500 text-emerald-950 shadow-2xs'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Users className={`w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0 ${personaMode === 'WALI_KELAS' ? 'text-emerald-600' : 'text-slate-500'}`} />
              <span className="text-[11px] sm:text-xs font-bold tracking-tight leading-tight">
                Wali Kelas
              </span>
              <span className={`text-[10px] leading-tight hidden sm:block ${personaMode === 'WALI_KELAS' ? 'text-emerald-700 font-medium' : 'text-slate-400'}`}>
                1 kelas, semua mapel
              </span>
            </button>

            {/* KARTU 2: GURU BIDANG */}
            <button
              type="button"
              onClick={() => setPersonaMode('GURU_BIDANG')}
              className={`relative min-h-[60px] sm:min-h-[70px] py-2 px-1.5 sm:py-2.5 sm:px-3 rounded-xl sm:rounded-2xl border transition-all cursor-pointer flex flex-col items-center justify-center text-center gap-1 ${
                personaMode === 'GURU_BIDANG'
                  ? 'bg-sky-50/90 border-sky-500 text-sky-950 shadow-2xs'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <BookOpen className={`w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0 ${personaMode === 'GURU_BIDANG' ? 'text-sky-600' : 'text-slate-500'}`} />
              <span className="text-[11px] sm:text-xs font-bold tracking-tight leading-tight">
                Guru Bidang
              </span>
              <span className={`text-[10px] leading-tight hidden sm:block ${personaMode === 'GURU_BIDANG' ? 'text-sky-700 font-medium' : 'text-slate-400'}`}>
                1 mapel, banyak kelas
              </span>
            </button>

            {/* KARTU 3: BUKA / PINDAH HP */}
            <button
              type="button"
              onClick={() => setIsRestoreModalOpen(true)}
              className="relative min-h-[60px] sm:min-h-[70px] py-2 px-1.5 sm:py-2.5 sm:px-3 rounded-xl sm:rounded-2xl border border-amber-200/90 bg-amber-50/60 hover:bg-amber-50 hover:border-amber-300 transition-all cursor-pointer flex flex-col items-center justify-center text-center gap-1"
            >
              <FolderOpen className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-amber-600 shrink-0" />
              <span className="text-[11px] sm:text-xs font-bold text-slate-800 tracking-tight leading-tight">
                Buka / Pindah HP
              </span>
              <span className="text-[10px] leading-tight text-amber-700/80 hidden sm:block">
                File Excel &amp; kode tarik
              </span>
            </button>
          </div>

          {/* COMPACT REMINDER BANNER: WAJIB UNDUH EXCEL */}
          <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-amber-950">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
            <p className="text-[11px] font-medium leading-snug">
              Data bersifat sementara. Setelah selesai, langsung <strong className="font-semibold">Unduh Excel (.xlsx)</strong>.
            </p>
          </div>

          {personaMode === 'WALI_KELAS' ? (
            /* 1. MODE WALI KELAS (PER-KELAS) */
            activeSession ? (
              <SessionDashboard
                session={activeSession}
                masterClasses={masterClasses}
                students={students}
                onAddSubject={() => {
                  setEditingSubject(null);
                  setIsSubjectConfigOpen(true);
                }}
                onEditSubjectConfig={(subj) => {
                  setEditingSubject(subj);
                  setIsSubjectConfigOpen(true);
                }}
                onOpenStudentInput={(subj) => {
                  pendingCompletedSubjectRef.current = null;
                  setStudentInputTarget({
                    session: activeSession,
                    subject: subj,
                    sourceMode: 'WALI_KELAS',
                  });
                }}
                onOpenSubjectStats={(subj) => {
                  setStatsTarget({
                    session: activeSession,
                    subject: subj,
                  });
                }}
                onOpenRekap={() => setIsRekapOpen(true)}
                onOpenImport={() => {
                  setImportContext({
                    callerMode: 'WALI_KELAS',
                    targetClassId: activeSession?.classId,
                    targetClassName: activeSession?.className,
                    targetClassSession: activeSession,
                  });
                  setIsImportOpen(true);
                }}
                onResetSession={handleResetSession}
                onDeleteSubject={handleDeleteSubject}
                onSwitchClass={handleSwitchClass}
              />
            ) : (
              <SessionSetupCard
                masterClasses={masterClasses}
                students={students}
                personaMode={personaMode}
                setPersonaMode={setPersonaMode}
                onStartSession={handleStartSession}
                onOpenImport={() => {
                  setIsRestoreModalOpen(true);
                }}
                onSelectExistingSession={(session) => {
                  const tagged = {
                    ...session,
                    createdInMode: session.createdInMode || ('WALI_KELAS' as const),
                  };
                  saveSessionForClass(tagged);
                  setActiveSession(tagged);
                }}
              />
            )
          ) : (
            /* 2. MODE GURU BIDANG (PER-MAPEL MULTI-KELAS) */
            <SubjectTeacherWorkspace
              masterClasses={masterClasses}
              students={students}
              onOpenStudentInput={handleOpenStudentInputFromTeacher}
              onOpenSubjectStats={handleOpenSubjectStatsFromTeacher}
              onOpenImport={(ctx) => {
                setImportContext(
                  ctx || {
                    callerMode: 'GURU_BIDANG',
                  }
                );
                setIsImportOpen(true);
              }}
              refreshKey={teacherWorkspaceRefreshKey}
              externalSelection={externalTeacherSelection}
            />
          )}
        </div>

        {/* ====================================================
            ENTRY DOWNLOAD WARNING OVERLAY (Muncul setiap buka Generator Analisis)
            ==================================================== */}
        {showEntryDownloadWarning && (
          <div
            className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px] animate-[fadeIn_150ms_ease-out]"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setShowEntryDownloadWarning(false);
            }}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="analisis-entry-warning-title"
              className="w-full max-w-sm bg-white border border-amber-200 rounded-2xl shadow-xl overflow-hidden text-slate-800"
            >
              <div className="px-4 py-3 bg-amber-50/90 border-b border-amber-200/80 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-700 shrink-0">
                    <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <h3
                    id="analisis-entry-warning-title"
                    className="text-xs sm:text-[13px] font-bold text-slate-900 leading-snug"
                  >
                    Jangan lupa unduh Excel ya
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowEntryDownloadWarning(false)}
                  className="w-7 h-7 rounded-lg hover:bg-amber-100/80 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                  aria-label="Tutup peringatan"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Data di sini hanya sementara. Setelah selesai, langsung klik <strong className="font-semibold text-slate-900">Unduh Excel</strong> agar file aman.
                </p>

                <button
                  type="button"
                  onClick={() => setShowEntryDownloadWarning(false)}
                  className="w-full h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Oke, Mengerti</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ====================================================
            SUB-MODALS (Portaled to document.body to prevent mobile overflow clipping)
            ==================================================== */}
      </div>
      {typeof document !== 'undefined' &&
        createPortal(
          <>
        {/* 1. Subject Config Modal */}
        <SubjectConfigModal
          isOpen={isSubjectConfigOpen}
          onClose={() => {
            setIsSubjectConfigOpen(false);
            setEditingSubject(null);
          }}
          activeClass={currentActiveClass}
          defaultTeacherName={activeSession?.teacherName}
          existingSubject={editingSubject}
          existingSessionSubjects={activeSession?.subjects || []}
          onSave={handleSaveSubjectConfig}
        />

        {/* 2. Student Answer Input Modal */}
        {studentInputTarget && (
          <StudentAnswerInputModal
            isOpen={Boolean(studentInputTarget)}
            onClose={() => {
              if (studentInputTarget.sourceMode === 'GURU_BIDANG') {
                setTeacherWorkspaceRefreshKey((prev) => prev + 1);
              }
              const completed = pendingCompletedSubjectRef.current;
              pendingCompletedSubjectRef.current = null;
              setStudentInputTarget(null);
              if (completed) {
                setCompletedSubjectPrompt(completed);
              }
            }}
            session={studentInputTarget.session}
            subject={studentInputTarget.subject}
            students={students.filter(
              (s) => s.classId.toLowerCase() === studentInputTarget.session.classId.toLowerCase()
            )}
            onSaveStudentResult={handleSaveStudentResult}
          />
        )}

        {/* 3. Session Rekap Modal */}
        {activeSession && (
          <SessionRekapModal
            isOpen={isRekapOpen}
            onClose={() => setIsRekapOpen(false)}
            session={activeSession}
            students={students.filter(
              (s) => s.classId.toLowerCase() === activeSession.classId.toLowerCase()
            )}
          />
        )}

        {/* 4. Subject Stats Modal */}
        {statsTarget && (
          <SubjectStatsModal
            isOpen={Boolean(statsTarget)}
            onClose={() => setStatsTarget(null)}
            session={statsTarget.session}
            subject={statsTarget.subject}
            students={students.filter(
              (s) => s.classId.toLowerCase() === statsTarget.session.classId.toLowerCase()
            )}
          />
        )}

        {/* 5. Import Analysis Modal */}
        <ImportAnalysisModal
          isOpen={isImportOpen}
          onClose={() => {
            setIsImportOpen(false);
            setImportContext(null);
          }}
          activeSession={activeSession}
          students={students}
          importContext={importContext}
          onImportComplete={(updatedSession) => {
            if (importContext?.callerMode === 'GURU_BIDANG') {
              // Mode Guru Bidang: Simpan sesi per kelas tanpa mengunci / memicu mode wali kelas
              saveSessionForClass(updatedSession, { skipActiveSessionSync: true });
              setTeacherWorkspaceRefreshKey((prev) => prev + 1);
              const firstSubj = updatedSession.subjects?.[0];
              if (firstSubj) {
                setExternalTeacherSelection({
                  subjectName: importContext.targetSubjectName || firstSubj.subjectName,
                  examType: updatedSession.examType,
                  schoolYear: updatedSession.schoolYear,
                  classId: updatedSession.classId,
                  seq: Date.now(),
                });
              }
            } else {
              // Mode Wali Kelas:
              saveSessionForClass(updatedSession);
              setActiveSession(updatedSession);
            }
            setIsImportOpen(false);
            setImportContext(null);
          }}
        />

        {/* 6. Modal Kelola & Pilih Sesi Analisis (Non-Destruktif & Aman) */}
        <AnalysisSessionManagerModal
          isOpen={isSessionPickerOpen}
          onClose={() => setIsSessionPickerOpen(false)}
          activeSession={activeSession}
          onSelectSession={(session) => {
            saveSessionForClass(session);
            setActiveSession(session);
            setIsSessionPickerOpen(false);
          }}
          onCreateNewSession={() => {
            setActiveSession(null);
            setIsSessionPickerOpen(false);
          }}
          onSessionDeleted={(deleted) => {
            if (
              activeSession &&
              (activeSession.sessionId === deleted.sessionId ||
                activeSession.classId.toLowerCase() === deleted.classId.toLowerCase())
            ) {
              setActiveSession(null);
            }
          }}
          masterClasses={masterClasses}
        />

        {/* 7. Modal Buka / Pindah HP (Tetap hormati mode aktif guru saat ini) */}
        <RestoreAnalysisModal
          isOpen={isRestoreModalOpen}
          onClose={() => setIsRestoreModalOpen(false)}
          masterClasses={masterClasses}
          students={students}
          onOpenImportExcel={() => {
            setImportContext(
              personaMode === 'GURU_BIDANG'
                ? { callerMode: 'GURU_BIDANG' }
                : {
                    callerMode: 'WALI_KELAS',
                    targetClassId: activeSession?.classId,
                    targetClassName: activeSession?.className,
                    targetClassSession: activeSession,
                  }
            );
            setIsImportOpen(true);
          }}
          onRestoreSession={(restored) => {
            if (personaMode === 'GURU_BIDANG') {
              const taggedSession: AnalysisSession = {
                ...restored,
                createdInMode: restored.createdInMode || 'GURU_BIDANG',
                subjects: (restored.subjects || []).map((subj) => ({
                  ...subj,
                  createdInMode: 'GURU_BIDANG',
                })),
              };
              saveSessionForClass(taggedSession, { skipActiveSessionSync: true });
              setTeacherWorkspaceRefreshKey((prev) => prev + 1);
              const firstSubj = taggedSession.subjects?.[0];
              if (firstSubj) {
                setExternalTeacherSelection({
                  subjectName: firstSubj.subjectName,
                  examType: taggedSession.examType,
                  schoolYear: taggedSession.schoolYear,
                  classId: taggedSession.classId,
                  seq: Date.now(),
                });
              }
            } else {
              const taggedSession: AnalysisSession = {
                ...restored,
                createdInMode: 'WALI_KELAS',
                subjects: (restored.subjects || []).map((subj) => ({
                  ...subj,
                  createdInMode: subj.createdInMode || 'WALI_KELAS',
                })),
              };
              saveSessionForClass(taggedSession);
              setActiveSession(taggedSession);
            }
            setIsRestoreModalOpen(false);
          }}
          onDownloadBlankExcel={handleDownloadBlankExcelFromModal}
        />

        {/* 8. Kotak Unduhan Berkas Analisis Lengkap (100% Selesai) */}
        <CompletedAnalysisDownloadBoxModal
          isOpen={isDownloadBoxOpen}
          onClose={() => setIsDownloadBoxOpen(false)}
        />

        {/* 9. Panduan Singkat 1-Klik */}
        <QuickHelpModal
          isOpen={isHelpOpen}
          onClose={() => setIsHelpOpen(false)}
          title="Cara Pakai Olah Nilai & Analisis Soal"
          subtitle="Panduan singkat 4 langkah untuk Bapak/Ibu Guru"
          steps={[
            {
              title: 'Pilih Cara Pengisian',
              description:
                'Pilih "Wali Kelas" untuk mengolah semua mata pelajaran dalam 1 kelas, atau pilih "Guru Bidang" untuk 1 mata pelajaran di banyak kelas.',
            },
            {
              title: 'Masukkan Jawaban / Nilai Siswa',
              description:
                'Klik nama mata pelajaran lalu isi skor tiap siswa, atau gunakan tombol "Unggah Excel" jika sudah menyiapkan nilai di lembar Excel.',
            },
            {
              title: 'Unduh File Excel (.xlsx)',
              description:
                'Setelah selesai, klik "Unduh Excel" untuk menyimpan arsip pribadi.',
            },
            {
              title: 'Unduh Berkas yang Sudah Lengkap',
              description:
                'Untuk unduh cepat analisis yang sudah 100%, buka menu "Berkas Lengkap".',
            },
          ]}
          tipText="File Excel hasil unduhan bisa dibuka lagi lewat menu 'Buka / Pindah HP'."
        />

        {/* 10. Popup Otomatis Pengingat Unduh Saat Mapel Selesai 100% */}
        {completedSubjectPrompt && (
          <div
            className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-[2px] animate-[fadeIn_150ms_ease-out] font-sans"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setCompletedSubjectPrompt(null);
            }}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="completed-subject-download-title"
              className="w-full max-w-sm bg-white border border-emerald-200 rounded-2xl shadow-2xl overflow-hidden text-slate-800"
            >
              <div className="px-4 py-3.5 bg-emerald-50/90 border-b border-emerald-200/70 flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                    <CheckCircle2 className="w-4.5 h-4.5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h3
                      id="completed-subject-download-title"
                      className="text-sm font-bold text-slate-900 leading-snug"
                    >
                      {completedSubjectPrompt.subject.subjectName} Selesai 100%
                    </h3>
                    <p className="text-[11.5px] text-emerald-800 font-medium mt-0.5 tabular-nums">
                      Kelas {completedSubjectPrompt.session.className} ·{' '}
                      {completedSubjectPrompt.students.length}/
                      {completedSubjectPrompt.students.length} siswa
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCompletedSubjectPrompt(null)}
                  className="w-7 h-7 rounded-lg hover:bg-emerald-100/80 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                  aria-label="Tutup pengingat unduh"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Segera unduh file Excel agar nilai aman tersimpan di perangkat Anda.
                </p>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = completedSubjectPrompt;
                      setCompletedSubjectPrompt(null);
                      try {
                        exportSingleSubjectToExcel(
                          target.session,
                          target.subject,
                          target.students
                        );
                      } catch (err: any) {
                        console.error('Gagal mengunduh Excel mapel:', err);
                        alert(
                          'Gagal mengunduh file Excel: ' +
                            (err?.message || 'Terjadi kesalahan')
                        );
                      }
                    }}
                    className="w-full h-10 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Unduh Excel Mapel Ini</span>
                  </button>

                  {completedSubjectPrompt.sourceMode === 'WALI_KELAS' &&
                    completedSubjectPrompt.session.subjects.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const target = completedSubjectPrompt;
                          setCompletedSubjectPrompt(null);
                          try {
                            exportAnalysisProjectToExcel(
                              target.session,
                              target.students
                            );
                          } catch (err: any) {
                            console.error('Gagal mengunduh rekap Excel:', err);
                            alert(
                              'Gagal mengunduh file rekap Excel: ' +
                                (err?.message || 'Terjadi kesalahan')
                            );
                          }
                        }}
                        className="w-full h-9 px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Unduh Semua Mapel (Rekap Kelas)</span>
                      </button>
                    )}

                  <button
                    type="button"
                    onClick={() => setCompletedSubjectPrompt(null)}
                    className="w-full h-9 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold text-xs transition-colors cursor-pointer"
                  >
                    Nanti Saja
                  </button>
                </div>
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
