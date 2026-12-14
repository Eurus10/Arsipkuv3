import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  FolderOpen,
  ArrowRight,
  Trash2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Settings2,
} from 'lucide-react';
import { MasterClass } from '../../data/masterExamData';
import { Student, getStoredSchools, DEFAULT_SCHOOL_NAME } from '../../services/studentStorage';
import { ExamType, AnalysisSession } from '../../types/analysisTypes';
import { PillStepper } from './PillStepper';
import { getEraporHomeroomForClass } from '../../services/analysis/eraporHomeroomBridge';
import {
  getAllClassSessions,
  deleteClassSession,
} from '../../services/analysis/analysisSessionService';
import {
  fetchSmartAnalysisDefaults,
  resolveSmartAnalysisDefaults,
  SmartAnalysisDefaults,
} from '../../services/analysis/analysisPeriodDefaults';

interface SessionSetupCardProps {
  masterClasses: MasterClass[];
  students: Student[];
  personaMode?: 'WALI_KELAS' | 'GURU_BIDANG';
  setPersonaMode?: (mode: 'WALI_KELAS' | 'GURU_BIDANG') => void;
  onStartSession: (data: {
    schoolName?: string;
    classId: string;
    className: string;
    examType: ExamType;
    schoolYear: string;
    teacherName: string;
    analysisDate: string;
    kktp: number;
  }) => void;
  onOpenImport: () => void;
  onSelectExistingSession?: (session: AnalysisSession) => void;
}

const EXAM_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'STS1', label: 'STS 1' },
  { id: 'SAS 1', label: 'SAS 1' },
  { id: 'STS2', label: 'STS 2' },
  { id: 'SAT', label: 'SAT' },
  { id: 'US', label: 'US' },
];

