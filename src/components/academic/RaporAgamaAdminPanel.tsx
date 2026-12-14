import React, { useEffect, useState } from 'react';
import {
  BookOpenCheck,
  Building2,
  CheckCircle2,
  Database,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Users,
  AlertCircle,
  Copy,
  Check,
  Wifi,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  DEFAULT_RAPOR_AGAMA_MENTORS,
  DEFAULT_RAPOR_AGAMA_SETTINGS,
  RaporAgamaMentorAssignment,
  RaporAgamaSettings,
} from '../../types/raporAgama';
import {
  fetchRaporAgamaMentors,
  fetchRaporAgamaSettings,
  saveRaporAgamaMentors,
  saveRaporAgamaSettings,
  seedDefaultItemsToSupabase,
} from '../../services/raporAgamaService';
import {
  clearStoredRaporAgamaSupabaseConfig,
  getStoredRaporAgamaSupabaseConfig,
  isRaporAgamaSupabaseConfigured,
  normalizeRaporAgamaSupabaseUrl,
  saveStoredRaporAgamaSupabaseConfig,
  syncRaporAgamaSupabaseConfigFromCloud,
  testRaporAgamaSupabaseConnection,
} from '../../services/supabaseRaporAgama';
import {
  RAPOR_AGAMA_GRANT_SQL,
  RAPOR_AGAMA_SCHEMA_SQL,
} from '../../constants/raporAgamaSql';
import { fetchAllTeachers } from '../../services/teacherStorage';
import type { TeacherUser } from '../../types';

interface RaporAgamaAdminPanelProps {
  showNotification?: (message: string, type?: 'success' | 'info') => void;
}

const GRADE_LEVELS = ['1', '2', '3', '4', '5', '6'];
const CLASS_LIST = [
  '1A', '1B', '2A', '2B', '2C', '3A', '3B', '3C',
  '4A', '4B', '5A', '5B', '6A', '6B',
];

