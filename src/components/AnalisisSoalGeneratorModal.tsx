import React, { useState, useEffect } from 'react';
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
import { findBestSubjectInSession } from '../services/analysis/analysisSubjectAliasing';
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
        <div className="px-4 sm:px-6 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:py-3.5 bg-white border-b border-slate-200/80 flex items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <h2 className="text-sm sm:text-lg font-bold text-slate-900 tracking-tight truncate">
              Olah Nilai &amp; Analisis Soal
            </h2>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsDownloadBoxOpen(true)}
              title="Unduh langsung file rekap analisis yang sudah 100% selesai tanpa membuka sesi"
              className="h-9 px-2.5 sm:px-3 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FolderArchive className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Berkas Lengkap</span>
              <span className="sm:hidden">Berkas</span>
            </button>

            <button
              type="button"
              onClick={() => setIsHelpOpen(true)}
              title="Panduan singkat cara memakai menu Olah Nilai & Analisis Soal"
              className="h-9 px-2.5 sm:px-3 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Cara Pakai</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup analisis soal"
              className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-all cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* MODAL BODY */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3 sm:p-5 overscroll-contain pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3.5">
          {/* 3 COMPACT MODE CARDS */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {/* KARTU 1: WALI KELAS */}
            <button
              type="button"
              onClick={() => setPersonaMode('WALI_KELAS')}
              className={`relative py-2.5 px-2 sm:py-3 sm:px-3 rounded-2xl border transition-all cursor-pointer flex flex-col items-center justify-center text-center gap-1 ${
                personaMode === 'WALI_KELAS'
                  ? 'bg-emerald-50/80 border-emerald-500 text-emerald-950 shadow-2xs ring-1 ring-emerald-500/20'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Users className={`w-5 h-5 ${personaMode === 'WALI_KELAS' ? 'text-emerald-600' : 'text-slate-500'}`} />
              <span className="text-xs font-bold tracking-tight leading-tight">
                Wali Kelas
              </span>
              <span className={`text-[10px] leading-tight hidden sm:block ${personaMode === 'WALI_KELAS' ? 'text-emerald-700 font-medium' : 'text-slate-400'}`}>
                1 kelas, semua mapel
              </span>
            </button>

            {/* KARTU 2: GURU BIDANG (Warna Sky/Indigo agar langsung beda) */}
            <button
              type="button"
              onClick={() => setPersonaMode('GURU_BIDANG')}
              className={`relative py-2.5 px-2 sm:py-3 sm:px-3 rounded-2xl border transition-all cursor-pointer flex flex-col items-center justify-center text-center gap-1 ${
                personaMode === 'GURU_BIDANG'
                  ? 'bg-sky-50/90 border-sky-500 text-sky-950 shadow-2xs ring-1 ring-sky-500/20'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <BookOpen className={`w-5 h-5 ${personaMode === 'GURU_BIDANG' ? 'text-sky-600' : 'text-slate-500'}`} />
              <span className="text-xs font-bold tracking-tight leading-tight">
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
              className="relative py-2.5 px-2 sm:py-3 sm:px-3 rounded-2xl border border-amber-200/90 bg-amber-50/60 hover:bg-amber-50 hover:border-amber-300 transition-all cursor-pointer flex flex-col items-center justify-center text-center gap-1"
            >
              <FolderOpen className="w-5 h-5 text-amber-600" />
              <span className="text-xs font-bold text-slate-800 tracking-tight leading-tight">
                Buka / Pindah HP
              </span>
              <span className="text-[10px] leading-tight text-amber-700/80 hidden sm:block">
                File Excel &amp; kode tarik
              </span>
            </button>
          </div>

          {/* PERSISTENT REMINDER BANNER: WAJIB UNDUH EXCEL */}
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50/90 px-3.5 py-2.5 text-amber-950 shadow-2xs">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-[11.5px] sm:text-xs font-medium leading-relaxed">
              <strong className="font-bold">Pengingat Penting:</strong> Menu ini hanya alat bantu (bukan penyimpanan utama di Admin). Setiap selesai input nilai, <strong className="font-bold underline decoration-amber-500">wajib klik Unduh File Excel (.xlsx)</strong> dan simpan di HP/Laptop Anda.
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
            className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs animate-[fadeIn_150ms_ease-out]"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setShowEntryDownloadWarning(false);
            }}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="analisis-entry-warning-title"
              className="w-full max-w-md bg-white border-2 border-amber-400 rounded-3xl shadow-2xl overflow-hidden text-slate-800"
            >
              <div className="px-5 py-4 bg-gradient-to-r from-amber-500 to-orange-500 text-white flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-[10px] font-extrabold uppercase tracking-wider text-amber-100">
                      Peringatan Wajib Sebelum Mulai
                    </span>
                    <h3
                      id="analisis-entry-warning-title"
                      className="text-sm sm:text-base font-extrabold leading-snug"
                    >
                      Selalu Unduh File Excel Anda!
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowEntryDownloadWarning(false)}
                  className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
                  aria-label="Tutup peringatan"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3.5">
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs sm:text-[13px] text-amber-950 font-medium leading-relaxed">
                  Generator Analisis Soal ini hanya sebagai <strong className="font-bold">alat bantu hitung sementara</strong>, bukan tempat penyimpanan arsip permanen di Admin.
                </div>

                <ul className="space-y-2 text-xs text-slate-700 leading-relaxed">
                  <li className="flex items-start gap-2.5">
                    <Download className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      Setelah selesai mengisi nilai, <strong className="text-slate-900">wajib langsung klik tombol &ldquo;Unduh File Excel (.xlsx)&rdquo;</strong> berwarna oranye agar file tersimpan aman di HP/Laptop Anda.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      File Excel hasil unduhan dapat dibuka ulang kapan saja melalui menu <strong className="text-slate-900">Buka Excel</strong> jika ingin melanjutkan atau mengedit data.
                    </span>
                  </li>
                </ul>

                <button
                  type="button"
                  onClick={() => setShowEntryDownloadWarning(false)}
                  className="w-full py-3 px-4 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Saya Mengerti, Lanjut ke Analisis</span>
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
              setStudentInputTarget(null);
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
              title: 'Wajib Unduh File Excel (.xlsx)',
              description:
                'Setelah selesai, klik tombol oranye "Unduh File Excel (.xlsx)" dan simpan file di HP atau laptop Anda sebagai arsip pribadi.',
            },
            {
              title: 'Unduh Berkas yang Sudah Lengkap',
              description:
                'Jika hanya butuh mengunduh file analisis STS/SAS yang sudah 100% selesai tanpa membuka sesi, klik tombol "Berkas Lengkap" di kanan atas.',
            },
          ]}
          tipText="File Excel hasil unduhan bisa dibuka lagi kapan saja melalui menu 'Buka / Pindah HP' jika ingin melanjutkan edit nilai."
        />
          </>,
          document.body
        )}
    </div>
  );
};
