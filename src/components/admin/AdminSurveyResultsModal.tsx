import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Star,
  Users,
  CheckCircle2,
  Clock,
  Search,
  MessageSquare,
  Smartphone,
  Laptop,
  Tablet,
  Copy,
  Check,
  BarChart3,
  Pencil,
  RotateCcw,
  Save,
  ImageDown,
  ListChecks,
  Lock,
  Unlock,
} from 'lucide-react';
import { TeacherUser } from '../../types';
import {
  subscribeToTeachers,
  normalizeTeacherName,
} from '../../services/teacherStorage';
import {
  subscribeToAllTeacherSurveys,
  subscribeToSurveyConfig,
  saveSurveyConfig,
  resetSurveyConfig,
  deleteTeacherSurvey,
  resetAllTeacherSurveys,
  DEFAULT_SURVEY_CONFIG,
  SurveyConfig,
  TeacherSurveyItem,
} from '../../services/teacherSurveyService';
import { AdminSurveyInfographicView } from './AdminSurveyInfographicView';

interface AdminSurveyResultsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type SurveyFilterTab = 'all' | 'submitted' | 'pending';

interface CombinedTeacherSurveyRow {
  key: string;
  teacherId: string;
  name: string;
  roleTitle: string;
  isBlocked: boolean;
  survey: TeacherSurveyItem | null;
}

