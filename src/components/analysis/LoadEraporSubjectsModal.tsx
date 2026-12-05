import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Check,
  Layers,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
} from 'lucide-react';
import { MasterClass } from '../../data/masterExamData';
import {
  AnalysisQuestionConfig,
  AnalysisSession,
} from '../../types/analysisTypes';
import {
  AnalysisAcademicSubject,
  getAcademicSubjectsForClass,
  getAcademicSubjectsForClassSync,
} from '../../services/analysis/analysisAcademicBridge';
import { isSameCanonicalSubject } from '../../services/analysis/analysisSubjectAliasing';
import { calculateMaxScore } from '../../services/analysis/analysisCalculationService';
import { PillStepper } from './PillStepper';
import { useModalNavigation } from '../../utils/modalNavigation';

interface LoadEraporSubjectsModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: AnalysisSession;
  activeClass: MasterClass | null;
  onConfirm: (
    items: Array<{
      subjectId: string;
      subjectName: string;
      teacherName?: string;
      config: AnalysisQuestionConfig;
    }>
  ) => void;
}

export const LoadEraporSubjectsModal: React.FC<LoadEraporSubjectsModalProps> = ({
  isOpen,
  onClose,
  session,
  activeClass,
  onConfirm,
}) => {
  const [eraporSubjects, setEraporSubjects] = useState<AnalysisAcademicSubject[]>(() =>
    session.classId ? getAcademicSubjectsForClassSync(session.classId) : []
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showConfigEdit, setShowConfigEdit] = useState(false);

  const [pgCount, setPgCount] = useState<number>(25);
  const [pgWeight, setPgWeight] = useState<number>(1);
  const [isianCount, setIsianCount] = useState<number>(10);
  const [isianWeight, setIsianWeight] = useState<number>(1);
  const [cType, setCType] = useState<'Uraian' | 'Essay' | 'Menjodohkan'>('Uraian');
  const [cCount, setCCount] = useState<number>(5);
  const [cWeight, setCWeight] = useState<number>(2);

  useModalNavigation('load-erapor-subjects', isOpen, onClose);

  const isSubjectAlreadyInSession = (subj: AnalysisAcademicSubject): boolean => {
    return session.subjects.some(
      (es) =>
        es.subjectId === subj.id ||
        es.subjectName.toLowerCase().trim() === subj.name.toLowerCase().trim() ||
        isSameCanonicalSubject(es.subjectName, subj.name)
    );
  };

  useEffect(() => {
    if (!isOpen || !session.classId) return;
    const syncList = getAcademicSubjectsForClassSync(session.classId);
    setEraporSubjects(syncList);

    const missingIds = syncList
      .filter((s) => !isSubjectAlreadyInSession(s))
      .map((s) => s.id);
    setSelectedIds(missingIds);

    getAcademicSubjectsForClass(session.classId).then((fresh) => {
      if (fresh && fresh.length > 0) {
        setEraporSubjects(fresh);
        setSelectedIds(
          fresh.filter((s) => !isSubjectAlreadyInSession(s)).map((s) => s.id)
        );
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, session.classId]);

  const availableSubjects = useMemo(
    () => eraporSubjects.filter((s) => !isSubjectAlreadyInSession(s)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [eraporSubjects, session.subjects]
  );

  const isFromEraporCloud = useMemo(
    () => eraporSubjects.some((s) => s.isFromAcademicSettings),
    [eraporSubjects]
  );

  if (!isOpen) return null;

  const defaultConfig: AnalysisQuestionConfig = {
    pgCount: Number(pgCount) || 0,
    pgWeight: Number(pgWeight) || 1,
    isianCount: Number(isianCount) || 0,
    isianWeight: Number(isianWeight) || 1,
    cType,
    cCount: Number(cCount) || 0,
    cWeight: Number(cWeight) || 2,
  };

  const maxScore = calculateMaxScore(defaultConfig);

  const handleToggle = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleConfirm = () => {
    const itemsToAdd = eraporSubjects
      .filter((s) => selectedIds.includes(s.id) && !isSubjectAlreadyInSession(s))
      .map((s) => ({
        subjectId: s.id,
        subjectName: s.name,
        teacherName: s.teacher || session.teacherName || activeClass?.waliKelas || '',
        config: defaultConfig,
      }));

    if (itemsToAdd.length === 0) {
      onClose();
      return;
    }

    onConfirm(itemsToAdd);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex flex-col bg-slate-900/60 sm:items-center sm:justify-center sm:p-4 backdrop-blur-none sm:backdrop-blur-sm animate-[fadeIn_150ms_ease-out] font-sans"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg h-[100dvh] sm:h-auto sm:max-h-[88dvh] flex flex-col bg-white border-0 sm:border sm:border-slate-200 rounded-none sm:rounded-3xl shadow-2xl text-slate-800 overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 pt-[max(0.875rem,env(safe-area-inset-top))] border-b border-slate-100 bg-slate-50/80 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                Muat Daftar Mapel e-Rapor
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                Kelas {session.className} · {isFromEraporCloud ? 'Tersinkron e-Rapor' : 'Daftar e-Rapor'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-500 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-3.5">
          {/* Quick Select Bar */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">
              Pilih mapel untuk ditambahkan ({selectedIds.length} dipilih)
            </span>
            {availableSubjects.length > 0 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedIds(availableSubjects.map((s) => s.id))}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[11px] font-semibold text-emerald-800 cursor-pointer"
                >
                  Pilih Semua ({availableSubjects.length})
                </button>
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[11px] font-semibold text-slate-600 cursor-pointer"
                  >
                    Kosongkan
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Checklist Mapel */}
          <div className="space-y-2">
            {eraporSubjects.map((subj) => {
              const alreadyAdded = isSubjectAlreadyInSession(subj);
              const isChecked = alreadyAdded || selectedIds.includes(subj.id);

              return (
                <button
                  key={subj.id}
                  type="button"
                  disabled={alreadyAdded}
                  onClick={() => handleToggle(subj.id)}
                  className={`w-full text-left p-3 rounded-2xl border flex items-center justify-between gap-3 transition-all ${
                    alreadyAdded
                      ? 'bg-slate-50 border-slate-200/80 opacity-75 cursor-default'
                      : isChecked
                      ? 'bg-emerald-50/70 border-emerald-400 cursor-pointer'
                      : 'bg-white hover:bg-slate-50 border-slate-200 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        alreadyAdded
                          ? 'bg-emerald-100 border-emerald-300 text-emerald-700'
                          : isChecked
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white border-slate-300'
                      }`}
                    >
                      {isChecked && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                    </div>
                    <div className="min-w-0">
                      <span className="block text-xs sm:text-sm font-semibold text-slate-900 truncate">
                        {subj.name}
                      </span>
                      <span className="block text-[11px] text-slate-500 truncate">
                        {subj.code ? `${subj.code} · ` : ''}
                        {subj.teacher || session.teacherName || 'Wali Kelas'}
                      </span>
                    </div>
                  </div>

                  {alreadyAdded && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10.5px] font-semibold shrink-0">
                      Sudah di Sesi
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Komposisi Soal Default (Collapsible) */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowConfigEdit((v) => !v)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-slate-100/70 transition-colors"
            >
              <div className="min-w-0">
                <span className="block text-xs font-semibold text-slate-800">
                  Komposisi Soal Default
                </span>
                <span className="block text-[11px] text-slate-500 tabular-nums truncate">
                  {pgCount} PG (×{pgWeight}) · {isianCount} Isian (×{isianWeight}) · {cCount} {cType} (×{cWeight}) · Maks {maxScore}
                </span>
              </div>
              {showConfigEdit ? (
                <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
              )}
            </button>

            {showConfigEdit && (
              <div className="px-3.5 pb-3.5 pt-2.5 border-t border-slate-200/80 bg-white grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5 space-y-2">
                  <span className="text-[11px] font-semibold text-slate-800 block">1. PG</span>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Jumlah</label>
                    <PillStepper value={pgCount} onChange={setPgCount} min={0} max={100} className="w-full" />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Bobot</label>
                    <PillStepper value={pgWeight} onChange={setPgWeight} min={1} max={20} className="w-full" />
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5 space-y-2">
                  <span className="text-[11px] font-semibold text-slate-800 block">2. Isian</span>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Jumlah</label>
                    <PillStepper value={isianCount} onChange={setIsianCount} min={0} max={100} className="w-full" />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Bobot</label>
                    <PillStepper value={isianWeight} onChange={setIsianWeight} min={1} max={20} className="w-full" />
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold text-slate-800">3. Bag. C</span>
                    <select
                      value={cType}
                      onChange={(e) => setCType(e.target.value as any)}
                      className="bg-white border border-slate-200 rounded px-1.5 py-0.5 text-[10px] font-semibold text-slate-700"
                    >
                      <option value="Uraian">Uraian</option>
                      <option value="Essay">Essay</option>
                      <option value="Menjodohkan">Menjodohkan</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Jumlah</label>
                    <PillStepper value={cCount} onChange={setCCount} min={0} max={100} className="w-full" />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Bobot</label>
                    <PillStepper value={cWeight} onChange={setCWeight} min={1} max={50} className="w-full" />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-xs cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={handleConfirm}
            className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {availableSubjects.length === 0
                ? 'Semua Mapel Sudah Ada'
                : `Tambahkan ${selectedIds.length} Mapel`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