export const SessionSetupCard: React.FC<SessionSetupCardProps> = ({
  masterClasses,
  students,
  onStartSession,
  onSelectExistingSession,
}) => {
  const [smartDefaults, setSmartDefaults] = useState<SmartAnalysisDefaults>(() =>
    resolveSmartAnalysisDefaults(null)
  );
  const [schoolsList, setSchoolsList] = useState<string[]>(() => getStoredSchools());
  const [selectedSchool, setSelectedSchool] = useState<string>(DEFAULT_SCHOOL_NAME);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [examType, setExamType] = useState<string>(() => resolveSmartAnalysisDefaults(null).examType);
  const [customExam, setCustomExam] = useState<string>('');
  const [schoolYear, setSchoolYear] = useState<string>(() => resolveSmartAnalysisDefaults(null).schoolYear);
  const userEditedExamRef = useRef<boolean>(false);
  const userEditedYearRef = useRef<boolean>(false);
  const [teacherName, setTeacherName] = useState<string>('');
  const [analysisDate, setAnalysisDate] = useState<string>(() => {
    return new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  });
  const [kktp, setKktp] = useState<number>(70);
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [sessionsMap, setSessionsMap] = useState<Record<string, AnalysisSession>>(() =>
    getAllClassSessions(true)
  );
  const [sessionToDelete, setSessionToDelete] = useState<AnalysisSession | null>(null);

  // Daftar sesi kelas yang dibuat di mode Wali Kelas (isolasi dari sesi khusus Guru Bidang)
  const savedSessionsList = useMemo(() => {
    return Object.values(sessionsMap)
      .filter((s) => s && s.createdInMode !== 'GURU_BIDANG')
      .sort((a, b) => {
        const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime();
        const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime();
        return timeB - timeA;
      });
  }, [sessionsMap]);

  const handleConfirmDeleteSession = (session: AnalysisSession) => {
    deleteClassSession(session.classId, session.sessionId);
    const updated = getAllClassSessions(true);
    setSessionsMap(updated);
    setSessionToDelete(null);
  };

  // Initialize selected class & schools list on load
  useEffect(() => {
    const list = getStoredSchools();
    setSchoolsList(list);

    if (masterClasses.length > 0 && !selectedClassId) {
      const first = masterClasses[0];
      setSelectedClassId(first.id);
      const homeroom = getEraporHomeroomForClass(first.id) || first.waliKelas || '';
      setTeacherName(homeroom);
    }
  }, [masterClasses, selectedClassId]);

  // Sinkronkan default jenis ujian & tahun pelajaran dengan periode akademik aktif + kalender (read-only)
  useEffect(() => {
    let cancelled = false;
    void fetchSmartAnalysisDefaults().then((defaults) => {
      if (cancelled) return;
      setSmartDefaults(defaults);
      if (!userEditedExamRef.current) {
        setExamType(defaults.examType);
      }
      if (!userEditedYearRef.current) {
        setSchoolYear(defaults.schoolYear);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // When class changes, update default teacher from e-Rapor
  const handleClassChange = (newClassId: string) => {
    setSelectedClassId(newClassId);
    const homeroom = getEraporHomeroomForClass(newClassId);
    if (homeroom) {
      setTeacherName(homeroom);
    } else {
      const found = masterClasses.find((c) => c.id === newClassId);
      if (found && found.waliKelas) {
        setTeacherName(found.waliKelas);
      }
    }
  };

  const currentClassStudents = students.filter(
    (s) =>
      s.classId.toUpperCase() === selectedClassId.toUpperCase() &&
      (!selectedSchool || (s.schoolName || DEFAULT_SCHOOL_NAME).toLowerCase() === selectedSchool.toLowerCase())
  );
  const foundClass = masterClasses.find((c) => c.id === selectedClassId);
  const className = foundClass ? foundClass.name : selectedClassId;
  const eraporHomeroom = getEraporHomeroomForClass(selectedClassId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalExamType = examType === 'CUSTOM' ? customExam.trim() || 'UJIAN' : examType;

    onStartSession({
      schoolName: selectedSchool.trim() || DEFAULT_SCHOOL_NAME,
      classId: selectedClassId,
      className,
      examType: finalExamType,
      schoolYear,
      teacherName: teacherName.trim(),
      analysisDate,
      kktp: Number(kktp) || 70,
    });
  };

  return (
    <div className="space-y-3.5 font-sans text-slate-800">
      {/* LANJUTKAN SESI TERSIMPAN */}
      {savedSessionsList.length > 0 && onSelectExistingSession && (
        <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90 space-y-2.5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
                <FolderOpen className="w-3.5 h-3.5" />
              </div>
              <span className="text-xs font-bold text-slate-900 truncate">
                Lanjut Garap yang Kemarin
              </span>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums shrink-0">
              {savedSessionsList.length} Kelas
            </span>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {savedSessionsList.map((s) => (
              <div
                key={s.sessionId || s.classId}
                className="flex items-center rounded-xl bg-slate-50 hover:bg-emerald-50/60 border border-slate-200 hover:border-emerald-300 transition-all shrink-0 group overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => onSelectExistingSession(s)}
                  className="px-3 py-2 text-left cursor-pointer flex items-center gap-2.5 pr-1.5"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900 group-hover:text-emerald-700 flex items-center gap-1.5">
                      <span>Kelas {s.className || s.classId}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100/80 text-emerald-800 font-bold">
                        {s.examType}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {s.subjects.length} Mapel · {s.teacherName || 'Wali Kelas'}
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSessionToDelete(s);
                  }}
                  className="p-2 mr-0.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer"
                  title={`Hapus sesi Kelas ${s.className || s.classId}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Sesi di Setup Card */}
      {sessionToDelete &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-none sm:backdrop-blur-sm animate-[fadeIn_150ms_ease-out]"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setSessionToDelete(null);
            }}
          >
            <div className="w-full max-w-md bg-white border border-rose-200 rounded-2xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl text-slate-800 space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Yakin mau hapus analisis Kelas {sessionToDelete.className || sessionToDelete.classId}?
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Data ujian <strong className="text-slate-800">{sessionToDelete.examType}</strong> untuk kelas{' '}
                    <strong className="text-slate-800">{sessionToDelete.className || sessionToDelete.classId}</strong>{' '}
                    dan semua nilai yang sudah diisi di HP/laptop ini akan ikut terhapus.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setSessionToDelete(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 font-bold text-xs cursor-pointer transition-all"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmDeleteSession(sessionToDelete)}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-all shadow-sm"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Ya, Hapus</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* FORM SETUP SESI RINGKAS (SINGLE WHITE CARD) */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                Buat Analisis Kelas Baru
              </h3>
              <p className="text-xs text-slate-500">
                Tinggal pilih kelas, isi nama wali kelas, dan pilih ujiannya.
              </p>
            </div>
          </div>

          {/* 1. Kelas & Wali Kelas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Pilih Kelas
                </label>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full tabular-nums ${
                    currentClassStudents.length > 0
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}
                >
                  {currentClassStudents.length} Siswa
                </span>
              </div>
              <select
                value={selectedClassId}
                onChange={(e) => handleClassChange(e.target.value)}
                className="w-full min-h-[42px] bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-500 rounded-xl px-3.5 py-2 text-base sm:text-sm font-bold text-slate-900 outline-none cursor-pointer transition-all"
                required
              >
                {masterClasses.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    Kelas {cls.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Nama Wali Kelas
                </label>
                {eraporHomeroom && (
                  <span className="text-[11px] font-semibold text-emerald-700">
                    Otomatis e-Rapor
                  </span>
                )}
              </div>
              <input
                type="text"
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                placeholder="Contoh: Okta Novita Amalia, S.Pd."
                className="w-full min-h-[42px] bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-500 rounded-xl px-3.5 py-2 text-base sm:text-sm font-bold text-slate-900 outline-none placeholder:text-slate-400 transition-all"
                required
              />
            </div>
          </div>

          {/* 2. Pilih Jenis Ujian (Compact Chips) */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-xs font-bold text-slate-700">
                Jenis Ujian
              </label>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                Periode {smartDefaults.periodLabel} · Default {smartDefaults.examType}
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {EXAM_OPTIONS.map((exam) => {
                const isSelected =
                  examType === exam.id ||
                  (exam.id === 'SAS 1' && (examType === 'SAS1' || examType === 'SAS'));
                return (
                  <button
                    key={exam.id}
                    type="button"
                    onClick={() => {
                      userEditedExamRef.current = true;
                      setExamType(exam.id);
                    }}
                    className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-600 border-emerald-600 text-white shadow-2xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-emerald-50/60 hover:border-emerald-300'
                    }`}
                  >
                    {exam.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  userEditedExamRef.current = true;
                  setExamType('CUSTOM');
                }}
                className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  examType === 'CUSTOM'
                    ? 'bg-emerald-600 border-emerald-600 text-white shadow-2xs'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                + Lainnya
              </button>
            </div>
            {examType === 'CUSTOM' && (
              <input
                type="text"
                value={customExam}
                onChange={(e) => setCustomExam(e.target.value)}
                placeholder="Ketik nama ujian (mis. PH 1)..."
                className="w-full mt-2 min-h-[40px] bg-white border border-emerald-400 rounded-xl px-3.5 py-2 text-base sm:text-xs font-bold text-slate-900 outline-none"
                required
              />
            )}
          </div>

          {/* 3. Pengaturan Lanjutan (Collapsible) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-slate-100/70 transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Settings2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span className="text-xs font-bold text-slate-700 truncate tabular-nums">
                  Pengaturan Tambahan · KKTP {kktp} · TP {schoolYear}
                </span>
              </div>
              {showAdvanced ? (
                <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
              )}
            </button>

            {showAdvanced && (
              <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Sekolah / Lembaga
                  </label>
                  <select
                    value={selectedSchool}
                    onChange={(e) => setSelectedSchool(e.target.value)}
                    className="w-full min-h-[38px] bg-slate-50 border border-slate-200 focus:border-emerald-500 rounded-xl px-3 text-base sm:text-xs font-bold text-slate-900 outline-none cursor-pointer"
                  >
                    {schoolsList.map((sch) => (
                      <option key={sch} value={sch}>
                        {sch}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Batas Nilai Lulus (KKTP)
                  </label>
                  <PillStepper
                    value={kktp}
                    onChange={setKktp}
                    min={0}
                    max={100}
                    step={5}
                    className="w-full"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Tahun Pelajaran
                  </label>
                  <input
                    type="text"
                    value={schoolYear}
                    onChange={(e) => {
                      userEditedYearRef.current = true;
                      setSchoolYear(e.target.value);
                    }}
                    placeholder="2026/2027"
                    className="w-full min-h-[38px] bg-slate-50 border border-slate-200 focus:border-emerald-500 rounded-xl px-3 text-base sm:text-xs font-bold text-slate-900 outline-none tabular-nums"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Tanggal Analisis
                  </label>
                  <input
                    type="text"
                    value={analysisDate}
                    onChange={(e) => setAnalysisDate(e.target.value)}
                    placeholder="9 September 2026"
                    className="w-full min-h-[38px] bg-slate-50 border border-slate-200 focus:border-emerald-500 rounded-xl px-3 text-base sm:text-xs font-bold text-slate-900 outline-none"
                    required
                  />
                </div>
              </div>
            )}
          </div>

          {/* CTA UTAMA */}
          <button
            type="submit"
            className="w-full py-3.5 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-bold text-sm flex items-center justify-between shadow-sm transition-all cursor-pointer"
          >
            <span>Lanjut Isi Nilai (Kelas {className})</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </form>
      </div>
    </div>
  );
};

