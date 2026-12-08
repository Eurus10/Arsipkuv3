import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Filter,
  FolderSync,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  Table2,
  Trash2,
  User,
  X,
  AlertTriangle,
} from 'lucide-react';
import type { Student } from '../../services/studentStorage';
import { getActiveTeacherSession } from '../../services/teacherStorage';
import {
  subscribeToGradeSubmissions,
  type GradeSubmissionItem,
} from '../../services/gradeSubmissionService';
import {
  DEFAULT_DAFTAR_NILAI_SUBJECTS,
  normalizeClassId,
} from '../../services/administrasi/daftarNilaiStorageService';
import {
  DEFAULT_SEMESTER_LABELS,
  DEFAULT_SEMESTER_WEIGHTS,
  SEMESTER_SLOT_KEYS,
  applyRounding,
  computeSubjectProjection,
  createDefaultSimulationDoc,
  exportTranscriptSimulationToExcel,
  extractScoresFromAppSources,
  formatScoreDisplay,
  getEffectiveBounds,
  loadTranscriptSimulation,
  parseSpreadsheetPaste,
  sanitizeTranscriptScore,
  saveTranscriptSimulation,
  type RoundingMode,
  type SemesterSlotKey,
  type SimulationMode,
  type TranscriptSimulationDoc,
} from '../../services/administrasi/transkripKelas6Service';

interface SimulasiTranskripKelas6WorkspaceProps {
  studentsList: Student[];
  onBack: () => void;
}

type WorkspaceViewTab = 'rekap_mapel' | 'transkrip_siswa' | 'matriks_mapel';
type RowStatusFilter = 'all' | 'raised' | 'capped' | 'within' | 'incomplete';

export const SimulasiTranskripKelas6Workspace: React.FC<
  SimulasiTranskripKelas6WorkspaceProps
