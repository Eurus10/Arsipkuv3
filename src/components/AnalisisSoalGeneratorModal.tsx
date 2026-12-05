import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  FileSpreadsheet,
  X,
  Sparkles,
  Download,
  AlertCircle,
  CheckCircle2,
  Loader2,
  BookOpen,
  Users,
  Layers,
  FolderOpen,
  HelpCircle,
  Plus,
  RefreshCw,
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
  saveActiveSession,
  clearActiveSession,
  createNewSession,
  addSubjectToSession,
  addMultipleSubjectsToSession,
  removeSubjectFromSession,
  saveStudentSubjectResult,
  saveSessionForClass,
} from '../services/analysis/analysisSessionService';
import { SessionSetupCard } from './analysis/SessionSetupCard';
import { SessionDashboard } from './analysis/SessionDashboard';
import { SubjectTeacherWorkspace } from './analysis/SubjectTeacherWorkspace';
import { SubjectConfigModal } from './analysis/SubjectConfigModal';
import { LoadEraporSubjectsModal } from './analysis/LoadEraporSubjectsModal';
import { StudentAnswerInputModal } from './analysis/StudentAnswerInputModal';
import { SessionRekapModal } from './analysis/SessionRekapModal';
import { SubjectStatsModal } from './analysis/SubjectStatsModal';
import { ImportAnalysisModal } from './analysis/ImportAnalysisModal';
import { PillStepper } from './analysis/PillStepper';
import { AnalysisSessionManagerModal } from './analysis/AnalysisSessionManagerModal';
import { RestoreAnalysisModal } from './analysis/RestoreAnalysisModal';
import {
  getSessionForClass,
  getOrCreateSessionForClass,
} from '../services/analysis/analysisSessionService';
import {
  findBestSubjectInSession,
  isSameCanonicalSubject,
} from '../services/analysis/analysisSubjectAliasing';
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

  // Active Session state
  const [activeSession, setActiveSession] = useState<AnalysisSession | null>(null);

  // Persona Mode: 'WALI_KELAS' | 'GURU_BIDANG' | 'LEGACY_BLANK'
  const [personaMode, setPersonaMode] = useState<'WALI_KELAS' | 'GURU_BIDANG' | 'LEGACY_BLANK'>('WALI_KELAS');

  // Sub-modal states
  const [isSubjectConfigOpen, setIsSubjectConfigOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<AnalysisSubject | null>(null);
  const [isBatchLoadOpen, setIsBatchLoadOpen] = useState(false);

  const [isStudentInputOpen, setIsStudentInputOpen] = useState(false);
  const [activeInputSubject, setActiveInputSubject] = useState<AnalysisSubject | null>(null);
  const [teacherWorkspaceRefreshKey, setTeacherWorkspaceRefreshKey] = useState(0);

  const [isRekapOpen, setIsRekapOpen] = useState(false);

  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [activeStatsSubject, setActiveStatsSubject] = useState<AnalysisSubject | null>(null);

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importContext, setImportContext] = useState<AnalysisImportContext | null>(null);
  const [isSessionPickerOpen, setIsSessionPickerOpen] = useState(false);
  const [isRestoreModalOpen, setIsRestoreModalOpen] = useState(false);

  // Legacy Blank Template Form State (Default resmi: 25 PG, 10 Isian, 5 Uraian)
  const [blankClassId, setBlankClassId] = useState<string>('');
  const [blankPgCount, setBlankPgCount] = useState<string>('25');
  const [blankIsianCount, setBlankIsianCount] = useState<string>('10');
  const [blankTypeC, setBlankTypeC] = useState<'Essay/Uraian' | 'Menjodohkan'>('Essay/Uraian');
  const [blankCCount, setBlankCCount] = useState<string>('5');
  const [blankStatus, setBlankStatus] = useState<{
    type: 'loading' | 'success' | 'error';
    message: string;
  } | null>(null);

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
      if (!blankClassId && updated.length > 0) {
        setBlankClassId(updated[0].id);
      }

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

    // Load active session from cache
    const saved = getActiveSession();
    if (saved) {
      setActiveSession(saved);
    }
  }, [blankClassId]);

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
      try {
        const { isValid, message } = await verifyActiveTokenRealtime('analysis', false);
        if (!isValid) {
          alert(`Sesi akses berakhir: ${message || 'Lisensi token telah dinonaktifkan atau masa aktif habis.'}`);
          onClose();
        }
      } catch (err) {
        console.error('Error during token watchdog check:', err);
      }
    }, 45000); // Check every 45s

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
    });
    setActiveSession(updated);
    setIsSubjectConfigOpen(false);
    setEditingSubject(null);
  };

  // Handler: Batch Load Multiple Subjects from e-Rapor
  const handleBatchAddSubjects = (
    items: Array<{
      subjectId: string;
      subjectName: string;
      teacherName?: string;
      config: AnalysisQuestionConfig;
    }>
  ) => {
    if (!activeSession) return;
    const updated = addMultipleSubjectsToSession(activeSession, items);
    setActiveSession(updated);
    setIsBatchLoadOpen(false);
  };

  // Handler: Save Student Result
