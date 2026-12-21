import React, { useState, useEffect } from 'react';
import {
  X,
  Sparkles,
  BookOpen,
  Printer,
  Copy,
  Check,
  Loader2,
  FileSpreadsheet,
  Download,
  Users,
  Eye,
  EyeOff,
  RotateCcw,
  Edit3,
  CheckCircle2,
  HelpCircle,
  Clock,
  HeartHandshake,
  Languages,
  FolderHeart,
  Save,
  Trash2,
  ExternalLink,
} from 'lucide-react';
import { exportLkpdToWord } from '../../services/administrasiWordExportService';
import {
  getLkpdDrafts,
  saveLkpdDraft,
  deleteLkpdDraft,
  SavedLkpdDraft,
  saveFormAutosave,
  getFormAutosave,
} from '../../services/administrasiLocalStorage';

export interface LkpdData {
  identitas: {
    namaSekolah: string;
    judulLkpd: string;
    mataPelajaran: string;
    fase: string;
    kelas: string;
    babMateri: string;
    subMateri: string;
    alokasiWaktu: string;
    tipeAktivitas: string;
  };
  tujuanPembelajaran: string[];
  petunjukBelajar: string[];
  stimulusMateri: {
    judul: string;
    teks: string;
    ceritaAtauKasusKontekstual?: string;
    pertanyaanPemandu?: string[];
    poinPenting: string[];
  };
  aktivitas: Array<{
    nomor: number;
    judul: string;
    instruksi: string;
    formatJawaban: 'tabel' | 'isian' | 'pilihan_alasan' | 'proyek_mini' | 'refleksi';
    tabelData?: {
      kolom: string[];
      baris: string[][];
    };
    soalAtauPertanyaan?: string[];
    ruangJawab: string;
  }>;
  kunciJawabanDanRubrik: {
    panduanGuru: string;
    rubrikPenilaian: Array<{
      aspek: string;
      skor4: string;
      skor3: string;
      skor2: string;
      skor1: string;
    }>;
    kunciJawabanAktivitas: Array<{
      nomor: number;
      jawaban: string;
    }>;
  };
  refleksiDiriSiswa: string[];
}

interface LkpdGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const DAFTAR_MAPEL = [
  'Ilmu Pengetahuan Alam & Sosial (IPAS)',
  'Matematika',
  'Pendidikan Agama Islam & Budi Pekerti (PAI)',
  'Bahasa Indonesia',
  'Pendidikan Pancasila / PKn',
  'Bahasa Inggris',
  'Bahasa Arab',
  'Al-Qur’an Hadits',
  'Akidah Akhlak',
  'Fikih',
  'Seni Rupa & Budaya',
  'PJOK',
];

const OPSI_TIPE_AKTIVITAS = [
  'Kelompok Kolaboratif (4-5 Siswa)',
  'Mandiri / Individu Terarah',
  'Eksplorasi Konsep & Pengamatan Nyata',
  'Diskusi Masalah & Studi Kasus',
];

const OPSI_TINGKAT_KESULITAN = [
  'Sedang & Menantang (Standar)',
  'Mudah & Menyenangkan (Fondasi)',
  'HOTS / Penalaran Tinggi (Tantangan Kritis)',
];