> = ({ studentsList, onBack }) => {
  // Detect available Class 6 rombels dynamically
  const class6Options = useMemo(() => {
    const rombelSet = new Set<string>();
    studentsList.forEach((st) => {
      const norm = normalizeClassId(st.classId);
      if (norm.startsWith('6')) {
        rombelSet.add(norm);
      }
    });
    const sorted = Array.from(rombelSet).sort((a, b) => a.localeCompare(b));
    if (sorted.length === 0) return ['6A', '6B', '6C', 'Semua Kelas 6'];
    if (sorted.length > 1) return [...sorted, 'Semua Kelas 6'];
    return sorted;
  }, [studentsList]);

  const [selectedClass, setSelectedClass] = useState<string>(() => class6Options[0] || '6A');

  useEffect(() => {
    if (!class6Options.includes(selectedClass) && class6Options.length > 0) {
      setSelectedClass(class6Options[0]);
    }
  }, [class6Options, selectedClass]);

  // Filtered & sorted Class 6 students for active rombel
  const classStudents = useMemo(() => {
    const list = studentsList.filter((st) => {
      const norm = normalizeClassId(st.classId);
      if (!norm.startsWith('6')) return false;
      if (selectedClass === 'Semua Kelas 6') return true;
      return norm === normalizeClassId(selectedClass);
    });
    return [...list].sort((a, b) => {
      const clsCmp = normalizeClassId(a.classId).localeCompare(normalizeClassId(b.classId));
      if (clsCmp !== 0) return clsCmp;
      return a.name.localeCompare(b.name);
    });
  }, [studentsList, selectedClass]);

  // Simulation state
  const [simDoc, setSimDoc] = useState<TranscriptSimulationDoc>(() =>
    createDefaultSimulationDoc(selectedClass)
  );
  const [isLoadingSim, setIsLoadingSim] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  // Active UI state
  const [viewTab, setViewTab] = useState<WorkspaceViewTab>('rekap_mapel');
  const [activeSubject, setActiveSubject] = useState<string>(
    DEFAULT_DAFTAR_NILAI_SUBJECTS[0]
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [rowFilter, setRowFilter] = useState<RowStatusFilter>('all');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');

  // Sub-modals & drawers
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showPullModal, setShowPullModal] = useState(false);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [customSubjectInput, setCustomSubjectInput] = useState('');

  // Pull Data state
  const [gradeSubmissions, setGradeSubmissions] = useState<GradeSubmissionItem[]>([]);
  const [pullTargetSlot, setPullTargetSlot] = useState<SemesterSlotKey>('s3');
  const [pullSemesterFilter, setPullSemesterFilter] = useState<'Ganjil' | 'Genap' | 'Semua'>(
    'Semua'
  );
  const [pullSchoolYearFilter, setPullSchoolYearFilter] = useState('');
  const [pullOverwrite, setPullOverwrite] = useState(false);

  // Paste from Excel state
  const [pasteRawText, setPasteRawText] = useState('');
  const [pasteTargetMode, setPasteTargetMode] = useState<'all_4' | SemesterSlotKey>('all_4');
  const [pasteHasNameColumn, setPasteHasNameColumn] = useState(true);
  const [pasteOverwrite, setPasteOverwrite] = useState(true);

  // Print portal state
  const [printMode, setPrintMode] = useState<'none' | 'student' | 'class_matrix'>('none');

  // Keyboard navigation refs
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Subscribe to Firestore grade_submissions for Pull Data feature
  useEffect(() => {
    const unsubscribe = subscribeToGradeSubmissions((items) => {
      setGradeSubmissions(items || []);
    });
    return () => unsubscribe();
  }, []);

  // Load simulation document when selectedClass changes
  useEffect(() => {
    let active = true;
    setIsLoadingSim(true);
    setErrorNotice(null);

    loadTranscriptSimulation(selectedClass)
      .then((loaded) => {
        if (!active) return;
        setSimDoc(loaded);
        setHasUnsavedChanges(false);
        if (loaded.subjects.length > 0 && !loaded.subjects.includes(activeSubject)) {
          setActiveSubject(loaded.subjects[0]);
        }
      })
      .catch(() => {
        if (!active) return;
        setSimDoc(createDefaultSimulationDoc(selectedClass));
      })
      .finally(() => {
        if (active) setIsLoadingSim(false);
      });

    return () => {
      active = false;
    };
  }, [selectedClass]);

  // Keep selectedStudentId valid for individual transcript tab
  useEffect(() => {
    if (classStudents.length === 0) {
      setSelectedStudentId('');
      return;
    }
    if (!classStudents.some((s) => s.id === selectedStudentId)) {
      setSelectedStudentId(classStudents[0].id);
    }
  }, [classStudents, selectedStudentId]);

  const updateSimDoc = (updater: (prev: TranscriptSimulationDoc) => TranscriptSimulationDoc) => {
    setSimDoc((prev) => updater(prev));
    setHasUnsavedChanges(true);
    setStatusNotice(null);
  };

  const activeBounds = useMemo(
    () => getEffectiveBounds(simDoc, activeSubject),
    [simDoc, activeSubject]
  );

  // Compute projections for active subject across all students
  const subjectRows = useMemo(() => {
    const subjScores = simDoc.scores[activeSubject] || {};
    return classStudents.map((student, index) => {
      const semValues = subjScores[student.id] || {};
      const projection = computeSubjectProjection(
        semValues,
        activeBounds,
        simDoc.semesterWeights,
        simDoc.simulationMode,
        simDoc.roundingMode
      );
      return {
        no: index + 1,
        student,
        semValues,
        projection,
      };
    });
  }, [classStudents, simDoc, activeSubject, activeBounds]);

  // Filtered rows for table view
  const filteredSubjectRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subjectRows.filter((row) => {
      if (q && !row.student.name.toLowerCase().includes(q)) return false;
      if (rowFilter === 'raised') return row.projection.adjustmentState === 'raised_to_min';
      if (rowFilter === 'capped') return row.projection.adjustmentState === 'capped_to_max';
      if (rowFilter === 'within') return row.projection.adjustmentState === 'within_range';
      if (rowFilter === 'incomplete') return row.projection.filledCount < 4;
      return true;
    });
  }, [subjectRows, searchQuery, rowFilter]);

  // KPI metrics for active subject
  const subjectKpis = useMemo(() => {
    let rawSum = 0;
    let rawCount = 0;
    let projSum = 0;
    let projCount = 0;
    let raisedCount = 0;
    let cappedCount = 0;
    let filledCells = 0;
    const totalCells = classStudents.length * 4;

    subjectRows.forEach((r) => {
      filledCells += r.projection.filledCount;
      if (r.projection.rawAverage !== null) {
        rawSum += r.projection.rawAverage;
        rawCount++;
      }
      if (r.projection.projectedScore !== null) {
        projSum += r.projection.projectedScore;
        projCount++;
      }
      if (r.projection.adjustmentState === 'raised_to_min') raisedCount++;
      if (r.projection.adjustmentState === 'capped_to_max') cappedCount++;
    });

    return {
      rawAverage: rawCount > 0 ? Math.round((rawSum / rawCount) * 100) / 100 : null,
      projAverage: projCount > 0 ? Math.round((projSum / projCount) * 100) / 100 : null,
      raisedCount,
      cappedCount,
      filledCells,
      totalCells,
      completenessPct: totalCells > 0 ? Math.round((filledCells / totalCells) * 100) : 0,
    };
  }, [subjectRows, classStudents.length]);

  // Individual student full multi-subject transcript calculation
  const selectedStudent = useMemo(
    () => classStudents.find((s) => s.id === selectedStudentId) || null,
    [classStudents, selectedStudentId]
  );

  const selectedStudentTranscript = useMemo(() => {
    if (!selectedStudent) return { rows: [], overallProjectedAvg: null, overallRawAvg: null };
    const rawList: number[] = [];
    const projList: number[] = [];

    const rows = simDoc.subjects.map((subjectName, idx) => {
      const bounds = getEffectiveBounds(simDoc, subjectName);
      const semValues = simDoc.scores[subjectName]?.[selectedStudent.id] || {};
      const projection = computeSubjectProjection(
        semValues,
        bounds,
        simDoc.semesterWeights,
        simDoc.simulationMode,
        simDoc.roundingMode
      );
      if (projection.rawAverage !== null) rawList.push(projection.rawAverage);
      if (projection.projectedScore !== null) projList.push(projection.projectedScore);
      return {
        no: idx + 1,
        subjectName,
        bounds,
        semValues,
        projection,
      };
    });

    const overallRawAvg =
      rawList.length > 0
        ? Math.round((rawList.reduce((a, b) => a + b, 0) / rawList.length) * 100) / 100
        : null;
    const overallProjectedAvg =
      projList.length > 0
        ? applyRounding(
            projList.reduce((a, b) => a + b, 0) / projList.length,
            simDoc.roundingMode === 'integer' ? 'decimal_2' : simDoc.roundingMode
          )
        : null;

    return { rows, overallProjectedAvg, overallRawAvg };
  }, [selectedStudent, simDoc]);

  // All-subject matrix per student
  const allSubjectMatrixRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return classStudents
      .filter((st) => !q || st.name.toLowerCase().includes(q))
      .map((student, idx) => {
        const bySubject: Record<string, ReturnType<typeof computeSubjectProjection>> = {};
        const projVals: number[] = [];
        simDoc.subjects.forEach((subj) => {
          const bounds = getEffectiveBounds(simDoc, subj);
          const proj = computeSubjectProjection(
            simDoc.scores[subj]?.[student.id],
            bounds,
            simDoc.semesterWeights,
            simDoc.simulationMode,
            simDoc.roundingMode
          );
          bySubject[subj] = proj;
          if (proj.projectedScore !== null) projVals.push(proj.projectedScore);
        });
        const overallAvg =
          projVals.length > 0
            ? Math.round((projVals.reduce((a, b) => a + b, 0) / projVals.length) * 100) / 100
            : null;
        return {
          no: idx + 1,
          student,
          bySubject,
          overallAvg,
        };
      });
  }, [classStudents, simDoc, searchQuery]);

  // Handlers
  const handleCellScoreChange = (
    studentId: string,
    slot: SemesterSlotKey,
    rawInput: string
  ) => {
    const sanitized = sanitizeTranscriptScore(rawInput);
    updateSimDoc((prev) => {
      const prevSubj = prev.scores[activeSubject] || {};
      const prevStudent = prevSubj[studentId] || {};
      return {
        ...prev,
        scores: {
          ...prev.scores,
          [activeSubject]: {
            ...prevSubj,
            [studentId]: {
              ...prevStudent,
              [slot]: sanitized,
            },
          },
        },
      };
    });
  };

  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIdx: number,
    slotIdx: number
  ) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      const nextRow = filteredSubjectRows[rowIdx + 1];
      if (nextRow) {
        const key = `${nextRow.student.id}__${SEMESTER_SLOT_KEYS[slotIdx]}`;
        inputRefs.current[key]?.focus();
        inputRefs.current[key]?.select();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevRow = filteredSubjectRows[rowIdx - 1];
      if (prevRow) {
        const key = `${prevRow.student.id}__${SEMESTER_SLOT_KEYS[slotIdx]}`;
        inputRefs.current[key]?.focus();
        inputRefs.current[key]?.select();
      }
    } else if (e.key === 'ArrowRight' && slotIdx < 3) {
      const curRow = filteredSubjectRows[rowIdx];
      if (curRow) {
        const key = `${curRow.student.id}__${SEMESTER_SLOT_KEYS[slotIdx + 1]}`;
        inputRefs.current[key]?.focus();
        inputRefs.current[key]?.select();
      }
    } else if (e.key === 'ArrowLeft' && slotIdx > 0) {
      const curRow = filteredSubjectRows[rowIdx];
      if (curRow) {
        const key = `${curRow.student.id}__${SEMESTER_SLOT_KEYS[slotIdx - 1]}`;
        inputRefs.current[key]?.focus();
        inputRefs.current[key]?.select();
      }
    }
  };

  const handleSaveSimulation = async () => {
    setIsSaving(true);
    setErrorNotice(null);
    setStatusNotice(null);
    try {
      const teacher = getActiveTeacherSession();
      const saved = await saveTranscriptSimulation({
        ...simDoc,
        updatedBy: teacher?.name || simDoc.updatedBy || 'Guru Kelas 6',
      });
      setSimDoc(saved);
      setHasUnsavedChanges(false);
      setStatusNotice(`Simulasi ${selectedClass} berhasil disimpan dan disinkronkan.`);
    } catch (err) {
      console.error('Failed to save transcript simulation:', err);
      setErrorNotice(
        'Simulasi tersimpan di perangkat ini, namun sinkronisasi ke cloud gagal. Periksa koneksi internet.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleBoundsChange = (field: 'minScore' | 'maxScore', rawVal: string) => {
    const parsed = rawVal === '' ? 0 : Math.min(100, Math.max(0, Number(rawVal) || 0));
    updateSimDoc((prev) => {
      if (prev.usePerSubjectBounds) {
        const current = getEffectiveBounds(prev, activeSubject);
        const nextMin = field === 'minScore' ? parsed : current.minScore;
        const nextMax = field === 'maxScore' ? parsed : current.maxScore;
        return {
          ...prev,
          subjectBounds: {
            ...prev.subjectBounds,
            [activeSubject]: {
              minScore: Math.min(nextMin, nextMax),
              maxScore: Math.max(nextMin, nextMax),
            },
          },
        };
      }
      const nextMin = field === 'minScore' ? parsed : prev.globalMinScore;
      const nextMax = field === 'maxScore' ? parsed : prev.globalMaxScore;
      return {
        ...prev,
        globalMinScore: Math.min(nextMin, nextMax),
        globalMaxScore: Math.max(nextMin, nextMax),
      };
    });
  };

  const handlePullGrades = () => {
    const result = extractScoresFromAppSources({
      students: classStudents,
      subjects: simDoc.subjects,
      targetSlot: pullTargetSlot,
      semesterFilter: pullSemesterFilter,
      schoolYearFilter: pullSchoolYearFilter,
      gradeSubmissions,
      existingScores: simDoc.scores,
      overwriteExisting: pullOverwrite,
    });

    if (result.updatedCells === 0) {
      setErrorNotice(
        'Belum ditemukan nilai Daftar Nilai yang cocok untuk filter semester & kelas ini.'
      );
      setShowPullModal(false);
      return;
    }

    updateSimDoc((prev) => ({
      ...prev,
      scores: result.nextScores,
    }));
    setStatusNotice(
      `Berhasil menarik ${result.updatedCells} nilai ke ${simDoc.semesterLabels[pullTargetSlot]} (${result.matchedSubjects.length} mapel).`
    );
    setShowPullModal(false);
  };

  const pastePreview = useMemo(() => {
    if (!showPasteModal || !pasteRawText.trim()) return [];
    return parseSpreadsheetPaste({
      rawText: pasteRawText,
      students: classStudents,
      targetMode: pasteTargetMode,
      hasNameColumn: pasteHasNameColumn,
    });
  }, [showPasteModal, pasteRawText, classStudents, pasteTargetMode, pasteHasNameColumn]);

  const handleApplyPaste = () => {
    const matched = pastePreview.filter(
      (p) => p.studentId && Object.keys(p.values).length > 0
    );
    if (matched.length === 0) return;

    updateSimDoc((prev) => {
      const subjScores = { ...(prev.scores[activeSubject] || {}) };
      matched.forEach((line) => {
        if (!line.studentId) return;
        const prevStudent = subjScores[line.studentId] || {};
        const nextStudent = { ...prevStudent };
        SEMESTER_SLOT_KEYS.forEach((slotKey) => {
          const val = line.values[slotKey];
          if (val !== undefined && val !== '') {
            if (pasteOverwrite || nextStudent[slotKey] === undefined || nextStudent[slotKey] === '') {
              nextStudent[slotKey] = val;
            }
          }
        });
        subjScores[line.studentId] = nextStudent;
      });
      return {
        ...prev,
        scores: {
          ...prev.scores,
          [activeSubject]: subjScores,
        },
      };
    });

    setStatusNotice(
      `Berhasil menempel nilai untuk ${matched.length} siswa pada mapel ${activeSubject}.`
    );
    setPasteRawText('');
    setShowPasteModal(false);
  };

  const handleAddSubject = (subjectToAdd: string) => {
    const clean = subjectToAdd.trim();
    if (!clean || simDoc.subjects.includes(clean)) return;
    if (simDoc.subjects.length >= 20) {
      setErrorNotice('Maksimal 20 mata pelajaran dalam satu transkrip simulasi.');
      return;
    }
    updateSimDoc((prev) => ({
      ...prev,
      subjects: [...prev.subjects, clean],
    }));
    setActiveSubject(clean);
    setCustomSubjectInput('');
  };

  const handleRemoveSubject = (subj: string) => {
    if (simDoc.subjects.length <= 1) return;
    updateSimDoc((prev) => {
      const remaining = prev.subjects.filter((s) => s !== subj);
      return {
        ...prev,
        subjects: remaining,
      };
    });
    if (activeSubject === subj) {
      const next = simDoc.subjects.find((s) => s !== subj);
      if (next) setActiveSubject(next);
    }
  };

  const handleResetActiveSubjectScores = () => {
    updateSimDoc((prev) => {
      const nextScores = { ...prev.scores };
      delete nextScores[activeSubject];
      return { ...prev, scores: nextScores };
    });
    setStatusNotice(`Nilai pada mapel ${activeSubject} telah dikosongkan.`);
  };

  const triggerPrint = (mode: 'student' | 'class_matrix') => {
    setPrintMode(mode);
    setTimeout(() => {
      document.body.classList.add('printing-transkrip-k6');
      const cleanup = () => {
        document.body.classList.remove('printing-transkrip-k6');
        setPrintMode('none');
        window.removeEventListener('afterprint', cleanup);
      };
      window.addEventListener('afterprint', cleanup);
      window.print();
    }, 60);
  };

  return (
    <div className="space-y-4">
      {/* Top Workspace Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            title="Kembali ke Administrasi"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-xl font-bold text-slate-900 tracking-tight truncate">
              Simulasi Rekap Transkrip Nilai Kelas 6
            </h1>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-0.5 tabular-nums">
              <span>Proyeksi Nilai Ijazah 4 Semester</span>
              <span aria-hidden="true">·</span>
              <span>{selectedClass}</span>
              <span aria-hidden="true">·</span>
              <span>{classStudents.length} Siswa</span>
              <span aria-hidden="true">·</span>
              <span>{simDoc.subjects.length} Mapel</span>
              {hasUnsavedChanges && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700 font-semibold">Perubahan belum disimpan</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Single-line primary & utility actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowPullModal(true)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <FolderSync className="w-3.5 h-3.5 text-teal-600" />
            <span>Tarik Data Nilai</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPasteModal(true)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <ClipboardPaste className="w-3.5 h-3.5 text-indigo-600" />
            <span>Tempel Excel</span>
          </button>

          <button
            type="button"
            onClick={() =>
              exportTranscriptSimulationToExcel({
                sim: simDoc,
                students: classStudents,
                activeSubject,
              })
            }
            disabled={classStudents.length === 0}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>Ekspor Excel</span>
          </button>

          <button
            type="button"
            onClick={handleSaveSimulation}
            disabled={isSaving}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSaving ? 'Menyimpan...' : 'Simpan Simulasi'}</span>
          </button>
        </div>
      </div>

      {/* Feedback banners */}
      {statusNotice && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{statusNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {errorNotice && (
        <div className="px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{errorNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorNotice(null)}
            className="text-amber-700 hover:text-amber-900 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Control Deck: Class, Simulation Mode, Min/Max Thresholds, Rounding */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          {/* Class Rombel */}
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Rombel Kelas 6
            </label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
            >
              {class6Options.map((cls) => (
                <option key={cls} value={cls}>
                  {cls === 'Semua Kelas 6' ? 'Semua Kelas 6' : `Kelas ${cls}`}
                </option>
              ))}
            </select>
          </div>

          {/* Aturan Hitung Nilai Akhir */}
          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Aturan Hitung Nilai Akhir
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200">
              {(
                [
                  { id: 'clamped', label: 'Pakai Batas Min–Maks' },
                  { id: 'pure', label: 'Rata-rata Asli' },
                ] as { id: SimulationMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    updateSimDoc((prev) => ({ ...prev, simulationMode: m.id }))
                  }
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap truncate cursor-pointer ${
                    simDoc.simulationMode === m.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Acuan Min & Max */}
          <div className="md:col-span-4 grid grid-cols-2 gap-2.5">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Nilai Terendah (Min)
                </label>
                {simDoc.usePerSubjectBounds && (
                  <span className="text-[10px] font-semibold text-emerald-700">
                    Per Mapel
                  </span>
                )}
              </div>
              <input
                type="number"
                min={0}
                max={100}
                value={activeBounds.minScore}
                onChange={(e) => handleBoundsChange('minScore', e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-900 tabular-nums outline-none focus:border-emerald-500"
              />
            </div>

            <div className={simDoc.simulationMode === 'pure' ? 'opacity-50' : ''}>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Nilai Maksimal (Maks)
                </label>
              </div>
              <input
                type="number"
                min={0}
                max={100}
                disabled={simDoc.simulationMode === 'pure'}
                value={activeBounds.maxScore}
                onChange={(e) => handleBoundsChange('maxScore', e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white disabled:bg-slate-100 text-sm font-bold text-slate-900 tabular-nums outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Rounding & Settings button */}
          <div className="md:col-span-2 flex items-end gap-2">
            <div className="flex-1 min-w-0">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Pembulatan
              </label>
              <select
                value={simDoc.roundingMode}
                onChange={(e) =>
                  updateSimDoc((prev) => ({
                    ...prev,
                    roundingMode: e.target.value as RoundingMode,
                  }))
                }
                className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
              >
                <option value="integer">Bulat (0 Desimal)</option>
                <option value="decimal_1">1 Desimal</option>
                <option value="decimal_2">2 Desimal</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => setShowSettingsModal(true)}
              className="w-10 h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer"
              title="Pengaturan Mapel, Label Semester & Bobot"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mode explanation + Per-subject toggle */}
        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
          <p className="leading-relaxed">
            {simDoc.simulationMode === 'pure' ? (
              <span>
                <strong className="text-slate-900">Rata-rata Asli</strong>: Menghitung rata-rata biasa dari 4 semester apa adanya tanpa batas min/maks (angka bayangan di kotak <strong className="text-slate-900">{simDoc.semesterLabels.s4}</strong> tetap memakai Nilai Terendah <strong className="text-emerald-700 tabular-nums">{activeBounds.minScore}</strong> sebagai target).
              </span>
            ) : (
              <span>
                <strong className="text-slate-900">Pakai Batas Min–Maks</strong>: Nilai akhir otomatis dijaga antara{' '}
                <strong className="text-emerald-700 tabular-nums">{activeBounds.minScore}</strong> s/d{' '}
                <strong className="text-indigo-700 tabular-nums">{activeBounds.maxScore}</strong>. Jika 3 semester awal sudah terisi, kotak <strong className="text-slate-900">{simDoc.semesterLabels.s4}</strong> otomatis memunculkan angka bayangan target minimal.
              </span>
            )}
          </p>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer shrink-0 select-none">
            <input
              type="checkbox"
              checked={simDoc.usePerSubjectBounds}
              onChange={(e) =>
                updateSimDoc((prev) => ({
                  ...prev,
                  usePerSubjectBounds: e.target.checked,
                }))
              }
              className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
            />
            <span>Atur batas Min–Maks berbeda per mapel</span>
          </label>
        </div>
      </div>

      {/* KPI Strip (Single-level clean dividers) */}
      <div className="bg-white border border-slate-200 rounded-2xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">
            Rata-rata Proyeksi ({activeSubject})
          </div>
          <div className="mt-1 flex items-baseline gap-2 tabular-nums">
            <span className="text-2xl font-bold text-slate-900">
              {subjectKpis.projAverage !== null
                ? formatScoreDisplay(subjectKpis.projAverage, 'decimal_2')
                : '—'}
            </span>
            {subjectKpis.rawAverage !== null && (
              <span className="text-xs text-slate-500">
                Murni: {formatScoreDisplay(subjectKpis.rawAverage, 'decimal_2')}
              </span>
            )}
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">
            Terdongkrak Batas Min (&lt; {activeBounds.minScore})
          </div>
          <div className="mt-1 flex items-baseline gap-2 tabular-nums">
            <span className="text-2xl font-bold text-amber-700">
              {subjectKpis.raisedCount}
            </span>
            <span className="text-xs text-slate-500">
              dari {classStudents.length} siswa
            </span>
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">
            Tertahan Batas Maks (&gt; {activeBounds.maxScore})
          </div>
          <div className="mt-1 flex items-baseline gap-2 tabular-nums">
            <span className="text-2xl font-bold text-indigo-700">
              {subjectKpis.cappedCount}
            </span>
            <span className="text-xs text-slate-500">
              dari {classStudents.length} siswa
            </span>
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">
            Kelengkapan Data 4 Semester
          </div>
          <div className="mt-1 flex items-baseline gap-2 tabular-nums">
            <span className="text-2xl font-bold text-emerald-700">
              {subjectKpis.completenessPct}%
            </span>
            <span className="text-xs text-slate-500">
              {subjectKpis.filledCells}/{subjectKpis.totalCells} nilai
            </span>
          </div>
        </div>
      </div>

      {/* Main Workspace Area */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {/* View Mode & Subject Toolbar */}
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* View Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200 overflow-x-auto">
            <button
              type="button"
              onClick={() => setViewTab('rekap_mapel')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                viewTab === 'rekap_mapel'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Table2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Tabel Rekap Mapel</span>
            </button>

            <button
              type="button"
              onClick={() => setViewTab('transkrip_siswa')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                viewTab === 'transkrip_siswa'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <User className="w-3.5 h-3.5 text-teal-600" />
              <span>Transkrip Per Siswa</span>
            </button>

            <button
              type="button"
              onClick={() => setViewTab('matriks_mapel')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                viewTab === 'matriks_mapel'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Award className="w-3.5 h-3.5 text-indigo-600" />
              <span>Matriks Semua Mapel</span>
            </button>
          </div>

          {/* Search & Subject Quick Select */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {viewTab === 'rekap_mapel' && (
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-slate-400 shrink-0 hidden sm:block" />
                <select
                  value={activeSubject}
                  onChange={(e) => setActiveSubject(e.target.value)}
                  className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 outline-none focus:border-emerald-500 focus:bg-white max-w-[260px]"
                >
                  {simDoc.subjects.map((subj) => (
                    <option key={subj} value={subj}>
                      {subj}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {viewTab !== 'transkrip_siswa' && (
              <div className="relative sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama siswa..."
                  className="w-full min-h-[38px] pl-8 pr-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 outline-none focus:border-emerald-500"
                />
              </div>
            )}
          </div>
        </div>

        {/* Empty State if no Class 6 Students */}
        {classStudents.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-900">
              Belum ada data siswa untuk {selectedClass}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Pastikan data siswa Kelas 6 (misalnya kelas 6A, 6B) sudah tersedia di data master siswa agar tabel simulasi 4 semester dapat diisi.
            </p>
          </div>
        ) : isLoadingSim ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Memuat data simulasi transkrip {selectedClass}...
          </div>
        ) : (
          <>
            {/* VIEW 1: Tabel Rekap Per Mapel */}
            {viewTab === 'rekap_mapel' && (
              <div>
                {/* Clean Filter & Reset Sub-toolbar (Subject uses the single dropdown above) */}
                <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-slate-600">
                    Menampilkan mata pelajaran:{' '}
                    <strong className="text-slate-900">{activeSubject}</strong>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <Filter className="w-3.5 h-3.5 text-slate-400" />
                      <select
                        value={rowFilter}
                        onChange={(e) => setRowFilter(e.target.value as RowStatusFilter)}
                        className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 outline-none"
                      >
                        <option value="all">Semua Status ({subjectRows.length})</option>
                        <option value="raised">Naik Batas Min ({subjectKpis.raisedCount})</option>
                        <option value="capped">Tahan Batas Maks ({subjectKpis.cappedCount})</option>
                        <option value="within">Sesuai Rentang</option>
                        <option value="incomplete">Belum Lengkap</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={handleResetActiveSubjectScores}
                      className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-[11px] font-semibold text-slate-600 flex items-center gap-1 cursor-pointer"
                      title="Kosongkan nilai pada mapel ini"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Kosongkan Mapel</span>
                    </button>
                  </div>
                </div>

                {/* Data Grid Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                        <th className="py-2.5 px-3 w-10 text-center">No</th>
                        <th className="py-2.5 px-3 min-w-[200px]">Nama Siswa</th>
                        {SEMESTER_SLOT_KEYS.map((slotKey) => (
                          <th
                            key={slotKey}
                            className="py-2.5 px-2 text-center min-w-[96px]"
                          >
                            <div>{simDoc.semesterLabels[slotKey]}</div>
                            {slotKey === 's4' ? (
                              <div className="text-[10px] font-normal text-slate-400">
                                Bayangan = min. kejar {activeBounds.minScore}
                              </div>
                            ) : simDoc.semesterWeights[slotKey] !== 1 ? (
                              <div className="text-[10px] font-normal text-slate-400 tabular-nums">
                                Bobot {simDoc.semesterWeights[slotKey]}x
                              </div>
                            ) : null}
                          </th>
                        ))}
                        <th className="py-2.5 px-3 text-right min-w-[100px]">
                          Rata-rata Asli
                        </th>
                        <th className="py-2.5 px-3 text-right min-w-[120px] bg-emerald-50/60 text-emerald-900">
                          Perkiraan Ijazah
                        </th>
                        <th className="py-2.5 px-3 min-w-[180px]">Keterangan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {filteredSubjectRows.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-8 text-center text-slate-500">
                            Tidak ada siswa yang sesuai dengan pencarian atau filter.
                          </td>
                        </tr>
                      ) : (
                        filteredSubjectRows.map((row, rowIdx) => {
                          const { student, semValues, projection } = row;
                          const s4NeedText =
                            projection.requiredS4 !== null
                              ? Number.isInteger(projection.requiredS4)
                                ? String(projection.requiredS4)
                                : projection.requiredS4.toFixed(1).replace('.', ',')
                              : '';
                          return (
                            <tr
                              key={student.id}
                              className="hover:bg-slate-50/80 transition-colors"
                            >
                              <td className="py-2 px-3 text-center text-slate-500 tabular-nums">
                                {row.no}
                              </td>
                              <td className="py-2 px-3">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedStudentId(student.id);
                                    setViewTab('transkrip_siswa');
                                  }}
                                  className="text-left group cursor-pointer"
                                  title="Lihat pratinjau transkrip semua mapel untuk siswa ini"
                                >
                                  <div className="font-semibold text-slate-900 group-hover:text-emerald-700 group-hover:underline">
                                    {student.name}
                                  </div>
                                  <div className="text-[11px] text-slate-400 tabular-nums">
                                    Kelas {student.classId}
                                    {student.nisn ? ` · NISN ${student.nisn}` : ''}
                                  </div>
                                </button>
                              </td>

                              {SEMESTER_SLOT_KEYS.map((slotKey, slotIdx) => {
                                const val = semValues[slotKey];
                                const refKey = `${student.id}__${slotKey}`;
                                let slotPlaceholder = '—';
                                let placeholderTone = 'placeholder:text-slate-300';
                                if (
                                  slotKey === 's4' &&
                                  (val === undefined || val === '') &&
                                  projection.requiredS4 !== null
                                ) {
                                  if (projection.requiredS4 <= 0) {
                                    slotPlaceholder = 'aman';
                                    placeholderTone = 'placeholder:text-emerald-600/75';
                                  } else if (projection.requiredS4 > 100) {
                                    slotPlaceholder = '>100';
                                    placeholderTone = 'placeholder:text-rose-500/80';
                                  } else {
                                    slotPlaceholder = `min ${s4NeedText}`;
                                    placeholderTone = 'placeholder:text-slate-400';
                                  }
                                }
                                return (
                                  <td key={slotKey} className="py-1.5 px-1.5 text-center">
                                    <input
                                      ref={(el) => {
                                        inputRefs.current[refKey] = el;
                                      }}
                                      type="number"
                                      min={0}
                                      max={100}
                                      step="0.1"
                                      value={val === undefined ? '' : val}
                                      onChange={(e) =>
                                        handleCellScoreChange(
                                          student.id,
                                          slotKey,
                                          e.target.value
                                        )
                                      }
                                      onKeyDown={(e) =>
                                        handleCellKeyDown(e, rowIdx, slotIdx)
                                      }
                                      placeholder={slotPlaceholder}
                                      title={
                                        slotKey === 's4' &&
                                        (val === undefined || val === '') &&
                                        projection.requiredS4 !== null
                                          ? `Gambaran nilai minimal di ${simDoc.semesterLabels.s4} untuk mencapai batas ${activeBounds.minScore}: ${s4NeedText}`
                                          : undefined
                                      }
                                      className={`no-spin-button w-20 min-h-[34px] px-2 text-center rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-900 tabular-nums outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 ${placeholderTone}`}
                                    />
                                  </td>
                                );
                              })}

                              <td className="py-2 px-3 text-right font-medium text-slate-600 tabular-nums">
                                {formatScoreDisplay(projection.rawAverage, 'decimal_2')}
                              </td>

                              <td className="py-2 px-3 text-right bg-emerald-50/35 font-bold tabular-nums">
                                <span
                                  className={
                                    projection.adjustmentState === 'raised_to_min'
                                      ? 'text-amber-700'
                                      : projection.adjustmentState === 'capped_to_max'
                                      ? 'text-indigo-700'
                                      : 'text-slate-900'
                                  }
                                >
                                  {formatScoreDisplay(
                                    projection.projectedScore,
                                    simDoc.roundingMode
                                  )}
                                </span>
                              </td>

                              <td className="py-2 px-3">
                                {projection.whatIfStatus !== 'completed' &&
                                projection.requiredS4 !== null ? (
                                  projection.requiredS4 <= 0 ? (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                                      <Check className="w-3.5 h-3.5 shrink-0" />
                                      Aman di atas batas min
                                    </span>
                                  ) : projection.whatIfStatus === 'hard' ? (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700 tabular-nums">
                                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                      Smt 2 butuh &gt;100 (target {s4NeedText})
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 tabular-nums">
                                      <ArrowUp className="w-3.5 h-3.5 shrink-0" />
                                      Smt 2 butuh min. {s4NeedText}
                                    </span>
                                  )
                                ) : projection.adjustmentState === 'raised_to_min' ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 tabular-nums">
                                    <ArrowUp className="w-3.5 h-3.5 shrink-0" />
                                    Naik ke min {activeBounds.minScore}
                                    {projection.delta !== null &&
                                      ` (+${formatScoreDisplay(Math.abs(projection.delta), 'decimal_1')})`}
                                  </span>
                                ) : projection.adjustmentState === 'capped_to_max' ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 tabular-nums">
                                    <ArrowDown className="w-3.5 h-3.5 shrink-0" />
                                    Tahan maks {activeBounds.maxScore}
                                    {projection.delta !== null &&
                                      ` (-${formatScoreDisplay(Math.abs(projection.delta), 'decimal_1')})`}
                                  </span>
                                ) : projection.rawAverage !== null ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                                    <Check className="w-3.5 h-3.5 shrink-0" />
                                    {simDoc.simulationMode === 'pure'
                                      ? 'Rata-rata asli'
                                      : 'Sesuai rentang acuan'}
                                  </span>
                                ) : (
                                  <span className="text-[11px] text-slate-400">
                                    Belum ada nilai
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* VIEW 2: Transkrip Per Siswa (Individual Multi-Subject Transcript Preview) */}
            {viewTab === 'transkrip_siswa' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                {/* Student Sidebar List */}
                <div className="lg:col-span-4 flex flex-col max-h-[640px]">
                  <div className="p-3 border-b border-slate-200 bg-slate-50">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Pilih atau cari siswa..."
                        className="w-full min-h-[36px] pl-8 pr-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                  <div className="overflow-y-auto divide-y divide-slate-100">
                    {classStudents
                      .filter(
                        (s) =>
                          !searchQuery.trim() ||
                          s.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
                      )
                      .map((st, idx) => {
                        const isSelected = st.id === selectedStudentId;
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => setSelectedStudentId(st.id)}
                            className={`w-full px-4 py-3 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-emerald-50 text-emerald-950'
                                : 'bg-white hover:bg-slate-50 text-slate-800'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold truncate">
                                {idx + 1}. {st.name}
                              </div>
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                Kelas {st.classId}
                                {st.nisn ? ` · NISN ${st.nisn}` : ''}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                  </div>
                </div>

                {/* Transcript Sheet Preview */}
                <div className="lg:col-span-8 p-4 sm:p-6 bg-slate-50/40">
                  {selectedStudent ? (
                    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
                        <div>
                          <div className="text-xs font-medium text-slate-500">
                            Pratinjau Simulasi Transkrip Ijazah
                          </div>
                          <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                            {selectedStudent.name}
                          </h2>
                          <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            Kelas {selectedStudent.classId}
                            {selectedStudent.nisn ? ` · NISN ${selectedStudent.nisn}` : ''}
                            {' · '}Acuan Min {simDoc.globalMinScore} / Maks {simDoc.globalMaxScore}
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right">
                            <div className="text-[11px] text-slate-500">
                              Rata-rata Ijazah
                            </div>
                            <div className="text-2xl font-bold text-emerald-700 tabular-nums">
                              {selectedStudentTranscript.overallProjectedAvg !== null
                                ? formatScoreDisplay(
                                    selectedStudentTranscript.overallProjectedAvg,
                                    'decimal_2'
                                  )
                                : '—'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => triggerPrint('student')}
                            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Cetak</span>
                          </button>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-600 bg-slate-50">
                              <th className="py-2 px-2.5 w-8 text-center">No</th>
                              <th className="py-2 px-2.5">Mata Pelajaran</th>
                              <th className="py-2 px-2 text-center tabular-nums">Smt 1</th>
                              <th className="py-2 px-2 text-center tabular-nums">Smt 2</th>
                              <th className="py-2 px-2 text-center tabular-nums">Smt 3</th>
                              <th className="py-2 px-2 text-center tabular-nums">Smt 4</th>
                              <th className="py-2 px-2.5 text-right">Rata Asli</th>
                              <th className="py-2 px-2.5 text-right bg-emerald-50/60 text-emerald-900">
                                Perkiraan Ijazah
                              </th>
                              <th className="py-2 px-2.5">Keterangan</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-xs">
                            {selectedStudentTranscript.rows.map((r) => (
                              <tr key={r.subjectName} className="hover:bg-slate-50/70">
                                <td className="py-2 px-2.5 text-center text-slate-500 tabular-nums">
                                  {r.no}
                                </td>
                                <td className="py-2 px-2.5 font-semibold text-slate-900">
                                  {r.subjectName}
                                </td>
                                {SEMESTER_SLOT_KEYS.map((slotKey) => (
                                  <td
                                    key={slotKey}
                                    className="py-2 px-2 text-center text-slate-700 tabular-nums"
                                  >
                                    {r.semValues[slotKey] !== undefined &&
                                    r.semValues[slotKey] !== ''
                                      ? r.semValues[slotKey]
                                      : '—'}
                                  </td>
                                ))}
                                <td className="py-2 px-2.5 text-right text-slate-600 tabular-nums">
                                  {formatScoreDisplay(r.projection.rawAverage, 'decimal_2')}
                                </td>
                                <td className="py-2 px-2.5 text-right font-bold bg-emerald-50/35 tabular-nums">
                                  <span
                                    className={
                                      r.projection.adjustmentState === 'raised_to_min'
                                        ? 'text-amber-700'
                                        : r.projection.adjustmentState === 'capped_to_max'
                                        ? 'text-indigo-700'
                                        : 'text-slate-900'
                                    }
                                  >
                                    {formatScoreDisplay(
                                      r.projection.projectedScore,
                                      simDoc.roundingMode
                                    )}
                                  </span>
                                </td>
                                <td className="py-2 px-2.5 text-[11px]">
                                  {r.projection.adjustmentState === 'raised_to_min' ? (
                                    <span className="text-amber-700 font-medium">
                                      Naik Min ({r.bounds.minScore})
                                    </span>
                                  ) : r.projection.adjustmentState === 'capped_to_max' ? (
                                    <span className="text-indigo-700 font-medium">
                                      Tahan Maks ({r.bounds.maxScore})
                                    </span>
                                  ) : r.projection.rawAverage !== null ? (
                                    <span className="text-emerald-700">Sesuai</span>
                                  ) : (
                                    <span className="text-slate-400">Kosong</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : (
                    <div className="p-8 text-center text-xs text-slate-500">
                      Pilih nama siswa di sebelah kiri untuk melihat pratinjau transkrip.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* VIEW 3: Matriks Semua Mapel */}
            {viewTab === 'matriks_mapel' && (
              <div>
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-xs text-slate-600">
                  <span>
                    Menampilkan proyeksi nilai akhir seluruh mata pelajaran per siswa ({simDoc.subjects.length} mapel).
                  </span>
                  <button
                    type="button"
                    onClick={() => triggerPrint('class_matrix')}
                    className="min-h-[32px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Cetak Matriks</span>
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                        <th className="py-2.5 px-3 w-10 text-center">No</th>
                        <th className="py-2.5 px-3 min-w-[190px]">Nama Siswa</th>
                        {simDoc.subjects.map((subj) => (
                          <th
                            key={subj}
                            className="py-2.5 px-2 text-center min-w-[100px]"
                            title={subj}
                          >
                            <div className="line-clamp-2 leading-tight">{subj}</div>
                          </th>
                        ))}
                        <th className="py-2.5 px-3 text-right min-w-[95px] bg-emerald-50/70 text-emerald-900">
                          Rata-rata
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {allSubjectMatrixRows.map((row) => (
                        <tr key={row.student.id} className="hover:bg-slate-50/80">
                          <td className="py-2 px-3 text-center text-slate-500 tabular-nums">
                            {row.no}
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-900">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedStudentId(row.student.id);
                                setViewTab('transkrip_siswa');
                              }}
                              className="text-left hover:text-emerald-700 hover:underline cursor-pointer"
                            >
                              {row.student.name}
                            </button>
                          </td>
                          {simDoc.subjects.map((subj) => {
                            const proj = row.bySubject[subj];
                            return (
                              <td
                                key={subj}
                                className="py-2 px-2 text-center tabular-nums font-semibold"
                              >
                                <span
                                  className={
                                    proj?.adjustmentState === 'raised_to_min'
                                      ? 'text-amber-700'
                                      : proj?.adjustmentState === 'capped_to_max'
                                      ? 'text-indigo-700'
                                      : 'text-slate-800'
                                  }
                                >
                                  {formatScoreDisplay(
                                    proj?.projectedScore ?? null,
                                    simDoc.roundingMode
                                  )}
                                </span>
                              </td>
                            );
                          })}
                          <td className="py-2 px-3 text-right bg-emerald-50/35 font-bold text-emerald-800 tabular-nums">
                            {formatScoreDisplay(row.overallAvg, 'decimal_2')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* MODAL 1: Tarik Data Nilai dari Daftar Nilai / Pusat Setoran */}
      {showPullModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FolderSync className="w-4 h-4 text-teal-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Tarik Nilai dari Daftar Nilai
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPullModal(false)}
                className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <p className="text-slate-600 leading-relaxed">
                Ambil otomatis nilai rata-rata siswa dari arsip Daftar Nilai lokal maupun Pusat Setoran Guru ke salah satu slot semester simulasi.
              </p>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Masukkan ke Kolom Semester
                </label>
                <select
                  value={pullTargetSlot}
                  onChange={(e) => setPullTargetSlot(e.target.value as SemesterSlotKey)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white font-semibold text-slate-900 outline-none focus:border-emerald-500"
                >
                  {SEMESTER_SLOT_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {simDoc.semesterLabels[k]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Filter Semester Sumber
                  </label>
                  <select
                    value={pullSemesterFilter}
                    onChange={(e) =>
                      setPullSemesterFilter(e.target.value as 'Ganjil' | 'Genap' | 'Semua')
                    }
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white font-semibold text-slate-900 outline-none focus:border-emerald-500"
                  >
                    <option value="Semua">Semua Semester</option>
                    <option value="Ganjil">Semester Ganjil</option>
                    <option value="Genap">Semester Genap</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Tahun Pelajaran (Opsional)
                  </label>
                  <input
                    type="text"
                    value={pullSchoolYearFilter}
                    onChange={(e) => setPullSchoolYearFilter(e.target.value)}
                    placeholder="Semua tahun..."
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-slate-900 outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pullOverwrite}
                  onChange={(e) => setPullOverwrite(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600 rounded"
                />
                <span>Timpa nilai yang sudah ada di kolom ini</span>
              </label>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPullModal(false)}
                className="min-h-[38px] px-4 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handlePullGrades}
                className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                Tarik Data Sekarang
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Tempel dari Excel / Spreadsheet */}
      {showPasteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Tempel Nilai dari Excel — {activeSubject}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Salin kolom nilai dari Excel/Google Sheets lalu tempel di bawah ini.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Target Kolom Tempel
                  </label>
                  <select
                    value={pasteTargetMode}
                    onChange={(e) =>
                      setPasteTargetMode(e.target.value as 'all_4' | SemesterSlotKey)
                    }
                    className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white font-semibold text-slate-900 outline-none"
                  >
                    <option value="all_4">4 Kolom Sekaligus (Smt 1 s/d Smt 4)</option>
                    {SEMESTER_SLOT_KEYS.map((k) => (
                      <option key={k} value={k}>
                        Hanya {simDoc.semesterLabels[k]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col justify-end gap-2">
                  <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pasteHasNameColumn}
                      onChange={(e) => setPasteHasNameColumn(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600 rounded"
                    />
                    <span>Baris diawali kolom Nama Siswa</span>
                  </label>
                  <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pasteOverwrite}
                      onChange={(e) => setPasteOverwrite(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600 rounded"
                    />
                    <span>Timpa nilai yang sudah terisi</span>
                  </label>
                </div>
              </div>

              <div>
                <textarea
                  value={pasteRawText}
                  onChange={(e) => setPasteRawText(e.target.value)}
                  rows={6}
                  placeholder={
                    pasteHasNameColumn
                      ? 'Contoh (salin langsung dari Excel):\nAhmad Fauzan\t84\t86\t88\t90\nAisyah Putri\t78\t80\t82\t85'
                      : 'Contoh tanpa nama (sesuai urutan tabel):\n84\t86\t88\t90\n78\t80\t82\t85'
                  }
                  className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 font-mono text-xs text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
                />
              </div>

              {pastePreview.length > 0 && (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 font-semibold text-slate-700 flex items-center justify-between">
                    <span>Pratinjau Pencocokan ({pastePreview.length} baris)</span>
                    <span className="text-emerald-700 tabular-nums">
                      Cocok: {pastePreview.filter((p) => p.studentId).length}
                    </span>
                  </div>
                  <div className="max-h-44 overflow-y-auto divide-y divide-slate-100">
                    {pastePreview.map((line) => (
                      <div
                        key={line.lineNumber}
                        className="px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="truncate font-medium text-slate-800">
                          {line.lineNumber}. {line.studentName}
                        </div>
                        <div className="flex items-center gap-2 shrink-0 tabular-nums">
                          {SEMESTER_SLOT_KEYS.map((k) =>
                            line.values[k] !== undefined ? (
                              <span
                                key={k}
                                className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold"
                              >
                                {line.values[k]}
                              </span>
                            ) : null
                          )}
                          <span
                            className={
                              line.studentId
                                ? 'text-emerald-700 font-semibold'
                                : 'text-rose-600 font-semibold'
                            }
                          >
                            {line.studentId ? 'Cocok' : 'Tidak ditemukan'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="min-h-[38px] px-4 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleApplyPaste}
                disabled={pastePreview.filter((p) => p.studentId).length === 0}
                className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                Terapkan ke Tabel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Pengaturan Mapel, Label Semester & Bobot */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl max-h-[90dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Pengaturan Semester, Bobot & Mata Pelajaran
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              {/* 4 Semester Labels & Weights */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="font-bold text-slate-900">
                    Label & Bobot 4 Semester
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      updateSimDoc((prev) => ({
                        ...prev,
                        semesterLabels: { ...DEFAULT_SEMESTER_LABELS },
                        semesterWeights: { ...DEFAULT_SEMESTER_WEIGHTS },
                      }))
                    }
                    className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                  >
                    Reset Default
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {SEMESTER_SLOT_KEYS.map((k, idx) => (
                    <div
                      key={k}
                      className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-2"
                    >
                      <span className="font-bold text-slate-500 w-9 shrink-0">
                        Smt {idx + 1}
                      </span>
                      <input
                        type="text"
                        value={simDoc.semesterLabels[k]}
                        onChange={(e) =>
                          updateSimDoc((prev) => ({
                            ...prev,
                            semesterLabels: {
                              ...prev.semesterLabels,
                              [k]: e.target.value,
                            },
                          }))
                        }
                        className="flex-1 min-w-0 min-h-[34px] px-2.5 rounded-lg border border-slate-200 bg-white text-slate-900 font-medium outline-none"
                      />
                      <input
                        type="number"
                        min={0.5}
                        max={5}
                        step={0.5}
                        value={simDoc.semesterWeights[k]}
                        onChange={(e) =>
                          updateSimDoc((prev) => ({
                            ...prev,
                            semesterWeights: {
                              ...prev.semesterWeights,
                              [k]: Math.max(0.1, Number(e.target.value) || 1),
                            },
                          }))
                        }
                        title="Bobot semester"
                        className="w-14 min-h-[34px] px-2 text-center rounded-lg border border-slate-200 bg-white text-slate-900 font-bold tabular-nums outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Manage Subjects */}
              <div>
                <h4 className="font-bold text-slate-900 mb-2">
                  Daftar Mata Pelajaran pada Transkrip ({simDoc.subjects.length}/20)
                </h4>

                <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-52 overflow-y-auto mb-3">
                  {simDoc.subjects.map((subj, idx) => (
                    <div
                      key={subj}
                      className="px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <span className="font-medium text-slate-800 truncate">
                        {idx + 1}. {subj}
                      </span>
                      {simDoc.subjects.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveSubject(subj)}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Hapus mapel dari simulasi"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {/* Quick Add Standard Subject */}
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {DEFAULT_DAFTAR_NILAI_SUBJECTS.filter(
                    (s) => !simDoc.subjects.includes(s)
                  ).map((subj) => (
                    <button
                      key={subj}
                      type="button"
                      onClick={() => handleAddSubject(subj)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-200 text-[11px] font-medium text-slate-700 flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{subj}</span>
                    </button>
                  ))}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customSubjectInput}
                    onChange={(e) => setCustomSubjectInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSubject(customSubjectInput);
                      }
                    }}
                    placeholder="Tambah nama mapel baru..."
                    className="flex-1 min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white text-slate-900 outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddSubject(customSubjectInput)}
                    className="min-h-[38px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                  >
                    Tambah
                  </button>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="min-h-[38px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hidden Print Portal */}
      {printMode !== 'none' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="transkrip-k6-print-portal hidden print:block text-slate-900 text-xs">
            {printMode === 'student' && selectedStudent && (
              <div className="space-y-4">
                <div className="border-b-2 border-slate-800 pb-3">
                  <h2 className="text-base font-bold uppercase">
                    Simulasi Transkrip Nilai Ijazah Kelas 6 — SDIT Al Fikri
                  </h2>
                  <p className="text-xs text-slate-600">
                    Nama: <strong>{selectedStudent.name}</strong> | Kelas:{' '}
                    <strong>{selectedStudent.classId}</strong>
                    {selectedStudent.nisn ? ` | NISN: ${selectedStudent.nisn}` : ''} | Acuan Min{' '}
                    {simDoc.globalMinScore} – Maks {simDoc.globalMaxScore}
                  </p>
                </div>

                <table className="w-full border-collapse border border-slate-400 text-[11px]">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-400 py-1.5 px-2">No</th>
                      <th className="border border-slate-400 py-1.5 px-2 text-left">
                        Mata Pelajaran
                      </th>
                      <th className="border border-slate-400 py-1.5 px-2">
                        {simDoc.semesterLabels.s1}
                      </th>
                      <th className="border border-slate-400 py-1.5 px-2">
                        {simDoc.semesterLabels.s2}
                      </th>
                      <th className="border border-slate-400 py-1.5 px-2">
                        {simDoc.semesterLabels.s3}
                      </th>
                      <th className="border border-slate-400 py-1.5 px-2">
                        {simDoc.semesterLabels.s4}
                      </th>
                      <th className="border border-slate-400 py-1.5 px-2">Rata Murni</th>
                      <th className="border border-slate-400 py-1.5 px-2">
                        Proyeksi Ijazah
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedStudentTranscript.rows.map((r) => (
                      <tr key={r.subjectName}>
                        <td className="border border-slate-400 py-1.5 px-2 text-center">
                          {r.no}
                        </td>
                        <td className="border border-slate-400 py-1.5 px-2 font-medium">
                          {r.subjectName}
                        </td>
                        {SEMESTER_SLOT_KEYS.map((k) => (
                          <td
                            key={k}
                            className="border border-slate-400 py-1.5 px-2 text-center tabular-nums"
                          >
                            {r.semValues[k] !== undefined && r.semValues[k] !== ''
                              ? r.semValues[k]
                              : '—'}
                          </td>
                        ))}
                        <td className="border border-slate-400 py-1.5 px-2 text-center tabular-nums">
                          {formatScoreDisplay(r.projection.rawAverage, 'decimal_2')}
                        </td>
                        <td className="border border-slate-400 py-1.5 px-2 text-center font-bold tabular-nums">
                          {formatScoreDisplay(
                            r.projection.projectedScore,
                            simDoc.roundingMode
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="pt-2 text-right font-bold text-sm tabular-nums">
                  Rata-rata Proyeksi Ijazah:{' '}
                  {formatScoreDisplay(
                    selectedStudentTranscript.overallProjectedAvg,
                    'decimal_2'
                  )}
                </div>
              </div>
            )}

            {printMode === 'class_matrix' && (
              <div className="space-y-3">
                <div className="border-b-2 border-slate-800 pb-2">
                  <h2 className="text-sm font-bold uppercase">
                    Matriks Simulasi Nilai Ijazah Kelas 6 ({selectedClass})
                  </h2>
                  <p className="text-[11px] text-slate-600">
                    Acuan Min {simDoc.globalMinScore} – Maks {simDoc.globalMaxScore}
                  </p>
                </div>
                <table className="w-full border-collapse border border-slate-400 text-[10px]">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-400 p-1">No</th>
                      <th className="border border-slate-400 p-1 text-left">Nama Siswa</th>
                      {simDoc.subjects.map((subj) => (
                        <th key={subj} className="border border-slate-400 p-1 text-center">
                          {subj}
                        </th>
                      ))}
                      <th className="border border-slate-400 p-1 text-center">Rata-rata</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allSubjectMatrixRows.map((r) => (
                      <tr key={r.student.id}>
                        <td className="border border-slate-400 p-1 text-center">{r.no}</td>
                        <td className="border border-slate-400 p-1">{r.student.name}</td>
                        {simDoc.subjects.map((subj) => (
                          <td
                            key={subj}
                            className="border border-slate-400 p-1 text-center tabular-nums"
                          >
                            {formatScoreDisplay(
                              r.bySubject[subj]?.projectedScore ?? null,
                              simDoc.roundingMode
                            )}
                          </td>
                        ))}
                        <td className="border border-slate-400 p-1 text-center font-bold tabular-nums">
                          {formatScoreDisplay(r.overallAvg, 'decimal_2')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
};
