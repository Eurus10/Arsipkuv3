import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  X,
  Upload,
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  RefreshCw,
  Info,
} from 'lucide-react';
import type { Student } from '../../services/studentStorage';
import {
  parseDaftarNilaiExcelFile,
  rematchImportRowsWithStudents,
  getAllImportTargetOptions,
  getImportTargetFieldLabel,
  normalizeClassId,
  type ImportedExcelParseResult,
  type ImportedColumnDef,
  type MatchedImportRow,
  type ImportTargetField,
  type ImportMergeMode,
} from '../../services/administrasi/daftarNilaiStorageService';

export interface DaftarNilaiImportPayload {
  columns: ImportedColumnDef[];
  rows: MatchedImportRow[];
  mergeMode: ImportMergeMode;
  suggestedNumChapters: number;
  suggestedNumHarian: number;
}

interface DaftarNilaiImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  allStudents: Student[];
  targetStudents: Student[];
  currentClass: string;
  currentSubject: string;
  currentSemester: string;
  currentSchoolYear: string;
  onSwitchContext: (next: {
    classId?: string;
    subjectName?: string;
    semester?: string;
    schoolYear?: string;
  }) => void;
  onApplyImport: (payload: DaftarNilaiImportPayload) => void;
}

export const DaftarNilaiImportModal: React.FC<DaftarNilaiImportModalProps> = ({
  isOpen,
  onClose,
  allStudents,
  targetStudents,
  currentClass,
  currentSubject,
  currentSemester,
  currentSchoolYear,
  onSwitchContext,
  onApplyImport,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedResult, setParsedResult] = useState<ImportedExcelParseResult | null>(null);
  const [columns, setColumns] = useState<ImportedColumnDef[]>([]);
  const [rows, setRows] = useState<MatchedImportRow[]>([]);
  const [mergeMode, setMergeMode] = useState<ImportMergeMode>('fill_empty');
  const [rowFilter, setRowFilter] = useState<'all' | 'review' | 'unmatched' | 'exact'>('all');

  const targetOptions = useMemo(() => getAllImportTargetOptions(), []);

  // Re-run matching automatically if parent updates targetStudents (e.g. after switching class context)
  useEffect(() => {
    if (!parsedResult) return;
    setRows((prevRows) => rematchImportRowsWithStudents(prevRows, targetStudents));
  }, [targetStudents, parsedResult]);

  // Reset modal internal state when closed
  useEffect(() => {
    if (!isOpen) {
      setParseError(null);
      setIsParsing(false);
      setIsDragging(false);
      setParsedResult(null);
      setColumns([]);
      setRows([]);
      setRowFilter('all');
    }
  }, [isOpen]);

  const processFile = async (file: File) => {
    setParseError(null);
    setIsParsing(true);
    try {
      const result = await parseDaftarNilaiExcelFile(file, targetStudents);
      setParsedResult(result);
      setColumns(result.columns);
      setRows(result.rows);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Gagal membaca file Excel. Pastikan format file valid (.xlsx, .xls, .csv).';
      setParseError(message);
    } finally {
      setIsParsing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleColumnMappingChange = (colIndex: number, nextTarget: ImportTargetField) => {
    setColumns((prev) =>
      prev.map((col) => (col.colIndex === colIndex ? { ...col, targetField: nextTarget } : col))
    );
  };

  const handleStudentMatchChange = (rowIdxInArray: number, nextStudentId: string) => {
    setRows((prev) =>
      prev.map((row, idx) => {
        if (idx !== rowIdxInArray) return row;
        return {
          ...row,
          matchedStudentId: nextStudentId || null,
          matchStatus: nextStudentId ? 'exact' : 'unmatched',
          confidence: nextStudentId ? 1 : 0,
        };
      })
    );
  };

  const activeScoreColumns = useMemo(
    () => columns.filter((col) => col.targetField !== 'ignore'),
    [columns]
  );

  const stats = useMemo(() => {
    let exactCount = 0;
    let fuzzyCount = 0;
    let unmatchedCount = 0;
    let matchedCount = 0;
    let warningCells = 0;

    rows.forEach((row) => {
      if (row.matchedStudentId) matchedCount++;
      if (row.matchStatus === 'exact') exactCount++;
      else if (row.matchStatus === 'fuzzy') fuzzyCount++;
      else unmatchedCount++;

      activeScoreColumns.forEach((col) => {
        if (row.cellsByCol[col.colIndex]?.warning) {
          warningCells++;
        }
      });
    });

    return {
      totalRows: rows.length,
      exactCount,
      fuzzyCount,
      unmatchedCount,
      matchedCount,
      warningCells,
    };
  }, [rows, activeScoreColumns]);

  const contextMismatch = useMemo(() => {
    if (!parsedResult) return null;
    const diffs: string[] = [];

    const excelClassNorm = parsedResult.detectedClassId ? normalizeClassId(parsedResult.detectedClassId) : '';
    const activeClassNorm = normalizeClassId(currentClass);
    const classDiffers = Boolean(excelClassNorm && excelClassNorm !== activeClassNorm);

    const subjectDiffers = Boolean(
      parsedResult.detectedSubjectName &&
        parsedResult.detectedSubjectName.trim().toLowerCase() !== currentSubject.trim().toLowerCase()
    );

    const semesterDiffers = Boolean(
      parsedResult.detectedSemester &&
        parsedResult.detectedSemester.toLowerCase() !== currentSemester.toLowerCase()
    );

    if (classDiffers) diffs.push(`Kelas Excel: ${parsedResult.detectedClassId} (aktif: ${currentClass})`);
    if (subjectDiffers) diffs.push(`Mapel Excel: ${parsedResult.detectedSubjectName} (aktif: ${currentSubject})`);
    if (semesterDiffers) diffs.push(`Semester Excel: ${parsedResult.detectedSemester} (aktif: ${currentSemester})`);

    if (diffs.length === 0) return null;

    // Verify if Excel class has students in allStudents
    const excelClassStudentCount = excelClassNorm
      ? allStudents.filter((s) => normalizeClassId(s.classId) === excelClassNorm).length
      : 0;

    return {
      diffs,
      classDiffers,
      subjectDiffers,
      semesterDiffers,
      excelClassNorm,
      excelClassStudentCount,
    };
  }, [parsedResult, currentClass, currentSubject, currentSemester, allStudents]);

  const filteredRowEntries = useMemo(() => {
    return rows
      .map((row, idx) => ({ row, idx }))
      .filter(({ row }) => {
        if (rowFilter === 'review') return row.matchStatus === 'fuzzy' || row.matchStatus === 'unmatched';
        if (rowFilter === 'unmatched') return !row.matchedStudentId;
        if (rowFilter === 'exact') return row.matchStatus === 'exact';
        return true;
      });
  }, [rows, rowFilter]);

  const duplicateStudentIds = useMemo(() => {
    const counts = new Map<string, number>();
    rows.forEach((r) => {
      if (r.matchedStudentId) {
        counts.set(r.matchedStudentId, (counts.get(r.matchedStudentId) || 0) + 1);
      }
    });
    return new Set(
      Array.from(counts.entries())
        .filter(([, count]) => count > 1)
        .map(([id]) => id)
    );
  }, [rows]);

  const computedSuggestedChapters = useMemo(() => {
    let highestIdx = 3;
    activeScoreColumns.forEach((col) => {
      if (col.targetField.startsWith('bab_')) {
        const idx = Number(col.targetField.replace('bab_', ''));
        if (idx > highestIdx) highestIdx = idx;
      }
    });
    return Math.min(8, Math.max(2, highestIdx + 1));
  }, [activeScoreColumns]);

  const computedSuggestedHarian = useMemo(() => {
    let highestIdx = -1;
    activeScoreColumns.forEach((col) => {
      if (col.targetField.startsWith('harian_')) {
        const idx = Number(col.targetField.replace('harian_', ''));
        if (idx > highestIdx) highestIdx = idx;
      }
    });
    return highestIdx >= 0 ? Math.min(8, highestIdx + 1) : 0;
  }, [activeScoreColumns]);

  const handleConfirmApply = () => {
    onApplyImport({
      columns,
      rows,
      mergeMode,
      suggestedNumChapters: computedSuggestedChapters,
      suggestedNumHarian: computedSuggestedHarian,
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-sm">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-5xl max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 truncate">Import Nilai dari Excel</h3>
              <p className="text-xs text-slate-500 truncate">
                Target aktif: Kelas {currentClass} · {currentSubject} · Semester {currentSemester} ({currentSchoolYear})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal import"
            className="w-10 h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-50 space-y-4">
          {!parsedResult ? (
            <div className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-8 sm:p-10 text-center transition-colors cursor-pointer bg-white ${
                  isDragging ? 'border-emerald-500 bg-emerald-50/40' : 'border-slate-300 hover:border-emerald-400'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto mb-3">
                  <Upload className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-slate-900">
                  {isParsing ? 'Sedang membaca dan mencocokkan data Excel...' : 'Pilih atau seret file Excel ke sini'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Mendukung file <span className="font-semibold text-slate-700">.xlsx</span>,{' '}
                  <span className="font-semibold text-slate-700">.xls</span>, atau{' '}
                  <span className="font-semibold text-slate-700">.csv</span> (template Legger atau file Excel buatan sendiri)
                </p>
                <div className="mt-4">
                  <span className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700">
                    Pilih File Excel
                  </span>
                </div>
              </div>

              {parseError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">File tidak dapat diproses</p>
                    <p className="mt-0.5 text-rose-700">{parseError}</p>
                  </div>
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs text-slate-600 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-800">
                  <Info className="w-4 h-4 text-emerald-600" />
                  <span>Bagaimana pencocokan data bekerja?</span>
                </div>
                <ul className="space-y-1 pl-6 list-disc">
                  <li>Sistem otomatis mengenali kolom <b>Nama Siswa / Nama Peserta Didik</b> serta nilai <b>Harian (H1–H8)</b>, <b>BAB 1–8</b>, <b>STS/PTS</b>, dan <b>SAS/PAS</b>.</li>
                  <li>Kolom <b>Nilai Rapor / Rata-Rata / Jumlah</b> pada Excel akan diabaikan otomatis karena sistem menghitung ulang secara langsung.</li>
                  <li>Sebelum diterapkan, Anda dapat memeriksa dan mengubah kecocokan nama siswa maupun pemetaan kolom satu per satu.</li>
                </ul>
              </div>
            </div>
          ) : (
            <>
              {/* File Summary + Reset File */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    File: {parsedResult.fileName} <span className="font-normal text-slate-500">(Sheet: {parsedResult.sheetName})</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    Terbaca {stats.totalRows} baris siswa · {stats.matchedCount} cocok ke Kelas {currentClass} · {stats.fuzzyCount} perlu dicek · {stats.unmatchedCount} belum cocok
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setParsedResult(null);
                    setParseError(null);
                  }}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Ganti File</span>
                </button>
              </div>

              {/* Context Mismatch Alert */}
              {contextMismatch && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 text-xs text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Identitas file Excel berbeda dengan halaman yang sedang dibuka</p>
                      <p className="text-amber-800 mt-0.5">{contextMismatch.diffs.join(' · ')}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onSwitchContext({
                        classId: contextMismatch.classDiffers ? parsedResult.detectedClassId : undefined,
                        subjectName: contextMismatch.subjectDiffers ? parsedResult.detectedSubjectName : undefined,
                        semester: contextMismatch.semesterDiffers ? parsedResult.detectedSemester : undefined,
                        schoolYear: parsedResult.detectedSchoolYear || undefined,
                      })
                    }
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <span>Sesuaikan ke Data Excel</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Warnings summary */}
              {(stats.warningCells > 0 || duplicateStudentIds.size > 0) && (
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 text-xs text-rose-900 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    {stats.warningCells > 0 && (
                      <p>
                        Terdapat <b>{stats.warningCells} sel nilai</b> di luar rentang 0–100 atau berisi teks non-angka (akan disesuaikan/diabaikan).
                      </p>
                    )}
                    {duplicateStudentIds.size > 0 && (
                      <p>
                        Ada <b>{duplicateStudentIds.size} siswa</b> yang dipilih lebih dari sekali pada daftar pencocokan.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Column Mapping & Merge Mode */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900">1. Pemetaan Kolom Nilai</h4>
                    <p className="text-[11px] text-slate-500">Pastikan setiap kolom Excel masuk ke kolom aplikasi yang benar.</p>
                  </div>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setMergeMode('fill_empty')}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        mergeMode === 'fill_empty'
                          ? 'bg-white text-emerald-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Isi yang Kosong Saja
                    </button>
                    <button
                      type="button"
                      onClick={() => setMergeMode('overwrite')}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        mergeMode === 'overwrite'
                          ? 'bg-white text-emerald-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Timpa Semua Nilai
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {columns.map((col) => (
                    <div
                      key={col.colIndex}
                      className={`p-2.5 rounded-xl border ${
                        col.targetField === 'ignore'
                          ? 'border-slate-200 bg-slate-50/70'
                          : 'border-emerald-200 bg-emerald-50/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-xs font-bold text-slate-800 truncate" title={col.headerLabel}>
                          {col.headerLabel}
                        </span>
                        {col.parentLabel && (
                          <span className="text-[10px] text-slate-500 shrink-0">{col.parentLabel}</span>
                        )}
                      </div>
                      <select
                        value={col.targetField}
                        onChange={(e) => handleColumnMappingChange(col.colIndex, e.target.value as ImportTargetField)}
                        className="w-full min-h-[38px] bg-white border border-slate-200 rounded-lg px-2.5 text-xs font-semibold text-slate-800 focus:border-emerald-500 outline-none cursor-pointer"
                      >
                        {targetOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Student Matching Preview */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-3.5 sm:p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900">2. Validasi Pencocokan Nama Siswa ({targetStudents.length} siswa di Kelas {currentClass})</h4>
                    <p className="text-[11px] text-slate-500">Perbaiki siswa yang ditandai kuning/merah sebelum menyimpan nilai.</p>
                  </div>

                  <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                    {[
                      { id: 'all', label: `Semua (${rows.length})` },
                      { id: 'review', label: `Perlu Dicek (${stats.fuzzyCount + stats.unmatchedCount})` },
                      { id: 'unmatched', label: `Belum Cocok (${stats.unmatchedCount})` },
                      { id: 'exact', label: `Cocok (${stats.exactCount})` },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setRowFilter(tab.id as typeof rowFilter)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
                          rowFilter === tab.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Desktop Table Preview */}
                <div className="hidden md:block overflow-x-auto max-h-[320px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 z-10 text-slate-600 font-semibold">
                      <tr>
                        <th className="px-3 py-2.5 w-12 text-center">No</th>
                        <th className="px-3 py-2.5 min-w-[180px]">Nama di Excel</th>
                        <th className="px-3 py-2.5 w-28">Status</th>
                        <th className="px-3 py-2.5 min-w-[220px]">Cocokkan ke Siswa Kelas {currentClass}</th>
                        {activeScoreColumns.map((col) => (
                          <th key={col.colIndex} className="px-2 py-2.5 text-center whitespace-nowrap">
                            {getImportTargetFieldLabel(col.targetField)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredRowEntries.map(({ row, idx }) => {
                        const isDup = Boolean(row.matchedStudentId && duplicateStudentIds.has(row.matchedStudentId));
                        return (
                          <tr key={row.rowIndex} className="hover:bg-slate-50/70">
                            <td className="px-3 py-2 text-center text-slate-500 tabular-nums">{row.excelNo}</td>
                            <td className="px-3 py-2 font-semibold text-slate-800">{row.excelName}</td>
                            <td className="px-3 py-2">
                              {!row.matchedStudentId ? (
                                <span className="text-rose-700 font-semibold">Belum cocok</span>
                              ) : row.matchStatus === 'fuzzy' ? (
                                <span className="text-amber-700 font-semibold tabular-nums">
                                  Mirip ({Math.round(row.confidence * 100)}%)
                                </span>
                              ) : (
                                <span className="text-emerald-700 font-semibold inline-flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Cocok
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2">
                              <select
                                value={row.matchedStudentId || ''}
                                onChange={(e) => handleStudentMatchChange(idx, e.target.value)}
                                className={`w-full min-h-[36px] rounded-lg border px-2 text-xs font-medium outline-none cursor-pointer ${
                                  isDup
                                    ? 'border-rose-400 bg-rose-50 text-rose-900'
                                    : !row.matchedStudentId
                                    ? 'border-rose-300 bg-rose-50/50 text-slate-700'
                                    : row.matchStatus === 'fuzzy'
                                    ? 'border-amber-300 bg-amber-50/40 text-slate-900'
                                    : 'border-slate-200 bg-white text-slate-900'
                                }`}
                              >
                                <option value="">-- Lewati Baris Ini --</option>
                                {targetStudents.map((st) => (
                                  <option key={st.id} value={st.id}>
                                    {st.name}
                                  </option>
                                ))}
                              </select>
                            </td>
                            {activeScoreColumns.map((col) => {
                              const cell = row.cellsByCol[col.colIndex];
                              return (
                                <td
                                  key={col.colIndex}
                                  title={cell?.warning}
                                  className={`px-2 py-2 text-center tabular-nums font-semibold ${
                                    cell?.warning
                                      ? 'text-rose-700 bg-rose-50'
                                      : cell?.parsed !== ''
                                      ? 'text-slate-800'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  {cell?.parsed !== '' && cell?.parsed !== undefined ? cell.parsed : '-'}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Card Preview */}
                <div className="md:hidden divide-y divide-slate-200 max-h-[340px] overflow-y-auto">
                  {filteredRowEntries.map(({ row, idx }) => (
                    <div key={row.rowIndex} className="p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-slate-900">
                            <span className="text-slate-400 tabular-nums mr-1.5">#{row.excelNo}</span>
                            {row.excelName}
                          </p>
                          <p className="text-[11px] mt-0.5">
                            {!row.matchedStudentId ? (
                              <span className="text-rose-700 font-semibold">Belum cocok dengan siswa kelas</span>
                            ) : row.matchStatus === 'fuzzy' ? (
                              <span className="text-amber-700 font-semibold tabular-nums">
                                Kemiripan nama {Math.round(row.confidence * 100)}% — mohon cek
                              </span>
                            ) : (
                              <span className="text-emerald-700 font-semibold">Cocok otomatis</span>
                            )}
                          </p>
                        </div>
                      </div>

                      <select
                        value={row.matchedStudentId || ''}
                        onChange={(e) => handleStudentMatchChange(idx, e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 outline-none"
                      >
                        <option value="">-- Lewati Baris Ini --</option>
                        {targetStudents.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.name}
                          </option>
                        ))}
                      </select>

                      {activeScoreColumns.length > 0 && (
                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 tabular-nums">
                          {activeScoreColumns.map((col) => {
                            const cell = row.cellsByCol[col.colIndex];
                            return (
                              <span key={col.colIndex} className={cell?.warning ? 'text-rose-700 font-semibold' : ''}>
                                {getImportTargetFieldLabel(col.targetField)}:{' '}
                                <b className="text-slate-900">{cell?.parsed !== '' ? cell?.parsed : '-'}</b>
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-white flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <div className="text-xs text-slate-500">
            {parsedResult ? (
              <span className="tabular-nums">
                Siap menerapkan <b className="text-slate-900">{stats.matchedCount} siswa</b> ·{' '}
                <b className="text-slate-900">{activeScoreColumns.length} kolom nilai</b>
              </span>
            ) : (
              <span>Data lama aman; Anda bisa meninjau kecocokan sebelum diterapkan.</span>
            )}
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Batal
            </button>
            {parsedResult && (
              <button
                type="button"
                disabled={stats.matchedCount === 0 || activeScoreColumns.length === 0}
                onClick={handleConfirmApply}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Terapkan Nilai ({stats.matchedCount} Siswa)</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