export const LkpdGeneratorModal: React.FC<LkpdGeneratorModalProps> = ({
  isOpen,
  onClose,
}) => {
  // Inputs
  const [tingkatKelas, setTingkatKelas] = useState<string>('4');
  const [mataPelajaran, setMataPelajaran] = useState<string>(DAFTAR_MAPEL[0]);
  const [babMateri, setBabMateri] = useState<string>('');
  const [subMateri, setSubMateri] = useState<string>('');
  const [tipeAktivitas, setTipeAktivitas] = useState<string>(OPSI_TIPE_AKTIVITAS[0]);
  const [tingkatKesulitan, setTingkatKesulitan] = useState<string>(OPSI_TINGKAT_KESULITAN[0]);
  const [alokasiWaktu, setAlokasiWaktu] = useState<string>('30 - 45 Menit');
  const [integrasiKeislaman, setIntegrasiKeislaman] = useState<boolean>(true);
  const [bilingual, setBilingual] = useState<boolean>(false);
  const [petunjukTambahan, setPetunjukTambahan] = useState<string>('');

  // Status & Result
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isExportingWord, setIsExportingWord] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasilLkpd, setHasilLkpd] = useState<LkpdData | null>(null);
  const [tampilkanKunciGuru, setTampilkanKunciGuru] = useState<boolean>(false);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [isEditable, setIsEditable] = useState<boolean>(false);

  // Browser LocalStorage Drafts & Autosave State
  const [draftsList, setDraftsList] = useState<SavedLkpdDraft[]>([]);
  const [showDraftsModal, setShowDraftsModal] = useState<boolean>(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<boolean>(false);
  const [isAutoSaved, setIsAutoSaved] = useState<boolean>(false);

  // Sync drafts and restore autosaved form on modal open
  useEffect(() => {
    if (isOpen) {
      setDraftsList(getLkpdDrafts());
      const savedForm = getFormAutosave<any>('sdit_form_draft_lkpd_v1');
      if (savedForm?.data) {
        const d = savedForm.data;
        if (d.tingkatKelas) setTingkatKelas(d.tingkatKelas);
        if (d.mataPelajaran) setMataPelajaran(d.mataPelajaran);
        if (d.babMateri && !babMateri) setBabMateri(d.babMateri);
        if (d.subMateri && !subMateri) setSubMateri(d.subMateri);
        if (d.tipeAktivitas) setTipeAktivitas(d.tipeAktivitas);
        if (d.tingkatKesulitan) setTingkatKesulitan(d.tingkatKesulitan);
        if (d.alokasiWaktu) setAlokasiWaktu(d.alokasiWaktu);
        if (typeof d.integrasiKeislaman === 'boolean') setIntegrasiKeislaman(d.integrasiKeislaman);
        if (typeof d.bilingual === 'boolean') setBilingual(d.bilingual);
        if (d.petunjukTambahan) setPetunjukTambahan(d.petunjukTambahan);
      }
    }
  }, [isOpen]);

  // Autosave form input whenever relevant fields change
  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      saveFormAutosave('sdit_form_draft_lkpd_v1', {
        tingkatKelas,
        mataPelajaran,
        babMateri,
        subMateri,
        tipeAktivitas,
        tingkatKesulitan,
        alokasiWaktu,
        integrasiKeislaman,
        bilingual,
        petunjukTambahan,
      });
      setIsAutoSaved(true);
      const resetBadge = setTimeout(() => setIsAutoSaved(false), 2000);
      return () => clearTimeout(resetBadge);
    }, 600);
    return () => clearTimeout(timer);
  }, [
    isOpen,
    tingkatKelas,
    mataPelajaran,
    babMateri,
    subMateri,
    tipeAktivitas,
    tingkatKesulitan,
    alokasiWaktu,
    integrasiKeislaman,
    bilingual,
    petunjukTambahan,
  ]);

  if (!isOpen) return null;

  const handleSaveToBrowser = () => {
    if (!hasilLkpd) return;
    try {
      saveLkpdDraft(hasilLkpd);
      setDraftsList(getLkpdDrafts());
      setSaveSuccessMsg(true);
      setTimeout(() => setSaveSuccessMsg(false), 2500);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Gagal menyimpan ke penyimpanan lokal browser.');
    }
  };

  const handleLoadDraft = (draft: SavedLkpdDraft) => {
    setHasilLkpd(draft.lkpdData);
    if (draft.mataPelajaran) setMataPelajaran(draft.mataPelajaran);
    if (draft.kelas) {
      const numOnly = draft.kelas.replace(/[^0-9]/g, '');
      if (numOnly) setTingkatKelas(numOnly);
    }
    if (draft.babMateri) setBabMateri(draft.babMateri);
    if (draft.subMateri) setSubMateri(draft.subMateri);
    setShowDraftsModal(false);
  };

  const handleDeleteDraft = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    deleteLkpdDraft(id);
    setDraftsList(getLkpdDrafts());
  };

  const getFase = (kelasStr: string) => {
    const k = parseInt(kelasStr, 10);
    if (k <= 2) return 'Fase A';
    if (k <= 4) return 'Fase B';
    return 'Fase C';
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!babMateri.trim()) {
      setErrorMessage('Silakan isi Bab atau Topik Materi Pokok LKPD.');
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    const fase = getFase(tingkatKelas);

    try {
      const response = await fetch('/api/evaluation/generate-lkpd', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mataPelajaran,
          kelas: `Kelas ${tingkatKelas}`,
          fase,
          babMateri: babMateri.trim(),
          subMateri: subMateri.trim(),
          tipeAktivitas,
          tingkatKesulitan,
          alokasiWaktu,
          integrasiKeislaman,
          bilingual,
          petunjukTambahan: petunjukTambahan.trim(),
        }),
      });

      const data = await response.json();

      if (data.status === 'ok' && data.lkpd) {
        setHasilLkpd(data.lkpd);
      } else {
        throw new Error(data.message || 'Gagal menyusun LKPD dari server.');
      }
    } catch (err: any) {
      console.error('Error generate LKPD:', err);
      setErrorMessage(
        err?.message ||
          'Terjadi kendala saat menghubungi AI. Silakan coba beberapa saat lagi.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleCopyText = () => {
    if (!hasilLkpd) return;
    const txt = [
      hasilLkpd.identitas.judulLkpd,
      `Mata Pelajaran: ${hasilLkpd.identitas.mataPelajaran} | ${hasilLkpd.identitas.kelas} (${hasilLkpd.identitas.fase})`,
      `Alokasi Waktu : ${hasilLkpd.identitas.alokasiWaktu} | Tipe: ${hasilLkpd.identitas.tipeAktivitas}`,
      ``,
      `TUJUAN PEMBELAJARAN:`,
      hasilLkpd.tujuanPembelajaran.map((t, i) => `  ${i + 1}. ${t}`).join('\n'),
      ``,
      `PETUNJUK BELAJAR:`,
      hasilLkpd.petunjukBelajar.map((p, i) => `  ${i + 1}. ${p}`).join('\n'),
      ``,
      `STIMULUS: ${hasilLkpd.stimulusMateri.judul}`,
      hasilLkpd.stimulusMateri.teks,
      ``,
      ...hasilLkpd.aktivitas.map((act) => {
        return [
          `--- ${act.judul} ---`,
          `Instruksi: ${act.instruksi}`,
          act.soalAtauPertanyaan
            ? act.soalAtauPertanyaan.map((q, idx) => `  ${idx + 1}. ${q}`).join('\n')
            : '',
          ``,
        ].join('\n');
      }),
    ].join('\n');

    navigator.clipboard.writeText(txt);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2500);
  };

  const handleDownloadDoc = async () => {
    if (!hasilLkpd) return;
    setIsExportingWord(true);
    setErrorMessage(null);
    try {
      await exportLkpdToWord(hasilLkpd);
    } catch (err: any) {
      console.error('Error export LKPD ke Word (.docx):', err);
      setErrorMessage(
        'Gagal mengekspor berkas Word: ' +
          (err?.message || 'Terjadi kesalahan pemformatan dokumen.')
      );
    } finally {
      setIsExportingWord(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center p-0 sm:p-4 bg-slate-900/45 backdrop-blur-sm">
      <div className="relative w-full max-w-5xl bg-white border border-slate-200 rounded-none sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col h-[100dvh] sm:h-auto sm:max-h-[92dvh]">
        {/* Header Modal */}
        <div className="relative px-4 sm:px-6 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3.5 sm:py-4 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-600 shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-lg font-extrabold text-slate-900 truncate">
                  Generator LKPD (Lembar Kerja Siswa)
                </h2>
                <span className="hidden sm:inline text-xs font-semibold text-teal-700">
                  · Asisten AI
                </span>
                {isAutoSaved && (
                  <span className="text-xs font-medium text-emerald-700">
                    ✓ Tersimpan
                  </span>
                )}
              </div>
              <p className="hidden sm:block text-xs text-slate-500 mt-0.5">
                Hasilkan lembar kerja siswa interaktif, stimulus kontekstual, rubrik guru, dan format siap cetak.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowDraftsModal(true)}
              className="px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
              title="Buka riwayat draft LKPD tersimpan di browser"
            >
              <FolderHeart className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span className="hidden sm:inline">Draft Tersimpan</span>
              <span>({draftsList.length})</span>
            </button>

            <button
              onClick={onClose}
              className="w-10 h-10 sm:w-8 sm:h-8 rounded-xl sm:rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer"
              title="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Konten Scrollable */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-7 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-5 sm:space-y-6 bg-slate-50/70">
          {!hasilLkpd ? (
            /* FORM INPUT */
            <form onSubmit={handleGenerate} className="space-y-6">
              {/* Box 1: Identitas Mapel & Sasaran */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs">
                <h3 className="text-sm font-bold text-teal-700 flex items-center gap-2">
                  <BookOpen className="w-4 h-4" /> 1. Sasaran Belajar & Mata Pelajaran
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Mata Pelajaran <span className="text-teal-600">*</span>
                    </label>
                    <select
                      value={mataPelajaran}
                      onChange={(e) => setMataPelajaran(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
                    >
                      {DAFTAR_MAPEL.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Kelas & Fase
                    </label>
                    <div className="flex items-center gap-2">
                      <select
                        value={tingkatKelas}
                        onChange={(e) => setTingkatKelas(e.target.value)}
                        className="w-1/2 bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
                      >
                        {[1, 2, 3, 4, 5, 6].map((k) => (
                          <option key={k} value={k}>
                            Kelas {k}
                          </option>
                        ))}
                      </select>
                      <span className="w-1/2 px-3 py-2.5 bg-teal-50 border border-teal-200 rounded-xl text-center text-xs font-bold text-teal-800">
                        {getFase(tingkatKelas)}
                      </span>
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Bab atau Topik Materi Pokok <span className="text-teal-600">*</span>
                    </label>
                    <input
                      type="text"
                      value={babMateri}
                      onChange={(e) => setBabMateri(e.target.value)}
                      placeholder="Contoh: Perubahan Wujud Zat / Sifat-Sifat Cahaya / Mengenal Kalimat Thayyibah"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Sub-Topik / Fokus Aktivitas
                    </label>
                    <input
                      type="text"
                      value={subMateri}
                      onChange={(e) => setSubMateri(e.target.value)}
                      placeholder="Contoh: Mengamati Es Mencair (Opsional)"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
                    />
                  </div>
                </div>
              </div>

              {/* Box 2: Desain Aktivitas & Karakteristik Siswa */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs">
                <h3 className="text-sm font-bold text-teal-700 flex items-center gap-2">
                  <Users className="w-4 h-4" /> 2. Desain Aktivitas Siswa
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Tipe Aktivitas Siswa
                    </label>
                    <select
                      value={tipeAktivitas}
                      onChange={(e) => setTipeAktivitas(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
                    >
                      {OPSI_TIPE_AKTIVITAS.map((tip) => (
                        <option key={tip} value={tip}>
                          {tip}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Tingkat Kesulitan Soal/Aktivitas
                    </label>
                    <select
                      value={tingkatKesulitan}
                      onChange={(e) => setTingkatKesulitan(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
                    >
                      {OPSI_TINGKAT_KESULITAN.map((dif) => (
                        <option key={dif} value={dif}>
                          {dif}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Alokasi Waktu Pengerjaan
                    </label>
                    <div className="relative">
                      <Clock className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                      <input
                        type="text"
                        value={alokasiWaktu}
                        onChange={(e) => setAlokasiWaktu(e.target.value)}
                        placeholder="30 - 45 Menit"
                        className="w-full bg-white border border-slate-300 rounded-xl pl-9 pr-3 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
                      />
                    </div>
                  </div>
                </div>

                {/* Switch Integrasi Islami & Bilingual */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <label className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer hover:border-teal-400 transition-colors">
                    <input
                      type="checkbox"
                      checked={integrasiKeislaman}
                      onChange={(e) => setIntegrasiKeislaman(e.target.checked)}
                      className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500 border-slate-300 accent-teal-600"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <HeartHandshake className="w-3.5 h-3.5 text-emerald-600" />
                        Karakter Islam Terpadu SDIT
                      </div>
                      <p className="text-xs text-slate-500">
                        Sertakan hikmah ketuhanan, adab, dan refleksi kebaikan.
                      </p>
                    </div>
                  </label>

                  <label className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer hover:border-teal-400 transition-colors">
                    <input
                      type="checkbox"
                      checked={bilingual}
                      onChange={(e) => setBilingual(e.target.checked)}
                      className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500 border-slate-300 accent-teal-600"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <Languages className="w-3.5 h-3.5 text-cyan-600" />
                        Terminologi Bilingual
                      </div>
                      <p className="text-xs text-slate-500">
                        Sertakan istilah penting dalam Bahasa Arab atau Inggris.
                      </p>
                    </div>
                  </label>
                </div>

                {/* Catatan Tambahan */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Instruksi Khusus / Tambahan untuk AI
                  </label>
                  <input
                    type="text"
                    value={petunjukTambahan}
                    onChange={(e) => setPetunjukTambahan(e.target.value)}
                    placeholder="Contoh: Sisipkan tabel pengamatan 4 benda konkret di kelas dan soal pemecahan masalah sederhana"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
                  />
                </div>
              </div>

              {errorMessage && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Submit Button */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold transition-all cursor-pointer"
                >
                  Batal
                </button>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-sm flex items-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Menyusun Lembar LKPD AI...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Buat LKPD Sekarang</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            /* PREVIEW DOKUMEN LKPD */
            <div className="space-y-4">
              {/* Toolbar Aksi */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-white border border-slate-200 shadow-xs print:hidden">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setHasilLkpd(null)}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Susun Ulang
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsEditable(!isEditable)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      isEditable
                        ? 'bg-amber-500 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    {isEditable ? 'Mode Edit Aktif' : 'Edit Teks'}
                  </button>

                  {/* Toggle Kunci Guru */}
                  <button
                    type="button"
                    onClick={() => setTampilkanKunciGuru(!tampilkanKunciGuru)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      tampilkanKunciGuru
                        ? 'bg-teal-600 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {tampilkanKunciGuru ? (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Kunci Guru Ditampilkan</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Mode Siswa (Kunci Tersembunyi)</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleSaveToBrowser}
                    className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                    title="Simpan draft LKPD ke penyimpanan lokal browser"
                  >
                    {saveSuccessMsg ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-teal-600" />
                        <span className="text-teal-700">Tersimpan di Browser!</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-3.5 h-3.5 text-teal-600" />
                        <span>Simpan ke Browser</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyText}
                    className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-teal-600" />
                        <span className="text-teal-700">Tersalin!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-slate-500" />
                        <span>Salin Teks</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={isExportingWord}
                    onClick={handleDownloadDoc}
                    className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
                    title="Unduh dokumen resmi LKPD dalam format Microsoft Word (.docx)"
                  >
                    {isExportingWord ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Mengekspor Word...</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-3.5 h-3.5" />
                        <span>Unduh Word (.docx)</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handlePrint}
                    className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Cetak LKPD</span>
                  </button>
                </div>
              </div>

              {/* DOKUMEN CETAK LKPD */}
              <div
                id="printable-lkpd"
                contentEditable={isEditable}
                suppressContentEditableWarning={true}
                className="bg-white text-slate-900 p-6 sm:p-10 rounded-2xl shadow-xl border border-slate-200 print:m-0 print:p-0 print:border-none print:shadow-none font-sans leading-relaxed text-xs sm:text-sm"
              >
                {/* Header LKPD */}
                <div className="text-center border-b-2 border-slate-900 pb-3 mb-5">
                  <p className="text-xs font-black uppercase text-teal-900 tracking-wider">
                    {hasilLkpd.identitas.namaSekolah}
                  </p>
                  <h1 className="text-sm sm:text-base font-black tracking-wide uppercase text-slate-900 mt-0.5">
                    {hasilLkpd.identitas.judulLkpd}
                  </h1>
                  <p className="text-xs text-slate-600 mt-1">
                    Mata Pelajaran: <strong>{hasilLkpd.identitas.mataPelajaran}</strong> | {hasilLkpd.identitas.kelas} ({hasilLkpd.identitas.fase}) | Alokasi Waktu: {hasilLkpd.identitas.alokasiWaktu}
                  </p>
                </div>

                {/* Kotak Identitas Siswa / Kelompok */}
                <div className="border border-slate-400 rounded-lg p-3 mb-5 grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50/50">
                  <div>
                    <span className="font-bold text-slate-800">Nama Anggota / Siswa:</span>
                    <div className="mt-1 space-y-1 text-xs text-slate-600">
                      <div className="border-b border-dotted border-slate-400 pb-0.5">
                        1. ............................................................................
                      </div>
                      <div className="border-b border-dotted border-slate-400 pb-0.5">
                        2. ............................................................................
                      </div>
                      <div className="border-b border-dotted border-slate-400 pb-0.5">
                        3. ............................................................................
                      </div>
                      <div className="border-b border-dotted border-slate-400 pb-0.5">
                        4. ............................................................................
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col justify-between">
                    <div className="space-y-1.5 text-xs text-slate-800">
                      <div>
                        <strong>Kelas / No. Presensi : </strong>
                        <span>{hasilLkpd.identitas.kelas} / ................</span>
                      </div>
                      <div>
                        <strong>Hari / Tanggal : </strong>
                        <span>................................................</span>
                      </div>
                      <div>
                        <strong>Tipe Aktivitas : </strong>
                        <span>{hasilLkpd.identitas.tipeAktivitas}</span>
                      </div>
                    </div>

                    <div className="border border-slate-400 rounded p-1.5 text-center mt-2 bg-white">
                      <span className="text-[11px] font-bold text-slate-600 uppercase block">
                        Nilai / Paraf Guru
                      </span>
                      <div className="h-8" />
                    </div>
                  </div>
                </div>

                {/* TUJUAN PEMBELAJARAN */}
                <div className="mb-4">
                  <h3 className="font-bold text-slate-900 text-xs sm:text-sm uppercase tracking-wide bg-teal-50 border-l-4 border-teal-600 px-2 py-1 mb-1.5">
                    A. TUJUAN PEMBELAJARAN
                  </h3>
                  <ol className="list-decimal list-inside pl-2 space-y-0.5 text-slate-800">
                    {hasilLkpd.tujuanPembelajaran.map((tp, idx) => (
                      <li key={idx}>{tp}</li>
                    ))}
                  </ol>
                </div>

                {/* PETUNJUK PENGERJAAN */}
                <div className="mb-5">
                  <h3 className="font-bold text-slate-900 text-xs sm:text-sm uppercase tracking-wide bg-teal-50 border-l-4 border-teal-600 px-2 py-1 mb-1.5">
                    B. PETUNJUK PENGERJAAN
                  </h3>
                  <ol className="list-decimal list-inside pl-2 space-y-0.5 text-slate-800">
                    {hasilLkpd.petunjukBelajar.map((pb, idx) => (
                      <li key={idx}>{pb}</li>
                    ))}
                  </ol>
                </div>

                {/* STIMULUS MATERI */}
                <div className="mb-6 p-4 rounded-xl border border-teal-200 bg-teal-50/40 space-y-3">
                  <div>
                    <h4 className="font-black text-teal-950 text-sm mb-1">
                      {hasilLkpd.stimulusMateri.judul}
                    </h4>
                    <p className="text-slate-800 text-xs sm:text-sm leading-relaxed">
                      {hasilLkpd.stimulusMateri.teks}
                    </p>
                  </div>

                  {hasilLkpd.stimulusMateri.ceritaAtauKasusKontekstual && (
                    <div className="p-3 bg-white border border-teal-200 rounded-lg text-xs leading-relaxed text-slate-800 shadow-sm">
                      <strong className="text-teal-900 block mb-1">📖 Studi Kasus / Cerita Pengantar:</strong>
                      <p className="italic">{hasilLkpd.stimulusMateri.ceritaAtauKasusKontekstual}</p>
                    </div>
                  )}

                  {hasilLkpd.stimulusMateri.pertanyaanPemandu && hasilLkpd.stimulusMateri.pertanyaanPemandu.length > 0 && (
                    <div className="bg-teal-100/60 p-2.5 rounded-lg text-xs">
                      <strong className="text-teal-950 block mb-1">❓ Pertanyaan Pemandu Diskusi:</strong>
                      <ul className="list-disc list-inside space-y-0.5 text-teal-900">
                        {hasilLkpd.stimulusMateri.pertanyaanPemandu.map((q, idx) => (
                          <li key={idx}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {hasilLkpd.stimulusMateri.poinPenting &&
                    hasilLkpd.stimulusMateri.poinPenting.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {hasilLkpd.stimulusMateri.poinPenting.map((p, idx) => (
                          <span
                            key={idx}
                            className="text-[11px] font-bold px-2.5 py-0.5 bg-teal-100 text-teal-900 rounded-full"
                          >
                            ✓ {p}
                          </span>
                        ))}
                      </div>
                    )}
                </div>

                {/* AKTIVITAS SISWA */}
                <div className="space-y-6">
                  {hasilLkpd.aktivitas.map((act) => (
                    <div
                      key={act.nomor}
                      className="border border-slate-300 rounded-xl p-4 bg-white"
                    >
                      <h4 className="font-black text-slate-900 text-sm pb-1 border-b border-slate-200 mb-2">
                        {act.judul}
                      </h4>
                      <p className="text-xs sm:text-sm text-slate-700 italic mb-3">
                        <strong>Instruksi: </strong>
                        {act.instruksi}
                      </p>

                      {/* Tampilan Tabel Jika Ada */}
                      {act.tabelData && (
                        <div className="overflow-x-auto mb-3">
                          <table className="w-full border-collapse border border-slate-400 text-xs">
                            <thead>
                              <tr className="bg-slate-100 text-slate-900">
                                {act.tabelData.kolom.map((col, cIdx) => (
                                  <th
                                    key={cIdx}
                                    className="border border-slate-400 px-2 py-1.5 text-center font-bold"
                                  >
                                    {col}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {act.tabelData.baris.map((row, rIdx) => (
                                <tr key={rIdx}>
                                  {row.map((cell, cellIdx) => (
                                    <td
                                      key={cellIdx}
                                      className={`border border-slate-400 px-2 py-2 ${
                                        cellIdx === 0 ? 'text-center font-bold w-10' : ''
                                      }`}
                                    >
                                      {cell}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {/* Tampilan Pertanyaan / Isian */}
                      {act.soalAtauPertanyaan && act.soalAtauPertanyaan.length > 0 && (
                        <div className="space-y-4">
                          {act.soalAtauPertanyaan.map((q, qIdx) => (
                            <div key={qIdx} className="space-y-1.5">
                              <p className="font-medium text-slate-900">
                                {qIdx + 1}. {q}
                              </p>
                              {/* Garis-Garis Jawaban Siswa */}
                              <div className="space-y-2 pt-1 pl-4">
                                <div className="border-b border-dotted border-slate-400 h-4" />
                                <div className="border-b border-dotted border-slate-400 h-4" />
                                <div className="border-b border-dotted border-slate-400 h-4" />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* REFLEKSI DIRI SISWA */}
                <div className="mt-6 border border-slate-300 rounded-xl p-4 bg-slate-50/40">
                  <h4 className="font-bold text-slate-900 text-xs sm:text-sm uppercase tracking-wide mb-2">
                    C. REFLEKSI DIRI SISWA
                  </h4>
                  <p className="text-xs text-slate-600 mb-2">
                    Berilah tanda centang (✓) pada kalimat yang sesuai dengan perasaanmu hari ini:
                  </p>
                  <div className="space-y-1.5 text-xs text-slate-800">
                    {hasilLkpd.refleksiDiriSiswa.map((ref, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="w-4 h-4 border border-slate-400 rounded inline-block" />
                        <span>{ref}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* KUNCI JAWABAN & RUBRIK (PANDUAN GURU) */}
                {tampilkanKunciGuru && (
                  <div className="mt-8 pt-6 border-t-2 border-dashed border-teal-600 print:break-before-page">
                    <div className="bg-teal-900 text-white px-3 py-1.5 rounded-t-lg font-bold text-xs uppercase flex items-center justify-between">
                      <span>PANDUAN GURU & RUBRIK PENILAIAN (KUNCI JAWABAN)</span>
                      <span className="text-[10px] bg-teal-800 px-2 py-0.5 rounded">
                        Halaman Pegangan Guru
                      </span>
                    </div>

                    <div className="border border-teal-700 p-4 rounded-b-lg bg-teal-50/50 space-y-4">
                      <div>
                        <h5 className="font-bold text-teal-950 text-xs">Petunjuk Pengamatan Guru:</h5>
                        <p className="text-xs text-teal-900 mt-0.5">
                          {hasilLkpd.kunciJawabanDanRubrik.panduanGuru}
                        </p>
                      </div>

                      {/* Kunci Jawaban Aktivitas */}
                      <div>
                        <h5 className="font-bold text-teal-950 text-xs mb-1.5">
                          Kunci / Rekomendasi Jawaban Aktivitas:
                        </h5>
                        <div className="space-y-2">
                          {hasilLkpd.kunciJawabanDanRubrik.kunciJawabanAktivitas.map((k) => (
                            <div
                              key={k.nomor}
                              className="text-xs bg-white p-2 rounded border border-teal-200"
                            >
                              <strong>Aktivitas {k.nomor}: </strong>
                              <span className="text-slate-800">{k.jawaban}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Rubrik Penilaian */}
                      {hasilLkpd.kunciJawabanDanRubrik.rubrikPenilaian &&
                        hasilLkpd.kunciJawabanDanRubrik.rubrikPenilaian.length > 0 && (
                          <div>
                            <h5 className="font-bold text-teal-950 text-xs mb-1.5">
                              Rubrik Penilaian Kinerja Siswa:
                            </h5>
                            <div className="overflow-x-auto">
                              <table className="w-full border-collapse border border-teal-400 text-[11px]">
                                <thead>
                                  <tr className="bg-teal-200 text-teal-950">
                                    <th className="border border-teal-400 p-1">Aspek Dinilai</th>
                                    <th className="border border-teal-400 p-1">Skor 4 (Sangat Baik)</th>
                                    <th className="border border-teal-400 p-1">Skor 3 (Baik)</th>
                                    <th className="border border-teal-400 p-1">Skor 2 (Cukup)</th>
                                    <th className="border border-teal-400 p-1">Skor 1 (Kurang)</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {hasilLkpd.kunciJawabanDanRubrik.rubrikPenilaian.map(
                                    (rub, rIdx) => (
                                      <tr key={rIdx} className="bg-white">
                                        <td className="border border-teal-400 p-1 font-bold">
                                          {rub.aspek}
                                        </td>
                                        <td className="border border-teal-400 p-1 text-slate-700">
                                          {rub.skor4}
                                        </td>
                                        <td className="border border-teal-400 p-1 text-slate-700">
                                          {rub.skor3}
                                        </td>
                                        <td className="border border-teal-400 p-1 text-slate-700">
                                          {rub.skor2}
                                        </td>
                                        <td className="border border-teal-400 p-1 text-slate-700">
                                          {rub.skor1}
                                        </td>
                                      </tr>
                                    )
                                  )}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* DIALOG RIWAYAT DRAFT LKPD (LOCALSTORAGE) */}
        {showDraftsModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/45 backdrop-blur-sm">
            <div className="relative w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
              <div className="px-5 py-4 bg-white border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
                    <FolderHeart className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Draft LKPD Tersimpan (Browser)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Disimpan offline di browser Anda tanpa memakai kuota server.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDraftsModal(false)}
                  className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-3 flex-1 bg-slate-50/70">
                {draftsList.length === 0 ? (
                  <div className="text-center py-10 text-slate-500 text-xs">
                    <FolderHeart className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                    <p className="font-semibold text-slate-700">Belum ada draft LKPD tersimpan.</p>
                    <p className="text-xs text-slate-500 mt-1">
                      Setelah LKPD di-generate, klik tombol &quot;Simpan ke Browser&quot; untuk menyimpan arsip lokal.
                    </p>
                  </div>
                ) : (
                  draftsList.map((draft) => (
                    <div
                      key={draft.id}
                      onClick={() => handleLoadDraft(draft)}
                      className="p-4 rounded-2xl bg-white hover:bg-teal-50/30 border border-slate-200 hover:border-teal-300 transition-all cursor-pointer group flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
                    >
                      <div className="space-y-1">
                        <div className="text-xs font-semibold text-teal-700 flex items-center gap-1.5 flex-wrap">
                          <span>{draft.kelas}</span>
                          <span className="text-slate-300">·</span>
                          <span className="text-blue-700">{draft.mataPelajaran}</span>
                        </div>
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-teal-700 transition-colors">
                          {draft.babMateri || draft.judul}
                        </h4>
                        {draft.subMateri && (
                          <p className="text-xs text-slate-500">Sub-Materi: {draft.subMateri}</p>
                        )}
                        <p className="text-xs text-slate-400">
                          Diperbarui: {new Date(draft.updatedAt).toLocaleString('id-ID')}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            exportLkpdToWord(draft.lkpdData);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                          title="Unduh Word (.docx) langsung"
                        >
                          <Download className="w-3 h-3" />
                          <span>Word</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteDraft(draft.id, e)}
                          className="w-7 h-7 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 flex items-center justify-center transition-colors cursor-pointer"
                          title="Hapus draft"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
