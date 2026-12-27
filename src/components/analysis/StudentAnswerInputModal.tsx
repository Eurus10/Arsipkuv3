import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
  Sparkles,
  User,
  Users,
  Award,
  BookOpen,
  RotateCcw,
  Check,
} from 'lucide-react';
import {
  AnalysisSubject,
  AnalysisSession,
  StudentAnswers,
} from '../../types/analysisTypes';
import { Student } from '../../services/studentStorage';
import {
  calculateMaxScore,
  calculateStudentTotalScore,
  createDefaultStudentAnswers,
} from '../../services/analysis/analysisCalculationService';
import { getStudentResultSafely } from '../../services/analysis/analysisSubjectAliasing';
import { useModalNavigation } from '../../utils/modalNavigation';

interface StudentAnswerInputModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: AnalysisSession;
  subject: AnalysisSubject;
  students: Student[];
  initialStudentIndex?: number;
  onSaveStudentResult: (
    subjectId: string,
    result: {
      studentId: string;
      studentName: string;
      answers: StudentAnswers;
    }
  ) => void;
}

export const StudentAnswerInputModal: React.FC<StudentAnswerInputModalProps> = ({
  isOpen,
  onClose,
  session,
  subject,
  students,
  initialStudentIndex = 0,
  onSaveStudentResult,
}) => {
  const [currentIdx, setCurrentIdx] = useState<number>(initialStudentIndex);
  const [answers, setAnswers] = useState<StudentAnswers>(() =>
    createDefaultStudentAnswers(subject.config)
  );

  // Sort students alphabetically
  const sortedStudents = useMemo(() => {
    return [...students].sort((a, b) =>
      a.name.localeCompare(b.name, 'id', { sensitivity: 'base' })
    );
  }, [students]);

  const currentStudent = sortedStudents[currentIdx] || sortedStudents[0];
  const config = subject.config;
  const maxScore = calculateMaxScore(config);

  // Refs for instantaneous flush on transition
  const answersRef = useRef<StudentAnswers>(answers);
  const isDirtyRef = useRef<boolean>(false);
  const debounceTimerRef = useRef<number | null>(null);
  const currentStudentRef = useRef(currentStudent);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    currentStudentRef.current = currentStudent;
  }, [currentStudent]);

  // Flush pending save immediately to persistent storage
  const flushPendingSave = useCallback(() => {
    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (!isDirtyRef.current || !currentStudentRef.current) return;

    onSaveStudentResult(subject.subjectId, {
      studentId: currentStudentRef.current.id,
      studentName: currentStudentRef.current.name,
      answers: answersRef.current,
    });
    isDirtyRef.current = false;
  }, [subject.subjectId, onSaveStudentResult]);

  // Safe close that guarantees saving previous student changes
  const handleCloseWithSave = useCallback(() => {
    flushPendingSave();
    onClose();
  }, [flushPendingSave, onClose]);

  // Intercept hardware and browser back button on phone so modal closes gracefully without leaving the web
  useModalNavigation('student-answer-input', isOpen, handleCloseWithSave);

  // Load existing student answers whenever currentIdx or subject changes
  useEffect(() => {
    if (!currentStudent) return;
    const existingResult = getStudentResultSafely(subject.studentResults, currentStudent);
    if (existingResult && existingResult.answers) {
      const loaded = {
        pg: [...existingResult.answers.pg],
        isian: [...existingResult.answers.isian],
        c: [...existingResult.answers.c],
      };
      setAnswers(loaded);
      answersRef.current = loaded;
      isDirtyRef.current = false;
    } else {
      // Create default answers (all 1s / full score)
      const def = createDefaultStudentAnswers(config);
      setAnswers(def);
      answersRef.current = def;
      isDirtyRef.current = false;
    }
  }, [currentIdx, currentStudent, subject, config]);

  // Cleanup effect: flush on unmount or before switching
  useEffect(() => {
    return () => {
      flushPendingSave();
    };
  }, [flushPendingSave]);

  if (!isOpen || !currentStudent) return null;

  // Real-time calculations (pembulatan ke bilangan bulat terdekat)
  const totalScore = calculateStudentTotalScore(answers, config);
  const finalGrade = Math.round((totalScore / maxScore) * 100);
  const isPassed = finalGrade >= session.kktp;

  // Instant local state update + debounced autosave backup
  const markDirtyAndScheduleSave = (newAnswers: StudentAnswers) => {
    answersRef.current = newAnswers;
    setAnswers(newAnswers);
    isDirtyRef.current = true;

    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(() => {
      flushPendingSave();
    }, 400);
  };

  // Toggle PG answer: 1 -> 0 -> 1 (Instant 0ms response)
  const handleTogglePg = (qIndex: number) => {
    const updated = [...answers.pg];
    updated[qIndex] = updated[qIndex] === 1 ? 0 : 1;
    const newAnswers = { ...answers, pg: updated };
    markDirtyAndScheduleSave(newAnswers);
  };

  // Toggle Isian answer
  const handleToggleIsian = (qIndex: number, value?: number) => {
    const updated = [...answers.isian];
    if (value !== undefined) {
      updated[qIndex] = value;
    } else {
      updated[qIndex] = updated[qIndex] >= 1 ? 0 : config.isianWeight;
    }
    const newAnswers = { ...answers, isian: updated };
    markDirtyAndScheduleSave(newAnswers);
  };

  // Change Bagian C score
  const handleSetScoreC = (qIndex: number, score: number) => {
    const updated = [...answers.c];
    updated[qIndex] = score;
    const newAnswers = { ...answers, c: updated };
    markDirtyAndScheduleSave(newAnswers);
  };

  // Set all PG correct or incorrect
  const handleSetAllPg = (value: number) => {
    const updated = new Array(config.pgCount).fill(value);
    const newAnswers = { ...answers, pg: updated };
    markDirtyAndScheduleSave(newAnswers);
  };

  const handleNextStudent = () => {
    flushPendingSave();
    if (currentIdx < sortedStudents.length - 1) {
      setCurrentIdx((prev) => prev + 1);
    } else {
      onClose();
    }
  };

  const handlePrevStudent = () => {
    flushPendingSave();
    if (currentIdx > 0) {
      setCurrentIdx((prev) => prev - 1);
    }
  };

  const handleChangeStudentIndex = (newIdx: number) => {
    if (newIdx === currentIdx) return;
    flushPendingSave();
    setCurrentIdx(newIdx);
  };

  // Count how many students are completed in this subject
  const completedCount = useMemo(() => {
    return sortedStudents.filter(
      (s) => (s.id === currentStudent?.id && isDirtyRef.current) || !!getStudentResultSafely(subject.studentResults, s)
    ).length;
  }, [sortedStudents, currentStudent, subject.studentResults]);

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-slate-900/60 sm:items-center sm:justify-center sm:p-4 backdrop-blur-none sm:backdrop-blur-sm animate-[fadeIn_150ms_ease-out]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleCloseWithSave();
      }}
    >
      <div className="relative w-full h-[100dvh] sm:h-auto sm:max-h-[90dvh] sm:max-w-5xl flex flex-col bg-white border-0 sm:border sm:border-slate-200/90 rounded-none sm:rounded-2xl shadow-2xl overflow-hidden font-sans text-slate-800">
        {/* TOP HEADER (Compact) */}
        <div className="px-3 sm:px-5 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] bg-white border-b border-slate-200/80 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-sky-50 border border-sky-200/80 flex items-center justify-center text-sky-600 shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <h3 className="text-xs sm:text-[13px] font-bold text-slate-900 truncate">
                  {subject.subjectName}
                </h3>
                <span className="text-[10px] bg-slate-100 text-slate-600 border border-slate-200 px-1.5 py-0.5 rounded-md font-semibold shrink-0 leading-none">
                  {session.className}
                </span>
              </div>
              <p className="text-[10.5px] text-slate-500 tabular-nums mt-0.5">
                {completedCount}/{sortedStudents.length} siswa selesai · KKTP {session.kktp}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseWithSave}
            className="w-8 h-8 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* SINGLE-ROW STUDENT SELECTOR & PREV/NEXT */}
        <div className="px-3 sm:px-5 py-2 bg-slate-50/70 border-b border-slate-200/80 flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePrevStudent}
            disabled={currentIdx === 0}
            className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
              currentIdx === 0
                ? 'bg-slate-100 text-slate-300 border-slate-200 cursor-not-allowed'
                : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200 cursor-pointer'
            }`}
            title="Siswa sebelumnya"
            aria-label="Siswa sebelumnya"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <select
            value={currentIdx}
            onChange={(e) => handleChangeStudentIndex(Number(e.target.value))}
            className="flex-1 min-w-0 h-9 bg-white border border-slate-200 focus:border-sky-500 rounded-xl text-xs sm:text-[13px] font-semibold text-slate-900 outline-none cursor-pointer px-2.5 transition-colors"
          >
            {sortedStudents.map((s, idx) => {
              const isGraded = (s.id === currentStudent?.id && isDirtyRef.current) || !!getStudentResultSafely(subject.studentResults, s);
              return (
                <option key={s.id} value={idx} className="bg-white text-slate-800">
                  {idx + 1}. {s.name} {isGraded ? '✓' : ''}
                </option>
              );
            })}
          </select>

          <button
            type="button"
            onClick={handleNextStudent}
            className="w-9 h-9 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            title="Siswa berikutnya"
            aria-label="Siswa berikutnya"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* GRADING CANVAS (Ringkas & Efisien) */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3 sm:p-4 space-y-3 overscroll-contain bg-slate-50/40">
          {/* 1. BAGIAN A: PILIHAN GANDA */}
          {config.pgCount > 0 && (
            <div className="bg-white border border-slate-200/90 rounded-2xl p-3 sm:p-4 shadow-2xs">
              <div className="flex items-center justify-between gap-2 mb-2.5 pb-2 border-b border-slate-100">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="px-1.5 py-0.5 bg-sky-50 text-sky-700 border border-sky-200 rounded-md text-[10px] font-bold shrink-0">
                    PG
                  </span>
                  <h4 className="text-xs font-bold text-slate-900 truncate">
                    Pilihan Ganda
                  </h4>
                  <span className="text-[10.5px] text-slate-400 tabular-nums shrink-0">
                    {config.pgCount}×{config.pgWeight}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSetAllPg(1)}
                    className="h-6 px-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-[10.5px] font-semibold transition-colors cursor-pointer"
                  >
                    Benar Semua
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetAllPg(0)}
                    className="h-6 px-2 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[10.5px] font-semibold transition-colors cursor-pointer"
                  >
                    Salah Semua
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-1.5">
                {Array.from({ length: config.pgCount }).map((_, i) => {
                  const isCorrect = (answers.pg[i] ?? 1) === 1;
                  return (
                    <button
                      key={`pg-${i}`}
                      type="button"
                      onClick={() => handleTogglePg(i)}
                      className={`flex flex-col items-center justify-center h-11 rounded-xl border transition-colors cursor-pointer active:scale-95 ${
                        isCorrect
                          ? 'bg-emerald-50/90 border-emerald-300/90 text-emerald-700 hover:bg-emerald-100'
                          : 'bg-rose-50/90 border-rose-200 text-rose-600 hover:bg-rose-100'
                      }`}
                    >
                      <span className="text-[9.5px] text-slate-500 font-semibold leading-none tabular-nums">
                        {i + 1}
                      </span>
                      <span className="text-xs font-bold leading-tight mt-0.5 tabular-nums flex items-center gap-0.5">
                        {isCorrect ? (
                          <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                        ) : (
                          <X className="w-3.5 h-3.5 stroke-[2.75]" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 2. BAGIAN B: ISIAN SINGKAT */}
          {config.isianCount > 0 && (
            <div className="bg-white border border-slate-200/90 rounded-2xl p-3 sm:p-4 shadow-2xs">
              <div className="flex items-center gap-1.5 mb-2.5 pb-2 border-b border-slate-100">
                <span className="px-1.5 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded-md text-[10px] font-bold shrink-0">
                  Isian
                </span>
                <h4 className="text-xs font-bold text-slate-900">Isian Singkat</h4>
                <span className="text-[10.5px] text-slate-400 tabular-nums">
                  {config.isianCount}×{config.isianWeight}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
                {Array.from({ length: config.isianCount }).map((_, i) => {
                  const currentVal = answers.isian[i] ?? 1;
                  return (
                    <div
                      key={`isian-${i}`}
                      className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2"
                    >
                      <span className="text-[11px] font-bold text-slate-700 tabular-nums shrink-0">
                        #{i + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleToggleIsian(i, 0)}
                          className={`w-8 h-7 rounded-lg text-[11px] font-bold transition-colors cursor-pointer tabular-nums ${
                            currentVal === 0
                              ? 'bg-rose-500 text-white shadow-2xs'
                              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          0
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleIsian(i, config.isianWeight)}
                          className={`w-8 h-7 rounded-lg text-[11px] font-bold transition-colors cursor-pointer tabular-nums ${
                            currentVal >= 1
                              ? 'bg-emerald-600 text-white shadow-2xs'
                              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {config.isianWeight}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. BAGIAN C: URAIAN / ESSAY / MENJODOHKAN */}
          {config.cCount > 0 && (
            <div className="bg-white border border-slate-200/90 rounded-2xl p-3 sm:p-4 shadow-2xs">
              <div className="flex items-center gap-1.5 mb-2.5 pb-2 border-b border-slate-100">
                <span className="px-1.5 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-md text-[10px] font-bold shrink-0">
                  {config.cType || 'Uraian'}
                </span>
                <h4 className="text-xs font-bold text-slate-900">
                  {config.cType || 'Uraian'}
                </h4>
                <span className="text-[10.5px] text-slate-400 tabular-nums">
                  {config.cCount}×{config.cWeight}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {Array.from({ length: config.cCount }).map((_, i) => {
                  const currentScore = answers.c[i] !== undefined ? answers.c[i] : config.cWeight;
                  return (
                    <div
                      key={`c-${i}`}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-700 tabular-nums">
                          #{i + 1}
                        </span>
                        <span className="text-[10.5px] font-semibold text-purple-700 tabular-nums">
                          {currentScore}/{config.cWeight}
                        </span>
                      </div>

                      <div className="grid grid-flow-col auto-cols-fr gap-1">
                        {Array.from({ length: config.cWeight + 1 }).map((__, scoreVal) => {
                          const isSelected = currentScore === scoreVal;
                          return (
                            <button
                              key={`c-score-${i}-${scoreVal}`}
                              type="button"
                              onClick={() => handleSetScoreC(i, scoreVal)}
                              className={`h-8 rounded-lg text-[11px] font-bold transition-colors cursor-pointer tabular-nums ${
                                isSelected
                                  ? 'bg-purple-600 text-white shadow-2xs'
                                  : 'bg-white hover:bg-slate-100 border border-slate-200 text-slate-700'
                              }`}
                            >
                              {scoreVal}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* COMPACT FOOTER SUMMARY & ACTION */}
        <div className="shrink-0 px-3 sm:px-5 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] bg-white border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center justify-between sm:justify-start gap-3">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[11px] text-slate-500">Skor</span>
              <span className="text-xs sm:text-sm font-bold text-slate-800 tabular-nums">
                {totalScore}/{maxScore}
              </span>
            </div>
            <span className="text-slate-200">|</span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[11px] text-slate-500">Nilai</span>
              <span className="text-sm sm:text-base font-bold text-sky-700 tabular-nums">
                {finalGrade}
              </span>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                isPassed
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}
            >
              {isPassed ? 'Lulus' : 'Remidi'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2">
            <button
              type="button"
              onClick={handleCloseWithSave}
              className="h-9 sm:h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
            >
              Tutup
            </button>

            <button
              type="button"
              onClick={handleNextStudent}
              className="h-9 sm:h-10 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs inline-flex items-center justify-center gap-1 shadow-xs active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap"
            >
              <span>
                {currentIdx < sortedStudents.length - 1
                  ? 'Simpan & Lanjut'
                  : 'Simpan & Selesai'}
              </span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