export const AdminSurveyResultsModal: React.FC<AdminSurveyResultsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [teachers, setTeachers] = useState<TeacherUser[]>([]);
  const [surveys, setSurveys] = useState<TeacherSurveyItem[]>([]);
  const [surveyConfig, setSurveyConfig] = useState<SurveyConfig>(
    DEFAULT_SURVEY_CONFIG
  );
  const [isEditingQuestions, setIsEditingQuestions] = useState(false);
  const [draftConfig, setDraftConfig] = useState<SurveyConfig>(
    DEFAULT_SURVEY_CONFIG
  );
  const [isSavingQuestions, setIsSavingQuestions] = useState(false);
  const [questionNotice, setQuestionNotice] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<SurveyFilterTab>('all');
  const [activeView, setActiveView] = useState<'data' | 'infographic'>('data');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedPending, setCopiedPending] = useState(false);
  const [resetConfirmId, setResetConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showResetAllConfirm, setShowResetAllConfirm] = useState(false);
  const [isResettingAll, setIsResettingAll] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  const questions = surveyConfig.questions;

  useEffect(() => {
    if (!isOpen) return;

    const unsubTeachers = subscribeToTeachers((list) => {
      setTeachers(list);
    });
    const unsubSurveys = subscribeToAllTeacherSurveys((list) => {
      setSurveys(list);
    });
    const unsubConfig = subscribeToSurveyConfig((cfg) => {
      setSurveyConfig(cfg);
    });

    return () => {
      unsubTeachers();
      unsubSurveys();
      unsubConfig();
    };
  }, [isOpen]);

  const combinedRows = useMemo<CombinedTeacherSurveyRow[]>(() => {
    const surveyByTeacherId = new Map<string, TeacherSurveyItem>();
    const surveyByNormalized = new Map<string, TeacherSurveyItem>();

    for (const s of surveys) {
      if (s.teacherId) surveyByTeacherId.set(s.teacherId, s);
      const norm = s.normalizedName || normalizeTeacherName(s.teacherName);
      if (norm && !surveyByNormalized.has(norm)) {
        surveyByNormalized.set(norm, s);
      }
    }

    const matchedSurveyIds = new Set<string>();
    const rows: CombinedTeacherSurveyRow[] = teachers.map((t) => {
      const norm = t.normalizedName || normalizeTeacherName(t.name);
      const matched =
        surveyByTeacherId.get(t.id) ||
        (norm ? surveyByNormalized.get(norm) : undefined) ||
        null;

      if (matched) {
        matchedSurveyIds.add(matched.id);
      }

      return {
        key: t.id,
        teacherId: t.id,
        name: t.name,
        roleTitle: t.roleTitle || 'Guru SDIT AL FIKRI',
        isBlocked: t.status === 'blocked',
        survey: matched,
      };
    });

    // Sertakan respons survei jika guru sudah tidak ada di daftar whitelist
    for (const s of surveys) {
      if (!matchedSurveyIds.has(s.id)) {
        rows.push({
          key: `orphan_${s.id}`,
          teacherId: s.teacherId,
          name: s.teacherName,
          roleTitle: s.roleTitle || 'Guru',
          isBlocked: false,
          survey: s,
        });
      }
    }

    // Urutkan: yang sudah mengisi terbaru dulu, lalu yang belum mengisi alfabetis
    rows.sort((a, b) => {
      if (a.survey && !b.survey) return -1;
      if (!a.survey && b.survey) return 1;
      if (a.survey && b.survey) {
        return (b.survey.submittedAt || '').localeCompare(a.survey.submittedAt || '');
      }
      return a.name.localeCompare(b.name, 'id');
    });

    return rows;
  }, [teachers, surveys]);

  const stats = useMemo(() => {
    const activeTeachers = combinedRows.filter((r) => !r.isBlocked);
    const submitted = activeTeachers.filter((r) => r.survey !== null);
    const pending = activeTeachers.filter((r) => r.survey === null);

    const totalActive = activeTeachers.length;
    const submittedCount = submitted.length;
    const pendingCount = pending.length;
    const participationPct =
      totalActive > 0 ? Math.round((submittedCount / totalActive) * 100) : 0;

    const avgForField = (
      getter: (s: TeacherSurveyItem) => number | undefined
    ): { avg: string; count: number } => {
      const vals = submitted
        .map((r) => (r.survey ? getter(r.survey) : undefined))
        .filter((v): v is number => typeof v === 'number' && v >= 1 && v <= 5);
      if (vals.length === 0) return { avg: '0.0', count: 0 };
      const sum = vals.reduce((acc, v) => acc + v, 0);
      return { avg: (sum / vals.length).toFixed(1), count: vals.length };
    };

    const q1 = avgForField((s) => s.q1Rating);
    const q2 = avgForField((s) => s.q2Rating);
    const q3 = avgForField((s) => s.q3Rating);
    const q4 = avgForField((s) => s.q4Rating);
    const q5Count = submitted.filter(
      (r) => (r.survey?.q5Answer || '').trim().length > 0
    ).length;

    const sumAvg = submitted.reduce((acc, r) => acc + (r.survey?.averageRating || 0), 0);

    return {
      totalActive,
      submittedCount,
      pendingCount,
      participationPct,
      overallAvg: submittedCount > 0 ? (sumAvg / submittedCount).toFixed(2) : '0.0',
      q1Avg: q1.avg,
      q2Avg: q2.avg,
      q3Avg: q3.avg,
      q4Avg: q4.avg,
      q4Count: q4.count,
      q5Count,
      pendingNames: pending.map((p) => p.name),
    };
  }, [combinedRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return combinedRows.filter((row) => {
      if (row.isBlocked && !row.survey) return false;
      if (activeFilter === 'submitted' && !row.survey) return false;
      if (activeFilter === 'pending' && row.survey) return false;

      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.roleTitle.toLowerCase().includes(q) ||
        (row.survey?.q5Answer || '').toLowerCase().includes(q) ||
        (row.survey?.note || '').toLowerCase().includes(q)
      );
    });
  }, [combinedRows, activeFilter, searchQuery]);

  if (!isOpen) return null;

  const formatDate = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  const handleCopyPending = async () => {
    if (stats.pendingNames.length === 0) return;
    const text = `Daftar Guru Belum Mengisi Survei Aplikasi (${stats.pendingNames.length} guru):\n` +
      stats.pendingNames.map((n, i) => `${i + 1}. ${n}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPending(true);
      setTimeout(() => setCopiedPending(false), 2500);
    } catch {
      // Fallback
    }
  };

  const showTempResetNotice = (msg: string) => {
    setResetNotice(msg);
    setTimeout(() => {
      setResetNotice((prev) => (prev === msg ? null : prev));
    }, 5000);
  };

  const handleDeleteSurvey = async (surveyId: string, teacherName: string) => {
    setDeletingId(surveyId);
    try {
      await deleteTeacherSurvey(surveyId);
      setResetConfirmId(null);
      showTempResetNotice(
        `Survei ${teacherName} berhasil direset. Guru tersebut dapat mengisi ulang saat membuka aplikasi.`
      );
    } catch {
      showTempResetNotice('Gagal mereset survei guru. Periksa koneksi internet.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleResetAllSurveys = async () => {
    setIsResettingAll(true);
    try {
      const deleted = await resetAllTeacherSurveys();
      setShowResetAllConfirm(false);
      setResetConfirmId(null);
      showTempResetNotice(
        deleted > 0
          ? `Semua ${deleted} data survei guru berhasil direset. Seluruh guru dapat mengisi ulang.`
          : 'Tidak ada data survei yang perlu direset.'
      );
    } catch {
      showTempResetNotice('Gagal mereset seluruh survei. Periksa koneksi internet.');
    } finally {
      setIsResettingAll(false);
    }
  };

  const handleOpenQuestionEditor = () => {
    setDraftConfig({
      title: surveyConfig.title,
      subtitle: surveyConfig.subtitle,
      isMandatory: surveyConfig.isMandatory !== false,
      questions: surveyConfig.questions.map((q) => ({ ...q })),
    });
    setQuestionNotice(null);
    setIsEditingQuestions(true);
  };

  const handleToggleMandatoryMode = async () => {
    const nextMandatory = !(surveyConfig.isMandatory !== false);
    setIsSavingQuestions(true);
    setQuestionNotice(null);
    try {
      const saved = await saveSurveyConfig({
        ...surveyConfig,
        isMandatory: nextMandatory,
      });
      setSurveyConfig(saved);
      setQuestionNotice(
        nextMandatory
          ? 'Mode Wajib Isi AKTIF: Guru tidak bisa menutup survei sebelum mengisi.'
          : 'Mode Wajib Isi NONAKTIF: Guru dapat menutup sementara lewat tombol Isi Nanti.'
      );
      setTimeout(() => setQuestionNotice(null), 4500);
    } catch {
      setQuestionNotice('Gagal memperbarui mode survei. Periksa koneksi internet.');
    } finally {
      setIsSavingQuestions(false);
    }
  };

  const handleSaveQuestions = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingQuestions(true);
    setQuestionNotice(null);
    try {
      const saved = await saveSurveyConfig(draftConfig);
      setSurveyConfig(saved);
      setIsEditingQuestions(false);
      setQuestionNotice(
        'Judul dan pertanyaan survei berhasil diperbarui dan langsung berlaku untuk guru.'
      );
      setTimeout(() => setQuestionNotice(null), 4000);
    } catch {
      setQuestionNotice('Gagal menyimpan ke server. Periksa koneksi internet.');
    } finally {
      setIsSavingQuestions(false);
    }
  };

  const handleResetDefaultQuestions = async () => {
    setIsSavingQuestions(true);
    try {
      const saved = await resetSurveyConfig();
      setSurveyConfig(saved);
      setDraftConfig({
        title: saved.title,
        subtitle: saved.subtitle,
        isMandatory: saved.isMandatory !== false,
        questions: saved.questions.map((q) => ({ ...q })),
      });
      setIsEditingQuestions(false);
      setQuestionNotice('Judul dan pertanyaan dikembalikan ke teks bawaan (SULINGJEK).');
      setTimeout(() => setQuestionNotice(null), 4000);
    } finally {
      setIsSavingQuestions(false);
    }
  };

  const renderDeviceIcon = (deviceType?: string) => {
    if (deviceType === 'mobile') return <Smartphone className="w-3.5 h-3.5" />;
    if (deviceType === 'tablet') return <Tablet className="w-3.5 h-3.5" />;
    return <Laptop className="w-3.5 h-3.5" />;
  };

  const renderDeviceLabel = (deviceType?: string) => {
    if (deviceType === 'mobile') return 'HP';
    if (deviceType === 'tablet') return 'Tablet';
    return 'Laptop / PC';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center p-0 sm:p-5 bg-slate-900/50 backdrop-blur-none sm:backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-survey-title"
    >
      <div className="w-full sm:max-w-5xl h-[100dvh] sm:h-auto sm:max-h-[92dvh] bg-white border-0 sm:border sm:border-slate-200 rounded-none sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3 sm:py-4 border-b border-slate-200 bg-slate-50/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 shrink-0">
          <div className="flex items-center justify-between gap-2.5 min-w-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                <BarChart3 className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2
                  id="admin-survey-title"
                  className="font-heading text-sm sm:text-lg font-bold text-slate-900 truncate"
                >
                  Hasil Survei Kepuasan Guru ({surveyConfig.title})
                </h2>
                <p className="hidden sm:block text-xs text-slate-500 mt-0.5 truncate">
                  Pantau 5 pertanyaan survei, kelola pertanyaan, dan unduh infografis hasil.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="sm:hidden w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              title="Tutup"
              aria-label="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2 sm:ml-auto">
            <div className="grid grid-cols-2 sm:inline-flex flex-1 sm:flex-initial items-center gap-1 p-1 rounded-xl bg-slate-200/70 border border-slate-200">
              <button
                type="button"
                onClick={() => setActiveView('data')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  activeView === 'data'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ListChecks className="w-3.5 h-3.5" />
                <span>Data Jawaban</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveView('infographic')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  activeView === 'infographic'
                    ? 'bg-white text-emerald-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ImageDown className="w-3.5 h-3.5" />
                <span>Infografis &amp; Download</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="hidden sm:flex p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer shrink-0"
              title="Tutup"
              aria-label="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-5">
          {activeView === 'infographic' ? (
            <AdminSurveyInfographicView
              surveyConfig={surveyConfig}
              surveys={surveys}
              stats={stats}
            />
          ) : (
            <>
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl border border-slate-200 bg-white">
              <p className="text-xs font-medium text-slate-500">Partisipasi Guru</p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-xl font-bold text-slate-900 tabular-nums">
                  {stats.submittedCount} / {stats.totalActive}
                </span>
                <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                  ({stats.participationPct}%)
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 bg-white">
              <p className="text-xs font-medium text-slate-500">Rata-rata Kepuasan</p>
              <div className="mt-1 flex items-center gap-1.5">
                <Star className="w-4 h-4 fill-amber-400 text-amber-500 shrink-0" />
                <span className="text-xl font-bold text-slate-900 tabular-nums">
                  {stats.overallAvg}
                </span>
                <span className="text-xs text-slate-500">/ 5.0</span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-emerald-200/80 bg-emerald-50/40">
              <p className="text-xs font-medium text-emerald-800">Sudah Mengisi</p>
              <div className="mt-1 flex items-center gap-1.5 text-emerald-700">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span className="text-xl font-bold tabular-nums">{stats.submittedCount}</span>
                <span className="text-xs font-medium">Guru</span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-amber-200/80 bg-amber-50/40">
              <p className="text-xs font-medium text-amber-800">Belum Mengisi</p>
              <div className="mt-1 flex items-center gap-1.5 text-amber-700">
                <Clock className="w-4 h-4 shrink-0" />
                <span className="text-xl font-bold tabular-nums">{stats.pendingCount}</span>
                <span className="text-xs font-medium">Guru</span>
              </div>
            </div>
          </div>

          {/* Question Breakdown + Inline Title & Question Editor */}
          <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <h3 className="text-xs font-bold text-slate-800">
                  Judul Popup, Pertanyaan Survei &amp; Rata-rata Skor
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                  Popup aktif:{' '}
                  <strong className="text-slate-700">{surveyConfig.title}</strong> —{' '}
                  {surveyConfig.subtitle}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleMandatoryMode}
                  disabled={isSavingQuestions}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap disabled:opacity-50 ${
                    surveyConfig.isMandatory !== false
                      ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                  title="Atur apakah guru wajib mengisi survei sebelum membuka menu lain"
                >
                  {surveyConfig.isMandatory !== false ? (
                    <>
                      <Lock className="w-3.5 h-3.5 text-amber-700" />
                      <span>Wajib Isi: Aktif</span>
                    </>
                  ) : (
                    <>
                      <Unlock className="w-3.5 h-3.5 text-slate-500" />
                      <span>Wajib Isi: Nonaktif</span>
                    </>
                  )}
                </button>

                {!isEditingQuestions ? (
                  <button
                    type="button"
                    onClick={handleOpenQuestionEditor}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer transition-colors shrink-0 whitespace-nowrap"
                  >
                    <Pencil className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Edit Judul &amp; Pertanyaan</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsEditingQuestions(false)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-600 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Batal</span>
                  </button>
                )}
              </div>
            </div>

            {questionNotice && (
              <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
                {questionNotice}
              </div>
            )}

            {isEditingQuestions ? (
              <form onSubmit={handleSaveQuestions} className="space-y-3">
                {/* Judul & Subjudul Popup Survei */}
                <div className="bg-white border border-slate-200 rounded-xl p-3 grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Judul Popup Survei (Contoh: SULINGJEK)
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      required
                      value={draftConfig.title}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({ ...prev, title: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-900 outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Subjudul Survei
                    </label>
                    <input
                      type="text"
                      maxLength={200}
                      required
                      value={draftConfig.subtitle}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          subtitle: e.target.value,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-800 outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                {/* 5 Pertanyaan Survei */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {draftConfig.questions.map((q, idx) => {
                    const isText = q.type === 'text';
                    return (
                      <div
                        key={q.id}
                        className={`bg-white border border-slate-200 rounded-xl p-3 space-y-2.5 ${
                          isText ? 'md:col-span-2' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-emerald-700">
                            Pertanyaan {idx + 1}
                          </span>
                          <span className="text-[11px] font-medium text-slate-500">
                            {isText ? 'Isian Terbuka (Wajib)' : 'Rating Bintang 1–5'}
                          </span>
                        </div>
                        <div className={isText ? 'grid grid-cols-1 md:grid-cols-2 gap-2.5' : 'space-y-2.5'}>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Judul Singkat
                            </label>
                            <input
                              type="text"
                              maxLength={50}
                              required
                              value={q.shortLabel}
                              onChange={(e) =>
                                setDraftConfig((prev) => ({
                                  ...prev,
                                  questions: prev.questions.map((item, i) =>
                                    i === idx
                                      ? { ...item, shortLabel: e.target.value }
                                      : item
                                  ),
                                }))
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-900 outline-none focus:border-emerald-500"
                            />
                          </div>
                          {isText && (
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Teks Contoh Isian (Placeholder)
                              </label>
                              <input
                                type="text"
                                maxLength={160}
                                value={q.placeholder || ''}
                                onChange={(e) =>
                                  setDraftConfig((prev) => ({
                                    ...prev,
                                    questions: prev.questions.map((item, i) =>
                                      i === idx
                                        ? { ...item, placeholder: e.target.value }
                                        : item
                                    ),
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-800 outline-none focus:border-emerald-500"
                              />
                            </div>
                          )}
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Teks Pertanyaan ke Guru
                          </label>
                          <textarea
                            rows={isText ? 2 : 3}
                            maxLength={240}
                            required
                            value={q.question}
                            onChange={(e) =>
                              setDraftConfig((prev) => ({
                                ...prev,
                                questions: prev.questions.map((item, i) =>
                                  i === idx
                                    ? { ...item, question: e.target.value }
                                    : item
                                ),
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-800 outline-none focus:border-emerald-500 resize-none"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleResetDefaultQuestions}
                    disabled={isSavingQuestions}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-600 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Bawaan</span>
                  </button>

                  <button
                    type="submit"
                    disabled={isSavingQuestions}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSavingQuestions ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {questions.map((q, idx) => {
                  if (q.type === 'text') {
                    return (
                      <div
                        key={q.id}
                        className="sm:col-span-2 bg-white border border-emerald-200/80 rounded-lg p-3 flex flex-col justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-xs font-semibold text-slate-800 truncate">
                              {idx + 1}. {q.shortLabel}
                            </span>
                            <span className="text-xs font-bold text-emerald-700 tabular-nums shrink-0">
                              {stats.q5Count} usulan masuk
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            &ldquo;{q.question}&rdquo;
                          </p>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Pertanyaan isian terbuka — ringkasan jawaban guru tampil pada daftar di bawah &amp; poster infografis.
                        </p>
                      </div>
                    );
                  }

                  const avgStr =
                    q.id === 'q1Rating'
                      ? stats.q1Avg
                      : q.id === 'q2Rating'
                        ? stats.q2Avg
                        : q.id === 'q3Rating'
                          ? stats.q3Avg
                          : stats.q4Avg;
                  const pct = Math.min(100, Math.round((Number(avgStr) / 5) * 100));
                  return (
                    <div
                      key={q.id}
                      className="bg-white border border-slate-200/80 rounded-lg p-3 flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-xs font-semibold text-slate-800 truncate">
                            {idx + 1}. {q.shortLabel}
                          </span>
                          <span className="text-xs font-bold text-amber-700 tabular-nums shrink-0">
                            {avgStr} / 5
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 leading-relaxed">
                          &ldquo;{q.question}&rdquo;
                        </p>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-amber-400 transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Filter Tabs + Search + Copy Pending */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200 self-start">
              <button
                type="button"
                onClick={() => setActiveFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  activeFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Semua ({stats.totalActive})
              </button>
              <button
                type="button"
                onClick={() => setActiveFilter('submitted')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  activeFilter === 'submitted'
                    ? 'bg-white text-emerald-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sudah Mengisi ({stats.submittedCount})
              </button>
              <button
                type="button"
                onClick={() => setActiveFilter('pending')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  activeFilter === 'pending'
                    ? 'bg-white text-amber-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Belum Mengisi ({stats.pendingCount})
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama guru, usulan, atau catatan..."
                  className="w-full pl-8.5 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-emerald-600"
                />
              </div>

              {stats.pendingCount > 0 && (
                <button
                  type="button"
                  onClick={handleCopyPending}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                  title="Salin daftar nama guru yang belum mengisi survei"
                >
                  {copiedPending ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700">Daftar Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-slate-500" />
                      <span>Salin Belum Mengisi</span>
                    </>
                  )}
                </button>
              )}

              {surveys.length > 0 &&
                (showResetAllConfirm ? (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200 shrink-0">
                    <span className="text-[11px] font-semibold text-rose-800 whitespace-nowrap">
                      Yakin reset semua ({surveys.length})?
                    </span>
                    <button
                      type="button"
                      onClick={handleResetAllSurveys}
                      disabled={isResettingAll}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      {isResettingAll ? 'Mereset...' : 'Ya, Reset Semua'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowResetAllConfirm(false)}
                      disabled={isResettingAll}
                      className="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[11px] font-medium cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowResetAllConfirm(true)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-xs font-semibold text-rose-700 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                    title="Reset semua isian survei guru agar seluruh guru dapat mengisi ulang"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Semua</span>
                  </button>
                ))}
            </div>
          </div>

          {resetNotice && (
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
              {resetNotice}
            </div>
          )}

          {/* Teacher Survey List */}
          {filteredRows.length === 0 ? (
            <div className="p-8 text-center rounded-xl border border-slate-200 bg-slate-50">
              <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-600">
                Tidak ada data guru yang sesuai filter.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredRows.map((row) => {
                const s = row.survey;
                return (
                  <div
                    key={row.key}
                    className={`rounded-xl border p-3.5 sm:p-4 transition-colors ${
                      s
                        ? 'bg-white border-slate-200'
                        : 'bg-slate-50/70 border-slate-200/80'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-900">
                            {row.name}
                          </h3>
                          <span className="text-xs text-slate-500">
                            · {row.roleTitle}
                          </span>
                        </div>

                        {s && (
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Sudah Mengisi
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{formatDate(s.submittedAt)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              {renderDeviceIcon(s.deviceType)}
                              {renderDeviceLabel(s.deviceType)}
                            </span>
                          </div>
                        )}
                      </div>

                      {s ? (
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold tabular-nums">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                            <span>{Number(s.averageRating).toFixed(1)}</span>
                          </div>

                          {resetConfirmId === s.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <span className="hidden sm:inline text-[11px] font-semibold text-rose-700">
                                Yakin Reset?
                              </span>
                              <button
                                type="button"
                                onClick={() => handleDeleteSurvey(s.id, row.name)}
                                disabled={deletingId === s.id}
                                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                              >
                                {deletingId === s.id ? 'Mereset...' : 'Ya, Reset'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setResetConfirmId(null)}
                                disabled={deletingId === s.id}
                                className="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[11px] font-medium cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setResetConfirmId(s.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50/50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                              title="Batalkan dan reset survei guru ini agar dapat mengisi ulang"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Reset</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 shrink-0 self-start sm:self-center">
                          <Clock className="w-3.5 h-3.5" />
                          Belum Mengisi
                        </span>
                      )}
                    </div>

                    {s && (
                      <div className="mt-3 pt-3 border-t border-slate-100 space-y-2.5">
                        {/* Rincian nilai 4 pertanyaan bintang */}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span>
                            1. {questions[0]?.shortLabel || 'Tampilan & Menu'}:{' '}
                            <strong className="text-slate-900 tabular-nums">{s.q1Rating}/5</strong>
                          </span>
                          <span>
                            2. {questions[1]?.shortLabel || 'Manfaat Kerja'}:{' '}
                            <strong className="text-slate-900 tabular-nums">{s.q2Rating}/5</strong>
                          </span>
                          <span>
                            3. {questions[2]?.shortLabel || 'Kecepatan & Lancar'}:{' '}
                            <strong className="text-slate-900 tabular-nums">{s.q3Rating}/5</strong>
                          </span>
                          <span>
                            4. {questions[3]?.shortLabel || 'Update & Respon PaJek'}:{' '}
                            <strong className="text-slate-900 tabular-nums">
                              {typeof s.q4Rating === 'number' ? `${s.q4Rating}/5` : '—'}
                            </strong>
                          </span>
                        </div>

                        {/* Usulan Fitur Q5 */}
                        {s.q5Answer && s.q5Answer.trim().length > 0 && (
                          <div className="p-3 rounded-lg bg-emerald-50/60 border border-emerald-200/80 space-y-1">
                            <div className="text-[11px] font-bold text-emerald-800">
                              5. {questions[4]?.shortLabel || 'Usulan Fitur PaJek'}
                            </div>
                            <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-wrap">
                              {s.q5Answer}
                            </p>
                          </div>
                        )}

                        {/* Catatan tambahan guru */}
                        {s.note && s.note.trim().length > 0 ? (
                          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 flex items-start gap-2">
                            <MessageSquare className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                            <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                              {s.note}
                            </p>
                          </div>
                        ) : (
                          (!s.q5Answer || s.q5Answer.trim().length === 0) && (
                            <p className="text-[11px] text-slate-400 italic">
                              Tidak ada usulan atau catatan tambahan.
                            </p>
                          )
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
