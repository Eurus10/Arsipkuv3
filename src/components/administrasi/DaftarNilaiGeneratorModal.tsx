import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  X,
  Download,
  Calculator,
  Upload,
  Save,
  FolderOpen,
  RotateCcw,
  Search,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
  ListOrdered,
  Table2,
  CheckCircle2,
  Trash2,
  AlertTriangle,
  ListChecks,
  BarChart3,
  Send,
  Lock,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  ArrowDownToLine,
  Loader2,
  Minus,
} from 'lucide-react';
import {
  getStoredStudentsLocal,
  subscribeToStudents,
  type Student,
} from '../../services/studentStorage';
import { getActiveTeacherSession } from '../../services/teacherStorage';
import { DEFAULT_CLASS_TEACHERS } from '../../types/raporSts';
import {
  exportDaftarNilaiToExcel,
  exportDaftarNilaiRekapSemuaMapelToExcel,
  type NilaiStudentRow,
  type RekapSemuaMapelSubjectSheet,
  type RekapSemuaMapelStudentRow,
} from '../../services/administrasiExcelService';
import {
  DEFAULT_DAFTAR_NILAI_SUBJECTS,
  DEFAULT_KKTP,
  normalizeClassId,
  normalizeSubjectKey,
  buildDaftarNilaiDraftId,
  sanitizeScoreInput,
  calculateStudentAverageScore,
  countStudentFilledFields,
  countDraftStats,
  hasAnyScoreInMap,
  getAllDaftarNilaiDrafts,
  getDaftarNilaiDraft,
  saveDaftarNilaiDraft,
  deleteDaftarNilaiDraft,
  getLastDaftarNilaiContext,
  saveLastDaftarNilaiContext,
  resolveTeacherScopeKey,
  isHomeroomTeacherForClass,
  buildTargetPlanId,
  getTargetSubjectPlan,
  saveTargetSubjectPlan,
  getFilledSubjectsInClass,
  evaluatePassStatus,
  buildClassMultiSubjectRecap,
  type StudentScoreData,
  type DaftarNilaiDraft,
} from '../../services/administrasi/daftarNilaiStorageService';
import {
  buildGradeSubmissionId,
  sendGradeSubmission,
  subscribeToGradeSubmissions,
  extractExternalSubjectDraftsForClass,
  type GradeSubmissionItem,
  type GradeSubmissionSubjectSnapshot,
} from '../../services/gradeSubmissionService';
import {
  DaftarNilaiImportModal,
  type DaftarNilaiImportPayload,
} from './DaftarNilaiImportModal';
import {
  pullScoresFromAnalysis,
  type AnalysisPullExamTarget,
  type AnalysisPullResult,
} from '../../services/administrasi/daftarNilaiAnalysisBridge';

interface DaftarNilaiGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentsList: Student[];
}

type ViewMode = 'cards' | 'column' | 'table' | 'recap';
type CardFilter = 'all' | 'incomplete' | 'complete';

const SCHOOL_YEAR_OPTIONS = ['2024-2025', '2025-2026', '2026-2027', '2027-2028'];

interface ScoreInputProps {
  value: number | '';
  onCommit: (rawValue: string) => void;
  placeholder?: string;
  className?: string;
  inputRef?: (el: HTMLInputElement | null) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  enterKeyHint?: React.InputHTMLAttributes<HTMLInputElement>['enterKeyHint'];
}

const ScoreInput: React.FC<ScoreInputProps> = ({
  value,
  onCommit,
  placeholder,
  className,
  inputRef,
  onKeyDown,
  enterKeyHint,
}) => {
  const [rawText, setRawText] = useState<string>(value === '' ? '' : String(value));
  const isFocusedRef = useRef(false);

  useEffect(() => {
    if (!isFocusedRef.current) {
      setRawText(value === '' ? '' : String(value));
    }
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    // Allow empty or digits with optional single decimal separator (. or ,)
    if (next !== '' && !/^\d{0,3}([.,]\d{0,2})?$/.test(next)) {
      return;
    }
    setRawText(next);
    if (next === '' || !next.endsWith('.') && !next.endsWith(',')) {
      onCommit(next);
    }
  };

  const handleBlur = () => {
    isFocusedRef.current = false;
    onCommit(rawText);
    const sanitized = sanitizeScoreInput(rawText);
    setRawText(sanitized === '' ? '' : String(sanitized));
  };

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode="decimal"
      enterKeyHint={enterKeyHint}
      value={rawText}
      placeholder={placeholder}
      onFocus={() => {
        isFocusedRef.current = true;
      }}
      onBlur={handleBlur}
      onChange={handleChange}
      onKeyDown={onKeyDown}
      className={className}
    />
  );
};

