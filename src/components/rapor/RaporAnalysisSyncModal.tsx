import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Sparkles,
  Zap,
  FolderUp,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Users,
  Award,
  ArrowRight,
  BookOpen,
  Calendar,
  Layers,
  Loader2,
  Check,
  HelpCircle,
  RefreshCw,
} from 'lucide-react';
import { RaporStsClassData } from '../../types/raporSts';
import { Student } from '../../services/studentStorage';
import { AnalysisSubmissionItem } from '../../types/analysisSubmissionTypes';
import {
  subscribeToAnalysisSubmissions,
  fetchSubmissionsFromSupabase,
  fetchSubmissionPayloadById,
} from '../../services/analysisSubmissionService';
import {
  getAvailableSubmissionsForClass,
  extractSubjectsFromSubmission,
  applySubjectScoresToClassData,
  parseScoresFromAnalysisExcelFile,
  filterAndDeduplicateParsedSubjects,
  AnalysisSyncResult,
} from '../../services/analysisToRaporSyncService';

interface RaporAnalysisSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  classData: RaporStsClassData;
  students: Student[];
  onSyncComplete: (updatedData: RaporStsClassData, result: AnalysisSyncResult) => void;
  allowedSubjectNames?: string[];
  isHomeroom?: boolean;
}

export const RaporAnalysisSyncModal: React.FC<RaporAnalysisSyncModalProps> = ({
  isOpen,
  onClose,
  classData,
  students,
  onSyncComplete,
  allowedSubjectNames,
  isHomeroom,
}) => {
  const [activeMode, setActiveMode] = useState<'cloud' | 'excel'>('cloud');
  const [availableSubmissions, setAvailableSubmissions] = useState<AnalysisSubmissionItem[]>([]);
  const [selectedSubIds, setSelectedSubIds] = useState<string[]>([]);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [syncResult, setSyncResult] = useState<AnalysisSyncResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  // File upload state for Excel import
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const activeSemester: '1' | '2' = classData.config.semester === '2' ? '2' : '1';
  const roleAllowedSubjects = isHomeroom === false ? allowedSubjectNames : undefined;

  // Load available cloud submissions for this class whenever modal opens
  useEffect(() => {
    if (isOpen && classData) {
      setSyncResult(null);
      setErrorMessage(null);
      setUploadedFile(null);

      let hasInitializedSelection = false;
      const updateSubs = () => {
        const subs = getAvailableSubmissionsForClass(
          classData.config.classLevel,
          classData.config.schoolYear,
          {
            semester: activeSemester,
            allowedSubjectNames: roleAllowedSubjects,
          }
        );
        setAvailableSubmissions(subs);
        if (!hasInitializedSelection) {
          hasInitializedSelection = true;
          setSelectedSubIds(subs.map((s) => s.id));
        } else {
          setSelectedSubIds((prev) => {
            const validIds = prev.filter((id) => subs.some((s) => s.id === id));
            return validIds.length > 0 ? validIds : subs.map((s) => s.id);
          });
        }
      };

      updateSubs();
      // Fetch fresh items from Supabase cloud
      void fetchSubmissionsFromSupabase(true).then(() => updateSubs());

      const unsub = subscribeToAnalysisSubmissions(() => {
        updateSubs();
      });
      return () => unsub();
    }
  }, [isOpen, classData, activeSemester, isHomeroom, allowedSubjectNames]);

  if (!isOpen) return null;

  const toggleSelectAll = () => {
    if (selectedSubIds.length === availableSubmissions.length) {
      setSelectedSubIds([]);
    } else {
      setSelectedSubIds(availableSubmissions.map((s) => s.id));
    }
  };

  const toggleSelectSub = (id: string) => {
    setSelectedSubIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Handle Cloud Sync
  const handleSyncCloud = async () => {
    if (selectedSubIds.length === 0) {
      setErrorMessage('Pilih minimal satu mata pelajaran untuk disinkronkan.');
      return;
    }

    setIsProcessing(true);
    setErrorMessage(null);

    try {
      const selectedSubs = availableSubmissions.filter((s) => selectedSubIds.includes(s.id));

      // Ambil payload secara on-demand untuk setoran yang dipilih jika belum ada di memori
      for (const sub of selectedSubs) {
        if (!sub.payload || Object.keys(sub.payload).length === 0) {
          const loaded = await fetchSubmissionPayloadById(sub.id);
          if (loaded) {
            sub.payload = loaded;
          }
        }
      }

      const rawExtractedSubjects = selectedSubs.flatMap((sub) =>
        extractSubjectsFromSubmission(sub, classData.config.classLevel)
      );

      const allExtractedSubjects = filterAndDeduplicateParsedSubjects(
        rawExtractedSubjects,
        roleAllowedSubjects
      );

      if (allExtractedSubjects.length === 0) {
        setErrorMessage(
          'Data nilai pada setoran terpilih tidak ditemukan, kosong, atau tidak sesuai dengan mapel/semester yang diampu.'
        );
        setIsProcessing(false);
        return;
      }

      const result = applySubjectScoresToClassData(classData, allExtractedSubjects, students);

      if (result.syncedSubjects.length === 0) {
        setErrorMessage(
          'Tidak ada mata pelajaran yang cocok dengan daftar mapel e-Rapor kelas ini. Pastikan nama mapel di Analisis sesuai.'
        );
        setIsProcessing(false);
        return;
      }

      setSyncResult(result);
      onSyncComplete(result.updatedClassData, result);
      // Automatically close modal after short delay so user sees feedback and returns to workspace
      setTimeout(() => {
        onClose();
      }, 800);
    } catch (err: any) {
      console.error('Failed to sync analysis data to rapor:', err);
      setErrorMessage(err?.message || 'Terjadi kesalahan saat menyinkronkan data.');
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle Excel File Sync
  const handleSyncExcel = async () => {
    if (!uploadedFile) {
      setErrorMessage('Pilih file Excel Analisis (.xlsx) terlebih dahulu.');
      return;
    }

    setIsProcessing(true);
    setErrorMessage(null);

    try {
      const result = await parseScoresFromAnalysisExcelFile(uploadedFile, classData, students, {
        expectedSemester: activeSemester,
        allowedSubjectNames: roleAllowedSubjects,
      });

      if (result.syncedSubjects.length === 0) {
        setErrorMessage(
          'Gagal membaca nilai dari file Excel. Pastikan file adalah hasil ekspor resmi Analisis Soal untuk mapel dan semester yang sesuai.'
        );
        setIsProcessing(false);
        return;
      }

      setSyncResult(result);
      onSyncComplete(result.updatedClassData, result);
      // Automatically close modal after short delay so user sees feedback and returns to workspace
      setTimeout(() => {
        onClose();
      }, 800);
    } catch (err: any) {
      console.error('Failed to parse Excel file for rapor:', err);
      setErrorMessage(err?.message || 'Gagal memproses file Excel.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-sm animate-[fadeIn_150ms_ease-out]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isProcessing) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5 text-slate-800 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between pb-3 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 text-[#176B45] flex items-center justify-center shadow-xs shrink-0">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  Tarik Nilai dari Analisis Soal
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold border border-emerald-200">
                  Kelas {classData.config.classLevel}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Isi nilai STS &amp; nilai rapor otomatis tanpa ketik satu per satu
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isProcessing}
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer transition-all disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="space-y-4 overflow-y-auto pr-1 flex-1">
          {/* Mode Switcher */}
          {!syncResult && (
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 border border-slate-200 rounded-2xl">
              <button
                type="button"
                onClick={() => {
                  setActiveMode('cloud');
                  setErrorMessage(null);
                }}
                className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  activeMode === 'cloud'
                    ? 'bg-[#176B45] text-white shadow-sm font-bold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <Zap className="w-4 h-4" />
                <span>Ambil dari Server ({availableSubmissions.length} Mapel)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveMode('excel');
                  setErrorMessage(null);
                }}
                className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  activeMode === 'excel'
                    ? 'bg-[#176B45] text-white shadow-sm font-bold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <FolderUp className="w-4 h-4" />
                <span>Unggah File Excel (.xlsx)</span>
              </button>
            </div>
          )}

          {/* Success Result View */}
          {syncResult ? (
            <div className="space-y-4 animate-[fadeIn_200ms_ease-out]">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
                <div className="w-12 h-12 rounded-full bg-white border-2 border-emerald-500 text-emerald-600 mx-auto flex items-center justify-center shadow-sm">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h4 className="text-base font-bold text-slate-900">
                  Nilai Berhasil Masuk ke Rapor!
                </h4>
                <p className="text-xs text-slate-600 max-w-md mx-auto">
                  Berhasil mengisi nilai untuk{' '}
                  <strong className="text-emerald-700">
                    {syncResult.totalStudentsUpdated} Siswa
                  </strong>{' '}
                  pada{' '}
                  <strong className="text-emerald-700">
                    {syncResult.syncedSubjects.length} Mata Pelajaran
                  </strong>
                  .
                </p>
              </div>

              {/* Subject Breakdown Cards */}
              <div className="space-y-2">
                <h5 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Daftar Mapel yang Masuk:
                </h5>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {syncResult.syncedSubjects.map((subj, idx) => (
                    <div
                      key={idx}
                      className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {subj.subjectName}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold">
                          Rata-rata: {subj.averageScore}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>{subj.studentCount} Siswa</span>
                        <span className="text-emerald-700 font-medium">
                          {subj.passedCount} Tuntas &bull; {subj.remedialCount} Remedial
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Automatic rule reminder */}
              <div className="p-3 bg-sky-50 border border-sky-200 rounded-xl text-xs text-sky-800 flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                <span className="leading-relaxed">
                  <strong>Catatan:</strong> Nilai STS dan Nilai Akhir langsung terisi otomatis, sedangkan data Tujuan Pembelajaran (TP) yang sudah ada tetap aman.
                </span>
              </div>
            </div>
          ) : activeMode === 'cloud' ? (
            /* Cloud Submissions List */
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                    Daftar Analisis Kelas {classData.config.classLevel}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                    STS {activeSemester === '2' ? '2 (Genap)' : '1 (Ganjil)'} &bull; {classData.config.schoolYear}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isRefreshing}
                    onClick={async () => {
                      setIsRefreshing(true);
                      await fetchSubmissionsFromSupabase(true);
                      const subs = getAvailableSubmissionsForClass(
                        classData.config.classLevel,
                        classData.config.schoolYear,
                        {
                          semester: activeSemester,
                          allowedSubjectNames: roleAllowedSubjects,
                        }
                      );
                      setAvailableSubmissions(subs);
                      setIsRefreshing(false);
                    }}
                    title="Segarkan data dari server sekolah"
                    className="flex items-center gap-1 text-[11px] text-slate-600 hover:text-slate-900 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-all cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin text-emerald-600' : ''}`} />
                    <span>{isRefreshing ? 'Cek data...' : 'Segarkan'}</span>
                  </button>

                  {availableSubmissions.length > 0 && (
                    <button
                      type="button"
                      onClick={toggleSelectAll}
                      className="text-xs text-[#176B45] hover:text-emerald-800 font-bold cursor-pointer"
                    >
                      {selectedSubIds.length === availableSubmissions.length
                        ? 'Batal Pilih Semua'
                        : 'Pilih Semua'}
                    </button>
                  )}
                </div>
              </div>

              {availableSubmissions.length === 0 ? (
                <div className="p-8 text-center rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <FileSpreadsheet className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-xs text-slate-600">
                    Belum ada kiriman analisis STS{' '}
                    <strong>{activeSemester === '2' ? '2 (Genap)' : '1 (Ganjil)'}</strong>{' '}
                    ({classData.config.schoolYear}) untuk Kelas{' '}
                    <strong>{classData.config.classLevel}</strong>.
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Menu ini khusus menarik nilai jenis STS pada semester aktif (SAS/SAT tidak masuk ke e-Rapor STS).
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {availableSubmissions.map((sub) => {
                    const isSelected = selectedSubIds.includes(sub.id);
                    return (
                      <div
                        key={sub.id}
                        onClick={() => toggleSelectSub(sub.id)}
                        className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                          isSelected
                            ? 'bg-emerald-50/70 border-emerald-400 shadow-xs'
                            : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                              isSelected
                                ? 'bg-[#176B45] border-[#176B45] text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </div>

                          <div className="min-w-0">
                            <h5 className="text-xs font-bold text-slate-900 truncate">
                              {sub.subjectName}
                            </h5>
                            <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                              <span>Guru: {sub.teacherName || 'Guru Mapel'}</span>
                              <span>&bull;</span>
                              <span className="text-[#176B45] font-semibold">
                                {sub.completedStudents} Siswa
                              </span>
                              <span>&bull;</span>
                              <span>KKTP: {sub.kktp || 70}</span>
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600 font-mono">
                            {sub.examType}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* Excel File Dropzone */
            <div className="space-y-3">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                    setUploadedFile(e.dataTransfer.files[0]);
                  }
                }}
                className={`p-6 border-2 border-dashed rounded-2xl text-center space-y-3 transition-colors ${
                  isDragging
                    ? 'border-emerald-500 bg-emerald-50'
                    : 'border-slate-300 bg-slate-50 hover:border-emerald-400'
                }`}
              >
                <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-[#176B45] mx-auto flex items-center justify-center">
                  <FolderUp className="w-6 h-6" />
                </div>
                <div>
                  <h5 className="text-xs font-bold text-slate-900">
                    {uploadedFile ? uploadedFile.name : 'Pilih atau Tarik File Excel Analisis ke Sini'}
                  </h5>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Pakai file .xlsx hasil download dari menu Analisis Soal ya
                  </p>
                </div>

                <label className="inline-block px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 border border-slate-200 shadow-2xs cursor-pointer transition-colors">
                  <span>Pilih File Excel...</span>
                  <input
                    type="file"
                    accept=".xlsx, .xls"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        setUploadedFile(e.target.files[0]);
                      }
                    }}
                  />
                </label>
              </div>
            </div>
          )}

          {/* Error Message */}
          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2 animate-[shake_150ms_ease-in-out]">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-200 shrink-0">
          <button
            type="button"
            disabled={isProcessing}
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 transition-all cursor-pointer disabled:opacity-50"
          >
            {syncResult ? 'Selesai & Tutup' : 'Batal'}
          </button>

          {!syncResult && (
            <button
              type="button"
              disabled={
                isProcessing ||
                (activeMode === 'cloud' && selectedSubIds.length === 0) ||
                (activeMode === 'excel' && !uploadedFile)
              }
              onClick={activeMode === 'cloud' ? handleSyncCloud : handleSyncExcel}
              className="px-5 py-2.5 rounded-xl bg-[#176B45] hover:bg-[#125335] active:scale-95 text-white font-semibold text-xs flex items-center gap-2 shadow-md shadow-[#176B45]/20 transition-all cursor-pointer disabled:opacity-50"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span>Lagi Memasukkan Nilai...</span>
                </>
              ) : (
                <>
                  <Zap className="w-4 h-4" />
                  <span>
                    {activeMode === 'cloud'
                      ? `Tarik & Masukkan Nilai (${selectedSubIds.length} Mapel)`
                      : 'Masukkan Nilai dari Excel'}
                  </span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
