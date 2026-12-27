import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  BookOpen,
  Settings2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { MasterClass } from '../../data/masterExamData';
import {
  AnalysisQuestionConfig,
  AnalysisSubject,
} from '../../types/analysisTypes';
import { calculateMaxScore } from '../../services/analysis/analysisCalculationService';
import { PillStepper } from './PillStepper';
import { useModalNavigation } from '../../utils/modalNavigation';
import {
  getAcademicSubjectsForClassSync,
  getAcademicSubjectsForClass,
  AnalysisAcademicSubject,
} from '../../services/analysis/analysisAcademicBridge';
import { isSameCanonicalSubject } from '../../services/analysis/analysisSubjectAliasing';

interface SubjectConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeClass: MasterClass | null;
  defaultTeacherName?: string;
  existingSubject?: AnalysisSubject | null;
  existingSessionSubjects?: AnalysisSubject[];
  onSave: (data: {
    subjectId: string;
    subjectName: string;
    teacherName?: string;
    config: AnalysisQuestionConfig;
  }) => void;
}

export const SubjectConfigModal: React.FC<SubjectConfigModalProps> = ({
  isOpen,
  onClose,
  activeClass,
  defaultTeacherName,
  existingSubject,
  existingSessionSubjects = [],
  onSave,
}) => {
  const [academicSubjects, setAcademicSubjects] = useState<AnalysisAcademicSubject[]>(() => {
    if (activeClass?.id) {
      return getAcademicSubjectsForClassSync(activeClass.id);
    }
    return [];
  });
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [customSubjectName, setCustomSubjectName] = useState<string>('');
  const [teacherName, setTeacherName] = useState<string>('');

  // Config States (Default resmi: 25 PG, 10 Isian, 5 Uraian)
  const [pgCount, setPgCount] = useState<number>(25);
  const [pgWeight, setPgWeight] = useState<number>(1);

  const [isianCount, setIsianCount] = useState<number>(10);
  const [isianWeight, setIsianWeight] = useState<number>(1);

  const [cType, setCType] = useState<'Uraian' | 'Essay' | 'Menjodohkan' | 'Lainnya'>('Uraian');
  const [cCount, setCCount] = useState<number>(5);
  const [cWeight, setCWeight] = useState<number>(2);

  // Intercept phone back button so modal closes gracefully without leaving web
  useModalNavigation('subject-config', isOpen, onClose);

  // Helper: cek apakah sebuah mapel sudah ada di sesi kelas saat ini
  const isSubjectAlreadyInSession = (subj: AnalysisAcademicSubject): boolean => {
    return existingSessionSubjects.some(
      (es) =>
        es.subjectId === subj.id ||
        es.subjectName.toLowerCase().trim() === subj.name.toLowerCase().trim() ||
        isSameCanonicalSubject(es.subjectName, subj.name)
    );
  };

  // Sync academic subjects from e-Rapor bridge
  useEffect(() => {
    if (!isOpen || !activeClass?.id) return;
    const syncList = getAcademicSubjectsForClassSync(activeClass.id);
    if (syncList && syncList.length > 0) {
      setAcademicSubjects(syncList);
    }
    getAcademicSubjectsForClass(activeClass.id).then((fresh) => {
      if (fresh && fresh.length > 0) {
        setAcademicSubjects(fresh);
      }
    });
  }, [activeClass?.id, isOpen]);

  // Initialize form when opening
  useEffect(() => {
    if (!isOpen) return;

    if (existingSubject) {
      const matched =
        academicSubjects.find((s) => s.id === existingSubject.subjectId) ||
        academicSubjects.find(
          (s) => s.name.toLowerCase().trim() === existingSubject.subjectName.toLowerCase().trim()
        ) ||
        academicSubjects.find((s) =>
          isSameCanonicalSubject(s.name, existingSubject.subjectName)
        );

      setSelectedSubjectId(matched ? matched.id : 'CUSTOM');
      setCustomSubjectName(existingSubject.subjectName);
      setTeacherName(existingSubject.teacherName || matched?.teacher || defaultTeacherName || '');
      setPgCount(existingSubject.config.pgCount);
      setPgWeight(existingSubject.config.pgWeight);
      setIsianCount(existingSubject.config.isianCount);
      setIsianWeight(existingSubject.config.isianWeight);
      setCType(existingSubject.config.cType || 'Uraian');
      setCCount(existingSubject.config.cCount);
      setCWeight(existingSubject.config.cWeight);
    } else if (academicSubjects.length > 0) {
      // Pilih otomatis mapel pertama yang BELUM ada di sesi
      const firstAvailable =
        academicSubjects.find((s) => !isSubjectAlreadyInSession(s)) || academicSubjects[0];
      setSelectedSubjectId(firstAvailable.id);
      setCustomSubjectName(firstAvailable.name);
      setTeacherName(firstAvailable.teacher || defaultTeacherName || activeClass?.waliKelas || '');
      setPgCount(25);
      setPgWeight(1);
      setIsianCount(10);
      setIsianWeight(1);
      setCType('Uraian');
      setCCount(5);
      setCWeight(2);
    } else if (activeClass?.subjects?.length) {
      const first = activeClass.subjects[0];
      setSelectedSubjectId(first.id);
      setCustomSubjectName(first.name);
      setTeacherName(defaultTeacherName || first.teacher || activeClass.waliKelas || '');
      setPgCount(25);
      setPgWeight(1);
      setIsianCount(10);
      setIsianWeight(1);
      setCType('Uraian');
      setCCount(5);
      setCWeight(2);
    } else {
      setSelectedSubjectId('CUSTOM');
      setCustomSubjectName('');
      setTeacherName(defaultTeacherName || '');
      setPgCount(25);
      setIsianCount(10);
      setCCount(5);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingSubject, activeClass?.id, academicSubjects, defaultTeacherName, isOpen]);

  const selectedAcademicSubject = useMemo(
    () => academicSubjects.find((s) => s.id === selectedSubjectId) || null,
    [academicSubjects, selectedSubjectId]
  );

  const selectedAlreadyAdded = useMemo(() => {
    if (existingSubject || !selectedAcademicSubject) return false;
    return isSubjectAlreadyInSession(selectedAcademicSubject);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingSubject, selectedAcademicSubject, existingSessionSubjects]);

  const isFromEraporCloud = useMemo(
    () => academicSubjects.some((s) => s.isFromAcademicSettings),
    [academicSubjects]
  );

  if (!isOpen) return null;

  const currentConfig: AnalysisQuestionConfig = {
    pgCount: Number(pgCount) || 0,
    pgWeight: Number(pgWeight) || 1,
    isianCount: Number(isianCount) || 0,
    isianWeight: Number(isianWeight) || 1,
    cType,
    cCount: Number(cCount) || 0,
    cWeight: Number(cWeight) || 2,
  };

  const calculatedMaxScore = calculateMaxScore(currentConfig);
  const totalQuestions =
    currentConfig.pgCount + currentConfig.isianCount + currentConfig.cCount;

  const handleSubjectSelect = (subjId: string) => {
    setSelectedSubjectId(subjId);
    if (subjId === 'CUSTOM') {
      setCustomSubjectName('');
    } else {
      const foundInAcademic = academicSubjects.find((s) => s.id === subjId);
      if (foundInAcademic) {
        setCustomSubjectName(foundInAcademic.name);
        setTeacherName(foundInAcademic.teacher || defaultTeacherName || activeClass?.waliKelas || '');
      } else if (activeClass) {
        const found = activeClass.subjects.find((s) => s.id === subjId);
        if (found) {
          setCustomSubjectName(found.name);
          setTeacherName(found.teacher || defaultTeacherName || activeClass.waliKelas || '');
        }
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (totalQuestions === 0) {
      alert('Jumlah soal tidak boleh kosong (minimal harus ada 1 butir soal).');
      return;
    }

    const finalSubjectId =
      selectedSubjectId === 'CUSTOM'
        ? `custom_${Date.now()}`
        : selectedSubjectId || `subj_${Date.now()}`;

    const matchedSubject =
      academicSubjects.find((s) => s.id === selectedSubjectId) ||
      activeClass?.subjects.find((s) => s.id === selectedSubjectId);

    const finalSubjectName =
      customSubjectName.trim() ||
      matchedSubject?.name ||
      'Mata Pelajaran';

    onSave({
      subjectId: finalSubjectId,
      subjectName: finalSubjectName,
      teacherName: teacherName.trim() || defaultTeacherName || '',
      config: currentConfig,
    });
    onClose();
  };

  const categoryLabel =
    selectedAcademicSubject?.category === 'agama'
      ? 'Agama'
      : selectedAcademicSubject?.category === 'mulok'
      ? 'Mulok'
      : 'Umum';

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-slate-900/60 sm:items-center sm:justify-center sm:p-4 backdrop-blur-none sm:backdrop-blur-sm animate-[fadeIn_150ms_ease-out]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-xl h-[100dvh] sm:h-auto sm:max-h-[90dvh] flex flex-col bg-white border-0 sm:border sm:border-slate-200/90 rounded-none sm:rounded-2xl shadow-2xl text-slate-800 overflow-hidden font-sans">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-3.5 sm:px-5 py-2.5 sm:py-3 pt-[max(0.625rem,env(safe-area-inset-top))] border-b border-slate-200/80 bg-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-sky-50 border border-sky-200/80 flex items-center justify-center text-sky-600 shrink-0">
              <Settings2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[13px] sm:text-sm font-bold text-slate-900 tracking-tight truncate">
                {existingSubject ? 'Atur Soal & Bobot' : 'Tambah Mapel Baru'}
              </h3>
              <p className="text-[10.5px] text-slate-500 truncate">
                Atur jumlah soal &amp; bobot penilaian
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3.5 sm:p-5 space-y-3.5 overscroll-contain">
            {/* Pilih Mapel */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Mata Pelajaran
                </label>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200/80 text-[10px] font-semibold text-emerald-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  {isFromEraporCloud ? 'e-Rapor' : 'Daftar Mapel'}
                </span>
              </div>
              <select
                value={selectedSubjectId}
                onChange={(e) => handleSubjectSelect(e.target.value)}
                className="w-full h-10 bg-slate-50 border border-slate-200 focus:border-sky-500 focus:bg-white rounded-xl px-3 text-xs sm:text-[13px] text-slate-800 font-semibold outline-none transition-colors cursor-pointer"
              >
                {academicSubjects.length > 0
                  ? academicSubjects.map((subj) => {
                      const alreadyAdded =
                        !existingSubject && isSubjectAlreadyInSession(subj);
                      return (
                        <option key={subj.id} value={subj.id} className="bg-white text-slate-800">
                          {subj.name}{alreadyAdded ? ' ✓ Sudah ada' : ''}
                        </option>
                      );
                    })
                  : activeClass?.subjects.map((subj) => (
                      <option key={subj.id} value={subj.id} className="bg-white text-slate-800">
                        {subj.name}
                      </option>
                    ))}
                <option value="CUSTOM" className="bg-white text-slate-800 font-semibold">
                  + Tambah Mapel Lain
                </option>
              </select>

              {selectedSubjectId !== 'CUSTOM' && selectedAcademicSubject && (
                <div className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-500 truncate">
                    Guru: <strong className="font-semibold text-slate-700">{teacherName || '-'}</strong>
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-semibold text-slate-600 shrink-0">
                    {categoryLabel}
                  </span>
                </div>
              )}

              {selectedAlreadyAdded && (
                <div className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-1.5 text-[11px] text-amber-900">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Mapel sudah ada. Menyimpan akan memperbarui struktur soal tanpa menghapus nilai.
                  </span>
                </div>
              )}
            </div>

            {selectedSubjectId === 'CUSTOM' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Nama Mapel
                  </label>
                  <input
                    type="text"
                    value={customSubjectName}
                    onChange={(e) => setCustomSubjectName(e.target.value)}
                    placeholder="Contoh: Bahasa Sunda"
                    className="w-full h-9 bg-slate-50 border border-slate-200 focus:border-sky-500 focus:bg-white rounded-xl px-3 text-xs text-slate-800 font-medium outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Guru Pengampu
                  </label>
                  <input
                    type="text"
                    value={teacherName}
                    onChange={(e) => setTeacherName(e.target.value)}
                    placeholder="Nama guru"
                    className="w-full h-9 bg-slate-50 border border-slate-200 focus:border-sky-500 focus:bg-white rounded-xl px-3 text-xs text-slate-800 font-medium outline-none"
                  />
                </div>
              </div>
            )}

            {/* Konfigurasi Butir Soal Grid */}
            <div>
              <h4 className="text-xs font-bold text-slate-800 mb-2 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-sky-600" />
                <span>Jumlah &amp; Bobot Soal</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {/* 1. Pilihan Ganda */}
                <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">Pilihan Ganda</span>
                    <span className="text-[10px] font-semibold text-sky-700 bg-sky-100 border border-sky-200 px-1.5 py-0.5 rounded">
                      PG
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-1 gap-2">
                    <div>
                      <label className="block text-[10.5px] font-medium text-slate-500 mb-1">
                        Jumlah
                      </label>
                      <PillStepper value={pgCount} onChange={setPgCount} min={0} max={100} className="w-full" />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-medium text-slate-500 mb-1">
                        Bobot
                      </label>
                      <PillStepper value={pgWeight} onChange={setPgWeight} min={1} max={20} className="w-full" />
                    </div>
                  </div>
                </div>

                {/* 2. Isian Singkat */}
                <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">Isian Singkat</span>
                    <span className="text-[10px] font-semibold text-amber-700 bg-amber-100 border border-amber-200 px-1.5 py-0.5 rounded">
                      IS
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-1 gap-2">
                    <div>
                      <label className="block text-[10.5px] font-medium text-slate-500 mb-1">
                        Jumlah
                      </label>
                      <PillStepper value={isianCount} onChange={setIsianCount} min={0} max={100} className="w-full" />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-medium text-slate-500 mb-1">
                        Bobot
                      </label>
                      <PillStepper value={isianWeight} onChange={setIsianWeight} min={1} max={20} className="w-full" />
                    </div>
                  </div>
                </div>

                {/* 3. Bagian C */}
                <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-bold text-slate-800 shrink-0">Bagian C</span>
                    <select
                      value={cType}
                      onChange={(e) => setCType(e.target.value as any)}
                      className="bg-white border border-purple-200 text-purple-700 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold outline-none cursor-pointer"
                    >
                      <option value="Uraian">Uraian</option>
                      <option value="Essay">Essay</option>
                      <option value="Menjodohkan">Menjodohkan</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-1 gap-2">
                    <div>
                      <label className="block text-[10.5px] font-medium text-slate-500 mb-1">
                        Jumlah
                      </label>
                      <PillStepper value={cCount} onChange={setCCount} min={0} max={100} className="w-full" />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-medium text-slate-500 mb-1">
                        Bobot Maks.
                      </label>
                      <PillStepper value={cWeight} onChange={setCWeight} min={1} max={50} className="w-full" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Ringkasan Skor Maksimal */}
            <div className="px-3.5 py-2.5 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-800 tabular-nums">
                  Total {totalQuestions} Soal
                </div>
                <p className="text-[10.5px] text-slate-500 truncate">
                  Nilai = (Skor / {calculatedMaxScore}) × 100
                </p>
              </div>
              <div className="text-right shrink-0">
                <span className="text-[10px] text-slate-500 block leading-none">Skor Maks</span>
                <span className="text-lg font-bold text-sky-700 tabular-nums leading-tight">
                  {calculatedMaxScore}
                </span>
              </div>
            </div>
          </div>

          {/* Footer Action Buttons */}
          <div className="px-3.5 sm:px-5 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] bg-white border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-9 sm:h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 font-semibold text-xs cursor-pointer transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              className="h-9 sm:h-10 px-5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 shadow-xs active:scale-[0.99] cursor-pointer transition-all"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Simpan Mapel</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
