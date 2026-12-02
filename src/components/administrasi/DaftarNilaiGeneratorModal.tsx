import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Download,
  Printer,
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
  type NilaiStudentRow,
} from '../../services/administrasiExcelService';
import {
  DEFAULT_DAFTAR_NILAI_SUBJECTS,
  normalizeClassId,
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
  type StudentScoreData,
  type DaftarNilaiDraft,
} from '../../services/administrasi/daftarNilaiStorageService';
import {
  DaftarNilaiImportModal,
  type DaftarNilaiImportPayload,
} from './DaftarNilaiImportModal';

interface DaftarNilaiGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentsList: Student[];
}

type ViewMode = 'cards' | 'column' | 'table';
type CardFilter = 'all' | 'incomplete' | 'complete';

const SCHOOL_YEAR_OPTIONS = ['2024-2025', '2025-2026', '2026-2027', '2027-2028'];

interface ScoreInputProps {
  value: number | '';
  onCommit: (rawValue: string) => void;
  placeholder?: string;
  className?: string;
  inputRef?: (el: HTMLInputElement | null) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
}

const ScoreInput: React.FC<ScoreInputProps> = ({
  value,
  onCommit,
  placeholder,
  className,
  inputRef,
  onKeyDown,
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
  const [headmasterName, setHeadmasterName] = useState('H. M. HALIM MUSTOMI, S.Pd.');

  const resolveDefaultTeacherForClass = useCallback((cls: string): string => {
    const norm = normalizeClassId(cls);
    const activeTeacher = getActiveTeacherSession();
    if (activeTeacher?.name && norm && activeTeacher.roleTitle?.toUpperCase().includes(norm)) {
      return activeTeacher.name;
    }
    return DEFAULT_CLASS_TEACHERS[norm]?.name || activeTeacher?.name || 'GURU KELAS';
  }, []);

  const [teacherName, setTeacherName] = useState(() =>
    resolveDefaultTeacherForClass(initialCtx?.classId || '2C')
  );

  // Scores map: { studentId -> StudentScoreData }
  const [scores, setScores] = useState<Record<string, StudentScoreData>>({});

  // UI View & Navigation state
  const [viewMode, setViewMode] = useState<ViewMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'cards' : 'table'
  );
  const [settingsExpandedMobile, setSettingsExpandedMobile] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [cardFilter, setCardFilter] = useState<CardFilter>('all');
  const [activeColumnKey, setActiveColumnKey] = useState<string>('bab_0'); // 'bab_0'..'bab_7' | 'sts' | 'sas'

  // Persistence & Modals state
  const [savedDrafts, setSavedDrafts] = useState<DaftarNilaiDraft[]>(() => getAllDaftarNilaiDrafts());
  const [saveNotice, setSaveNotice] = useState<string>('');
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [isDraftsModalOpen, setIsDraftsModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);

  // Prevent auto-save immediately while hydrating a newly switched context
  const isHydratingRef = useRef(false);
  const skipNextTeacherResetRef = useRef(false);
  const columnInputRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const tableInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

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

  // Hydrate context when (schoolYear, semester, selectedClass, subjectName) changes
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
      setHeadmasterName(existing.headmasterName || 'H. M. HALIM MUSTOMI, S.Pd.');
      setTeacherName(existing.teacherName || resolveDefaultTeacherForClass(selectedClass));
      const d = new Date(existing.updatedAt);
      const timeStr = !isNaN(d.getTime())
        ? d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
        : '';
      setSaveNotice(timeStr ? `Draft dimuat (${timeStr})` : 'Draft dimuat');
    } else {
      setScores({});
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
  }, [isOpen, currentDraftId, schoolYear, semester, selectedClass, subjectName, resolveDefaultTeacherForClass]);

  // Keep activeColumnKey valid when numChapters shrinks
  useEffect(() => {
    if (activeColumnKey.startsWith('bab_')) {
      const idx = Number(activeColumnKey.replace('bab_', ''));
      if (idx >= numChapters) {
        setActiveColumnKey('bab_0');
      }
    }
  }, [numChapters, activeColumnKey]);

  // Auto-save debounced to localStorage
  useEffect(() => {
    if (!isOpen || isHydratingRef.current) return;

    const alreadySaved = Boolean(getDaftarNilaiDraft(currentDraftId));
    const hasScores = hasAnyScoreInMap(scores);
    if (!hasScores && !alreadySaved) return;

    const timer = window.setTimeout(() => {
      const nextDrafts = saveDaftarNilaiDraft({
        id: currentDraftId,
        schoolYear,
        semester,
        classId: selectedClass,
        subjectName: subjectName.trim() || 'Mata Pelajaran',
        numChapters,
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
    const t = window.setTimeout(() => setStatusBanner(null), 4000);
    return () => window.clearTimeout(t);
  }, [statusBanner]);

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
    if (colKey.startsWith('bab_')) {
      const idx = Number(colKey.replace('bab_', ''));
      return sc.formatif?.[idx] ?? '';
    }
    return '';
  };

  const setScoreByColumnKey = (studentId: string, colKey: string, val: string) => {
    if (colKey === 'sts' || colKey === 'sas') {
      handleStsSasChange(studentId, colKey, val);
    } else if (colKey.startsWith('bab_')) {
      const idx = Number(colKey.replace('bab_', ''));
      handleFormatifChange(studentId, idx, val);
    }
  };

  const assessmentColumns = useMemo(() => {
    const cols: { key: string; label: string; group: string }[] = [];
    for (let i = 0; i < numChapters; i++) {
      cols.push({ key: `bab_${i}`, label: `BAB ${i + 1}`, group: 'Formatif' });
    }
    cols.push({ key: 'sts', label: 'STS', group: 'Sumatif' });
    cols.push({ key: 'sas', label: 'SAS', group: 'Sumatif' });
    return cols;
  }, [numChapters]);

  const draftStats = useMemo(
    () => countDraftStats(scores, numChapters, filteredStudents),
    [scores, numChapters, filteredStudents]
  );

  // Filtered list for Cards and Per-Kolom views
  const displayedStudentsForMobile = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return filteredStudents
      .map((st, originalIndex) => ({ student: st, no: originalIndex + 1 }))
      .filter(({ student }) => {
        if (q && !student.name.toLowerCase().includes(q)) return false;
        if (viewMode === 'cards' && cardFilter !== 'all') {
          const stProgress = countStudentFilledFields(scores[student.id], numChapters);
          if (cardFilter === 'complete' && !stProgress.isComplete) return false;
          if (cardFilter === 'incomplete' && stProgress.isComplete) return false;
        }
        return true;
      });
  }, [filteredStudents, searchQuery, viewMode, cardFilter, scores, numChapters]);

  const activeColumnFilledCount = useMemo(() => {
    let count = 0;
    filteredStudents.forEach((st) => {
      const val = getScoreByColumnKey(st.id, activeColumnKey);
      if (val !== '') count++;
    });
    return count;
  }, [filteredStudents, scores, activeColumnKey]);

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

    const activeCols = payload.columns.filter((c) => c.targetField !== 'ignore');
    let importedStudentsCount = 0;

    setScores((prev) => {
      const next: Record<string, StudentScoreData> = { ...prev };

      payload.rows.forEach((row) => {
        if (!row.matchedStudentId) return;
        const stId = row.matchedStudentId;
        const existing: StudentScoreData = {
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

  const handleExportExcel = () => {
    const rows: NilaiStudentRow[] = filteredStudents.map((st, idx) => {
      const sc = scores[st.id] || {};
      const avg = calculateStudentAverageScore(sc, numChapters);

      const formatifScores: (number | string)[] = [];
      for (let i = 0; i < numChapters; i++) {
        formatifScores.push(sc.formatif?.[i] ?? '');
      }

      return {
        no: idx + 1,
        nama: st.name,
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
      numChapters,
      dateStr: new Date().toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
      students: rows,
    });
  };

  const handlePrint = () => {
    document.body.classList.add('printing-daftar-nilai');
    const cleanup = () => {
      document.body.classList.remove('printing-daftar-nilai');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.requestAnimationFrame(() => {
      window.print();
      window.setTimeout(cleanup, 1500);
    });
  };

  if (!isOpen) return null;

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
      <div className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center sm:p-4 bg-slate-900/50 backdrop-blur-sm">
        <div className="bg-[#F8FAFC] sm:border sm:border-slate-200 sm:rounded-2xl w-full max-w-7xl h-full sm:h-[92vh] flex flex-col overflow-hidden shadow-2xl">
          {/* Header */}
          <header className="px-4 sm:px-6 py-3.5 bg-white border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                <Calculator className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                  Daftar Nilai / Legger Kurikulum
                </h2>
                <p className="text-xs text-slate-500 truncate tabular-nums">
                  {saveNotice || 'Siap mencatat nilai'} · Kelas {selectedClass} · {filteredStudents.length} siswa
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSavedDrafts(getAllDaftarNilaiDrafts());
                  setIsDraftsModalOpen(true);
                }}
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer tabular-nums"
              >
                <FolderOpen className="w-4 h-4 text-slate-500" />
                <span className="hidden sm:inline">Draft Tersimpan</span>
                <span>({savedDrafts.length})</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup daftar nilai"
                className="w-10 h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 flex items-center justify-center cursor-pointer"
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

          {/* Controls Bar: Mobile Collapsible Summary + Full Controls */}
          <div className="bg-white border-b border-slate-200 shrink-0">
            {/* Mobile Compact Summary Toggle */}
            <div className="md:hidden px-4 py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 truncate">
                  Kelas {selectedClass} · {subjectName || 'Pilih Mapel'}
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  Semester {semester} · TP {schoolYear} · {numChapters} Bab
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettingsExpandedMobile((v) => !v)}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <span>Pengaturan</span>
                {settingsExpandedMobile ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {/* Settings Grid (Always shown >= md, toggled < md) */}
            <div
              className={`${
                settingsExpandedMobile ? 'block' : 'hidden'
              } md:block px-4 sm:px-6 py-3.5 border-t md:border-t-0 border-slate-100 bg-slate-50/50`}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 lg:grid-cols-12 gap-3">
                {/* Mata Pelajaran */}
                <div className="sm:col-span-2 md:col-span-3 lg:col-span-4">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Mata Pelajaran
                  </label>
                  {!isCustomSubject ? (
                    <select
                      value={
                        DEFAULT_DAFTAR_NILAI_SUBJECTS.includes(subjectName)
                          ? subjectName
                          : '__custom__'
                      }
                      onChange={(e) => {
                        if (e.target.value === '__custom__') {
                          setIsCustomSubject(true);
                        } else {
                          setSubjectName(e.target.value);
                        }
                      }}
                      className="w-full min-h-[40px] bg-white border border-slate-200 text-slate-900 rounded-xl px-3 text-xs font-semibold focus:border-emerald-500 outline-none cursor-pointer"
                    >
                      {DEFAULT_DAFTAR_NILAI_SUBJECTS.map((subj) => (
                        <option key={subj} value={subj}>
                          {subj}
                        </option>
                      ))}
                      <option value="__custom__">+ Ketik Mapel Lainnya...</option>
                    </select>
                  ) : (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={subjectName}
                        onChange={(e) => setSubjectName(e.target.value)}
                        placeholder="Ketik nama mapel..."
                        className="w-full min-h-[40px] bg-white border border-slate-200 text-slate-900 rounded-xl px-3 text-xs font-semibold focus:border-emerald-500 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomSubject(false);
                          if (!DEFAULT_DAFTAR_NILAI_SUBJECTS.includes(subjectName)) {
                            setSubjectName(DEFAULT_DAFTAR_NILAI_SUBJECTS[1]);
                          }
                        }}
                        className="px-2.5 min-h-[40px] rounded-xl border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 hover:bg-slate-50 shrink-0 cursor-pointer"
                      >
                        Daftar
                      </button>
                    </div>
                  )}
                </div>

                {/* Kelas */}
                <div className="md:col-span-3 lg:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Kelas</label>
                  <select
                    value={selectedClass}
                    onChange={(e) => setSelectedClass(e.target.value)}
                    className="w-full min-h-[40px] bg-white border border-slate-200 text-slate-900 rounded-xl px-3 text-xs font-semibold focus:border-emerald-500 outline-none cursor-pointer"
                  >
                    <option value="Semua Kelas">Semua Kelas</option>
                    {availableClasses.map((cls) => (
                      <option key={cls} value={cls}>
                        Kelas {cls}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Semester */}
                <div className="md:col-span-2 lg:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Semester</label>
                  <select
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    className="w-full min-h-[40px] bg-white border border-slate-200 text-slate-900 rounded-xl px-3 text-xs font-semibold focus:border-emerald-500 outline-none cursor-pointer"
                  >
                    <option value="Ganjil">Semester Ganjil</option>
                    <option value="Genap">Semester Genap</option>
                  </select>
                </div>

                {/* Tahun Pelajaran */}
                <div className="md:col-span-2 lg:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tahun Pelajaran
                  </label>
                  <select
                    value={SCHOOL_YEAR_OPTIONS.includes(schoolYear) ? schoolYear : '2026-2027'}
                    onChange={(e) => setSchoolYear(e.target.value)}
                    className="w-full min-h-[40px] bg-white border border-slate-200 text-slate-900 rounded-xl px-3 text-xs font-semibold focus:border-emerald-500 outline-none cursor-pointer"
                  >
                    {SCHOOL_YEAR_OPTIONS.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Jumlah Bab */}
                <div className="md:col-span-2 lg:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Kolom Formatif
                  </label>
                  <select
                    value={numChapters}
                    onChange={(e) => setNumChapters(Number(e.target.value))}
                    className="w-full min-h-[40px] bg-white border border-slate-200 text-slate-900 rounded-xl px-3 text-xs font-semibold focus:border-emerald-500 outline-none cursor-pointer"
                  >
                    {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n}>
                        {n} Bab Formatif
                      </option>
                    ))}
                  </select>
                </div>

                {/* Kepala Sekolah */}
                <div className="md:col-span-3 lg:col-span-6">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Kepala Sekolah
                  </label>
                  <input
                    type="text"
                    value={headmasterName}
                    onChange={(e) => setHeadmasterName(e.target.value)}
                    className="w-full min-h-[40px] bg-white border border-slate-200 text-slate-900 rounded-xl px-3 text-xs font-semibold focus:border-emerald-500 outline-none"
                  />
                </div>

                {/* Guru Kelas */}
                <div className="md:col-span-3 lg:col-span-6">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Guru Kelas
                  </label>
                  <input
                    type="text"
                    value={teacherName}
                    onChange={(e) => setTeacherName(e.target.value)}
                    className="w-full min-h-[40px] bg-white border border-slate-200 text-slate-900 rounded-xl px-3 text-xs font-semibold focus:border-emerald-500 outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Mode Switcher + Secondary Action Toolbar */}
            <div className="px-4 sm:px-6 py-2.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5 bg-white">
              {/* View Mode Switcher */}
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    viewMode === 'cards'
                      ? 'bg-white text-emerald-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Kartu</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('column')}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    viewMode === 'column'
                      ? 'bg-white text-emerald-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ListOrdered className="w-3.5 h-3.5" />
                  <span>Per Kolom</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    viewMode === 'table'
                      ? 'bg-white text-emerald-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Table2 className="w-3.5 h-3.5" />
                  <span>Tabel</span>
                </button>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(true)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import Excel</span>
                </button>

                <button
                  type="button"
                  onClick={handleManualSaveDraft}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 text-slate-500" />
                  <span>Simpan Draft</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsResetConfirmOpen(true)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-slate-600 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Reset</span>
                </button>
              </div>
            </div>
          </div>

          {/* Main Workspace Area */}
          <div className="flex-1 overflow-y-auto p-3 sm:p-5">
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
                            className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 text-xs font-medium text-slate-900 outline-none"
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
                          const avg = calculateStudentAverageScore(sc, numChapters);
                          const stProgress = countStudentFilledFields(sc, numChapters);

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

                                <div className="text-right shrink-0">
                                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                                    Rata-Rata
                                  </span>
                                  <span
                                    className={`text-base font-extrabold tabular-nums ${
                                      avg !== '' ? 'text-emerald-700' : 'text-slate-300'
                                    }`}
                                  >
                                    {avg !== '' ? avg : '-'}
                                  </span>
                                </div>
                              </div>

                              <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2.5">
                                {Array.from({ length: numChapters }).map((_, chapIdx) => {
                                  const val = sc.formatif?.[chapIdx] ?? '';
                                  return (
                                    <label
                                      key={chapIdx}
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

                {/* VIEW 2: RAPID PER-COLUMN INPUT */}
                {viewMode === 'column' && (
                  <div className="max-w-3xl mx-auto space-y-3.5">
                    <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          Pilih Kolom Nilai yang Diisi
                        </span>
                        <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                          Terisi: {activeColumnFilledCount}/{filteredStudents.length} siswa
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {assessmentColumns.map((col) => {
                          const isActive = activeColumnKey === col.key;
                          return (
                            <button
                              key={col.key}
                              type="button"
                              onClick={() => setActiveColumnKey(col.key)}
                              className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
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

                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Cari nama siswa... (tekan Enter di kolom nilai untuk turun ke siswa berikutnya)"
                          className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 text-xs font-medium text-slate-900 outline-none"
                        />
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
                      {displayedStudentsForMobile.map(({ student, no }, listIdx) => {
                        const val = getScoreByColumnKey(student.id, activeColumnKey);
                        const avg = calculateStudentAverageScore(scores[student.id], numChapters);
                        return (
                          <div
                            key={student.id}
                            className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70"
                          >
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                                <span className="text-slate-400 tabular-nums mr-2">
                                  {String(no).padStart(2, '0')}
                                </span>
                                {student.name}
                              </p>
                              <p className="text-[11px] text-slate-500 tabular-nums">
                                Rata-rata keseluruhan: <b className="text-slate-800">{avg !== '' ? avg : '-'}</b>
                              </p>
                            </div>

                            <ScoreInput
                              inputRef={(el) => {
                                columnInputRefs.current[listIdx] = el;
                              }}
                              value={val}
                              placeholder="0–100"
                              onCommit={(v) =>
                                setScoreByColumnKey(student.id, activeColumnKey, v)
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === 'ArrowDown') {
                                  e.preventDefault();
                                  columnInputRefs.current[listIdx + 1]?.focus();
                                  columnInputRefs.current[listIdx + 1]?.select();
                                } else if (e.key === 'ArrowUp') {
                                  e.preventDefault();
                                  columnInputRefs.current[listIdx - 1]?.focus();
                                  columnInputRefs.current[listIdx - 1]?.select();
                                }
                              }}
                              className="w-24 min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/15 text-center text-sm font-bold text-slate-900 tabular-nums outline-none shrink-0"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* VIEW 3: FORMAL DESKTOP LEGGER TABLE + KOP + SIGNATURES */}
                {viewMode === 'table' && (
                  <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-xs text-slate-900">
                    {/* KOP Title */}
                    <div className="text-center pb-3 mb-4 border-b border-slate-200">
                      <h1 className="text-base font-extrabold tracking-wide uppercase text-slate-900">
                        DAFTAR NILAI PESERTA DIDIK
                      </h1>
                    </div>

                    {/* Structured KOP Identity Metadata with aligned colons */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-1.5 text-xs text-slate-700 mb-5 px-1">
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-[124px_10px_1fr] items-baseline">
                          <span className="font-semibold text-slate-600">NAMA SEKOLAH</span>
                          <span className="font-semibold text-slate-400">:</span>
                          <span className="font-bold text-slate-900">SDIT AL FIKRI</span>
                        </div>
                        <div className="grid grid-cols-[124px_10px_1fr] items-baseline">
                          <span className="font-semibold text-slate-600">MATA PELAJARAN</span>
                          <span className="font-semibold text-slate-400">:</span>
                          <span className="font-bold text-emerald-800 uppercase">{subjectName || '-'}</span>
                        </div>
                        <div className="grid grid-cols-[124px_10px_1fr] items-baseline">
                          <span className="font-semibold text-slate-600">KELAS / SEMESTER</span>
                          <span className="font-semibold text-slate-400">:</span>
                          <span className="font-bold text-slate-900">
                            {selectedClass} / {semester}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1.5 md:justify-self-end w-full md:max-w-[340px]">
                        <div className="grid grid-cols-[148px_10px_1fr] items-baseline">
                          <span className="font-semibold text-slate-600">NSS / NPSN</span>
                          <span className="font-semibold text-slate-400">:</span>
                          <span className="font-bold text-slate-900 tabular-nums">102280302038 / 20614083</span>
                        </div>
                        <div className="grid grid-cols-[148px_10px_1fr] items-baseline">
                          <span className="font-semibold text-slate-600">TAHUN PELAJARAN</span>
                          <span className="font-semibold text-slate-400">:</span>
                          <span className="font-bold text-slate-900 tabular-nums">{schoolYear}</span>
                        </div>
                        <div className="grid grid-cols-[148px_10px_1fr] items-baseline">
                          <span className="font-semibold text-slate-600">KECAMATAN / KAB.</span>
                          <span className="font-semibold text-slate-400">:</span>
                          <span className="font-bold text-slate-900">TIGARAKSA / TANGERANG</span>
                        </div>
                      </div>
                    </div>

                    {/* Sticky Scrollable Spreadsheet Table with Constrained Name Column */}
                    <div className="overflow-x-auto border border-slate-300 rounded-xl">
                      <table className="w-full min-w-[740px] table-fixed border-collapse text-xs">
                        <colgroup>
                          <col className="w-10" />
                          <col className="w-[210px]" />
                          {Array.from({ length: numChapters }).map((_, i) => (
                            <col key={`col-f-${i}`} />
                          ))}
                          <col />
                          <col />
                          <col className="w-24" />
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
                              className="border-b border-slate-300 px-2 py-2 text-center bg-sky-100/90 text-sky-950"
                            >
                              RATA-RATA
                            </th>
                          </tr>

                          <tr className="bg-slate-50 text-slate-800 font-bold">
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
                            const avg = calculateStudentAverageScore(sc, numChapters);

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
                                  className="sticky left-10 z-10 bg-white group-hover:bg-slate-50 border-r border-slate-200 px-3 py-1.5 font-semibold text-slate-900 truncate shadow-[2px_0_4px_-2px_rgba(15,23,42,0.08)]"
                                  title={st.name}
                                >
                                  {st.name}
                                </td>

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

                                <td className="text-center font-extrabold text-sky-900 bg-sky-50/70 py-1.5 px-2 tabular-nums">
                                  {avg !== '' ? avg : '-'}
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
                        <p className="font-bold">GURU KELAS</p>
                        <div className="h-14" />
                        <p className="font-bold underline">{teacherName}</p>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Modal Actions Footer */}
          <footer className="px-4 sm:px-6 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <div className="text-xs text-slate-500 hidden sm:block tabular-nums">
              {draftStats.completeStudents}/{filteredStudents.length} siswa lengkap · Otomatis tersimpan di browser
            </div>
            <div className="flex items-center justify-end gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={handlePrint}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 flex-1 sm:flex-initial cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak / PDF</span>
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 flex-1 sm:flex-initial cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download Excel (.xlsx)</span>
              </button>
            </div>
          </footer>
        </div>
      </div>

      {/* Saved Browser Drafts Manager Modal */}
      {isDraftsModalOpen && (
        <div className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white border border-slate-200 sm:rounded-2xl rounded-t-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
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
                    classStudents.length > 0 ? classStudents : undefined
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

      {/* Dedicated Printable Formal Legger Portal (Isolated for window.print) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div className="daftar-nilai-print-portal hidden text-slate-900 font-sans text-xs bg-white">
            <div className="text-center pb-2.5 mb-3 border-b border-slate-400">
              <h1 className="text-base font-black tracking-wide uppercase">
                DAFTAR NILAI PESERTA DIDIK
              </h1>
            </div>

            <div className="grid grid-cols-2 gap-x-6 text-[10px] font-medium mb-3">
              <div className="space-y-0.5">
                <div className="grid grid-cols-[110px_8px_1fr]">
                  <span>NAMA SEKOLAH</span>
                  <span>:</span>
                  <span className="font-bold">SDIT AL FIKRI</span>
                </div>
                <div className="grid grid-cols-[110px_8px_1fr]">
                  <span>MATA PELAJARAN</span>
                  <span>:</span>
                  <span className="font-bold uppercase">{subjectName || '-'}</span>
                </div>
                <div className="grid grid-cols-[110px_8px_1fr]">
                  <span>KELAS / SEMESTER</span>
                  <span>:</span>
                  <span className="font-bold">{selectedClass} / {semester}</span>
                </div>
              </div>
              <div className="space-y-0.5 justify-self-end w-full max-w-[280px]">
                <div className="grid grid-cols-[120px_8px_1fr]">
                  <span>NSS / NPSN</span>
                  <span>:</span>
                  <span className="font-bold">102280302038 / 20614083</span>
                </div>
                <div className="grid grid-cols-[120px_8px_1fr]">
                  <span>TAHUN PELAJARAN</span>
                  <span>:</span>
                  <span className="font-bold">{schoolYear}</span>
                </div>
                <div className="grid grid-cols-[120px_8px_1fr]">
                  <span>KECAMATAN / KAB.</span>
                  <span>:</span>
                  <span className="font-bold">TIGARAKSA / TANGERANG</span>
                </div>
              </div>
            </div>

            <table className="w-full table-fixed border-collapse border border-slate-900 text-[10px]">
              <colgroup>
                <col className="w-8" />
                <col className="w-[180px]" />
                {Array.from({ length: numChapters }).map((_, i) => (
                  <col key={`p-col-f-${i}`} />
                ))}
                <col />
                <col />
                <col className="w-16" />
              </colgroup>
              <thead>
                <tr className="bg-amber-100 text-slate-900 font-bold">
                  <th rowSpan={2} className="border border-slate-900 px-1 py-1 text-center">
                    NO
                  </th>
                  <th rowSpan={2} className="border border-slate-900 px-2 py-1 text-left">
                    NAMA PESERTA DIDIK
                  </th>
                  <th colSpan={numChapters} className="border border-slate-900 px-1 py-1 text-center">
                    NILAI FORMATIF
                  </th>
                  <th colSpan={2} className="border border-slate-900 px-1 py-1 text-center">
                    NILAI SUMATIF
                  </th>
                  <th rowSpan={2} className="border border-slate-900 px-1 py-1 text-center">
                    RATA-RATA
                  </th>
                </tr>
                <tr className="bg-slate-100 text-slate-900 font-bold">
                  {Array.from({ length: numChapters }).map((_, i) => (
                    <th key={`p-f-${i}`} className="border border-slate-900 w-10 text-center py-0.5">
                      BAB {i + 1}
                    </th>
                  ))}
                  <th className="border border-slate-900 w-10 text-center py-0.5">STS</th>
                  <th className="border border-slate-900 w-10 text-center py-0.5">SAS</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((st, idx) => {
                  const sc = scores[st.id] || {};
                  const avg = calculateStudentAverageScore(sc, numChapters);
                  return (
                    <tr key={`p-r-${st.id}`}>
                      <td className="border border-slate-900 text-center py-1">{idx + 1}</td>
                      <td className="border border-slate-900 px-2 py-1 font-semibold">{st.name}</td>
                      {Array.from({ length: numChapters }).map((_, i) => (
                        <td key={`p-v-${i}`} className="border border-slate-900 text-center py-1">
                          {sc.formatif?.[i] ?? ''}
                        </td>
                      ))}
                      <td className="border border-slate-900 text-center py-1">{sc.sts ?? ''}</td>
                      <td className="border border-slate-900 text-center py-1">{sc.sas ?? ''}</td>
                      <td className="border border-slate-900 text-center font-bold py-1">
                        {avg !== '' ? avg : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="mt-8 flex justify-between text-[11px] font-semibold text-center px-8">
              <div>
                <p>MENGETAHUI,</p>
                <p className="font-bold">KEPALA SEKOLAH</p>
                <div className="h-14" />
                <p className="font-bold underline">{headmasterName}</p>
              </div>
              <div>
                <p>TIGARAKSA, {formattedDateToday}</p>
                <p className="font-bold">GURU KELAS</p>
                <div className="h-14" />
                <p className="font-bold underline">{teacherName}</p>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
