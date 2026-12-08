import React, { useState, useEffect } from 'react';
import {
  X,
  Award,
  AlertTriangle,
  Users,
  CreditCard,
  BookOpen,
  HeartPulse,
  Save,
  Trash2,
  Search,
  Plus,
  Check,
  Sparkles,
} from 'lucide-react';
import type { Student } from '../../services/studentStorage';

export interface StudentCriteria {
  // Peringkat & Prestasi
  isRank1To3?: boolean;
  isTop10?: boolean;
  isAchiever?: boolean;
  customRank?: number | null;

  // Hambatan & Perhatian Khusus
  hasLearningIssue?: boolean;
  hasFinancialIssue?: boolean;
  hasMedicalIssue?: boolean;
  needsSeparation?: boolean;
  separateFromStudentIds?: string[];

  // Catatan Khusus Guru
  notes?: string;
}

interface StudentCriteriaModalProps {
  isOpen: boolean;
  student: Student | null;
  allGradeStudents: Student[];
  initialCriteria?: StudentCriteria;
  onSave: (studentId: string, criteria: StudentCriteria) => void;
  onClose: () => void;
}

export const StudentCriteriaModal: React.FC<StudentCriteriaModalProps> = ({
  isOpen,
  student,
  allGradeStudents,
  initialCriteria,
  onSave,
  onClose,
}) => {
  const [criteria, setCriteria] = useState<StudentCriteria>({});
  const [separationSearch, setSeparationSearch] = useState('');
  const [isAddingSeparation, setIsAddingSeparation] = useState(false);

  useEffect(() => {
    if (student && initialCriteria) {
      setCriteria({ ...initialCriteria });
    } else {
      setCriteria({
        isRank1To3: false,
        isTop10: false,
        isAchiever: false,
        customRank: null,
        hasLearningIssue: false,
        hasFinancialIssue: false,
        hasMedicalIssue: false,
        needsSeparation: false,
        separateFromStudentIds: [],
        notes: '',
      });
    }
    setSeparationSearch('');
    setIsAddingSeparation(false);
  }, [student, initialCriteria, isOpen]);

  if (!isOpen || !student) return null;

  // Candidate students for separation (all in same grade except this student)
  const candidateStudents = allGradeStudents.filter((s) => {
    if (s.id === student.id) return false;
    const currentSeparated = criteria.separateFromStudentIds || [];
    if (currentSeparated.includes(s.id)) return false;
    if (!separationSearch.trim()) return true;
    return (
      s.name.toLowerCase().includes(separationSearch.toLowerCase()) ||
      s.classId.toLowerCase().includes(separationSearch.toLowerCase())
    );
  });

  const handleToggleRank1To3 = () => {
    setCriteria((prev) => ({ ...prev, isRank1To3: !prev.isRank1To3 }));
  };

  const handleToggleTop10 = () => {
    setCriteria((prev) => ({ ...prev, isTop10: !prev.isTop10 }));
  };

  const handleToggleAchiever = () => {
    setCriteria((prev) => ({ ...prev, isAchiever: !prev.isAchiever }));
  };

  const handleToggleLearningIssue = () => {
    setCriteria((prev) => ({ ...prev, hasLearningIssue: !prev.hasLearningIssue }));
  };

  const handleToggleFinancialIssue = () => {
    setCriteria((prev) => ({ ...prev, hasFinancialIssue: !prev.hasFinancialIssue }));
  };

  const handleToggleMedicalIssue = () => {
    setCriteria((prev) => ({ ...prev, hasMedicalIssue: !prev.hasMedicalIssue }));
  };

  const handleToggleSeparation = () => {
    setCriteria((prev) => {
      const nextVal = !prev.needsSeparation;
      return {
        ...prev,
        needsSeparation: nextVal,
        separateFromStudentIds: nextVal ? prev.separateFromStudentIds || [] : [],
      };
    });
  };

  const handleAddSeparatedStudent = (targetId: string) => {
    setCriteria((prev) => {
      const current = prev.separateFromStudentIds || [];
      if (current.includes(targetId)) return prev;
      return {
        ...prev,
        needsSeparation: true,
        separateFromStudentIds: [...current, targetId],
      };
    });
    setSeparationSearch('');
    setIsAddingSeparation(false);
  };

  const handleRemoveSeparatedStudent = (targetId: string) => {
    setCriteria((prev) => {
      const current = prev.separateFromStudentIds || [];
      const updated = current.filter((id) => id !== targetId);
      return {
        ...prev,
        separateFromStudentIds: updated,
        needsSeparation: updated.length > 0,
      };
    });
  };

  const handleSave = () => {
    onSave(student.id, criteria);
    onClose();
  };

  const handleReset = () => {
    const emptyCriteria: StudentCriteria = {
      isRank1To3: false,
      isTop10: false,
      isAchiever: false,
      customRank: null,
      hasLearningIssue: false,
      hasFinancialIssue: false,
      hasMedicalIssue: false,
      needsSeparation: false,
      separateFromStudentIds: [],
    };
    setCriteria(emptyCriteria);
    onSave(student.id, emptyCriteria);
    onClose();
  };

  const separatedStudentObjects = (criteria.separateFromStudentIds || [])
    .map((id) => allGradeStudents.find((s) => s.id === id))
    .filter(Boolean) as Student[];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/45 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-slate-900">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-extrabold text-slate-900">{student.name}</h3>
                <span className="text-xs font-semibold text-slate-500">
                  · Kelas {student.classId}
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-0.5">Atur parameter pemerataan prestasi, kendala SPP, dan hambatan</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4.5 custom-scrollbar text-xs bg-slate-50/70">
          {/* SECTION 1: PRESTASI & PERINGKAT */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-extrabold text-amber-700 text-xs tracking-wide">
                <Award className="w-4 h-4 text-amber-600" />
                <span>Prestasi &amp; Peringkat Kelas</span>
              </div>
              <span className="text-[11px] text-amber-700 font-semibold">
                Dibagi Berimbang
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleRank1To3}
                className={`px-3 py-2 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 border text-xs ${
                  criteria.isRank1To3
                    ? 'bg-amber-50 text-amber-800 border-amber-300 shadow-xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                <span>🥇 Peringkat 1-3</span>
                {criteria.isRank1To3 && <Check className="w-3.5 h-3.5 text-amber-600 stroke-[3]" />}
              </button>

              <button
                type="button"
                onClick={handleToggleTop10}
                className={`px-3 py-2 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 border text-xs ${
                  criteria.isTop10
                    ? 'bg-purple-50 text-purple-800 border-purple-300 shadow-xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                <span>🌟 10 Besar</span>
                {criteria.isTop10 && <Check className="w-3.5 h-3.5 text-purple-600 stroke-[3]" />}
              </button>

              <button
                type="button"
                onClick={handleToggleAchiever}
                className={`px-3 py-2 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 border text-xs ${
                  criteria.isAchiever
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300 shadow-xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                <span>🎖️ Juara / Lomba</span>
                {criteria.isAchiever && <Check className="w-3.5 h-3.5 text-emerald-600 stroke-[3]" />}
              </button>
            </div>

            {/* Optional Specific Rank Input */}
            <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
              <span className="text-xs text-slate-500 font-medium">Atau Peringkat Spesifik:</span>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 text-xs font-bold">Ke -</span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={criteria.customRank ?? ''}
                  onChange={(e) =>
                    setCriteria((prev) => ({
                      ...prev,
                      customRank: e.target.value ? parseInt(e.target.value, 10) : null,
                    }))
                  }
                  placeholder="1"
                  className="w-16 bg-white border border-slate-300 focus:border-amber-500 rounded-xl px-2 py-1 text-center font-bold text-amber-700 text-xs outline-none transition-colors"
                />
              </div>
            </div>
          </div>

          {/* SECTION 2: HAMBATAN & PERHATIAN KHUSUS (DIBAGI RATA SEMUA) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-extrabold text-rose-700 text-xs tracking-wide">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                <span>Hambatan &amp; Perhatian Khusus</span>
              </div>
              <span className="text-[11px] text-emerald-700 font-semibold">
                Semua Dibagi Rata
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* KENDALA BIAYA SPP */}
              <button
                type="button"
                onClick={handleToggleFinancialIssue}
                className={`p-3 rounded-xl font-bold transition-all cursor-pointer flex items-center justify-between border text-left text-xs ${
                  criteria.hasFinancialIssue
                    ? 'bg-amber-50 text-amber-900 border-amber-300 shadow-xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${criteria.hasFinancialIssue ? 'bg-amber-500 text-white font-bold' : 'bg-slate-200 text-slate-500'}`}>
                    <CreditCard className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="block text-slate-900 font-bold">Kendala Biaya / SPP</span>
                    <span className="text-[11px] text-slate-500 font-normal">Tunggakan &amp; keringanan</span>
                  </div>
                </div>
                {criteria.hasFinancialIssue && <Check className="w-4 h-4 text-amber-600 stroke-[3]" />}
              </button>

              {/* HAMBATAN BELAJAR */}
              <button
                type="button"
                onClick={handleToggleLearningIssue}
                className={`p-3 rounded-xl font-bold transition-all cursor-pointer flex items-center justify-between border text-left text-xs ${
                  criteria.hasLearningIssue
                    ? 'bg-rose-50 text-rose-900 border-rose-300 shadow-xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${criteria.hasLearningIssue ? 'bg-rose-600 text-white font-bold' : 'bg-slate-200 text-slate-500'}`}>
                    <BookOpen className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="block text-slate-900 font-bold">Hambatan Belajar</span>
                    <span className="text-[11px] text-slate-500 font-normal">Bimbingan ekstra &amp; ABK</span>
                  </div>
                </div>
                {criteria.hasLearningIssue && <Check className="w-4 h-4 text-rose-600 stroke-[3]" />}
              </button>

              {/* PERHATIAN MEDIS */}
              <button
                type="button"
                onClick={handleToggleMedicalIssue}
                className={`p-3 rounded-xl font-bold transition-all cursor-pointer flex items-center justify-between border text-left text-xs ${
                  criteria.hasMedicalIssue
                    ? 'bg-cyan-50 text-cyan-900 border-cyan-300 shadow-xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${criteria.hasMedicalIssue ? 'bg-cyan-600 text-white font-bold' : 'bg-slate-200 text-slate-500'}`}>
                    <HeartPulse className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="block text-slate-900 font-bold">Perhatian Medis</span>
                    <span className="text-[11px] text-slate-500 font-normal">Kondisi fisik khusus</span>
                  </div>
                </div>
                {criteria.hasMedicalIssue && <Check className="w-4 h-4 text-cyan-600 stroke-[3]" />}
              </button>

              {/* PISAH ROMBEL */}
              <button
                type="button"
                onClick={handleToggleSeparation}
                className={`p-3 rounded-xl font-bold transition-all cursor-pointer flex items-center justify-between border text-left text-xs ${
                  criteria.needsSeparation
                    ? 'bg-indigo-50 text-indigo-900 border-indigo-300 shadow-xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${criteria.needsSeparation ? 'bg-indigo-600 text-white font-bold' : 'bg-slate-200 text-slate-500'}`}>
                    <Users className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="block text-slate-900 font-bold">Perlu Dipisah Rombel</span>
                    <span className="text-[11px] text-slate-500 font-normal">Tidak sekelas saat acak</span>
                  </div>
                </div>
                {criteria.needsSeparation && <Check className="w-4 h-4 text-indigo-600 stroke-[3]" />}
              </button>
            </div>

            {/* SEPARATION SELECTOR SUB-SECTION */}
            {criteria.needsSeparation && (
              <div className="mt-3 p-3.5 bg-slate-50 border border-indigo-200 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-800 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    Pisahkan dari siswa berikut (tidak boleh sekelas):
                  </span>
                  {!isAddingSeparation && (
                    <button
                      type="button"
                      onClick={() => setIsAddingSeparation(true)}
                      className="text-xs font-bold px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Pilih Siswa</span>
                    </button>
                  )}
                </div>

                {/* List of currently separated students */}
                <div className="flex flex-wrap gap-1.5">
                  {separatedStudentObjects.length === 0 ? (
                    <p className="text-xs text-slate-500 italic py-1">
                      Belum ada siswa yang dipilih untuk dipisahkan. Tekan &quot;Pilih Siswa&quot; di atas.
                    </p>
                  ) : (
                    separatedStudentObjects.map((sepSt) => (
                      <span
                        key={sepSt.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-800 text-xs font-semibold shadow-xs"
                      >
                        <span>{sepSt.name}</span>
                        <span className="text-[11px] text-indigo-500 font-bold">({sepSt.classId})</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveSeparatedStudent(sepSt.id)}
                          className="hover:text-rose-600 text-slate-400 ml-0.5 cursor-pointer"
                          title="Hapus pemisahan"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))
                  )}
                </div>

                {/* Dropdown / Search picker for adding student */}
                {isAddingSeparation && (
                  <div className="pt-2 border-t border-slate-200 space-y-1.5">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={separationSearch}
                        onChange={(e) => setSeparationSearch(e.target.value)}
                        placeholder="Ketik nama siswa..."
                        autoFocus
                        className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-8.5 pr-3 py-1.5 text-xs outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div className="max-h-32 overflow-y-auto space-y-1 bg-white border border-slate-200 rounded-xl p-1.5 custom-scrollbar">
                      {candidateStudents.length === 0 ? (
                        <p className="text-xs text-slate-400 p-2 text-center italic">Tidak ditemukan siswa</p>
                      ) : (
                        candidateStudents.slice(0, 8).map((cand) => (
                          <button
                            key={cand.id}
                            type="button"
                            onClick={() => handleAddSeparatedStudent(cand.id)}
                            className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-indigo-50 text-slate-700 hover:text-indigo-800 text-xs flex items-center justify-between cursor-pointer transition-colors"
                          >
                            <span className="font-semibold truncate">{cand.name}</span>
                            <span className="text-[11px] text-slate-400 font-bold">Kelas {cand.classId}</span>
                          </button>
                        ))
                      )}
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => setIsAddingSeparation(false)}
                        className="text-xs text-slate-500 hover:text-slate-800 underline cursor-pointer"
                      >
                        Tutup Pencarian
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-white border-t border-slate-200 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Hapus semua tanda kriteria untuk siswa ini"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Reset Kriteria</span>
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs active:scale-95 transition-all cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan Kriteria</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
