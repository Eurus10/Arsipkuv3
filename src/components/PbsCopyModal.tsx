import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Copy,
  Check,
  Search,
  ClipboardList,
  Pin,
  Sparkles,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react';
import {
  type Student,
  subscribeToStudents,
  getStoredStudentsLocal,
  DEFAULT_SCHOOL_NAME,
  cleanNisn,
} from '../services/studentStorage';

interface PbsCopyModalProps {
  isOpen: boolean;
  onClose: () => void;
  schoolsList?: string[];
}

const LOCAL_TEACHER_KEY = 'pbs_manual_teacher_name';

export const PbsCopyModal: React.FC<PbsCopyModalProps> = ({
  isOpen,
  onClose,
  schoolsList = [DEFAULT_SCHOOL_NAME],
}) => {
  const [students, setStudents] = useState<Student[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters & Manual Teacher Input
  const [selectedSchool, setSelectedSchool] = useState<string>('');
  const [selectedClass, setSelectedClass] = useState<string>('');
  const [manualTeacherName, setManualTeacherName] = useState<string>(
    () => localStorage.getItem(LOCAL_TEACHER_KEY) || ''
  );
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Copy Feedback & Persistent Checked Items state
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copiedNameIds, setCopiedNameIds] = useState<Set<string>>(new Set());
  const [copiedNisnIds, setCopiedNisnIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!isOpen) return;

    setIsLoading(true);

    const unsubStudents = subscribeToStudents(
      (data) => {
        setStudents(data);
        setIsLoading(false);
      },
      (err) => {
        console.warn('Gagal memuat data siswa via cloud, menggunakan cache lokal:', err);
        const cached = getStoredStudentsLocal();
        if (cached && cached.length > 0) {
          setStudents(cached);
        }
        setIsLoading(false);
      }
    );

    return () => {
      unsubStudents();
    };
  }, [isOpen]);

  // Handle Manual Teacher Name change with localStorage persistence
  const handleTeacherNameChange = (val: string) => {
    setManualTeacherName(val);
    try {
      localStorage.setItem(LOCAL_TEACHER_KEY, val);
    } catch (e) {
      console.error('Failed to save teacher name to local storage', e);
    }
  };

  // Available classes derived from students list
  const availableClasses = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => {
      if (s.classId) set.add(s.classId.toUpperCase());
    });
    return Array.from(set).sort();
  }, [students]);

  // Filtered Students
  const filteredStudents = useMemo(() => {
    return students.filter((student) => {
      const studentSchool = (student.schoolName || DEFAULT_SCHOOL_NAME).trim().toLowerCase();
      const matchSchool = !selectedSchool || studentSchool === selectedSchool.trim().toLowerCase();

      const matchClass =
        !selectedClass || student.classId.trim().toUpperCase() === selectedClass.trim().toUpperCase();

      const q = searchQuery.trim().toLowerCase();
      const validNisn = cleanNisn(student.nisn) || '';
      const matchQuery =
        !q ||
        student.name.toLowerCase().includes(q) ||
        validNisn.toLowerCase().includes(q) ||
        student.classId.toLowerCase().includes(q);

      return matchSchool && matchClass && matchQuery;
    });
  }, [students, selectedSchool, selectedClass, searchQuery]);

  const handleCopyText = (text: string, key: string, studentId?: string, type?: 'name' | 'nisn') => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);

    if (studentId) {
      if (type === 'name') {
        setCopiedNameIds((prev) => new Set(prev).add(studentId));
      } else if (type === 'nisn') {
        setCopiedNisnIds((prev) => new Set(prev).add(studentId));
      }
    }

    setTimeout(() => {
      setCopiedKey(null);
    }, 2000);
  };

  const handleCopyAllStudentsPbs = () => {
    if (filteredStudents.length === 0) return;
    const lines = filteredStudents.map((s) => {
      const nisnVal = cleanNisn(s.nisn) || '-';
      return `${s.name}\t${nisnVal}`;
    });
    const ids = filteredStudents.map((s) => s.id);
    setCopiedNameIds((prev) => new Set([...prev, ...ids]));
    setCopiedNisnIds((prev) => new Set([...prev, ...ids]));
    handleCopyText(lines.join('\n'), 'all-students-pbs');
  };

  const handleCopyAllStudentNames = () => {
    if (filteredStudents.length === 0) return;
    const lines = filteredStudents.map((s) => s.name);
    const ids = filteredStudents.map((s) => s.id);
    setCopiedNameIds((prev) => new Set([...prev, ...ids]));
    handleCopyText(lines.join('\n'), 'all-students-names');
  };

  const handleCopyAllStudentNisns = () => {
    if (filteredStudents.length === 0) return;
    const lines = filteredStudents.map((s) => cleanNisn(s.nisn) || '-');
    const ids = filteredStudents.map((s) => s.id);
    setCopiedNisnIds((prev) => new Set([...prev, ...ids]));
    handleCopyText(lines.join('\n'), 'all-students-nisns');
  };

  const handleResetMarks = () => {
    setCopiedNameIds(new Set());
    setCopiedNisnIds(new Set());
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 backdrop-blur-sm animate-fade-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl h-[92vh] flex flex-col rounded-[24px] sm:rounded-[28px] bg-white border border-slate-200 shadow-2xl text-slate-800 overflow-hidden animate-scale-up">
        {/* 1. MODAL TOP HEADER */}
        <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-3 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-cyan-50 border border-cyan-200 flex items-center justify-center text-cyan-700 flex-shrink-0 shadow-xs">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight font-heading">
                  Salin Cepat Data Siswa untuk PBS
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-cyan-50 text-cyan-700 border border-cyan-200">
                  Salin Cepat
                </span>
              </div>
              <p className="text-[11px] text-slate-500 hidden sm:block">
                Nama guru tetap nempel di atas. Tinggal gulir ke bawah buat salin nama siswa &amp; NISN satu per satu atau sekaligus.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2. STICKY TOP CONTROL PANEL */}
        <div className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 p-3 sm:p-4 shadow-xs flex-shrink-0 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5 flex-wrap">
            <div className="flex items-center gap-2">
              <Pin className="w-3.5 h-3.5 text-cyan-600" />
              <span className="text-xs font-semibold text-cyan-800 uppercase tracking-wider">
                Filter &amp; Nama Guru (Nempel di Atas)
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {(copiedNameIds.size > 0 || copiedNisnIds.size > 0) && (
                <button
                  type="button"
                  onClick={handleResetMarks}
                  className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold border border-rose-200 flex items-center gap-1 transition-all cursor-pointer mr-1"
                  title="Bersihkan tanda centang yang sudah disalin"
                >
                  <RotateCcw className="w-3 h-3 text-rose-600" />
                  <span>Reset Tanda ({copiedNameIds.size})</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyAllStudentNames}
                disabled={filteredStudents.length === 0}
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold border border-slate-200 flex items-center gap-1 transition-all cursor-pointer disabled:opacity-40 shadow-2xs"
                title="Salin seluruh kolom nama siswa yang tampil"
              >
                {copiedKey === 'all-students-names' ? (
                  <Check className="w-3 h-3 text-emerald-600" />
                ) : (
                  <Copy className="w-3 h-3 text-cyan-600" />
                )}
                <span>{copiedKey === 'all-students-names' ? 'Tersalin!' : 'Salin Semua Nama'}</span>
              </button>

              <button
                type="button"
                onClick={handleCopyAllStudentNisns}
                disabled={filteredStudents.length === 0}
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold border border-slate-200 flex items-center gap-1 transition-all cursor-pointer disabled:opacity-40 shadow-2xs"
                title="Salin seluruh kolom NISN yang tampil"
              >
                {copiedKey === 'all-students-nisns' ? (
                  <Check className="w-3 h-3 text-emerald-600" />
                ) : (
                  <Copy className="w-3 h-3 text-cyan-600" />
                )}
                <span>{copiedKey === 'all-students-nisns' ? 'Tersalin!' : 'Salin Semua NISN'}</span>
              </button>

              <button
                type="button"
                onClick={handleCopyAllStudentsPbs}
                disabled={filteredStudents.length === 0}
                className="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-[11px] font-bold shadow-xs flex items-center gap-1 transition-all cursor-pointer disabled:opacity-40"
                title="Salin Nama + NISN format Excel"
              >
                {copiedKey === 'all-students-pbs' ? (
                  <Check className="w-3 h-3 text-white" />
                ) : (
                  <Sparkles className="w-3 h-3 text-white" />
                )}
                <span>{copiedKey === 'all-students-pbs' ? 'Tersalin!' : 'Salin Nama + NISN'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-3 items-end">
            {/* School Filter */}
            <div className="sm:col-span-3">
              <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                Sekolah
              </label>
              <select
                value={selectedSchool}
                onChange={(e) => setSelectedSchool(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 font-bold focus:outline-none focus:border-cyan-500"
              >
                <option value="">Semua Sekolah ({schoolsList.length})</option>
                {schoolsList.map((sch) => (
                  <option key={sch} value={sch}>
                    {sch}
                  </option>
                ))}
              </select>
            </div>

            {/* Class Filter */}
            <div className="sm:col-span-2">
              <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                Kelas
              </label>
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-cyan-700 font-semibold focus:outline-none focus:border-cyan-500"
              >
                <option value="">Semua Kelas</option>
                {availableClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    Kelas {cls}
                  </option>
                ))}
              </select>
            </div>

            {/* MANUAL Teacher Name Input */}
            <div className="sm:col-span-5">
              <label className="block text-[10px] font-semibold text-amber-700 uppercase tracking-wider mb-1 flex items-center justify-between">
                <span>Nama Guru / Wali Kelas</span>
                <span className="text-[11px] text-slate-500 font-normal">Tersimpan otomatis</span>
              </label>

              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={manualTeacherName}
                    onChange={(e) => handleTeacherNameChange(e.target.value)}
                    placeholder="Ketik nama guru di sini..."
                    className="w-full bg-white border border-amber-300 text-slate-900 placeholder-slate-400 font-semibold rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-amber-500"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => handleCopyText(manualTeacherName, 'teacher-sticky')}
                  disabled={!manualTeacherName.trim()}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer flex-shrink-0 shadow-xs ${
                    copiedKey === 'teacher-sticky'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-amber-400 hover:bg-amber-300 text-slate-950 disabled:opacity-40 disabled:cursor-not-allowed'
                  }`}
                  title="Salin Nama Guru ini untuk di-paste ke PBS"
                >
                  {copiedKey === 'teacher-sticky' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-white" />
                      <span>Tersalin!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-slate-950" />
                      <span>Salin Nama Guru</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Quick Search Student */}
            <div className="sm:col-span-2">
              <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                Cari Siswa
              </label>
              <div className="relative">
                <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Ketik nama..."
                  className="w-full bg-white border border-slate-200 rounded-xl pl-7 pr-2 py-1.5 text-xs text-slate-800 placeholder-slate-400 font-medium focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>
          </div>
        </div>

        {/* 3. SCROLLABLE STUDENTS CONTENT TABLE */}
        <div className="p-3 sm:p-5 flex-1 overflow-y-auto bg-white">
          {isLoading ? (
            <div className="py-16 text-center text-slate-500 text-xs">Sebentar ya, lagi memuat daftar siswa...</div>
          ) : filteredStudents.length === 0 ? (
            <div className="py-16 text-center bg-slate-50 rounded-2xl border border-slate-200 text-slate-500 text-xs">
              Belum ada data siswa yang cocok sama filter kelas atau pencarianmu.
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  Daftar Siswa ({filteredStudents.length} anak)
                </span>
                <span className="text-[11px] text-slate-500 italic">
                  Klik tombol di sebelah kanan buat menyalin cepat
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-semibold tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 w-10 text-center">No</th>
                      <th className="py-2.5 px-4">Nama Siswa</th>
                      <th className="py-2.5 px-4">NISN</th>
                      <th className="py-2.5 px-3 text-center">Kelas</th>
                      <th className="py-2.5 px-3">Sekolah</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredStudents.map((student, idx) => {
                      const nameKey = `student-name-${student.id}`;
                      const nisnKey = `student-nisn-${student.id}`;
                      const displayNisn = cleanNisn(student.nisn);
                      const isNameCopied = copiedNameIds.has(student.id);
                      const isNisnCopied = copiedNisnIds.has(student.id);

                      return (
                        <tr
                          key={student.id}
                          className={`transition-colors ${
                            isNameCopied || isNisnCopied
                              ? 'bg-emerald-50/70 hover:bg-emerald-50'
                              : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td className="py-2.5 px-3 text-center font-bold text-slate-400">
                            {isNameCopied ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" />
                            ) : (
                              idx + 1
                            )}
                          </td>

                          {/* STUDENT NAME */}
                          <td className="py-2.5 px-4 font-bold text-slate-900">
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className={`truncate ${isNameCopied ? 'text-emerald-800' : 'text-slate-900'}`}>
                                  {student.name}
                                </span>
                                {isNameCopied && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                                    <Check className="w-3 h-3 text-emerald-600" />
                                    <span>Sudah Disalin</span>
                                  </span>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => handleCopyText(student.name, nameKey, student.id, 'name')}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer flex-shrink-0 ${
                                  copiedKey === nameKey || isNameCopied
                                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200 hover:bg-emerald-200'
                                    : 'bg-slate-100 hover:bg-cyan-50 text-slate-700 hover:text-cyan-700 border border-slate-200 hover:border-cyan-300'
                                }`}
                                title="Salin nama siswa ini"
                              >
                                {copiedKey === nameKey || isNameCopied ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-600" />
                                    <span>Tersalin</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3 text-cyan-600" />
                                    <span>Salin Nama</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </td>

                          {/* NISN */}
                          <td className="py-2.5 px-4">
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`font-mono font-bold ${
                                    isNisnCopied
                                      ? 'text-emerald-700'
                                      : displayNisn
                                      ? 'text-cyan-700'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  {displayNisn || '-'}
                                </span>
                                {isNisnCopied && (
                                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                )}
                              </div>

                              {displayNisn ? (
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(displayNisn, nisnKey, student.id, 'nisn')}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer flex-shrink-0 ${
                                    copiedKey === nisnKey || isNisnCopied
                                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200 hover:bg-emerald-200'
                                      : 'bg-slate-100 hover:bg-cyan-50 text-slate-700 hover:text-cyan-700 border border-slate-200 hover:border-cyan-300'
                                  }`}
                                  title="Salin NISN siswa ini"
                                >
                                  {copiedKey === nisnKey || isNisnCopied ? (
                                    <>
                                      <Check className="w-3 h-3 text-emerald-600" />
                                      <span>Tersalin</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3 h-3 text-cyan-600" />
                                      <span>Salin NISN</span>
                                    </>
                                  )}
                                </button>
                              ) : (
                                <span className="text-[10px] text-slate-400 italic">Belum ada NISN</span>
                              )}
                            </div>
                          </td>

                          {/* CLASS */}
                          <td className="py-2.5 px-3 text-center">
                            <span className="px-2 py-0.5 rounded-md bg-cyan-50 text-cyan-700 border border-cyan-200 font-semibold text-[11px]">
                              {student.classId}
                            </span>
                          </td>

                          {/* SCHOOL */}
                          <td className="py-2.5 px-3 text-slate-500 text-[11px] truncate max-w-[140px]">
                            {student.schoolName || DEFAULT_SCHOOL_NAME}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* 4. MODAL FOOTER */}
        <div className="px-4 py-3 sm:px-6 sm:py-3.5 border-t border-slate-200 bg-slate-50/80 flex items-center justify-between gap-3 flex-shrink-0">
          <p className="text-[11px] text-slate-500">
            Data yang sudah disalin tinggal langsung ditempel (paste) ke aplikasi PBS atau Excel ya.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-200/80 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