export const DaftarNilaiGeneratorModal: React.FC<DaftarNilaiGeneratorModalProps> = ({
  isOpen,
  onClose,
  studentsList,
}) => {
  // Synchronize students with Firestore/localStorage fallback
  const [students, setStudents] = useState<Student[]>(() => {
    if (studentsList && studentsList.length > 0) return studentsList;
    return getStoredStudentsLocal();
  });

  useEffect(() => {
    if (studentsList && studentsList.length > 0) {
      setStudents(studentsList);
    } else {
      const unsub = subscribeToStudents((list) => {
        if (list && list.length > 0) {
          setStudents(list);
        }
      });
      return () => unsub();
    }
  }, [studentsList]);

  // Restore last context or defaults
  const initialCtx = useMemo(() => getLastDaftarNilaiContext(), []);

  const [subjectName, setSubjectName] = useState(initialCtx?.subjectName || 'Pendidikan Pancasila');
  const [isCustomSubject, setIsCustomSubject] = useState(() => {
    const subj = initialCtx?.subjectName || 'Pendidikan Pancasila';
    return !DEFAULT_DAFTAR_NILAI_SUBJECTS.includes(subj);
  });
  const [selectedClass, setSelectedClass] = useState(initialCtx?.classId || '2C');
  const [semester, setSemester] = useState(initialCtx?.semester || 'Ganjil');
  const [schoolYear, setSchoolYear] = useState(initialCtx?.schoolYear || '2026-2027');
  const [numChapters, setNumChapters] = useState<number>(4);
  const [numHarian, setNumHarian] = useState<number>(0);
  const [headmasterName, setHeadmasterName] = useState('H. M. HALIM MUSTOMI, S.Pd.');
  const activeTeacherSession = useMemo(() => getActiveTeacherSession(), [isOpen]);

  const resolveDefaultTeacherForClass = useCallback(
    (cls: string): string => {
      const norm = normalizeClassId(cls);
      const activeTeacher = activeTeacherSession || getActiveTeacherSession();
      if (activeTeacher?.name) {
        return activeTeacher.name;
      }
      return DEFAULT_CLASS_TEACHERS[norm]?.name || 'GURU KELAS';
    },
    [activeTeacherSession]
  );

  const [teacherName, setTeacherName] = useState(() =>
    resolveDefaultTeacherForClass(initialCtx?.classId || '2C')
  );

  const isHomeroom = useMemo(
    () => isHomeroomTeacherForClass(activeTeacherSession, selectedClass),
    [activeTeacherSession, selectedClass]
  );
  const teacherScopeKey = useMemo(
    () => resolveTeacherScopeKey(activeTeacherSession, teacherName),
    [activeTeacherSession, teacherName]
  );
  const teacherRoleLabel = useMemo(() => {
    if (selectedClass === 'Semua Kelas') return 'GURU PENGAMPU';
    return isHomeroom ? 'GURU KELAS' : 'GURU MATA PELAJARAN';
  }, [isHomeroom, selectedClass]);

  // Scores map: { studentId -> StudentScoreData }
  const [scores, setScores] = useState<Record<string, StudentScoreData>>({});

  // Target subjects checklist & KKTP state (persisted per TP + Semester + Class + Teacher)
  const [kktp, setKktp] = useState<number>(DEFAULT_KKTP);
  const [targetSubjects, setTargetSubjects] = useState<string[]>(() => [
    initialCtx?.subjectName || 'Pendidikan Pancasila',
  ]);
  const [customTargetInput, setCustomTargetInput] = useState('');
  const [includeExternalSync, setIncludeExternalSync] = useState<boolean>(true);
  const [gradeSubmissions, setGradeSubmissions] = useState<GradeSubmissionItem[]>([]);

  // UI View & Navigation state — default 'column' on mobile (fastest, zero horizontal scroll)
  const [viewMode, setViewMode] = useState<ViewMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'column' : 'table'
  );

  // Never keep 'table' mode active on mobile viewports (< 768px)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleViewportCheck = () => {
      if (window.innerWidth < 768) {
        setViewMode((prev) => (prev === 'table' ? 'column' : prev));
      }
    };
    handleViewportCheck();
    window.addEventListener('resize', handleViewportCheck);
    return () => window.removeEventListener('resize', handleViewportCheck);
  }, []);
  const [isAdvancedSettingsOpen, setIsAdvancedSettingsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [cardFilter, setCardFilter] = useState<CardFilter>('all');
  const [activeColumnKey, setActiveColumnKey] = useState<string>('bab_0'); // 'bab_0'..'bab_7' | 'sts' | 'sas'

  // Persistence & Modals state
  const [savedDrafts, setSavedDrafts] = useState<DaftarNilaiDraft[]>(() => getAllDaftarNilaiDrafts());
  const [saveNotice, setSaveNotice] = useState<string>('');
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isDraftsModalOpen, setIsDraftsModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isTargetModalOpen, setIsTargetModalOpen] = useState(false);
  const [isSendModalOpen, setIsSendModalOpen] = useState(false);
  const [teacherNote, setTeacherNote] = useState('');
  const [isSendingToAdmin, setIsSendingToAdmin] = useState(false);
  const [pullingExamTarget, setPullingExamTarget] = useState<AnalysisPullExamTarget | null>(null);
  const [pullConfirmState, setPullConfirmState] = useState<{
    examTarget: AnalysisPullExamTarget;
    result: AnalysisPullResult;
  } | null>(null);

  // Prevent auto-save immediately while hydrating a newly switched context
  const isHydratingRef = useRef(false);
  const isTargetHydratingRef = useRef(false);
  const skipNextTeacherResetRef = useRef(false);
  const columnInputRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const tableInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Subscribe to grade submissions (sync status + external teacher mapel drafts)
  useEffect(() => {
    if (!isOpen) return;
    const unsub = subscribeToGradeSubmissions((items) => {
      setGradeSubmissions(items);
    });
    return () => unsub();
  }, [isOpen]);

  const availableClasses = useMemo(() => {
    const standard = [
      '1A', '1B', '2A', '2B', '2C', '3A', '3B', '3C',
      '4A', '4B', '5A', '5B', '6A', '6B',
    ];
    const extracted = new Set<string>();
    students.forEach((s) => {
      if (s.classId) {
        const clean = normalizeClassId(s.classId);
        if (clean) extracted.add(clean);
      }
    });
    return Array.from(new Set([...standard, ...extracted])).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [students]);

  const filteredStudents = useMemo(() => {
    if (selectedClass === 'Semua Kelas') return students;
    const target = normalizeClassId(selectedClass);
    return students.filter((s) => normalizeClassId(s.classId) === target);
  }, [students, selectedClass]);

  const currentDraftId = useMemo(
    () =>
      buildDaftarNilaiDraftId({
        schoolYear,
        semester,
        classId: selectedClass,
        subjectName,
      }),
    [schoolYear, semester, selectedClass, subjectName]
  );

  // Hydrate Target Subject Plan & KKTP per (schoolYear, semester, selectedClass, teacherScopeKey)
  useEffect(() => {
    if (!isOpen) return;
    isTargetHydratingRef.current = true;

    const existingPlan = getTargetSubjectPlan({
      schoolYear,
      semester,
      classId: selectedClass,
      teacherKey: teacherScopeKey,
    });

    if (existingPlan) {
      setTargetSubjects(
        existingPlan.targetSubjects.length > 0 ? existingPlan.targetSubjects : [subjectName]
      );
      setKktp(
        typeof existingPlan.kktp === 'number' && existingPlan.kktp > 0
          ? existingPlan.kktp
          : DEFAULT_KKTP
      );
    } else {
      const filled = getFilledSubjectsInClass({
        schoolYear,
        semester,
        classId: selectedClass,
      });
      if (isHomeroom && filled.length > 0) {
        const merged = Array.from(new Set([...filled, subjectName].filter(Boolean)));
        setTargetSubjects(merged);
      } else {
        setTargetSubjects([subjectName].filter(Boolean));
      }
      setKktp(DEFAULT_KKTP);
    }

    const timer = window.setTimeout(() => {
      isTargetHydratingRef.current = false;
    }, 60);

    return () => window.clearTimeout(timer);
  }, [isOpen, schoolYear, semester, selectedClass, teacherScopeKey, isHomeroom]);

  // Persist Target Subject Plan & KKTP changes
  useEffect(() => {
    if (!isOpen || isTargetHydratingRef.current) return;
    const planId = buildTargetPlanId({
      schoolYear,
      semester,
      classId: selectedClass,
      teacherKey: teacherScopeKey,
    });
    saveTargetSubjectPlan({
      id: planId,
      schoolYear,
      semester,
      classId: selectedClass,
      teacherKey: teacherScopeKey,
      targetSubjects,
      kktp: Number.isFinite(kktp) && kktp > 0 ? kktp : DEFAULT_KKTP,
      updatedAt: new Date().toISOString(),
    });
  }, [isOpen, schoolYear, semester, selectedClass, teacherScopeKey, targetSubjects, kktp]);

  // Hydrate draft context when (schoolYear, semester, selectedClass, subjectName) changes
  useEffect(() => {
    if (!isOpen) return;
    isHydratingRef.current = true;

    saveLastDaftarNilaiContext({
      schoolYear,
      semester,
      classId: selectedClass,
      subjectName,
    });

    const existing = getDaftarNilaiDraft(currentDraftId);
    if (existing) {
      setScores(existing.scores || {});
      setNumChapters(existing.numChapters || 4);
      setNumHarian(existing.numHarian ?? 0);
      setHeadmasterName(existing.headmasterName || 'H. M. HALIM MUSTOMI, S.Pd.');
      if (activeTeacherSession?.name) {
        setTeacherName(activeTeacherSession.name);
      } else {
        setTeacherName(existing.teacherName || resolveDefaultTeacherForClass(selectedClass));
      }
      const d = new Date(existing.updatedAt);
      const timeStr = !isNaN(d.getTime())
        ? d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
        : '';
      setSaveNotice(timeStr ? `Draft dimuat (${timeStr})` : 'Draft dimuat');
    } else {
      setScores({});
      setNumHarian(0);
      if (!skipNextTeacherResetRef.current) {
        setTeacherName(resolveDefaultTeacherForClass(selectedClass));
      }
      setSaveNotice('Belum ada draft tersimpan');
    }
    skipNextTeacherResetRef.current = false;

    const timer = window.setTimeout(() => {
      isHydratingRef.current = false;
    }, 50);

    return () => window.clearTimeout(timer);
  }, [
    isOpen,
    currentDraftId,
    schoolYear,
    semester,
    selectedClass,
    subjectName,
    activeTeacherSession,
    resolveDefaultTeacherForClass,
  ]);

  // Keep activeColumnKey valid when numChapters or numHarian shrinks
  useEffect(() => {
    if (activeColumnKey.startsWith('bab_')) {
      const idx = Number(activeColumnKey.replace('bab_', ''));
      if (idx >= numChapters) {
        setActiveColumnKey('bab_0');
      }
    } else if (activeColumnKey.startsWith('harian_')) {
      const idx = Number(activeColumnKey.replace('harian_', ''));
      if (idx >= numHarian) {
        setActiveColumnKey('bab_0');
      }
    }
  }, [numChapters, numHarian, activeColumnKey]);

  // Auto-save debounced to localStorage
  useEffect(() => {
    if (!isOpen || isHydratingRef.current) return;

    const alreadySaved = Boolean(getDaftarNilaiDraft(currentDraftId));
    const hasScores = hasAnyScoreInMap(scores);
    if (!hasScores && !alreadySaved && numHarian === 0) return;

    const timer = window.setTimeout(() => {
      const nextDrafts = saveDaftarNilaiDraft({
        id: currentDraftId,
        schoolYear,
        semester,
        classId: selectedClass,
        subjectName: subjectName.trim() || 'Mata Pelajaran',
        numChapters,
        numHarian,
        kktp,
        headmasterName,
        teacherName,
        scores,
        updatedAt: new Date().toISOString(),
      });
      setSavedDrafts(nextDrafts);
      const nowStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      setSaveNotice(`Tersimpan otomatis ${nowStr}`);
    }, 450);

    return () => window.clearTimeout(timer);
  }, [
    isOpen,
    currentDraftId,
    schoolYear,
    semester,
    selectedClass,
    subjectName,
    numChapters,
    numHarian,
    kktp,
    headmasterName,
    teacherName,
    scores,
  ]);

  const handleManualSaveDraft = () => {
    const nextDrafts = saveDaftarNilaiDraft({
      id: currentDraftId,
      schoolYear,
      semester,
      classId: selectedClass,
      subjectName: subjectName.trim() || 'Mata Pelajaran',
      numChapters,
      numHarian,
      kktp,
      headmasterName,
      teacherName,
      scores,
      updatedAt: new Date().toISOString(),
    });
    setSavedDrafts(nextDrafts);
    const nowStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    setSaveNotice(`Disimpan ${nowStr}`);
    setStatusBanner(`Draft Kelas ${selectedClass} (${subjectName}) berhasil disimpan di browser.`);
  };

  useEffect(() => {
    if (!statusBanner) return;
    const t = window.setTimeout(() => setStatusBanner(null), 4500);
    return () => window.clearTimeout(t);
  }, [statusBanner]);

  useEffect(() => {
    if (!errorBanner) return;
    const t = window.setTimeout(() => setErrorBanner(null), 5000);
    return () => window.clearTimeout(t);
  }, [errorBanner]);

  const handleHarianChange = (studentId: string, harianIdx: number, rawVal: string) => {
    const parsed = sanitizeScoreInput(rawVal);
    setScores((prev) => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        harian: {
          ...(prev[studentId]?.harian || {}),
          [harianIdx]: parsed,
        },
      },
    }));
  };

  const handleFormatifChange = (studentId: string, chapIdx: number, rawVal: string) => {
    const parsed = sanitizeScoreInput(rawVal);
    setScores((prev) => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        formatif: {
          ...(prev[studentId]?.formatif || {}),
          [chapIdx]: parsed,
        },
      },
    }));
  };

  const handleStsSasChange = (studentId: string, field: 'sts' | 'sas', rawVal: string) => {
    const parsed = sanitizeScoreInput(rawVal);
    setScores((prev) => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        [field]: parsed,
      },
    }));
  };

  const getScoreByColumnKey = (studentId: string, colKey: string): number | '' => {
    const sc = scores[studentId];
    if (!sc) return '';
    if (colKey === 'sts') return sc.sts ?? '';
    if (colKey === 'sas') return sc.sas ?? '';
    if (colKey.startsWith('harian_')) {
      const idx = Number(colKey.replace('harian_', ''));
      return sc.harian?.[idx] ?? '';
    }
    if (colKey.startsWith('bab_')) {
      const idx = Number(colKey.replace('bab_', ''));
      return sc.formatif?.[idx] ?? '';
    }
    return '';
  };

  const setScoreByColumnKey = (studentId: string, colKey: string, val: string) => {
    if (colKey === 'sts' || colKey === 'sas') {
      handleStsSasChange(studentId, colKey, val);
    } else if (colKey.startsWith('harian_')) {
      const idx = Number(colKey.replace('harian_', ''));
      handleHarianChange(studentId, idx, val);
    } else if (colKey.startsWith('bab_')) {
      const idx = Number(colKey.replace('bab_', ''));
      handleFormatifChange(studentId, idx, val);
    }
  };

  const assessmentColumns = useMemo(() => {
    const cols: { key: string; label: string; group: string }[] = [];
    for (let i = 0; i < numHarian; i++) {
      cols.push({ key: `harian_${i}`, label: `Harian ${i + 1}`, group: 'Harian' });
    }
    for (let i = 0; i < numChapters; i++) {
      cols.push({ key: `bab_${i}`, label: `BAB ${i + 1}`, group: 'Formatif' });
    }
    cols.push({ key: 'sts', label: 'STS', group: 'Sumatif' });
    cols.push({ key: 'sas', label: 'SAS', group: 'Sumatif' });
    return cols;
  }, [numChapters, numHarian]);

  const draftStats = useMemo(
    () => countDraftStats(scores, numChapters, filteredStudents, numHarian),
    [scores, numChapters, filteredStudents, numHarian]
  );

  // External teacher submissions for the same class/semester/TP (so Walas can merge Guru Mapel scores)
  const externalDraftsMap = useMemo(() => {
    if (!isHomeroom || !includeExternalSync || selectedClass === 'Semua Kelas') return undefined;
    return extractExternalSubjectDraftsForClass({
      submissions: gradeSubmissions,
      classId: selectedClass,
      semester,
      schoolYear,
      currentTeacherName: teacherName,
      currentTeacherKey: teacherScopeKey,
    });
  }, [
    isHomeroom,
    includeExternalSync,
    gradeSubmissions,
    selectedClass,
    semester,
    schoolYear,
    teacherName,
    teacherScopeKey,
  ]);

  const externalSyncCount = useMemo(
    () => (externalDraftsMap ? Object.keys(externalDraftsMap).length : 0),
    [externalDraftsMap]
  );

  // Live Multi-Subject Recap across all checked target subjects
  const classRecap = useMemo(
    () =>
      buildClassMultiSubjectRecap({
        schoolYear,
        semester,
        classId: selectedClass,
        targetSubjects,
        kktp: Number.isFinite(kktp) && kktp > 0 ? kktp : DEFAULT_KKTP,
        students: filteredStudents,
        liveOverride: {
          subjectName,
          numChapters,
          numHarian,
          scores,
        },
        externalDraftsMap,
      }),
    [
      schoolYear,
      semester,
      selectedClass,
      targetSubjects,
      kktp,
      filteredStudents,
      subjectName,
      numChapters,
      numHarian,
      scores,
      externalDraftsMap,
      savedDrafts,
    ]
  );

  const filledSubjectsInClass = useMemo(
    () => getFilledSubjectsInClass({ schoolYear, semester, classId: selectedClass }),
    [schoolYear, semester, selectedClass, savedDrafts, scores]
  );

  const currentSubmissionId = useMemo(
    () =>
      buildGradeSubmissionId({
        schoolYear,
        semester,
        classId: selectedClass,
        teacherKey: teacherScopeKey,
      }),
    [schoolYear, semester, selectedClass, teacherScopeKey]
  );

  const existingGradeSubmission = useMemo(
    () => gradeSubmissions.find((s) => s.id === currentSubmissionId) || null,
    [gradeSubmissions, currentSubmissionId]
  );

  const canSendToPakZaki =
    selectedClass !== 'Semua Kelas' &&
    filteredStudents.length > 0 &&
    classRecap.allTargetsComplete;

  const isCurrentSubjectInTarget = useMemo(() => {
    const activeKey = normalizeSubjectKey(subjectName);
    return targetSubjects.some((s) => normalizeSubjectKey(s) === activeKey);
  }, [targetSubjects, subjectName]);

  const handleToggleTargetSubject = (subj: string) => {
    const subjKey = normalizeSubjectKey(subj);
    setTargetSubjects((prev) => {
      const exists = prev.some((s) => normalizeSubjectKey(s) === subjKey);
      if (exists) {
        if (prev.length <= 1) return prev; // Keep at least 1 checked subject
        return prev.filter((s) => normalizeSubjectKey(s) !== subjKey);
      }
      return [...prev, subj];
    });
  };

  const handleAddCustomTargetSubject = () => {
    const clean = customTargetInput.trim();
    if (!clean) return;
    const key = normalizeSubjectKey(clean);
    if (!targetSubjects.some((s) => normalizeSubjectKey(s) === key)) {
      setTargetSubjects((prev) => [...prev, clean]);
    }
    setCustomTargetInput('');
  };

  const handleSwitchSubjectDirect = (subj: string) => {
    setSubjectName(subj);
    setIsCustomSubject(!DEFAULT_DAFTAR_NILAI_SUBJECTS.includes(subj));
  };

  // Filtered list for Cards and Per-Kolom views
  const displayedStudentsForMobile = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return filteredStudents
      .map((st, originalIndex) => ({ student: st, no: originalIndex + 1 }))
      .filter(({ student }) => {
        if (q && !student.name.toLowerCase().includes(q)) return false;
        if (viewMode === 'cards' && cardFilter !== 'all') {
          const stProgress = countStudentFilledFields(scores[student.id], numChapters, numHarian);
          if (cardFilter === 'complete' && !stProgress.isComplete) return false;
          if (cardFilter === 'incomplete' && stProgress.isComplete) return false;
        }
        return true;
      });
  }, [filteredStudents, searchQuery, viewMode, cardFilter, scores, numChapters, numHarian]);

  const filteredRecapRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return classRecap.rows;
    return classRecap.rows.filter((r) => r.student.name.toLowerCase().includes(q));
  }, [classRecap.rows, searchQuery]);

  const activeColumnFilledCount = useMemo(() => {
    let count = 0;
    filteredStudents.forEach((st) => {
      const val = getScoreByColumnKey(studentIdOrSafe(st.id), activeColumnKey);
      if (val !== '') count++;
    });
    return count;
  }, [filteredStudents, scores, activeColumnKey]);

  function studentIdOrSafe(id: string) {
    return id;
  }

  const handleOpenSavedDraft = (draft: DaftarNilaiDraft) => {
    skipNextTeacherResetRef.current = true;
    setSchoolYear(draft.schoolYear);
    setSemester(draft.semester);
    setSelectedClass(draft.classId);
    setSubjectName(draft.subjectName);
    setIsCustomSubject(!DEFAULT_DAFTAR_NILAI_SUBJECTS.includes(draft.subjectName));
    setIsDraftsModalOpen(false);
  };

  const handleDeleteSavedDraft = (draftId: string) => {
    const next = deleteDaftarNilaiDraft(draftId);
    setSavedDrafts(next);
    if (draftId === currentDraftId) {
      setScores({});
      setSaveNotice('Draft dihapus');
    }
  };

  const handleConfirmResetClass = () => {
    setScores({});
    const next = deleteDaftarNilaiDraft(currentDraftId);
    setSavedDrafts(next);
    setSaveNotice('Nilai direset');
    setIsResetConfirmOpen(false);
    setStatusBanner(`Nilai untuk Kelas ${selectedClass} (${subjectName}) telah dikosongkan.`);
  };

  const handleApplyExcelImport = (payload: DaftarNilaiImportPayload) => {
    const nextChapters = Math.max(numChapters, payload.suggestedNumChapters);
    if (nextChapters !== numChapters) {
      setNumChapters(nextChapters);
    }
    const nextHarian = Math.max(numHarian, payload.suggestedNumHarian || 0);
    if (nextHarian !== numHarian) {
      setNumHarian(nextHarian);
    }

    const activeCols = payload.columns.filter((c) => c.targetField !== 'ignore');
    let importedStudentsCount = 0;

    setScores((prev) => {
      const next: Record<string, StudentScoreData> = { ...prev };

      payload.rows.forEach((row) => {
        if (!row.matchedStudentId) return;
        const stId = row.matchedStudentId;
        const existing: StudentScoreData = {
          harian: { ...(next[stId]?.harian || {}) },
          formatif: { ...(next[stId]?.formatif || {}) },
          sts: next[stId]?.sts ?? '',
          sas: next[stId]?.sas ?? '',
        };

        let rowHadWrite = false;

        activeCols.forEach((col) => {
          const cellVal = row.cellsByCol[col.colIndex]?.parsed;
          if (cellVal === '' || cellVal === undefined) return;

          if (col.targetField === 'sts') {
            if (payload.mergeMode === 'overwrite' || existing.sts === '' || existing.sts === undefined) {
              existing.sts = cellVal;
              rowHadWrite = true;
            }
          } else if (col.targetField === 'sas') {
            if (payload.mergeMode === 'overwrite' || existing.sas === '' || existing.sas === undefined) {
              existing.sas = cellVal;
              rowHadWrite = true;
            }
          } else if (col.targetField.startsWith('harian_')) {
            const idx = Number(col.targetField.replace('harian_', ''));
            const cur = existing.harian?.[idx];
            if (payload.mergeMode === 'overwrite' || cur === '' || cur === undefined) {
              if (!existing.harian) existing.harian = {};
              existing.harian[idx] = cellVal;
              rowHadWrite = true;
            }
          } else if (col.targetField.startsWith('bab_')) {
            const idx = Number(col.targetField.replace('bab_', ''));
            const cur = existing.formatif?.[idx];
            if (payload.mergeMode === 'overwrite' || cur === '' || cur === undefined) {
              if (!existing.formatif) existing.formatif = {};
              existing.formatif[idx] = cellVal;
              rowHadWrite = true;
            }
          }
        });

        if (rowHadWrite) {
          importedStudentsCount++;
          next[stId] = existing;
        }
      });

      return next;
    });

    setIsImportModalOpen(false);
    setStatusBanner(`Import selesai: nilai berhasil diterapkan untuk ${importedStudentsCount} siswa.`);
  };

  const handleAddHarianColumn = () => {
    if (numHarian >= 8) return;
    setNumHarian((n) => Math.min(8, n + 1));
  };

  const handleRemoveHarianColumn = () => {
    if (numHarian <= 0) return;
    const removedIdx = numHarian - 1;
    setNumHarian(removedIdx);
    setScores((prev) => {
      let changed = false;
      const next: Record<string, StudentScoreData> = { ...prev };
      Object.keys(next).forEach((stId) => {
        const cur = next[stId];
        if (cur?.harian && removedIdx in cur.harian) {
          const nextHarian = { ...cur.harian };
          delete nextHarian[removedIdx];
          next[stId] = { ...cur, harian: nextHarian };
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  };

  const handleAddBabColumn = () => {
    if (numChapters >= 8) return;
    setNumChapters((n) => Math.min(8, n + 1));
  };

  const handleRemoveBabColumn = () => {
    if (numChapters <= 1) return;
    const removedIdx = numChapters - 1;
    setNumChapters(removedIdx);
    setScores((prev) => {
      let changed = false;
      const next: Record<string, StudentScoreData> = { ...prev };
      Object.keys(next).forEach((stId) => {
        const cur = next[stId];
        if (cur?.formatif && removedIdx in cur.formatif) {
          const nextFormatif = { ...cur.formatif };
          delete nextFormatif[removedIdx];
          next[stId] = { ...cur, formatif: nextFormatif };
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  };

  const handlePullAnalysisScores = async (examTarget: AnalysisPullExamTarget) => {
    if (pullingExamTarget) return;
    if (selectedClass === 'Semua Kelas') {
      setErrorBanner('Pilih satu kelas spesifik (mis. Kelas 2C) sebelum menarik nilai dari Analisis.');
      return;
    }
    if (filteredStudents.length === 0) {
      setErrorBanner(`Belum ada data siswa di Kelas ${selectedClass}.`);
      return;
    }

    setPullingExamTarget(examTarget);
    setErrorBanner(null);
    setStatusBanner(null);

    try {
      const result = await pullScoresFromAnalysis({
        classId: selectedClass,
        subjectName,
        examTarget,
        schoolYear,
        targetStudents: filteredStudents,
      });

      if (!result.found || result.matchedCount === 0) {
        setErrorBanner(
          `Belum ditemukan nilai ${examTarget} untuk ${subjectName} (Kelas ${selectedClass}) di Analisis Soal. Pastikan analisis ${examTarget} sudah diisi atau disetor.`
        );
        return;
      }

      setPullConfirmState({ examTarget, result });
    } catch (err) {
      console.error('Failed pulling analysis scores:', err);
      setErrorBanner(`Gagal menarik nilai ${examTarget} dari Analisis. Coba periksa koneksi lalu ulangi.`);
    } finally {
      setPullingExamTarget(null);
    }
  };

  const handleApplyPulledScores = (mode: 'fill_empty' | 'overwrite') => {
    if (!pullConfirmState) return;
    const { examTarget, result } = pullConfirmState;
    const field: 'sts' | 'sas' = examTarget === 'STS' ? 'sts' : 'sas';

    let appliedCount = 0;
    setScores((prev) => {
      const next: Record<string, StudentScoreData> = { ...prev };
      filteredStudents.forEach((st) => {
        const pulledVal = result.scoresByStudentId[st.id];
        if (pulledVal === undefined) return;
        const curRow = next[st.id] || {};
        const curVal = curRow[field];
        if (mode === 'overwrite' || curVal === '' || curVal === undefined) {
          next[st.id] = {
            ...curRow,
            [field]: pulledVal,
          };
          appliedCount++;
        }
      });
      return next;
    });

    setPullConfirmState(null);
    if (appliedCount > 0) {
      setStatusBanner(
        `Berhasil mengisi ${appliedCount} nilai ${examTarget} dari ${result.sourceLabel}.`
      );
    } else {
      setStatusBanner(
        `Semua kolom nilai ${examTarget} siswa yang cocok sudah terisi. Tidak ada nilai yang ditimpa.`
      );
    }
  };

  const handleExportExcel = () => {
    const effectiveKktp = Number.isFinite(kktp) && kktp > 0 ? kktp : DEFAULT_KKTP;
    const rows: NilaiStudentRow[] = filteredStudents.map((st, idx) => {
      const sc = scores[st.id] || {};
      const avg = calculateStudentAverageScore(sc, numChapters, numHarian);

      const harianScores: (number | string)[] = [];
      for (let i = 0; i < numHarian; i++) {
        harianScores.push(sc.harian?.[i] ?? '');
      }

      const formatifScores: (number | string)[] = [];
      for (let i = 0; i < numChapters; i++) {
        formatifScores.push(sc.formatif?.[i] ?? '');
      }

      return {
        no: idx + 1,
        nama: st.name,
        harianScores,
        formatifScores,
        sts: sc.sts ?? '',
        sas: sc.sas ?? '',
        nilaiRataRata: avg,
      };
    });

    exportDaftarNilaiToExcel({
      schoolName: 'SDIT AL FIKRI',
      subjectName,
      npsn: '102280302038 / 20614083',
      classLevel: selectedClass,
      semester,
      schoolYear,
      headmasterName,
      teacherName,
      teacherRoleLabel,
      numChapters,
      numHarian,
      kktp: effectiveKktp,
      dateStr: new Date().toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
      students: rows,
    });
  };

  const handleExportAllSubjectsExcel = () => {
    const effectiveKktp = Number.isFinite(kktp) && kktp > 0 ? kktp : DEFAULT_KKTP;
    const subjectSheets: RekapSemuaMapelSubjectSheet[] = classRecap.subjectSummaries.map((sum) => {
      const rows: NilaiStudentRow[] = filteredStudents.map((st, idx) => {
        const sc = sum.scores[st.id] || {};
        const avg = calculateStudentAverageScore(sc, sum.numChapters, sum.numHarian);
        const harianScores: (number | string)[] = [];
        for (let i = 0; i < sum.numHarian; i++) {
          harianScores.push(sc.harian?.[i] ?? '');
        }
        const formatifScores: (number | string)[] = [];
        for (let i = 0; i < sum.numChapters; i++) {
          formatifScores.push(sc.formatif?.[i] ?? '');
        }
        return {
          no: idx + 1,
          nama: st.name,
          harianScores,
          formatifScores,
          sts: sc.sts ?? '',
          sas: sc.sas ?? '',
          nilaiRataRata: avg,
        };
      });
      return {
        subjectName: sum.subjectName,
        numChapters: sum.numChapters,
        numHarian: sum.numHarian,
        kktp: effectiveKktp,
        students: rows,
      };
    });

    const recapRows: RekapSemuaMapelStudentRow[] = classRecap.rows.map((row) => {
      const subjectAverages: Record<string, number | ''> = {};
      classRecap.targetSubjects.forEach((subj) => {
        subjectAverages[subj] = row.subjectResults[subj]?.average ?? '';
      });

      const statusLabel =
        row.overallStatus === 'lulus'
          ? 'LULUS'
          : row.overallStatus === 'belum_lulus'
          ? 'BELUM LULUS'
          : 'BELUM LENGKAP';

      return {
        no: row.no,
        nama: row.student.name,
        subjectAverages,
        overallAverage: row.overallAverage,
        passedCount: row.passedSubjectCount,
        failedCount: row.failedSubjectCount,
        statusLabel,
        failedSubjectsNote: row.failedSubjectNames.join(', '),
      };
    });

    exportDaftarNilaiRekapSemuaMapelToExcel({
      schoolName: 'SDIT AL FIKRI',
      npsn: '102280302038 / 20614083',
      classLevel: selectedClass,
      semester,
      schoolYear,
      kktp: effectiveKktp,
      dateStr: new Date().toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
      headmasterName,
      teacherName,
      teacherRoleLabel,
      subjects: subjectSheets,
      recapRows,
    });
  };

  const handleConfirmSendToAdmin = async () => {
    if (!canSendToPakZaki || isSendingToAdmin) return;
    setIsSendingToAdmin(true);
    setErrorBanner(null);

    try {
      const effectiveKktp = Number.isFinite(kktp) && kktp > 0 ? kktp : DEFAULT_KKTP;
      const subjectsPayload: GradeSubmissionSubjectSnapshot[] = classRecap.subjectSummaries.map(
        (sum) => {
          const sanitizedScores: Record<string, StudentScoreData> = {};
          filteredStudents.forEach((st) => {
            if (sum.scores[st.id]) {
              sanitizedScores[st.id] = sum.scores[st.id];
            }
          });
          return {
            subjectName: sum.subjectName,
            numChapters: sum.numChapters,
            numHarian: sum.numHarian,
            kktp: effectiveKktp,
            averageScore: typeof sum.classAverage === 'number' ? sum.classAverage : 0,
            passedCount: sum.passedCount,
            failedCount: sum.failedCount,
            completeStudents: sum.completeStudents,
            scores: sanitizedScores,
            teacherName: sum.sourceLabel
              ? sum.sourceLabel.replace(/^Sinkron:\s*/i, '')
              : teacherName,
          };
        }
      );

      await sendGradeSubmission({
        classId: selectedClass,
        className: `Kelas ${selectedClass}`,
        semester,
        schoolYear,
        teacherName: teacherName.trim() || 'Guru Pengampu',
        teacherId: activeTeacherSession?.id,
        teacherKey: teacherScopeKey,
        teacherRoleTitle:
          selectedClass === 'Semua Kelas'
            ? 'Guru Pengampu'
            : isHomeroom
            ? `Wali Kelas ${selectedClass}`
            : 'Guru Mata Pelajaran',
        headmasterName,
        kktp: effectiveKktp,
        targetSubjects: classRecap.targetSubjects,
        totalStudents: filteredStudents.length,
        passedStudents: classRecap.totalPassedStudents,
        failedStudents: classRecap.totalFailedStudents,
        overallAverage:
          typeof classRecap.classOverallAverage === 'number'
            ? classRecap.classOverallAverage
            : 0,
        teacherNote: teacherNote.trim() || undefined,
        subjects: subjectsPayload,
        studentSnapshots: filteredStudents.map((st) => ({
          id: st.id,
          name: st.name,
          classId: st.classId,
        })),
      });

      setIsSendModalOpen(false);
      setTeacherNote('');
      setStatusBanner(
        `Daftar Nilai Kelas ${selectedClass} (${classRecap.targetSubjects.length} mapel) berhasil dikirim ke Pusat Setoran Pak Zaki.`
      );
    } catch (err) {
      console.error('Failed to send grade submission:', err);
      setErrorBanner(
        'Gagal mengirim ke server. Periksa koneksi internet Anda lalu coba kirim ulang.'
      );
    } finally {
      setIsSendingToAdmin(false);
    }
  };

  if (!isOpen) return null;

  const effectiveKktp = Number.isFinite(kktp) && kktp > 0 ? kktp : DEFAULT_KKTP;

  const formattedDateToday = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const progressPercentage =
    draftStats.totalCells > 0
      ? Math.round((draftStats.filledCells / draftStats.totalCells) * 100)
      : 0;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center sm:p-4 bg-slate-900/50 backdrop-blur-none sm:backdrop-blur-sm">
        <div className="bg-[#F8FAFC] sm:border sm:border-slate-200 sm:rounded-2xl w-full max-w-7xl h-[100dvh] sm:h-[92dvh] flex flex-col overflow-hidden shadow-2xl">
          {/* Header */}
          <header className="px-3.5 sm:px-5 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 sm:py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2.5 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                <Calculator className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <h2 className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                    Olah Nilai Akhir
                  </h2>
                  {selectedClass !== 'Semua Kelas' && (
                    <span
                      className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                        isHomeroom
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-sky-50 border-sky-200 text-sky-800'
                      }`}
                    >
                      {isHomeroom ? `Wali Kelas ${selectedClass}` : 'Guru Bidang'}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 truncate tabular-nums">
                  Smt {semester} · TP {schoolYear} · KKTP {effectiveKktp} · {filteredStudents.length} siswa
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSavedDrafts(getAllDaftarNilaiDrafts());
                  setIsDraftsModalOpen(true);
                }}
                className="h-8 sm:h-9 px-2.5 rounded-lg sm:rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] sm:text-xs font-semibold flex items-center gap-1 cursor-pointer tabular-nums"
              >
                <FolderOpen className="w-3.5 h-3.5 text-slate-500" />
                <span className="hidden sm:inline">Draft</span>
                <span>({savedDrafts.length})</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup daftar nilai"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Status Feedback Banner */}
          {statusBanner && (
            <div className="px-4 sm:px-6 py-2.5 bg-emerald-50 border-b border-emerald-200 text-emerald-900 text-xs font-medium flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{statusBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setStatusBanner(null)}
                className="text-emerald-700 hover:text-emerald-900 font-bold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          {errorBanner && (
            <div className="px-4 sm:px-6 py-2.5 bg-rose-50 border-b border-rose-200 text-rose-900 text-xs font-medium flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{errorBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="text-rose-700 hover:text-rose-900 font-bold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          {/* Scrollable Container on Mobile (Controls + Workspace), Fixed Controls on Desktop */}
          <div className="flex-1 min-h-0 overflow-y-auto sm:overflow-hidden sm:flex sm:flex-col overscroll-contain">
            {/* Controls Bar: Satu Tempat Pilih Kelas & Mapel + Mode Switcher */}
            <div className="bg-white border-b border-slate-200 sm:shrink-0">
            <div className="px-3.5 sm:px-5 pt-2.5 pb-2 space-y-2">
              {/* Baris 1: Kelas & Mapel (Unified Single Selector) */}
              <div className="grid grid-cols-12 gap-2">
                <div className="col-span-5 sm:col-span-3">
                  <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                    Kelas
                  </label>
                  <select
                    value={selectedClass}
                    onChange={(e) => setSelectedClass(e.target.value)}
                    className="w-full h-9 sm:h-10 bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 rounded-xl px-2.5 text-xs font-semibold focus:border-emerald-500 outline-none cursor-pointer"
                  >
                    <option value="Semua Kelas">Semua Kelas</option>
                    {availableClasses.map((cls) => (
                      <option key={cls} value={cls}>
                        Kelas {cls}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-span-7 sm:col-span-9 min-w-0">
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <label className="block text-[10.5px] font-semibold text-slate-600 truncate">
                      Mata Pelajaran
                    </label>
                    <span className="text-[10.5px] font-semibold tabular-nums shrink-0">
                      <span className={classRecap.allTargetsComplete ? 'text-emerald-700' : 'text-amber-700'}>
                        {classRecap.completedTargetsCount}/{targetSubjects.length} selesai
                      </span>
                    </span>
                  </div>
                  {!isCustomSubject ? (
                    <select
                      aria-label="Pilih mata pelajaran"
                      value={
                        classRecap.subjectSummaries.find(
                          (s) => normalizeSubjectKey(s.subjectName) === normalizeSubjectKey(subjectName)
                        )?.subjectName ||
                        (DEFAULT_DAFTAR_NILAI_SUBJECTS.includes(subjectName) ? subjectName : '__custom__')
                      }
                      onChange={(e) => {
                        if (e.target.value === '__custom__') {
                          setIsCustomSubject(true);
                        } else {
                          handleSwitchSubjectDirect(e.target.value);
                        }
                      }}
                      className="w-full h-9 sm:h-10 bg-slate-50 focus:bg-white border border-slate-200 text-slate-900 rounded-xl px-2.5 text-xs font-semibold focus:border-emerald-500 outline-none cursor-pointer"
                    >
                      {classRecap.subjectSummaries.length > 0 && (
                        <optgroup label="Mapel Kelas Ini">
                          {classRecap.subjectSummaries.map((sum) => (
                            <option key={`t-${sum.subjectName}`} value={sum.subjectName}>
                              {sum.isComplete ? '✓ ' : sum.filledCells > 0 ? '• ' : '○ '}
                              {sum.subjectName} ({sum.completeStudents}/{sum.totalStudents})
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {DEFAULT_DAFTAR_NILAI_SUBJECTS.some(
                        (subj) =>
                          !classRecap.subjectSummaries.some(
                            (sum) => normalizeSubjectKey(sum.subjectName) === normalizeSubjectKey(subj)
                          )
                      ) && (
                        <optgroup label="Mapel Lainnya">
                          {DEFAULT_DAFTAR_NILAI_SUBJECTS.filter(
                            (subj) =>
                              !classRecap.subjectSummaries.some(
                                (sum) => normalizeSubjectKey(sum.subjectName) === normalizeSubjectKey(subj)
                              )
                          ).map((subj) => (
                            <option key={`d-${subj}`} value={subj}>
                              {subj}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <option value="__custom__">+ Ketik Mapel Lainnya...</option>
                    </select>
                  ) : (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={subjectName}
                        onChange={(e) => setSubjectName(e.target.value)}
                        placeholder="Ketik nama mapel..."
                        className="w-full h-9 sm:h-10 bg-white border border-emerald-400 text-slate-900 rounded-xl px-2.5 text-xs font-semibold outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomSubject(false);
                          if (!DEFAULT_DAFTAR_NILAI_SUBJECTS.includes(subjectName)) {
                            setSubjectName(targetSubjects[0] || DEFAULT_DAFTAR_NILAI_SUBJECTS[0]);
                          }
                        }}
                        className="px-2.5 h-9 sm:h-10 rounded-xl border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 hover:bg-slate-50 shrink-0 cursor-pointer"
                      >
                        Daftar
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Baris 2: Aksi Mapel & Pengaturan (Sejajar 50/50 di mobile, rapi tanpa tumpuk) */}
              <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-between gap-2">
                <div className="hidden sm:flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-medium text-slate-500 tabular-nums truncate">
                    Smt {semester} · TP {schoolYear} · KKTP {effectiveKktp}
                  </span>
                  {!isCurrentSubjectInTarget && (
                    <button
                      type="button"
                      onClick={() => handleToggleTargetSubject(subjectName)}
                      className="h-6 px-2 rounded-md border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Masukkan Target</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setIsTargetModalOpen(true)}
                  className="h-9 sm:h-8 px-3 rounded-xl border border-emerald-200/90 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer tabular-nums transition-colors sm:ml-auto"
                >
                  <ListChecks className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Kelola Mapel ({targetSubjects.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsAdvancedSettingsOpen((v) => !v)}
                  className={`h-9 sm:h-8 px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    isAdvancedSettingsOpen
                      ? 'bg-slate-800 border-slate-800 text-white'
                      : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Atur &amp; Kolom</span>
                  {isAdvancedSettingsOpen ? (
                    <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  )}
                </button>
              </div>

              {!isCurrentSubjectInTarget && (
                <button
                  type="button"
                  onClick={() => handleToggleTargetSubject(subjectName)}
                  className="sm:hidden w-full h-8 px-2.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Masukkan &ldquo;{subjectName}&rdquo; ke target kelas</span>
                </button>
              )}
            </div>

            {/* Collapsible Advanced Settings (termasuk stepper Harian/Bab & tombol Reset) */}
            {isAdvancedSettingsOpen && (
              <div className="px-3.5 sm:px-5 py-3 border-t border-slate-100 bg-slate-50/80 space-y-2.5">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-12 gap-2">
                  <div className="lg:col-span-2">
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                      Semester
                    </label>
                    <select
                      value={semester}
                      onChange={(e) => setSemester(e.target.value)}
                      className="w-full h-9 bg-white border border-slate-200 text-slate-900 rounded-xl px-2.5 text-xs font-semibold focus:border-emerald-500 outline-none cursor-pointer"
                    >
                      <option value="Ganjil">Ganjil</option>
                      <option value="Genap">Genap</option>
                    </select>
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                      Tahun Pelajaran
                    </label>
                    <select
                      value={SCHOOL_YEAR_OPTIONS.includes(schoolYear) ? schoolYear : '2026-2027'}
                      onChange={(e) => setSchoolYear(e.target.value)}
                      className="w-full h-9 bg-white border border-slate-200 text-slate-900 rounded-xl px-2.5 text-xs font-semibold focus:border-emerald-500 outline-none cursor-pointer"
                    >
                      {SCHOOL_YEAR_OPTIONS.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                      KKTP
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={kktp}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isFinite(val)) return;
                        setKktp(Math.min(100, Math.max(1, val)));
                      }}
                      className="w-full h-9 bg-white border border-slate-200 text-slate-900 rounded-xl px-2.5 text-xs font-semibold tabular-nums focus:border-emerald-500 outline-none"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                      Nilai Harian
                    </label>
                    <div className="h-9 bg-white border border-slate-200 rounded-xl flex items-center justify-between px-1">
                      <button
                        type="button"
                        disabled={numHarian <= 0}
                        onClick={handleRemoveHarianColumn}
                        className="w-7 h-7 rounded-lg hover:bg-slate-100 disabled:opacity-35 text-slate-700 inline-flex items-center justify-center cursor-pointer"
                        aria-label="Kurangi kolom Harian"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-xs font-semibold text-slate-900 tabular-nums">
                        {numHarian} Kolom
                      </span>
                      <button
                        type="button"
                        disabled={numHarian >= 8}
                        onClick={handleAddHarianColumn}
                        className="w-7 h-7 rounded-lg hover:bg-slate-100 disabled:opacity-35 text-slate-700 inline-flex items-center justify-center cursor-pointer"
                        aria-label="Tambah kolom Harian"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                      Nilai Bab
                    </label>
                    <div className="h-9 bg-white border border-slate-200 rounded-xl flex items-center justify-between px-1">
                      <button
                        type="button"
                        disabled={numChapters <= 1}
                        onClick={handleRemoveBabColumn}
                        className="w-7 h-7 rounded-lg hover:bg-slate-100 disabled:opacity-35 text-slate-700 inline-flex items-center justify-center cursor-pointer"
                        aria-label="Kurangi kolom Bab"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-xs font-semibold text-slate-900 tabular-nums">
                        {numChapters} Bab
                      </span>
                      <button
                        type="button"
                        disabled={numChapters >= 8}
                        onClick={handleAddBabColumn}
                        className="w-7 h-7 rounded-lg hover:bg-slate-100 disabled:opacity-35 text-slate-700 inline-flex items-center justify-center cursor-pointer"
                        aria-label="Tambah kolom Bab"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="col-span-2 sm:col-span-3 lg:col-span-2">
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                      {isHomeroom ? 'Wali Kelas' : 'Guru Mapel'}
                    </label>
                    <input
                      type="text"
                      value={teacherName}
                      onChange={(e) => setTeacherName(e.target.value)}
                      className="w-full h-9 bg-white border border-slate-200 text-slate-900 rounded-xl px-2.5 text-xs font-semibold focus:border-emerald-500 outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70">
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    Smt {semester} · TP {schoolYear} · KKTP {effectiveKktp}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsResetConfirmOpen(true)}
                    className="h-8 px-2.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset Nilai Mapel Ini</span>
                  </button>
                </div>
              </div>
            )}

            {/* Mode Switcher + Clean Balanced Quick Actions (ZERO Horizontal Scroll) */}
            <div className="px-3.5 sm:px-5 py-2.5 border-t border-slate-100 bg-slate-50/70 space-y-2 lg:space-y-0 lg:flex lg:items-center lg:justify-between lg:gap-3">
              <div className="grid grid-cols-3 md:inline-flex rounded-xl border border-slate-200/90 bg-slate-200/60 p-0.5 w-full md:w-auto shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode('column')}
                  className={`h-8 px-2.5 rounded-[10px] text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    viewMode === 'column'
                      ? 'bg-white text-emerald-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ListOrdered className="w-3.5 h-3.5 shrink-0" />
                  <span>Per Kolom</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  className={`h-8 px-2.5 rounded-[10px] text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    viewMode === 'cards'
                      ? 'bg-white text-emerald-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                  <span>Per Siswa</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`hidden md:flex h-8 px-2.5 rounded-[10px] text-xs font-semibold items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    viewMode === 'table'
                      ? 'bg-white text-emerald-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Table2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Tabel</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('recap')}
                  className={`h-8 px-2.5 rounded-[10px] text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    viewMode === 'recap'
                      ? 'bg-white text-emerald-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                  <span className="md:hidden">Rekap</span>
                  <span className="hidden md:inline">Rekap Mapel</span>
                </button>
              </div>

              {/* Clean Uniform 4-Col Quick Actions Grid on Mobile (No Horizontal Scroll!) */}
              <div className="grid grid-cols-4 sm:flex sm:flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={pullingExamTarget !== null}
                  onClick={() => void handlePullAnalysisScores('STS')}
                  className="h-9 sm:h-8 px-1.5 sm:px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-indigo-50 hover:border-indigo-200 text-slate-700 hover:text-indigo-800 text-[11px] font-semibold inline-flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 cursor-pointer disabled:opacity-50 transition-colors"
                >
                  {pullingExamTarget === 'STS' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600 shrink-0" />
                  ) : (
                    <ArrowDownToLine className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  )}
                  <span className="leading-none truncate max-w-full">
                    <span className="sm:hidden">STS</span>
                    <span className="hidden sm:inline">Tarik STS</span>
                  </span>
                </button>

                <button
                  type="button"
                  disabled={pullingExamTarget !== null}
                  onClick={() => void handlePullAnalysisScores('SAS')}
                  className="h-9 sm:h-8 px-1.5 sm:px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-indigo-50 hover:border-indigo-200 text-slate-700 hover:text-indigo-800 text-[11px] font-semibold inline-flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 cursor-pointer disabled:opacity-50 transition-colors"
                >
                  {pullingExamTarget === 'SAS' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600 shrink-0" />
                  ) : (
                    <ArrowDownToLine className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  )}
                  <span className="leading-none truncate max-w-full">
                    <span className="sm:hidden">SAS</span>
                    <span className="hidden sm:inline">Tarik SAS</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(true)}
                  className="h-9 sm:h-8 px-1.5 sm:px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-200 text-slate-700 hover:text-emerald-800 text-[11px] font-semibold inline-flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 cursor-pointer transition-colors"
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="leading-none truncate max-w-full">Import</span>
                </button>

                <button
                  type="button"
                  onClick={handleManualSaveDraft}
                  className="h-9 sm:h-8 px-1.5 sm:px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold inline-flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 cursor-pointer transition-colors"
                  title="Simpan draft"
                >
                  <Save className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span className="leading-none truncate max-w-full">Simpan</span>
                </button>

                {/* Desktop-only direct Reset icon */}
                <button
                  type="button"
                  onClick={() => setIsResetConfirmOpen(true)}
                  className="hidden sm:inline-flex h-8 w-8 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-slate-500 items-center justify-center cursor-pointer shrink-0 transition-colors"
                  title="Reset nilai mapel ini"
                  aria-label="Reset nilai mapel ini"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Main Workspace Area */}
          <div className="sm:flex-1 sm:min-h-0 sm:overflow-y-auto p-3 sm:p-5">
            {filteredStudents.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-slate-500 text-sm">
                Belum ada data siswa terdaftar untuk <b>Kelas {selectedClass}</b>. Silakan pilih kelas lain.
              </div>
            ) : (
              <>
                {/* VIEW 1: MOBILE-FRIENDLY CARDS */}
                {viewMode === 'cards' && (
                  <div className="max-w-4xl mx-auto space-y-3.5">
                    {/* Search, Filter & Progress Header */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                        <div className="relative flex-1">
                          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Cari nama siswa..."
                            className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 text-base sm:text-xs font-medium text-slate-900 outline-none"
                          />
                        </div>
                        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 shrink-0">
                          {[
                            { id: 'all', label: 'Semua' },
                            { id: 'incomplete', label: 'Belum Lengkap' },
                            { id: 'complete', label: 'Lengkap' },
                          ].map((tab) => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setCardFilter(tab.id as CardFilter)}
                              className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                                cardFilter === tab.id
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600'
                              }`}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 text-xs text-slate-600 tabular-nums">
                        <span>
                          Kelengkapan: <b className="text-slate-900">{draftStats.completeStudents}/{filteredStudents.length} siswa lengkap</b>
                        </span>
                        <span className="font-bold text-emerald-700">{progressPercentage}%</span>
                      </div>
                      <progress
                        value={progressPercentage}
                        max={100}
                        aria-label="Persentase kelengkapan pengisian nilai"
                        className="block w-full h-1.5 rounded-full overflow-hidden [&::-webkit-progress-bar]:bg-slate-100 [&::-webkit-progress-value]:bg-emerald-600 [&::-webkit-progress-value]:rounded-full [&::-moz-progress-bar]:bg-emerald-600"
                      />
                    </div>

                    {/* Student Cards List */}
                    {displayedStudentsForMobile.length === 0 ? (
                      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
                        Tidak ada siswa yang sesuai dengan filter pencarian.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {displayedStudentsForMobile.map(({ student, no }) => {
                          const sc = scores[student.id] || {};
                          const avg = calculateStudentAverageScore(sc, numChapters, numHarian);
                          const stProgress = countStudentFilledFields(sc, numChapters, numHarian);
                          const passStatus = evaluatePassStatus(avg, effectiveKktp);

                          return (
                            <div
                              key={student.id}
                              className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs space-y-3"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold text-slate-400 tabular-nums">
                                      {String(no).padStart(2, '0')}
                                    </span>
                                    <h3 className="text-sm font-bold text-slate-900 truncate">
                                      {student.name}
                                    </h3>
                                  </div>
                                  <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                                    Terisi {stProgress.filled}/{stProgress.total} nilai
                                  </p>
                                </div>

                                <div className="text-right shrink-0 flex items-center gap-2">
                                  {passStatus !== 'belum_lengkap' && (
                                    <span
                                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                        passStatus === 'lulus'
                                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                          : 'bg-rose-50 border-rose-200 text-rose-700'
                                      }`}
                                    >
                                      {passStatus === 'lulus' ? 'Tuntas' : 'Belum Tuntas'}
                                    </span>
                                  )}
                                  <div>
                                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                                      Nilai Rapor
                                    </span>
                                    <span
                                      className={`text-base font-bold tabular-nums ${
                                        passStatus === 'belum_lulus'
                                          ? 'text-rose-700'
                                          : avg !== ''
                                          ? 'text-emerald-700'
                                          : 'text-slate-300'
                                      }`}
                                    >
                                      {avg !== '' ? avg : '-'}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2.5">
                                {Array.from({ length: numHarian }).map((_, harianIdx) => {
                                  const val = sc.harian?.[harianIdx] ?? '';
                                  return (
                                    <label
                                      key={`h-${harianIdx}`}
                                      className="block rounded-xl border border-sky-200 bg-sky-50/50 focus-within:bg-white focus-within:border-sky-500 focus-within:ring-2 focus-within:ring-sky-500/15 p-2 transition-colors"
                                    >
                                      <span className="block text-[10px] font-bold text-sky-800 uppercase mb-1">
                                        Harian {harianIdx + 1}
                                      </span>
                                      <ScoreInput
                                        value={val}
                                        placeholder="-"
                                        onCommit={(v) => handleHarianChange(student.id, harianIdx, v)}
                                        className="w-full min-h-[28px] bg-transparent text-sm font-bold text-slate-900 tabular-nums outline-none"
                                      />
                                    </label>
                                  );
                                })}

                                {Array.from({ length: numChapters }).map((_, chapIdx) => {
                                  const val = sc.formatif?.[chapIdx] ?? '';
                                  return (
                                    <label
                                      key={`f-${chapIdx}`}
                                      className="block rounded-xl border border-slate-200 bg-slate-50/70 focus-within:bg-white focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/15 p-2 transition-colors"
                                    >
                                      <span className="block text-[10px] font-bold text-amber-800 uppercase mb-1">
                                        BAB {chapIdx + 1}
                                      </span>
                                      <ScoreInput
                                        value={val}
                                        placeholder="-"
                                        onCommit={(v) => handleFormatifChange(student.id, chapIdx, v)}
                                        className="w-full min-h-[28px] bg-transparent text-sm font-bold text-slate-900 tabular-nums outline-none"
                                      />
                                    </label>
                                  );
                                })}

                                <label className="block rounded-xl border border-emerald-200 bg-emerald-50/40 focus-within:bg-white focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-500/15 p-2 transition-colors">
                                  <span className="block text-[10px] font-bold text-emerald-800 uppercase mb-1">
                                    STS
                                  </span>
                                  <ScoreInput
                                    value={sc.sts ?? ''}
                                    placeholder="-"
                                    onCommit={(v) => handleStsSasChange(student.id, 'sts', v)}
                                    className="w-full min-h-[28px] bg-transparent text-sm font-bold text-slate-900 tabular-nums outline-none"
                                  />
                                </label>

                                <label className="block rounded-xl border border-emerald-200 bg-emerald-50/40 focus-within:bg-white focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-500/15 p-2 transition-colors">
                                  <span className="block text-[10px] font-bold text-emerald-800 uppercase mb-1">
                                    SAS
                                  </span>
                                  <ScoreInput
                                    value={sc.sas ?? ''}
                                    placeholder="-"
                                    onCommit={(v) => handleStsSasChange(student.id, 'sas', v)}
                                    className="w-full min-h-[28px] bg-transparent text-sm font-bold text-slate-900 tabular-nums outline-none"
                                  />
                                </label>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* VIEW 2: RAPID PER-COLUMN INPUT (REKOMENDASI UTAMA MOBILE) */}
                {viewMode === 'column' && (
                  <div className="max-w-3xl mx-auto space-y-2.5 sm:space-y-3">
                    <div className="bg-white border border-slate-200 rounded-2xl p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-slate-900 block">
                            Pilih Nilai yang Diisi
                          </span>
                          <span className="text-[11px] text-slate-500 block truncate">
                            Ketik angka lalu tekan Berikutnya/Enter untuk turun
                          </span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-700 tabular-nums shrink-0">
                          {activeColumnFilledCount}/{filteredStudents.length}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {assessmentColumns.map((col) => {
                          const isActive = activeColumnKey === col.key;
                          return (
                            <button
                              key={col.key}
                              type="button"
                              onClick={() => setActiveColumnKey(col.key)}
                              className={`h-8 px-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                isActive
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {col.label}
                            </button>
                          );
                        })}
                      </div>

                      {(activeColumnKey === 'sts' || activeColumnKey === 'sas') && (
                        <button
                          type="button"
                          disabled={pullingExamTarget !== null}
                          onClick={() =>
                            void handlePullAnalysisScores(
                              activeColumnKey === 'sts' ? 'STS' : 'SAS'
                            )
                          }
                          className="w-full h-9 px-3 rounded-xl border border-indigo-200 bg-indigo-50/80 hover:bg-indigo-100 text-indigo-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {pullingExamTarget === (activeColumnKey === 'sts' ? 'STS' : 'SAS') ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <ArrowDownToLine className="w-3.5 h-3.5" />
                          )}
                          <span>
                            Tarik Nilai {activeColumnKey.toUpperCase()} dari Analisis Soal
                          </span>
                        </button>
                      )}

                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Cari nama siswa..."
                          className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 text-xs font-medium text-slate-900 outline-none"
                        />
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
                      {displayedStudentsForMobile.map(({ student, no }, listIdx) => {
                        const val = getScoreByColumnKey(student.id, activeColumnKey);
                        const avg = calculateStudentAverageScore(scores[student.id], numChapters, numHarian);
                        const passStatus = evaluatePassStatus(avg, effectiveKktp);
                        const isLast = listIdx === displayedStudentsForMobile.length - 1;
                        return (
                          <div
                            key={student.id}
                            className="px-3 sm:px-4 py-2 flex items-center justify-between gap-2.5 hover:bg-slate-50/70"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-xs sm:text-[13px] font-semibold text-slate-900 truncate">
                                <span className="text-slate-400 tabular-nums mr-1.5 font-medium">
                                  {String(no).padStart(2, '0')}
                                </span>
                                {student.name}
                              </p>
                              <p className="text-[11px] text-slate-500 tabular-nums flex items-center gap-1.5 flex-wrap">
                                <span>
                                  Rapor: <b className="text-slate-700 font-semibold">{avg !== '' ? avg : '-'}</b>
                                </span>
                                {passStatus !== 'belum_lengkap' && (
                                  <span
                                    className={`font-semibold ${
                                      passStatus === 'lulus' ? 'text-emerald-700' : 'text-rose-700'
                                    }`}
                                  >
                                    · {passStatus === 'lulus' ? 'Tuntas' : 'Remidi'}
                                  </span>
                                )}
                              </p>
                            </div>

                            <ScoreInput
                              inputRef={(el) => {
                                columnInputRefs.current[listIdx] = el;
                              }}
                              value={val}
                              placeholder="-"
                              enterKeyHint={isLast ? 'done' : 'next'}
                              onCommit={(v) =>
                                setScoreByColumnKey(student.id, activeColumnKey, v)
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === 'ArrowDown') {
                                  e.preventDefault();
                                  const nextEl = columnInputRefs.current[listIdx + 1];
                                  if (nextEl) {
                                    nextEl.focus();
                                    nextEl.select();
                                    nextEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
                                  }
                                } else if (e.key === 'ArrowUp') {
                                  e.preventDefault();
                                  const prevEl = columnInputRefs.current[listIdx - 1];
                                  if (prevEl) {
                                    prevEl.focus();
                                    prevEl.select();
                                    prevEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
                                  }
                                }
                              }}
                              className="w-20 h-10 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/15 text-center text-sm font-bold text-slate-900 tabular-nums outline-none shrink-0"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* VIEW 3: FORMAL DESKTOP LEGGER TABLE (Desktop Only >= md) */}
                {viewMode === 'table' && (
                  <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-5 shadow-xs text-slate-900">
                    {/* KOP Title */}
                    <div className="text-center pb-2 mb-3 border-b border-slate-200">
                      <h1 className="text-sm sm:text-base font-bold tracking-wide uppercase text-slate-900">
                        DAFTAR NILAI PESERTA DIDIK
                      </h1>
                    </div>

                    {/* Compact Structured KOP Identity Metadata */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-1 text-xs text-slate-700 mb-3.5 px-1 max-w-4xl">
                      <div className="space-y-1">
                        <div className="grid grid-cols-[120px_8px_1fr] items-baseline">
                          <span className="font-semibold text-slate-600">NAMA SEKOLAH</span>
                          <span className="font-semibold text-slate-400">:</span>
                          <span className="font-bold text-slate-900">SDIT AL FIKRI</span>
                        </div>
                        <div className="grid grid-cols-[120px_8px_1fr] items-baseline">
                          <span className="font-semibold text-slate-600">MATA PELAJARAN</span>
                          <span className="font-semibold text-slate-400">:</span>
                          <span className="font-bold text-emerald-800 uppercase">{subjectName || '-'}</span>
                        </div>
                        <div className="grid grid-cols-[120px_8px_1fr] items-baseline">
                          <span className="font-semibold text-slate-600">KELAS / SEMESTER</span>
                          <span className="font-semibold text-slate-400">:</span>
                          <span className="font-bold text-slate-900">
                            {selectedClass} / {semester}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="grid grid-cols-[132px_8px_1fr] items-baseline">
                          <span className="font-semibold text-slate-600">NSS / NPSN</span>
                          <span className="font-semibold text-slate-400">:</span>
                          <span className="font-bold text-slate-900 tabular-nums">102280302038 / 20614083</span>
                        </div>
                        <div className="grid grid-cols-[132px_8px_1fr] items-baseline">
                          <span className="font-semibold text-slate-600">TAHUN PELAJARAN</span>
                          <span className="font-semibold text-slate-400">:</span>
                          <span className="font-bold text-slate-900 tabular-nums">{schoolYear}</span>
                        </div>
                        <div className="grid grid-cols-[132px_8px_1fr] items-baseline">
                          <span className="font-semibold text-slate-600">KKTP KETUNTASAN</span>
                          <span className="font-semibold text-slate-400">:</span>
                          <span className="font-bold text-emerald-800 tabular-nums">{effectiveKktp}</span>
                        </div>
                      </div>
                    </div>

                    {/* Sticky Scrollable Spreadsheet Table with Constrained Name Column */}
                    <div className="overflow-x-auto border border-slate-300 rounded-xl">
                      <table className="w-full min-w-[820px] table-fixed border-collapse text-xs">
                        <colgroup>
                          <col className="w-10" />
                          <col className="w-[130px] sm:w-[210px]" />
                          {Array.from({ length: numHarian }).map((_, i) => (
                            <col key={`col-h-${i}`} />
                          ))}
                          {Array.from({ length: numChapters }).map((_, i) => (
                            <col key={`col-f-${i}`} />
                          ))}
                          <col />
                          <col />
                          <col className="w-24" />
                          <col className="w-28" />
                        </colgroup>
                        <thead>
                          <tr className="bg-slate-100 text-slate-900 font-bold">
                            <th
                              rowSpan={2}
                              className="sticky left-0 z-20 bg-slate-100 border-b border-r border-slate-300 px-2 py-2 text-center"
                            >
                              NO
                            </th>
                            <th
                              rowSpan={2}
                              className="sticky left-10 z-20 bg-slate-100 border-b border-r border-slate-300 px-3 py-2 text-left shadow-[2px_0_4px_-2px_rgba(15,23,42,0.12)]"
                            >
                              NAMA PESERTA DIDIK
                            </th>
                            {numHarian > 0 && (
                              <th
                                colSpan={numHarian}
                                className="border-b border-r border-slate-300 px-2 py-1.5 text-center bg-sky-100/90 text-sky-950"
                              >
                                NILAI HARIAN
                              </th>
                            )}
                            <th
                              colSpan={numChapters}
                              className="border-b border-r border-slate-300 px-2 py-1.5 text-center bg-amber-100/90 text-amber-950"
                            >
                              NILAI FORMATIF
                            </th>
                            <th
                              colSpan={2}
                              className="border-b border-r border-slate-300 px-2 py-1.5 text-center bg-emerald-100/90 text-emerald-950"
                            >
                              NILAI SUMATIF
                            </th>
                            <th
                              rowSpan={2}
                              className="border-b border-r border-slate-300 px-2 py-2 text-center bg-sky-100/90 text-sky-950"
                            >
                              NILAI RAPOR
                            </th>
                            <th
                              rowSpan={2}
                              className="border-b border-slate-300 px-2 py-2 text-center bg-slate-100 text-slate-800"
                            >
                              STATUS
                            </th>
                          </tr>

                          <tr className="bg-slate-50 text-slate-800 font-bold">
                            {Array.from({ length: numHarian }).map((_, i) => (
                              <th
                                key={`h-head-${i}`}
                                className="border-b border-r border-slate-300 py-1.5 text-center bg-sky-50 text-sky-900 text-[11px]"
                              >
                                H {i + 1}
                              </th>
                            ))}
                            {Array.from({ length: numChapters }).map((_, i) => (
                              <th
                                key={`f-head-${i}`}
                                className="border-b border-r border-slate-300 py-1.5 text-center bg-amber-50 text-amber-900 text-[11px]"
                              >
                                BAB {i + 1}
                              </th>
                            ))}
                            <th className="border-b border-r border-slate-300 py-1.5 text-center bg-emerald-50 text-emerald-900 text-[11px]">
                              STS
                            </th>
                            <th className="border-b border-r border-slate-300 py-1.5 text-center bg-emerald-50 text-emerald-900 text-[11px]">
                              SAS
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {filteredStudents.map((st, idx) => {
                            const sc = scores[st.id] || {};
                            const avg = calculateStudentAverageScore(sc, numChapters, numHarian);
                            const passStatus = evaluatePassStatus(avg, effectiveKktp);

                            const moveVertical = (colKey: string, delta: number) => {
                              const nextKey = `${idx + delta}:${colKey}`;
                              tableInputRefs.current[nextKey]?.focus();
                              tableInputRefs.current[nextKey]?.select();
                            };

                            return (
                              <tr key={st.id} className="group hover:bg-slate-50/90">
                                <td className="sticky left-0 z-10 bg-white group-hover:bg-slate-50 border-r border-slate-200 text-center py-1.5 px-2 text-slate-500 tabular-nums">
                                  {idx + 1}
                                </td>
                                <td
                                  className="sticky left-10 z-10 bg-white group-hover:bg-slate-50 border-r border-slate-200 px-2.5 sm:px-3 py-1.5 font-semibold text-slate-900 truncate max-w-[130px] sm:max-w-[210px] shadow-[2px_0_4px_-2px_rgba(15,23,42,0.08)]"
                                  title={st.name}
                                >
                                  {st.name}
                                </td>

                                {Array.from({ length: numHarian }).map((_, harianIdx) => {
                                  const colKey = `harian_${harianIdx}`;
                                  return (
                                    <td key={colKey} className="border-r border-slate-200 p-0 bg-sky-50/20">
                                      <ScoreInput
                                        inputRef={(el) => {
                                          tableInputRefs.current[`${idx}:${colKey}`] = el;
                                        }}
                                        value={sc.harian?.[harianIdx] ?? ''}
                                        onCommit={(v) =>
                                          handleHarianChange(st.id, harianIdx, v)
                                        }
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter' || e.key === 'ArrowDown') {
                                            e.preventDefault();
                                            moveVertical(colKey, 1);
                                          } else if (e.key === 'ArrowUp') {
                                            e.preventDefault();
                                            moveVertical(colKey, -1);
                                          }
                                        }}
                                        className="w-full min-h-[36px] text-center bg-transparent outline-none focus:bg-sky-50 focus:ring-1 focus:ring-inset focus:ring-sky-400 font-semibold text-xs text-slate-900 tabular-nums"
                                      />
                                    </td>
                                  );
                                })}

                                {Array.from({ length: numChapters }).map((_, chapIdx) => {
                                  const colKey = `bab_${chapIdx}`;
                                  return (
                                    <td key={colKey} className="border-r border-slate-200 p-0">
                                      <ScoreInput
                                        inputRef={(el) => {
                                          tableInputRefs.current[`${idx}:${colKey}`] = el;
                                        }}
                                        value={sc.formatif?.[chapIdx] ?? ''}
                                        onCommit={(v) =>
                                          handleFormatifChange(st.id, chapIdx, v)
                                        }
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter' || e.key === 'ArrowDown') {
                                            e.preventDefault();
                                            moveVertical(colKey, 1);
                                          } else if (e.key === 'ArrowUp') {
                                            e.preventDefault();
                                            moveVertical(colKey, -1);
                                          }
                                        }}
                                        className="w-full min-h-[36px] text-center bg-transparent outline-none focus:bg-amber-50 focus:ring-1 focus:ring-inset focus:ring-amber-400 font-semibold text-xs text-slate-900 tabular-nums"
                                      />
                                    </td>
                                  );
                                })}

                                <td className="border-r border-slate-200 p-0 bg-emerald-50/20">
                                  <ScoreInput
                                    inputRef={(el) => {
                                      tableInputRefs.current[`${idx}:sts`] = el;
                                    }}
                                    value={sc.sts ?? ''}
                                    onCommit={(v) => handleStsSasChange(st.id, 'sts', v)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === 'ArrowDown') {
                                        e.preventDefault();
                                        moveVertical('sts', 1);
                                      } else if (e.key === 'ArrowUp') {
                                        e.preventDefault();
                                        moveVertical('sts', -1);
                                      }
                                    }}
                                    className="w-full min-h-[36px] text-center bg-transparent outline-none focus:bg-emerald-50 focus:ring-1 focus:ring-inset focus:ring-emerald-500 font-semibold text-xs text-slate-900 tabular-nums"
                                  />
                                </td>

                                <td className="border-r border-slate-200 p-0 bg-emerald-50/20">
                                  <ScoreInput
                                    inputRef={(el) => {
                                      tableInputRefs.current[`${idx}:sas`] = el;
                                    }}
                                    value={sc.sas ?? ''}
                                    onCommit={(v) => handleStsSasChange(st.id, 'sas', v)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === 'ArrowDown') {
                                        e.preventDefault();
                                        moveVertical('sas', 1);
                                      } else if (e.key === 'ArrowUp') {
                                        e.preventDefault();
                                        moveVertical('sas', -1);
                                      }
                                    }}
                                    className="w-full min-h-[36px] text-center bg-transparent outline-none focus:bg-emerald-50 focus:ring-1 focus:ring-inset focus:ring-emerald-500 font-semibold text-xs text-slate-900 tabular-nums"
                                  />
                                </td>

                                <td
                                  className={`border-r border-slate-200 text-center font-bold py-1.5 px-2 tabular-nums ${
                                    passStatus === 'belum_lulus'
                                      ? 'text-rose-700 bg-rose-50/70'
                                      : 'text-sky-900 bg-sky-50/70'
                                  }`}
                                >
                                  {avg !== '' ? avg : '-'}
                                </td>

                                <td className="text-center py-1.5 px-2">
                                  {passStatus === 'lulus' ? (
                                    <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                                      Tuntas
                                    </span>
                                  ) : passStatus === 'belum_lulus' ? (
                                    <span className="inline-block px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-bold">
                                      Belum Tuntas
                                    </span>
                                  ) : (
                                    <span className="text-slate-400 text-[11px]">-</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Signature Preview */}
                    <div className="mt-8 flex flex-col sm:flex-row justify-between gap-6 text-xs font-medium text-center px-4 sm:px-10 text-slate-800">
                      <div>
                        <p>MENGETAHUI,</p>
                        <p className="font-bold">KEPALA SEKOLAH</p>
                        <div className="h-14" />
                        <p className="font-bold underline">{headmasterName}</p>
                      </div>
                      <div>
                        <p>TIGARAKSA, {formattedDateToday}</p>
                        <p className="font-bold">{teacherRoleLabel}</p>
                        <div className="h-14" />
                        <p className="font-bold underline">{teacherName}</p>
                      </div>
                    </div>
                  </div>
                )}

                {/* VIEW 4: REKAP SEMUA MAPEL & KELULUSAN */}
                {viewMode === 'recap' && (
                  <div className="space-y-4">
                    {/* External Teacher Sync Info Banner (for Wali Kelas) */}
                    {isHomeroom && externalSyncCount > 0 && (
                      <div className="bg-sky-50 border border-sky-200 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                        <div className="text-sky-900">
                          <p className="font-bold">
                            Tersedia {externalSyncCount} nilai kiriman guru mata pelajaran untuk Kelas {selectedClass}
                          </p>
                          <p className="text-sky-700 mt-0.5">
                            Nilai dari guru mapel lintas kelas otomatis digabung ke tabel rekap kelulusan ini.
                          </p>
                        </div>
                        <label className="inline-flex items-center gap-2 font-semibold text-sky-900 shrink-0 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={includeExternalSync}
                            onChange={(e) => setIncludeExternalSync(e.target.checked)}
                            className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                          />
                          <span>Sertakan di Rekap</span>
                        </label>
                      </div>
                    )}

                    {/* KPI Cards */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="bg-white border border-slate-200 rounded-2xl p-3.5">
                        <p className="text-[11px] font-semibold text-slate-500">Mapel Target Lengkap</p>
                        <p className="text-xl sm:text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                          {classRecap.completedTargetsCount}/{targetSubjects.length}
                        </p>
                      </div>
                      <div className="bg-white border border-emerald-200 rounded-2xl p-3.5">
                        <p className="text-[11px] font-semibold text-emerald-700">Siswa Lulus Semua Mapel</p>
                        <p className="text-xl sm:text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
                          {classRecap.totalPassedStudents}
                        </p>
                      </div>
                      <div className="bg-white border border-rose-200 rounded-2xl p-3.5">
                        <p className="text-[11px] font-semibold text-rose-700">Perlu Remedial (&lt; {effectiveKktp})</p>
                        <p className="text-xl sm:text-2xl font-bold text-rose-700 mt-1 tabular-nums">
                          {classRecap.totalFailedStudents}
                        </p>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-2xl p-3.5">
                        <p className="text-[11px] font-semibold text-slate-500">Nilai Rapor Kelas</p>
                        <p className="text-xl sm:text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                          {classRecap.classOverallAverage !== '' ? classRecap.classOverallAverage : '-'}
                        </p>
                      </div>
                    </div>

                    {/* Recap Toolbar */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Cari nama siswa di rekap..."
                          className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 text-xs font-medium text-slate-900 outline-none"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setIsTargetModalOpen(true)}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <ListChecks className="w-4 h-4 text-emerald-700" />
                          <span>Atur Mapel Kelas</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleExportAllSubjectsExcel}
                          className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                          <span>Unduh Leger Semua Mapel</span>
                        </button>
                      </div>
                    </div>

                    {/* Desktop Matrix Table */}
                    <div className="hidden md:block bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-100 text-slate-900 font-bold border-b border-slate-300">
                              <th className="sticky left-0 z-20 bg-slate-100 border-r border-slate-300 px-2.5 py-2.5 w-10 text-center">
                                NO
                              </th>
                              <th className="sticky left-10 z-20 bg-slate-100 border-r border-slate-300 px-3 py-2.5 w-[200px] min-w-[200px] max-w-[200px] text-left shadow-[2px_0_4px_-2px_rgba(15,23,42,0.12)]">
                                NAMA PESERTA DIDIK
                              </th>
                              {classRecap.subjectSummaries.map((sum) => (
                                <th
                                  key={sum.subjectName}
                                  className="border-r border-slate-200 px-2.5 py-2 min-w-[110px] text-center align-top"
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleSwitchSubjectDirect(sum.subjectName)}
                                    className="hover:text-emerald-700 font-bold text-[11px] leading-tight block w-full cursor-pointer"
                                    title="Klik untuk mengisi nilai mapel ini"
                                  >
                                    {sum.subjectName}
                                  </button>
                                  <span className="block text-[10px] font-normal text-slate-500 mt-0.5 tabular-nums">
                                    {sum.completeStudents}/{sum.totalStudents} lengkap
                                  </span>
                                </th>
                              ))}
                              <th className="border-r border-slate-200 px-2.5 py-2.5 w-24 text-center bg-sky-50 text-sky-950">
                                NILAI RAPOR
                              </th>
                              <th className="border-r border-slate-200 px-2.5 py-2.5 w-28 text-center">
                                KELULUSAN
                              </th>
                              <th className="px-3 py-2.5 min-w-[170px] text-left">
                                MAPEL BELUM TUNTAS
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {filteredRecapRows.map((row) => (
                              <tr key={row.student.id} className="group hover:bg-slate-50">
                                <td className="sticky left-0 z-10 bg-white group-hover:bg-slate-50 border-r border-slate-200 px-2 py-2 text-center text-slate-500 tabular-nums">
                                  {row.no}
                                </td>
                                <td
                                  className="sticky left-10 z-10 bg-white group-hover:bg-slate-50 border-r border-slate-200 px-3 py-2 font-semibold text-slate-900 truncate max-w-[200px] shadow-[2px_0_4px_-2px_rgba(15,23,42,0.08)]"
                                  title={row.student.name}
                                >
                                  {row.student.name}
                                </td>
                                {classRecap.targetSubjects.map((subj) => {
                                  const res = row.subjectResults[subj];
                                  const avg = res?.average ?? '';
                                  const isFail = res?.status === 'belum_lulus';
                                  return (
                                    <td
                                      key={subj}
                                      className={`border-r border-slate-200 px-2 py-2 text-center font-bold tabular-nums ${
                                        isFail
                                          ? 'text-rose-700 bg-rose-50/70'
                                          : avg !== ''
                                          ? 'text-slate-900'
                                          : 'text-slate-300'
                                      }`}
                                    >
                                      {avg !== '' ? avg : '-'}
                                    </td>
                                  );
                                })}
                                <td className="border-r border-slate-200 px-2 py-2 text-center font-bold text-sky-900 bg-sky-50/60 tabular-nums">
                                  {row.overallAverage !== '' ? row.overallAverage : '-'}
                                </td>
                                <td className="border-r border-slate-200 px-2 py-2 text-center">
                                  {row.overallStatus === 'lulus' ? (
                                    <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                                      LULUS
                                    </span>
                                  ) : row.overallStatus === 'belum_lulus' ? (
                                    <span className="inline-block px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-bold">
                                      BELUM LULUS
                                    </span>
                                  ) : (
                                    <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-bold">
                                      BELUM LENGKAP
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-2 text-[11px] text-rose-700 font-medium">
                                  {row.failedSubjectNames.length > 0
                                    ? row.failedSubjectNames.join(', ')
                                    : <span className="text-slate-400">-</span>}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Mobile Recap Cards */}
                    <div className="md:hidden space-y-2.5">
                      {filteredRecapRows.map((row) => (
                        <div
                          key={row.student.id}
                          className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-slate-900 truncate">
                                <span className="text-xs text-slate-400 tabular-nums mr-1.5">
                                  {String(row.no).padStart(2, '0')}
                                </span>
                                {row.student.name}
                              </p>
                              <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                                Nilai rapor:{' '}
                                <b className="text-slate-900">
                                  {row.overallAverage !== '' ? row.overallAverage : '-'}
                                </b>
                              </p>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border shrink-0 ${
                                row.overallStatus === 'lulus'
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                  : row.overallStatus === 'belum_lulus'
                                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                                  : 'bg-slate-100 border-slate-200 text-slate-600'
                              }`}
                            >
                              {row.overallStatus === 'lulus'
                                ? 'LULUS'
                                : row.overallStatus === 'belum_lulus'
                                ? 'BELUM LULUS'
                                : 'BELUM LENGKAP'}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5">
                            {classRecap.targetSubjects.map((subj) => {
                              const res = row.subjectResults[subj];
                              const avg = res?.average ?? '';
                              const isFail = res?.status === 'belum_lulus';
                              return (
                                <button
                                  key={subj}
                                  type="button"
                                  onClick={() => handleSwitchSubjectDirect(subj)}
                                  className={`px-2.5 py-1.5 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer ${
                                    isFail
                                      ? 'bg-rose-50/70 border-rose-200 text-rose-900'
                                      : 'bg-slate-50 border-slate-200 text-slate-800'
                                  }`}
                                >
                                  <span className="text-[11px] font-medium truncate">{subj}</span>
                                  <span
                                    className={`text-xs font-semibold tabular-nums shrink-0 ${
                                      isFail
                                        ? 'text-rose-700'
                                        : avg !== ''
                                        ? 'text-emerald-700'
                                        : 'text-slate-400'
                                    }`}
                                  >
                                    {avg !== '' ? avg : '-'}
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          {row.failedSubjectNames.length > 0 && (
                            <p className="text-[11px] font-semibold text-rose-700">
                              Perlu perbaikan: {row.failedSubjectNames.join(', ')}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
          </div>

          {/* Modal Actions Footer */}
          <footer className="px-4 sm:px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:py-3 bg-white border-t border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 shrink-0">
            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 tabular-nums">
              <span>
                Target:{' '}
                <b className="text-slate-800">
                  {classRecap.completedTargetsCount}/{targetSubjects.length} mapel lengkap
                </b>
              </span>
              {existingGradeSubmission && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[11px]">
                  {existingGradeSubmission.status === 'telah_diprint'
                    ? 'Sudah Dicetak Pak Zaki'
                    : 'Sudah Terkirim ke Pak Zaki'}
                </span>
              )}
              {!canSendToPakZaki && selectedClass !== 'Semua Kelas' && (
                <span className="text-[11px] text-amber-700 font-medium">
                  Lengkapi seluruh mapel target agar tombol Kirim ke Pak Zaki aktif.
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleExportExcel}
                title="Unduh file Excel daftar nilai untuk mata pelajaran yang sedang dibuka"
                className="min-h-[42px] px-2.5 sm:px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span className="truncate">Unduh Mapel Ini</span>
              </button>
              <button
                type="button"
                onClick={handleExportAllSubjectsExcel}
                title="Unduh file Excel gabungan seluruh mata pelajaran dan kelulusan kelas"
                className="min-h-[42px] px-2.5 sm:px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-700 shrink-0" />
                <span className="truncate">Leger Semua Mapel</span>
              </button>
              <button
                type="button"
                onClick={() => setIsSendModalOpen(true)}
                className={`col-span-2 sm:col-span-1 min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  canSendToPakZaki
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'bg-slate-100 border border-slate-300 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {canSendToPakZaki ? (
                  <Send className="w-4 h-4" />
                ) : (
                  <Lock className="w-4 h-4 text-amber-600" />
                )}
                <span>Kirim ke Pak Zaki</span>
              </button>
            </div>
          </footer>
        </div>
      </div>

      {/* Saved Browser Drafts Manager Modal */}
      {isDraftsModalOpen && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-none sm:backdrop-blur-sm">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[86dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  Draft Daftar Nilai Tersimpan di Browser
                </h3>
                <p className="text-xs text-slate-500">
                  Data nilai tersimpan otomatis per kelas, mata pelajaran, semester, dan tahun pelajaran.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDraftsModalOpen(false)}
                aria-label="Tutup daftar draft"
                className="w-10 h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-slate-50 space-y-2.5">
              {savedDrafts.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                  Belum ada draft nilai yang tersimpan di browser ini. Mulai isi nilai untuk menyimpan otomatis.
                </div>
              ) : (
                savedDrafts.map((draft) => {
                  const isCurrent = draft.id === currentDraftId;
                  const classNorm = normalizeClassId(draft.classId);
                  const classStudents =
                    draft.classId === 'Semua Kelas'
                      ? students
                      : students.filter((s) => normalizeClassId(s.classId) === classNorm);
                  const stats = countDraftStats(
                    draft.scores || {},
                    draft.numChapters || 4,
                    classStudents.length > 0 ? classStudents : undefined,
                    draft.numHarian ?? 0
                  );
                  const dateLabel = new Date(draft.updatedAt).toLocaleString('id-ID', {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  });

                  return (
                    <div
                      key={draft.id}
                      className={`bg-white border rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isCurrent ? 'border-emerald-500 bg-emerald-50/20' : 'border-slate-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                          Kelas {draft.classId} · {draft.subjectName}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          Semester {draft.semester} · TP {draft.schoolYear} · {stats.filledStudents} siswa terisi · Diperbarui {dateLabel}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenSavedDraft(draft)}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          {isCurrent ? 'Sedang Dibuka' : 'Buka Draft'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSavedDraft(draft.id)}
                          aria-label={`Hapus draft ${draft.classId} ${draft.subjectName}`}
                          className="min-h-[38px] w-9 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 text-slate-500 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reset Confirmation Modal (No window.confirm) */}
      {isResetConfirmOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Reset Nilai Kelas {selectedClass}?</h3>
                <p className="text-xs text-slate-600 mt-1">
                  Semua nilai untuk <b>Kelas {selectedClass} · {subjectName}</b> pada Semester {semester} ({schoolYear}) akan dikosongkan dan draft browser untuk konteks ini dihapus.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsResetConfirmOpen(false)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmResetClass}
                className="min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                Ya, Kosongkan Nilai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Target Subject Checklist Modal */}
      {isTargetModalOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-none sm:backdrop-blur-sm">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl max-h-[88dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  Pilih Mapel yang Diampu — Kelas {selectedClass}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Centang mapel yang Anda isi untuk Kelas {selectedClass}. Hanya mapel tercentang yang masuk ke rekap dan menjadi syarat Kirim ke Pak Zaki.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsTargetModalOpen(false)}
                aria-label="Tutup daftar mapel kelas"
                className="w-10 h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-slate-50 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setTargetSubjects(
                      Array.from(new Set([...DEFAULT_DAFTAR_NILAI_SUBJECTS.slice(0, 7)]))
                    )
                  }
                  className="min-h-[34px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Paket Wali Kelas (7 Mapel)
                </button>
                {filledSubjectsInClass.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTargetSubjects([...filledSubjectsInClass])}
                    className="min-h-[34px] px-3 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-800 cursor-pointer"
                  >
                    Pilih yang Sudah Diisi ({filledSubjectsInClass.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTargetSubjects([subjectName])}
                  className="min-h-[34px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Hanya 1 Mapel Ini Saja
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                {Array.from(
                  new Set([
                    ...DEFAULT_DAFTAR_NILAI_SUBJECTS,
                    ...targetSubjects,
                    ...filledSubjectsInClass,
                    subjectName,
                  ])
                )
                  .filter(Boolean)
                  .map((subj) => {
                    const subjKey = normalizeSubjectKey(subj);
                    const checked = targetSubjects.some((s) => normalizeSubjectKey(s) === subjKey);
                    const isFilled = filledSubjectsInClass.some(
                      (s) => normalizeSubjectKey(s) === subjKey
                    );
                    return (
                      <label
                        key={subj}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleTargetSubject(subj)}
                            className="w-4 h-4 accent-emerald-600 rounded cursor-pointer shrink-0"
                          />
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {subj}
                          </span>
                        </div>
                        {isFilled && (
                          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md shrink-0">
                            Sudah ada nilai
                          </span>
                        )}
                      </label>
                    );
                  })}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={customTargetInput}
                  onChange={(e) => setCustomTargetInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomTargetSubject();
                    }
                  }}
                  placeholder="Tambah nama mapel khusus lainnya..."
                  className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-base sm:text-xs text-slate-900 outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={handleAddCustomTargetSubject}
                  className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  Tambah
                </button>
              </div>
            </div>

            <div className="px-5 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:py-3.5 border-t border-slate-200 bg-white flex items-center justify-between gap-3">
              <span className="text-xs text-slate-600 tabular-nums">
                Terpilih: <b className="text-slate-900">{targetSubjects.length} mata pelajaran</b>
              </span>
              <button
                type="button"
                onClick={() => setIsTargetModalOpen(false)}
                className="min-h-[40px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Kirim ke Pak Zaki Modal (Blocked until 100% of checked target subjects are complete) */}
      {isSendModalOpen && (
        <div className="fixed inset-0 z-[82] flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-none sm:backdrop-blur-sm">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg max-h-[88dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                    canSendToPakZaki
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-amber-50 border-amber-200 text-amber-700'
                  }`}
                >
                  {canSendToPakZaki ? <Send className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">
                    {canSendToPakZaki
                      ? 'Kirim Daftar Nilai ke Pak Zaki'
                      : 'Syarat Kirim ke Pak Zaki Belum Lengkap'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Kelas {selectedClass} · Semester {semester} · TP {schoolYear}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSendModalOpen(false)}
                className="w-9 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-slate-50 space-y-3.5 text-xs">
              {selectedClass === 'Semua Kelas' ? (
                <div className="bg-white border border-amber-200 rounded-xl p-4 text-amber-900">
                  Silakan pilih salah satu kelas spesifik terlebih dahulu (mis. <b>Kelas 6A</b> atau{' '}
                  <b>Kelas 5A</b>) sebelum mengirim setoran ke Pusat Setoran Pak Zaki.
                </div>
              ) : filteredStudents.length === 0 ? (
                <div className="bg-white border border-amber-200 rounded-xl p-4 text-amber-900">
                  Tidak ada daftar siswa untuk Kelas {selectedClass}.
                </div>
              ) : !canSendToPakZaki ? (
                <>
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-amber-900">
                    Nilai hanya dapat dikirim ke Pak Zaki jika seluruh kolom penilaian pada semua mapel target sudah terisi lengkap (100%).
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                    {classRecap.subjectSummaries.map((sum) => (
                      <div
                        key={sum.subjectName}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">{sum.subjectName}</p>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            {sum.isComplete
                              ? `Lengkap (${sum.completeStudents}/${sum.totalStudents} siswa)`
                              : `Kurang ${sum.missingStudentsCount} siswa (${sum.missingCellsCount} sel kosong)`}
                          </p>
                        </div>
                        {sum.isComplete ? (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[10px] shrink-0">
                            Lengkap
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              handleSwitchSubjectDirect(sum.subjectName);
                              setIsSendModalOpen(false);
                              if (viewMode === 'recap') setViewMode('cards');
                            }}
                            className="min-h-[34px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] shrink-0 cursor-pointer"
                          >
                            Lengkapi Nilai
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <div className="bg-white border border-emerald-200 rounded-xl p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Pengirim / Peran</span>
                      <span className="font-bold text-slate-900">
                        {teacherName} ({isHomeroom ? `Wali Kelas ${selectedClass}` : 'Guru Mapel'})
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Mapel Terhitung</span>
                      <span className="font-bold text-emerald-700 tabular-nums">
                        {classRecap.targetSubjects.length} Mapel Lengkap
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Kelulusan (KKTP {effectiveKktp})</span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {classRecap.totalPassedStudents} Lulus · {classRecap.totalFailedStudents} Belum Tuntas
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Catatan untuk Pak Zaki (Opsional)
                    </label>
                    <textarea
                      rows={3}
                      value={teacherNote}
                      onChange={(e) => setTeacherNote(e.target.value)}
                      placeholder="Contoh: Mohon dicetak 2 rangkap untuk arsip wali kelas."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-base sm:text-xs text-slate-900 outline-none focus:border-emerald-500 resize-none"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="px-5 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:py-3.5 border-t border-slate-200 bg-white flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsSendModalOpen(false)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Tutup
              </button>
              {canSendToPakZaki && (
                <button
                  type="button"
                  disabled={isSendingToAdmin}
                  onClick={handleConfirmSendToAdmin}
                  className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {isSendingToAdmin ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Mengirim...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Kirim Sekarang</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Excel Import Validation Modal */}
      <DaftarNilaiImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        allStudents={students}
        targetStudents={filteredStudents}
        currentClass={selectedClass}
        currentSubject={subjectName}
        currentSemester={semester}
        currentSchoolYear={schoolYear}
        onSwitchContext={(next) => {
          skipNextTeacherResetRef.current = false;
          if (next.classId) setSelectedClass(next.classId);
          if (next.subjectName) {
            setSubjectName(next.subjectName);
            setIsCustomSubject(!DEFAULT_DAFTAR_NILAI_SUBJECTS.includes(next.subjectName));
          }
          if (next.semester) setSemester(next.semester);
          if (next.schoolYear) setSchoolYear(next.schoolYear);
        }}
        onApplyImport={handleApplyExcelImport}
      />

      {/* Pull Scores from Analisis Confirmation Modal */}
      {pullConfirmState && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
                  <ArrowDownToLine className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                    Tarik Nilai {pullConfirmState.examTarget} dari Analisis
                  </h3>
                  <p className="text-xs text-slate-500 truncate">
                    {subjectName} · Kelas {selectedClass}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPullConfirmState(null)}
                aria-label="Tutup konfirmasi tarik nilai"
                className="w-9 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 bg-slate-50/70 text-xs">
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-slate-500 shrink-0">Sumber Data</span>
                  <span className="font-bold text-slate-900 text-right">
                    {pullConfirmState.result.sourceLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Siswa Cocok</span>
                  <span className="font-bold text-emerald-700 tabular-nums">
                    {pullConfirmState.result.matchedCount} dari {pullConfirmState.result.totalStudents} siswa
                  </span>
                </div>
              </div>

              {pullConfirmState.result.unmatchedStudentNames.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-900 leading-relaxed">
                  <p className="font-bold">
                    {pullConfirmState.result.unmatchedStudentNames.length} siswa belum ada nilainya di Analisis:
                  </p>
                  <p className="mt-0.5 text-[11px]">
                    {pullConfirmState.result.unmatchedStudentNames.slice(0, 5).join(', ')}
                    {pullConfirmState.result.unmatchedStudentNames.length > 5
                      ? ` (+${pullConfirmState.result.unmatchedStudentNames.length - 5} lainnya)`
                      : ''}
                  </p>
                </div>
              )}

              <p className="text-[11px] text-slate-600 leading-relaxed">
                Pilih cara pengisian ke kolom <b>{pullConfirmState.examTarget}</b>:
              </p>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPullConfirmState(null)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleApplyPulledScores('overwrite')}
                className="min-h-[40px] px-4 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold cursor-pointer"
              >
                Timpa Semua Nilai {pullConfirmState.examTarget}
              </button>
              <button
                type="button"
                onClick={() => handleApplyPulledScores('fill_empty')}
                className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                Isi yang Kosong Saja
              </button>
            </div>
          </div>
        </div>
      )}

    </>
  );
};