const handleSaveStudentResult = (
  subjectId: string,
  result: {
    studentId: string;
    studentName: string;
    answers: import('../types/analysisTypes').StudentAnswers;
  }
) => {
  if (!activeSession) return;

  const updated = saveStudentSubjectResult(
    activeSession,
    subjectId,
    result
  );

  // Update session utama
  setActiveSession(updated);

  // Penting:
  // Update subject yang sedang dibuka di modal agar
  // data studentResults langsung terlihat tanpa harus
  // menutup modal terlebih dahulu.
  let updatedSubject = updated.subjects.find(
    (s) => s.subjectId === subjectId
  );
  if (!updatedSubject && activeInputSubject) {
    updatedSubject = findBestSubjectInSession(updated, activeInputSubject.subjectName, subjectId) || undefined;
  }

  if (updatedSubject) {
    setActiveInputSubject(updatedSubject);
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
      wsData.push(['Mata Pelajaran', ':', '', '', 'Kelas', ':', className]);
      wsData.push(['Guru Pengampu', ':', '', '', 'Tahun Pelajaran', ':', '2025/2026']);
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

  // Handler: Legacy Blank Excel Generator
  const handleGenerateBlankExcel = () => {
    setBlankStatus(null);
    if (!blankClassId) {
      setBlankStatus({ type: 'error', message: 'Silakan pilih kelas.' });
      return;
    }

    const pg = parseInt(blankPgCount, 10);
    const isian = parseInt(blankIsianCount, 10);
    const c = parseInt(blankCCount, 10);

    if (isNaN(pg) || isNaN(isian) || isNaN(c) || pg < 0 || isian < 0 || c < 0) {
      setBlankStatus({
        type: 'error',
        message: 'Jumlah soal harus berupa angka valid (minimal 0).',
      });
      return;
    }

    if (pg + isian + c === 0) {
      setBlankStatus({ type: 'error', message: 'Jumlah butir soal tidak boleh 0.' });
      return;
    }

    const classStudents = students.filter(
      (s) => s.classId.toLowerCase() === blankClassId.toLowerCase()
    );
    if (classStudents.length === 0) {
      setBlankStatus({
        type: 'error',
        message: 'Belum ada data siswa untuk kelas ini di menu Data Siswa.',
      });
      return;
    }

    setBlankStatus({ type: 'loading', message: 'Membuat Excel...' });

    try {
      const sortedStudents = [...classStudents].sort((a, b) =>
        a.name.localeCompare(b.name, 'id', { sensitivity: 'base' })
      );
      const foundCls = masterClasses.find((cls) => cls.id === blankClassId);
      const className = foundCls ? foundCls.name : blankClassId;
      const todayStr = new Date().toISOString().split('T')[0];
      const filename = `Template_Analisis_Kosong_Kelas_${className}_${todayStr}.xlsx`;

      const wsData: any[][] = [];
      wsData.push(['YAYASAN DAARUL FIKRI TIGARAKSA']);
      wsData.push(['SEKOLAH DASAR ISLAM TERPADU (SDIT) AL FIKRI']);
      wsData.push(['LEMBAR ANALISIS BUTIR SOAL & CAPAIAN UJIAN']);
      wsData.push([]);
      wsData.push(['Mata Pelajaran', ':', '', '', 'Kelas', ':', className]);
      wsData.push(['Guru Pengampu', ':', '', '', 'Tahun Pelajaran', ':', '2025/2026']);
      wsData.push(['Jenis Ujian', ':', '', '', 'Tanggal', ':', todayStr]);
      wsData.push([]);

      const headerRow: string[] = ['No', 'Nama Peserta Didik'];
      for (let i = 1; i <= pg; i++) headerRow.push(`PG ${i}`);
      for (let i = 1; i <= isian; i++) headerRow.push(`IS ${i}`);
      const partCLabel = blankTypeC === 'Essay/Uraian' ? 'UR' : 'MJ';
      for (let i = 1; i <= c; i++) headerRow.push(`${partCLabel} ${i}`);
      headerRow.push('Jml Benar', 'Total Skor', 'Nilai Akhir', 'Keterangan');
      wsData.push(headerRow);

      const totalQ = pg + isian + c;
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

      setBlankStatus({
        type: 'success',
        message: `Berhasil mengunduh template Excel kosong untuk Kelas ${className}!`,
      });
    } catch (err: any) {
      console.error('Error generating blank Excel:', err);
      setBlankStatus({
        type: 'error',
        message: `Gagal membuat file Excel: ${err.message || 'Error'}`,
      });
    }
  };

  // Handler: Switch Class in Mode Wali Kelas
  const handleSwitchClass = (targetClassId: string) => {
    const existing = getSessionForClass(targetClassId);
    if (existing) {
      setActiveSession(existing);
    } else {
      const found = masterClasses.find(
        (c) => c.id.toLowerCase() === targetClassId.toLowerCase()
      );
      const classStudents = students.filter(
        (s) => s.classId.toLowerCase() === targetClassId.toLowerCase()
      );
      const newSess = getOrCreateSessionForClass({
        classId: targetClassId,
        className: found ? found.name : targetClassId,
        examType: activeSession?.examType || 'SAS',
        schoolYear: activeSession?.schoolYear || '2025/2026',
        teacherName: found?.waliKelas || '',
        kktp: activeSession?.kktp || 70,
        students: classStudents,
      });
      setActiveSession(newSess);
    }
  };

  // Handler: Open Student Input from Mode Guru Bidang
  const handleOpenStudentInputFromTeacher = (
    session: AnalysisSession,
    subject: AnalysisSubject
  ) => {
    setActiveSession(session);
    setActiveInputSubject(subject);
    setIsStudentInputOpen(true);
  };

  // Handler: Open Subject Stats from Mode Guru Bidang
  const handleOpenSubjectStatsFromTeacher = (
    session: AnalysisSession,
    subject: AnalysisSubject
  ) => {
    setActiveSession(session);
    setActiveStatsSubject(subject);
    setIsStatsOpen(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-900/60 sm:items-center sm:justify-center sm:p-4 backdrop-blur-none sm:backdrop-blur-sm animate-[fadeIn_200ms_ease-out] font-sans"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full mobile-modal-full sm:h-auto sm:max-h-[94vh] sm:max-w-4xl flex flex-col bg-[#F8FAFC] border-0 sm:border sm:border-slate-200/90 rounded-none sm:rounded-3xl shadow-2xl overflow-hidden text-slate-800">
        {/* TOP MODAL HEADER */}
        <div className="px-4 sm:px-6 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:py-3.5 bg-white border-b border-slate-200/80 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
              Lembar Analisis Soal
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal lembar analisis soal"
            className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-all cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* MODAL BODY */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3 sm:p-5 overscroll-contain pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3.5">
          {/* 3 COMPACT MODE CARDS */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {/* KARTU 1: WALI KELAS */}
            <button
              type="button"
              onClick={() => setPersonaMode('WALI_KELAS')}
              className={`relative py-2.5 px-2 sm:py-3 sm:px-3 rounded-2xl border transition-all cursor-pointer flex flex-col items-center justify-center text-center gap-1.5 ${
                personaMode === 'WALI_KELAS'
                  ? 'bg-emerald-50/70 border-emerald-500 text-emerald-950 shadow-2xs ring-1 ring-emerald-500/20'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Users className={`w-5 h-5 ${personaMode === 'WALI_KELAS' ? 'text-emerald-600' : 'text-slate-500'}`} />
              <span className="text-xs font-semibold tracking-tight leading-tight">
                Wali Kelas
              </span>
            </button>

            {/* KARTU 2: GURU BIDANG */}
            <button
              type="button"
              onClick={() => setPersonaMode('GURU_BIDANG')}
              className={`relative py-2.5 px-2 sm:py-3 sm:px-3 rounded-2xl border transition-all cursor-pointer flex flex-col items-center justify-center text-center gap-1.5 ${
                personaMode === 'GURU_BIDANG'
                  ? 'bg-emerald-50/70 border-emerald-500 text-emerald-950 shadow-2xs ring-1 ring-emerald-500/20'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <BookOpen className={`w-5 h-5 ${personaMode === 'GURU_BIDANG' ? 'text-emerald-600' : 'text-slate-500'}`} />
              <span className="text-xs font-semibold tracking-tight leading-tight">
                Guru Bidang
              </span>
            </button>

            {/* KARTU 3: BUKA / PULIHKAN */}
            <button
              type="button"
              onClick={() => setIsRestoreModalOpen(true)}
              className="relative py-2.5 px-2 sm:py-3 sm:px-3 rounded-2xl border border-amber-200/90 bg-amber-50/60 hover:bg-amber-50 hover:border-amber-300 transition-all cursor-pointer flex flex-col items-center justify-center text-center gap-1.5"
            >
              <FolderOpen className="w-5 h-5 text-amber-600" />
              <span className="text-xs font-semibold text-slate-800 tracking-tight leading-tight">
                Buka/Pulihkan
              </span>
            </button>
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
                  setActiveInputSubject(subj);
                  setIsStudentInputOpen(true);
                }}
                onOpenSubjectStats={(subj) => {
                  setActiveStatsSubject(subj);
                  setIsStatsOpen(true);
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
                onOpenBatchLoadErapor={() => setIsBatchLoadOpen(true)}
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
                  saveSessionForClass(session);
                  setActiveSession(session);
                }}
              />
            )
          ) : personaMode === 'GURU_BIDANG' ? (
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
            />
          ) : (
            /* 3. GENERATOR TEMPLATE KOSONG (KLASIK) */
            <div className="max-w-xl mx-auto bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-8 space-y-6 shadow-sm">
              <div className="pb-4 border-b border-slate-150">
                <h3 className="text-base sm:text-lg font-bold text-slate-900">Generator Template Excel Kosong</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Unduh format lembar analisis butir soal kosong dengan daftar nama siswa yang terisi otomatis.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                    Pilih Kelas
                  </label>
                  <select
                    value={blankClassId}
                    onChange={(e) => setBlankClassId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:bg-white rounded-xl px-3.5 py-2.5 text-sm text-slate-800 font-medium outline-none focus:border-sky-500 transition-colors"
                  >
                    {masterClasses.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        Kelas {cls.name} ({cls.levelName})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                      Jumlah Soal PG
                    </label>
                    <PillStepper
                      value={Number(blankPgCount) || 0}
                      onChange={(v) => setBlankPgCount(String(v))}
                      min={0}
                      max={100}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                      Jumlah Soal Isian
                    </label>
                    <PillStepper
                      value={Number(blankIsianCount) || 0}
                      onChange={(v) => setBlankIsianCount(String(v))}
                      min={0}
                      max={100}
                      className="w-full"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                      Jenis Bagian C
                    </label>
                    <select
                      value={blankTypeC}
                      onChange={(e) => setBlankTypeC(e.target.value as any)}
                      className="w-full bg-slate-50 border border-slate-200 focus:bg-white rounded-xl px-3.5 py-2.5 text-sm text-slate-800 font-medium outline-none focus:border-sky-500 cursor-pointer transition-colors"
                    >
                      <option value="Essay/Uraian">Essay / Uraian</option>
                      <option value="Menjodohkan">Menjodohkan</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                      Jumlah Bagian C
                    </label>
                    <PillStepper
                      value={Number(blankCCount) || 0}
                      onChange={(v) => setBlankCCount(String(v))}
                      min={0}
                      max={100}
                      className="w-full"
                    />
                  </div>
                </div>

                {blankStatus && (
                  <div
                    className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                      blankStatus.type === 'error'
                        ? 'bg-rose-50 border border-rose-200 text-rose-700'
                        : blankStatus.type === 'success'
                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                        : 'bg-sky-50 border border-sky-200 text-sky-700'
                    }`}
                  >
                    {blankStatus.type === 'error' && <AlertCircle className="w-4 h-4" />}
                    {blankStatus.type === 'success' && <CheckCircle2 className="w-4 h-4" />}
                    {blankStatus.type === 'loading' && (
                      <span className="w-3.5 h-3.5 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
                    )}
                    <span>{blankStatus.message}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleGenerateBlankExcel}
                  className="w-full py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs tracking-wide flex items-center justify-center gap-2 shadow-xs cursor-pointer transition-all"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh File Excel Kosong (.xlsx)</span>
                </button>
              </div>
            </div>
          )}
        </div>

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
          onOpenBatchLoad={() => setIsBatchLoadOpen(true)}
          onSave={handleSaveSubjectConfig}
        />

        {/* 1b. Batch Load e-Rapor Subjects Modal */}
        {activeSession && (
          <LoadEraporSubjectsModal
            isOpen={isBatchLoadOpen}
            onClose={() => setIsBatchLoadOpen(false)}
            session={activeSession}
            activeClass={currentActiveClass}
            onConfirm={handleBatchAddSubjects}
          />
        )}

        {/* 2. Student Answer Input Modal */}
        {activeSession && activeInputSubject && (
          <StudentAnswerInputModal
            isOpen={isStudentInputOpen}
            onClose={() => {
              setIsStudentInputOpen(false);
              setActiveInputSubject(null);
              setTeacherWorkspaceRefreshKey((prev) => prev + 1);
            }}
            session={activeSession}
            subject={activeInputSubject}
            students={students.filter(
              (s) => s.classId.toLowerCase() === activeSession.classId.toLowerCase()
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
        {activeSession && activeStatsSubject && (
          <SubjectStatsModal
            isOpen={isStatsOpen}
            onClose={() => {
              setIsStatsOpen(false);
              setActiveStatsSubject(null);
            }}
            session={activeSession}
            subject={activeStatsSubject}
            students={students.filter(
              (s) => s.classId.toLowerCase() === activeSession.classId.toLowerCase()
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
              saveSessionForClass(updatedSession);
              setTeacherWorkspaceRefreshKey((prev) => prev + 1);
              // Sinkronkan activeSession hanya jika kelasnya sama persis
              if (
                activeSession &&
                activeSession.classId.toLowerCase() === updatedSession.classId.toLowerCase()
              ) {
                setActiveSession(updatedSession);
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

        {/* 7. Modal Buka / Pulihkan Analisis (3 Menu Pilihan Sesuai Desain Baru) */}
        <RestoreAnalysisModal
          isOpen={isRestoreModalOpen}
          onClose={() => setIsRestoreModalOpen(false)}
          masterClasses={masterClasses}
          students={students}
          onOpenImportExcel={() => {
            setImportContext({
              callerMode: 'WALI_KELAS',
            });
            setIsImportOpen(true);
          }}
          onRestoreSession={(restored) => {
            saveSessionForClass(restored);
            setActiveSession(restored);
            setPersonaMode('WALI_KELAS');
            setIsRestoreModalOpen(false);
          }}
          onDownloadBlankExcel={handleDownloadBlankExcelFromModal}
        />
          </>,
          document.body
        )}
    </div>
  );
};