export const RaporAgamaAdminPanel: React.FC<RaporAgamaAdminPanelProps> = ({
  showNotification,
}) => {
  const [subTab, setSubTab] = useState<'mentors' | 'identity' | 'supabase'>('mentors');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [teachers, setTeachers] = useState<TeacherUser[]>([]);
  const [mentors, setMentors] = useState<RaporAgamaMentorAssignment[]>(
    DEFAULT_RAPOR_AGAMA_MENTORS
  );
  const [settings, setSettings] = useState<RaporAgamaSettings>(
    DEFAULT_RAPOR_AGAMA_SETTINGS
  );

  // Supabase connection form
  const [sbUrl, setSbUrl] = useState('');
  const [sbKey, setSbKey] = useState('');
  const [showSbKey, setShowSbKey] = useState(false);
  const [sbSource, setSbSource] = useState<'env' | 'storage' | 'none'>('none');
  const [sbTesting, setSbTesting] = useState(false);
  const [sbSeeding, setSbSeeding] = useState(false);
  const [sbTestResult, setSbTestResult] = useState<{
    success: boolean;
    message: string;
    tablesReady?: boolean;
    permissionDenied?: boolean;
  } | null>(null);
  const [copiedSqlHint, setCopiedSqlHint] = useState(false);
  const [copiedFullSql, setCopiedFullSql] = useState(false);
  const [copiedGrantSql, setCopiedGrantSql] = useState(false);

  useEffect(() => {
    const loadAll = async () => {
      setIsLoading(true);
      try {
        await syncRaporAgamaSupabaseConfigFromCloud().catch(() => false);
        const [teacherList, mentorList, loadedSettings] = await Promise.all([
          fetchAllTeachers().catch(() => [] as TeacherUser[]),
          fetchRaporAgamaMentors(),
          fetchRaporAgamaSettings(),
        ]);
        setTeachers(teacherList.filter((t) => t.status === 'active'));
        setMentors(
          mentorList.length > 0 ? mentorList : DEFAULT_RAPOR_AGAMA_MENTORS
        );
        setSettings(loadedSettings);

        const cfg = getStoredRaporAgamaSupabaseConfig();
        setSbUrl(cfg.url);
        setSbKey(cfg.anonKey);
        setSbSource(cfg.source);
      } catch (err) {
        console.error('Failed loading Rapor Agama admin settings:', err);
      } finally {
        setIsLoading(false);
      }
    };
    void loadAll();
  }, []);

  const gradeMentors = GRADE_LEVELS.map((grade) => {
    const found = mentors.find(
      (m) => m.gradeLevel === grade && (!m.classOverride || m.classOverride.trim() === '')
    );
    return (
      found || {
        id: `mentor_grade_${grade}`,
        gradeLevel: grade,
        classOverride: '',
        teacherId: '',
        signatureName: Number(grade) <= 3 ? 'UST. IKSAN FAULIAN' : 'UST. IKHLASUL AMAL',
      }
    );
  });

  const classOverrides = mentors.filter(
    (m) => Boolean(m.classOverride && m.classOverride.trim() !== '')
  );

  const updateGradeMentor = (
    grade: string,
    patch: Partial<RaporAgamaMentorAssignment>
  ) => {
    setMentors((prev) => {
      const idx = prev.findIndex(
        (m) => m.gradeLevel === grade && (!m.classOverride || m.classOverride.trim() === '')
      );
      if (idx >= 0) {
        return prev.map((m, i) => (i === idx ? { ...m, ...patch } : m));
      }
      return [
        ...prev,
        {
          id: `mentor_grade_${grade}`,
          gradeLevel: grade,
          classOverride: '',
          teacherId: '',
          signatureName: '',
          ...patch,
        },
      ];
    });
  };

  const addClassOverride = () => {
    const used = new Set(classOverrides.map((c) => c.classOverride));
    const available = CLASS_LIST.find((c) => !used.has(c)) || '2C';
    const grade = available.replace(/\D/g, '') || '2';
    const newId = `mentor_class_${available}_${Date.now()}`;
    setMentors((prev) => [
      ...prev,
      {
        id: newId,
        gradeLevel: grade,
        classOverride: available,
        teacherId: '',
        signatureName: '',
      },
    ]);
  };

  const updateClassOverride = (
    id: string,
    patch: Partial<RaporAgamaMentorAssignment>
  ) => {
    setMentors((prev) =>
      prev.map((m) => {
        if (m.id !== id) return m;
        const nextClass = patch.classOverride ?? m.classOverride ?? '';
        const nextGrade = nextClass.replace(/\D/g, '') || m.gradeLevel;
        return { ...m, ...patch, gradeLevel: nextGrade };
      })
    );
  };

  const removeClassOverride = (id: string) => {
    setMentors((prev) => prev.filter((m) => m.id !== id));
  };

  const handleSaveMentorsAndSettings = async () => {
    setIsSaving(true);
    try {
      await Promise.all([
        saveRaporAgamaMentors(mentors),
        saveRaporAgamaSettings(settings),
      ]);
      showNotification?.(
        'Pengaturan Pembimbing & Kop Rapor Agama berhasil disimpan.',
        'success'
      );
    } catch (err: any) {
      showNotification?.(
        err?.message || 'Gagal menyimpan pengaturan Rapor Agama.',
        'info'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestAndSaveSupabase = async (e: React.FormEvent) => {
    e.preventDefault();
    setSbTesting(true);
    setSbTestResult(null);
    try {
      const normalizedUrl = normalizeRaporAgamaSupabaseUrl(sbUrl);
      const trimmedKey = sbKey.trim();
      setSbUrl(normalizedUrl);
      setSbKey(trimmedKey);

      const res = await testRaporAgamaSupabaseConnection(normalizedUrl, trimmedKey);
      setSbTestResult(res);

      if (normalizedUrl && trimmedKey && (res.success || res.tablesReady !== undefined)) {
        await saveStoredRaporAgamaSupabaseConfig(normalizedUrl, trimmedKey);
        setSbSource(getStoredRaporAgamaSupabaseConfig().source);
      } else if (normalizedUrl && trimmedKey && !res.success && normalizedUrl.startsWith('https://')) {
        // Save locally & cloud if format valid even if network check returned an error so admin can inspect/retry
        await saveStoredRaporAgamaSupabaseConfig(normalizedUrl, trimmedKey);
        setSbSource(getStoredRaporAgamaSupabaseConfig().source);
      }

      if (res.success && res.tablesReady) {
        const [loadedMentors, loadedSettings] = await Promise.all([
          fetchRaporAgamaMentors(),
          fetchRaporAgamaSettings(),
        ]);
        if (loadedMentors.length > 0) setMentors(loadedMentors);
        setSettings(loadedSettings);
        showNotification?.(
          'Supabase Rapor Agama terhubung dan disinkronkan ke seluruh perangkat.',
          'success'
        );
      } else if (res.success && !res.tablesReady) {
        showNotification?.(
          'Project Supabase terhubung! Silakan jalankan skrip SQL di SQL Editor Supabase Anda.',
          'info'
        );
      }
    } finally {
      setSbTesting(false);
    }
  };

  const handleSeedItems = async () => {
    setSbSeeding(true);
    try {
      await seedDefaultItemsToSupabase();
      setSbTestResult({
        success: true,
        tablesReady: true,
        message:
          'Berhasil memastikan 99 materi bawaan (Tahfidz, Doa, Amaliyah, Surah Pilihan, Hadits) tersimpan di Supabase baru.',
      });
      showNotification?.(
        'Berhasil memastikan 99 materi bawaan (Tahfidz, Doa, Amaliyah, Surah Pilihan, Hadits) tersimpan di Supabase baru.',
        'success'
      );
    } catch (err: any) {
      const errMsg = err?.message || 'Gagal menjalankan seed materi default.';
      const isDenied = errMsg.toLowerCase().includes('permission denied');
      setSbTestResult({
        success: isDenied,
        tablesReady: false,
        permissionDenied: isDenied,
        message: errMsg,
      });
      showNotification?.(errMsg, 'info');
    } finally {
      setSbSeeding(false);
    }
  };

  const handleCopySqlFilename = () => {
    navigator.clipboard?.writeText('supabase_rapor_agama_schema.sql').catch(() => {});
    setCopiedSqlHint(true);
    setTimeout(() => setCopiedSqlHint(false), 2000);
  };

  const handleCopyFullSql = () => {
    navigator.clipboard
      ?.writeText(RAPOR_AGAMA_SCHEMA_SQL)
      .then(() => {
        setCopiedFullSql(true);
        showNotification?.(
          'Skrip SQL lengkap berhasil disalin. Tempel dan Run di SQL Editor Supabase Anda.',
          'success'
        );
        setTimeout(() => setCopiedFullSql(false), 2500);
      })
      .catch(() => {
        showNotification?.('Gagal menyalin otomatis. Gunakan file supabase_rapor_agama_schema.sql.', 'info');
      });
  };

  const handleCopyGrantSql = () => {
    navigator.clipboard
      ?.writeText(RAPOR_AGAMA_GRANT_SQL)
      .then(() => {
        setCopiedGrantSql(true);
        showNotification?.(
          'SQL Perbaikan Izin (GRANT) disalin. Tempel & Run di SQL Editor Supabase, lalu coba Tes Koneksi / Seed lagi.',
          'success'
        );
        setTimeout(() => setCopiedGrantSql(false), 2500);
      })
      .catch(() => {
        showNotification?.('Gagal menyalin otomatis. Salin Skrip SQL Lengkap.', 'info');
      });
  };

  if (isLoading) {
    return (
      <div className="min-h-[360px] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <Loader2 className="w-7 h-7 animate-spin text-emerald-700" />
          <p className="text-xs font-semibold">Memuat konfigurasi Rapor Agama...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Header Toolbar */}
      <div className="flex items-center justify-between gap-3 flex-wrap border-b border-slate-200 pb-4">
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200 flex-wrap">
          <button
            type="button"
            onClick={() => setSubTab('mentors')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'mentors'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Pembimbing Per Jenjang</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('identity')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'identity'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Kop Yayasan &amp; Titimangsa</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('supabase')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'supabase'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>Supabase Rapor Agama</span>
          </button>
        </div>

        {subTab !== 'supabase' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    'Kembalikan penugasan pembimbing & kop ke standar SDIT AL FIKRI?'
                  )
                ) {
                  setMentors(DEFAULT_RAPOR_AGAMA_MENTORS);
                  setSettings(DEFAULT_RAPOR_AGAMA_SETTINGS);
                }
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Default PDF</span>
            </button>

            <button
              type="button"
              onClick={handleSaveMentorsAndSettings}
              disabled={isSaving}
              className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Simpan Perubahan</span>
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: PEMBIMBING PER JENJANG */}
      {subTab === 'mentors' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="flex items-start justify-between gap-4 flex-wrap pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Penugasan Ustadz Pembimbing Per Jenjang (Kelas 1–6)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pembimbing mendapat akses penuh 5 kategori penilaian pada jenjangnya, sedangkan Wali Kelas hanya dapat mengisi Do&apos;a &amp; Hadits.
                </p>
              </div>
              <span className="text-xs font-semibold text-emerald-700">
                Kelas 1–3 &amp; Kelas 4–6
              </span>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-2.5 px-4 font-bold w-24 text-center">Jenjang</th>
                      <th className="py-2.5 px-4 font-bold">Akun Guru Login (Hak Akses)</th>
                      <th className="py-2.5 px-4 font-bold">Nama Cetak Tanda Tangan (PDF)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {gradeMentors.map((item) => (
                      <tr key={item.gradeLevel} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 text-center">
                          <span className="inline-block font-extrabold text-slate-900 tabular-nums">
                            Kelas {item.gradeLevel}
                          </span>
                        </td>
                        <td className="py-2.5 px-4">
                          <select
                            value={item.teacherId || ''}
                            onChange={(e) => {
                              const tid = e.target.value;
                              const picked = teachers.find((t) => t.id === tid);
                              updateGradeMentor(item.gradeLevel, {
                                teacherId: tid,
                                signatureName:
                                  item.signatureName ||
                                  (picked ? picked.name.toUpperCase() : ''),
                              });
                            }}
                            className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:bg-white focus:border-emerald-600 cursor-pointer"
                          >
                            <option value="">
                              -- Cocokkan Otomatis via Nama ({item.signatureName || 'Belum diisi'}) --
                            </option>
                            {teachers.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name} {t.roleTitle ? `(${t.roleTitle})` : ''}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-4">
                          <input
                            type="text"
                            value={item.signatureName}
                            onChange={(e) =>
                              updateGradeMentor(item.gradeLevel, {
                                signatureName: e.target.value,
                              })
                            }
                            placeholder="Contoh: UST. IKSAN FAULIAN"
                            className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:bg-white focus:border-emerald-600"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Optional Class Override Section */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Pengecualian Per Rombel (Opsional)
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Gunakan hanya jika ada 1 rombel tertentu yang dipegang Ustadz Pembimbing berbeda dari jenjangnya.
                </p>
              </div>
              <button
                type="button"
                onClick={addClassOverride}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-700 hover:text-emerald-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Pengecualian Kelas</span>
              </button>
            </div>

            {classOverrides.length > 0 && (
              <div className="space-y-2 pt-2">
                {classOverrides.map((ov) => (
                  <div
                    key={ov.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    <div className="sm:col-span-2">
                      <select
                        value={ov.classOverride || ''}
                        onChange={(e) =>
                          updateClassOverride(ov.id, { classOverride: e.target.value })
                        }
                        className="w-full bg-white border border-slate-200 px-2.5 py-2 rounded-lg text-xs font-bold text-slate-900"
                      >
                        {CLASS_LIST.map((cls) => (
                          <option key={cls} value={cls}>
                            Kelas {cls}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-5">
                      <select
                        value={ov.teacherId || ''}
                        onChange={(e) =>
                          updateClassOverride(ov.id, { teacherId: e.target.value })
                        }
                        className="w-full bg-white border border-slate-200 px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-800"
                      >
                        <option value="">-- Cocokkan via Nama --</option>
                        {teachers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        value={ov.signatureName}
                        onChange={(e) =>
                          updateClassOverride(ov.id, { signatureName: e.target.value })
                        }
                        placeholder="Nama Cetak Pembimbing"
                        className="w-full bg-white border border-slate-200 px-2.5 py-2 rounded-lg text-xs font-bold text-slate-900"
                      />
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => removeClassOverride(ov.id)}
                        className="p-2 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 text-rose-600 cursor-pointer"
                        aria-label="Hapus pengecualian"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: KOP YAYASAN & TITIMANGSA */}
      {subTab === 'identity' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
              <BookOpenCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Kop Yayasan, Kepala Sekolah, &amp; Periode Rapor Agama
              </h3>
              <p className="text-xs text-slate-500">
                Dicetak persis pada header halaman 1 dan kolom tanda tangan halaman 2 ukuran A4.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5">
              <label className="font-bold text-slate-700">Nama Yayasan</label>
              <input
                type="text"
                value={settings.foundationName}
                onChange={(e) =>
                  setSettings({ ...settings, foundationName: e.target.value })
                }
                className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl font-semibold text-slate-900 focus:outline-none focus:bg-white focus:border-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-slate-700">Nama Sekolah Lengkap</label>
              <input
                type="text"
                value={settings.schoolName}
                onChange={(e) =>
                  setSettings({ ...settings, schoolName: e.target.value })
                }
                className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl font-semibold text-slate-900 focus:outline-none focus:bg-white focus:border-emerald-600"
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="font-bold text-slate-700">
                Baris Legalitas (Akte Notaris, NSS, NPSN)
              </label>
              <input
                type="text"
                value={settings.legalLine}
                onChange={(e) =>
                  setSettings({ ...settings, legalLine: e.target.value })
                }
                className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-emerald-600"
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="font-bold text-slate-700">Alamat Kop</label>
              <input
                type="text"
                value={settings.addressLine}
                onChange={(e) =>
                  setSettings({ ...settings, addressLine: e.target.value })
                }
                className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-emerald-600"
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="font-bold text-slate-700">
                Kode Pos, Telepon, &amp; Email
              </label>
              <input
                type="text"
                value={settings.contactLine}
                onChange={(e) =>
                  setSettings({ ...settings, contactLine: e.target.value })
                }
                className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-slate-700">
                Nama Kepala Sekolah (TTD Halaman 2)
              </label>
              <input
                type="text"
                value={settings.headmasterName}
                onChange={(e) =>
                  setSettings({ ...settings, headmasterName: e.target.value })
                }
                className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl font-bold text-slate-900 focus:outline-none focus:bg-white focus:border-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-slate-700">
                Tempat &amp; Tanggal Rapor Agama
              </label>
              <input
                type="text"
                value={settings.reportDatePlace}
                onChange={(e) =>
                  setSettings({ ...settings, reportDatePlace: e.target.value })
                }
                placeholder="Tangerang, 21 Desember 2026"
                className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl font-semibold text-slate-900 focus:outline-none focus:bg-white focus:border-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-slate-700">Tahun Pelajaran Default</label>
              <input
                type="text"
                value={settings.activeSchoolYear}
                onChange={(e) =>
                  setSettings({ ...settings, activeSchoolYear: e.target.value })
                }
                placeholder="2026/2027"
                className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl font-semibold text-slate-900 focus:outline-none focus:bg-white focus:border-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-slate-700">Semester Default</label>
              <select
                value={settings.activeSemester}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    activeSemester: e.target.value === 'Genap' ? 'Genap' : 'Ganjil',
                  })
                }
                className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl font-semibold text-slate-900 focus:outline-none focus:bg-white focus:border-emerald-600 cursor-pointer"
              >
                <option value="Ganjil">I (GANJIL)</option>
                <option value="Genap">II (GENAP)</option>
              </select>
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="font-bold text-slate-700">
                URL Logo Yayasan Kustom{' '}
                <span className="font-normal text-slate-400">
                  (opsional — kosongkan untuk memakai logo Yayasan Daarul Fikri bawaan)
                </span>
              </label>
              <input
                type="url"
                value={settings.logoUrl || ''}
                onChange={(e) =>
                  setSettings({ ...settings, logoUrl: e.target.value })
                }
                placeholder="https://..."
                className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-emerald-600"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SUPABASE RAPOR AGAMA CONNECTION */}
      {subTab === 'supabase' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form
            onSubmit={handleTestAndSaveSupabase}
            className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Koneksi Project Supabase Baru (Rapor Agama)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Terpisah dari database Supabase utama agar data nilai keagamaan terisolasi rapi.
                </p>
              </div>
              <span
                className={`text-xs font-bold px-2.5 py-1 rounded-lg border ${
                  isRaporAgamaSupabaseConfigured()
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
              >
                {isRaporAgamaSupabaseConfigured()
                  ? sbSource === 'env'
                    ? 'Aktif (Env)'
                    : 'Aktif (Konfigurasi UI)'
                  : 'Mode Lokal'}
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700">Project URL Supabase</label>
                <input
                  type="text"
                  value={sbUrl}
                  onChange={(e) => setSbUrl(e.target.value)}
                  placeholder="https://xxxxx.supabase.co"
                  className="w-full bg-slate-50 border border-slate-200 px-3 py-2.5 rounded-xl font-mono text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-emerald-600"
                />
                <p className="text-[11px] text-slate-400">
                  Boleh tempel URL API (`https://xxx.supabase.co`) atau URL dashboard Supabase project Anda.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-slate-700">Anon Public / Publishable Key</label>
                <div className="relative">
                  <input
                    type={showSbKey ? 'text' : 'password'}
                    value={sbKey}
                    onChange={(e) => setSbKey(e.target.value)}
                    placeholder="eyJhbGci... atau sb_publishable_..."
                    className="w-full bg-slate-50 border border-slate-200 pl-3 pr-10 py-2.5 rounded-xl font-mono text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSbKey((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    title={showSbKey ? 'Sembunyikan Key' : 'Tampilkan Key'}
                    aria-label={showSbKey ? 'Sembunyikan Key' : 'Tampilkan Key'}
                  >
                    {showSbKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            {sbTestResult && (
              <div
                className={`p-3 rounded-xl border text-xs flex flex-col gap-2 ${
                  sbTestResult.success && sbTestResult.tablesReady
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : sbTestResult.success
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {sbTestResult.success && sbTestResult.tablesReady ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <p className="font-medium leading-relaxed">{sbTestResult.message}</p>
                </div>
                {sbTestResult.success && !sbTestResult.tablesReady && (
                  <div className="pl-6 flex flex-wrap items-center gap-2">
                    {sbTestResult.permissionDenied && (
                      <button
                        type="button"
                        onClick={handleCopyGrantSql}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedGrantSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedGrantSql ? 'SQL GRANT Tersalin!' : 'Salin SQL Perbaikan Izin (GRANT)'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleCopyFullSql}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                        sbTestResult.permissionDenied
                          ? 'bg-white border border-amber-300 text-amber-900 hover:bg-amber-100'
                          : 'bg-amber-600 hover:bg-amber-700 text-white'
                      }`}
                    >
                      {copiedFullSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedFullSql ? 'Skrip SQL Tersalin!' : 'Salin Skrip SQL Lengkap'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 flex-wrap pt-2">
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={sbTesting}
                  className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {sbTesting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wifi className="w-3.5 h-3.5" />
                  )}
                  <span>Simpan &amp; Tes Koneksi</span>
                </button>

                {isRaporAgamaSupabaseConfigured() && (
                  <button
                    type="button"
                    onClick={handleSeedItems}
                    disabled={sbSeeding}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {sbSeeding ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <BookOpenCheck className="w-3.5 h-3.5" />
                    )}
                    <span>Seed 99 Materi</span>
                  </button>
                )}
              </div>

              {sbSource === 'storage' && (
                <button
                  type="button"
                  onClick={async () => {
                    await clearStoredRaporAgamaSupabaseConfig();
                    const next = getStoredRaporAgamaSupabaseConfig();
                    setSbUrl(next.url);
                    setSbKey(next.anonKey);
                    setSbSource(next.source);
                    setSbTestResult(null);
                  }}
                  className="px-3 py-2 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
                >
                  Hapus Konfigurasi
                </button>
              )}
            </div>
          </form>

          {/* Setup Guide Card */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5 space-y-3 text-xs">
            <h4 className="font-bold text-slate-900">Langkah Setup Supabase Baru</h4>
            <ol className="list-decimal list-inside space-y-2 text-slate-600 leading-relaxed">
              <li>Buat project baru di dashboard Supabase Anda.</li>
              <li>
                Buka <strong>SQL Editor</strong> di Supabase, salin skrip SQL di bawah, lalu klik <strong>Run</strong>.
              </li>
              <li>Salin <strong>Project URL</strong> &amp; <strong>Anon / Publishable Key</strong> dari Project Settings → API.</li>
              <li>Klik <strong>Simpan &amp; Tes Koneksi</strong>. Konfigurasi otomatis tersinkron ke seluruh guru &amp; perangkat.</li>
            </ol>

            <div className="pt-1 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleCopyFullSql}
                className="w-full py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {copiedFullSql ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                <span>{copiedFullSql ? 'Skrip SQL Lengkap Tersalin!' : 'Salin Skrip SQL Lengkap'}</span>
              </button>

              <button
                type="button"
                onClick={handleCopySqlFilename}
                className="inline-flex items-center justify-center gap-1 text-[11px] font-mono text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <span>File: supabase_rapor_agama_schema.sql</span>
                {copiedSqlHint ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
