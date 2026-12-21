import React, { useState, useEffect } from 'react';
import {
  X,
  Sparkles,
  Printer,
  Copy,
  Check,
  Loader2,
  Calendar,
  Download,
  RotateCcw,
  Edit3,
  HelpCircle,
  FileSpreadsheet,
  Clock,
  BookOpen,
  Layers,
  FileText,
  Book,
  FolderOpen,
  BookmarkCheck,
  Trash2,
  HardDrive,
} from 'lucide-react';
import { exportPromesToWord } from '../../utils/protaPromesWordExport';
import {
  savePromesDraft,
  getPromesDrafts,
  deletePromesDraft,
  type SavedPromesDraft,
  saveFormAutosave,
  getFormAutosave,
} from '../../services/administrasiLocalStorage';
import { getActiveTeacherSession } from '../../services/teacherStorage';

export interface PromesData {
  identitas: {
    namaSekolah: string;
    mataPelajaran: string;
    fase: string;
    kelas: string;
    semester: string;
    tahunPelajaran: string;
    penyusun: string;
    kepalaSekolah: string;
    jpPerMinggu: number;
    totalMingguEfektif: number;
    totalJP: number;
    modeAcuan?: string;
    fokusMateri?: string;
  };
  daftarBulan: string[];
  alokasiMateriDanMinggu: Array<{
    no: number;
    elemen?: string;
    tujuanPembelajaran: string;
    materiPokok: string;
    alokasiJP: number;
    matriksMingguan: {
      [bulanNama: string]: Array<number | string>;
    };
    keterangan?: string;
  }>;
  rekapitulasiAgenda: {
    kbmEfektifJP: number;
    asesmenTengahSemesterJP: number;
    asesmenAkhirSemesterJP: number;
    cadanganDanRemedialJP: number;
    totalSemesterJP: number;
  };
}

interface PromesGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const DAFTAR_MAPEL = [
  'Pendidikan Agama Islam & Budi Pekerti (PAI)',
  'Pendidikan Pancasila / PKn',
  'Bahasa Indonesia',
  'Matematika',
  'Ilmu Pengetahuan Alam & Sosial (IPAS)',
  'Bahasa Inggris',
  'Bahasa Arab',
  'Al-Qur’an Hadits',
  'Akidah Akhlak',
  'Fikih',
  'Seni Rupa & Budaya',
  'Pendidikan Jasmani, Olahraga & Kesehatan (PJOK)',
];

const DAFTAR_KELAS_FASE = [
  { kelas: 'Kelas 1', fase: 'Fase A' },
  { kelas: 'Kelas 2', fase: 'Fase A' },
  { kelas: 'Kelas 3', fase: 'Fase B' },
  { kelas: 'Kelas 4', fase: 'Fase B' },
  { kelas: 'Kelas 5', fase: 'Fase C' },
  { kelas: 'Kelas 6', fase: 'Fase C' },
];

export const PromesGeneratorModal: React.FC<PromesGeneratorModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [mataPelajaran, setMataPelajaran] = useState(DAFTAR_MAPEL[0]);
  const [kelas, setKelas] = useState('Kelas 4');
  const [fase, setFase] = useState('Fase B');
  const [semester, setSemester] = useState('Semester 1 (Ganjil)');
  const [tahunPelajaran, setTahunPelajaran] = useState('2025/2026');
  const [jpPerMinggu, setJpPerMinggu] = useState<number>(4);
  const [namaPenyusun, setNamaPenyusun] = useState(() => {
    const session = getActiveTeacherSession();
    return session?.name || 'Guru Pengampu SDIT Al Fikri';
  });
  const [namaKepalaSekolah, setNamaKepalaSekolah] = useState('M. Yunus, S.Ag');

  // Mode Acuan Pembelajaran: Kurikulum Nasional vs Buku Paket
  const [modeAcuan, setModeAcuan] = useState<'kurikulum_nasional' | 'buku_paket'>('kurikulum_nasional');
  const [daftarBabBuku, setDaftarBabBuku] = useState('');
  const [fokusMateri, setFokusMateri] = useState('');
  const [pekanEfektif, setPekanEfektif] = useState<number>(18);
  const [pekanCadangan, setPekanCadangan] = useState<number>(2);
  const [integrasiIslami, setIntegrasiIslami] = useState(true);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [hasilPromes, setHasilPromes] = useState<PromesData | null>(null);

  const [isCopied, setIsCopied] = useState(false);
  const [isEditable, setIsEditable] = useState(false);

  // Browser LocalStorage Drafts State
  const [draftsList, setDraftsList] = useState<SavedPromesDraft[]>([]);
  const [showDraftsModal, setShowDraftsModal] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState(false);
  const [isAutoSaved, setIsAutoSaved] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDraftsList(getPromesDrafts());
      const session = getActiveTeacherSession();
      if (session?.name && namaPenyusun === 'Guru Pengampu SDIT Al Fikri') {
        setNamaPenyusun(session.name);
      }
      const savedForm = getFormAutosave<any>('sdit_form_draft_promes_v1');
      if (savedForm?.data) {
        const d = savedForm.data;
        if (d.mataPelajaran) setMataPelajaran(d.mataPelajaran);
        if (d.kelas) setKelas(d.kelas);
        if (d.fase) setFase(d.fase);
        if (d.semester) setSemester(d.semester);
        if (d.tahunPelajaran) setTahunPelajaran(d.tahunPelajaran);
        if (d.jpPerMinggu) setJpPerMinggu(d.jpPerMinggu);
        if (d.namaPenyusun && !session?.name) setNamaPenyusun(d.namaPenyusun);
        if (d.namaKepalaSekolah) setNamaKepalaSekolah(d.namaKepalaSekolah);
        if (d.modeAcuan) setModeAcuan(d.modeAcuan);
        if (d.daftarBabBuku) setDaftarBabBuku(d.daftarBabBuku);
        if (d.fokusMateri) setFokusMateri(d.fokusMateri);
        if (d.pekanEfektif) setPekanEfektif(d.pekanEfektif);
        if (d.pekanCadangan) setPekanCadangan(d.pekanCadangan);
      }
    }
  }, [isOpen]);

  // Form input autosave
  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      saveFormAutosave('sdit_form_draft_promes_v1', {
        mataPelajaran,
        kelas,
        fase,
        semester,
        tahunPelajaran,
        jpPerMinggu,
        namaPenyusun,
        namaKepalaSekolah,
        modeAcuan,
        daftarBabBuku,
        fokusMateri,
        pekanEfektif,
        pekanCadangan,
        integrasiIslami,
      });
      setIsAutoSaved(true);
      const reset = setTimeout(() => setIsAutoSaved(false), 2000);
      return () => clearTimeout(reset);
    }, 600);
    return () => clearTimeout(timer);
  }, [
    isOpen,
    mataPelajaran,
    kelas,
    fase,
    semester,
    tahunPelajaran,
    jpPerMinggu,
    namaPenyusun,
    namaKepalaSekolah,
    modeAcuan,
    daftarBabBuku,
    fokusMateri,
    pekanEfektif,
    pekanCadangan,
    integrasiIslami,
  ]);

  if (!isOpen) return null;

  const handleKelasChange = (kls: string) => {
    setKelas(kls);
    const item = DAFTAR_KELAS_FASE.find((k) => k.kelas === kls);
    if (item) setFase(item.fase);
  };

  const handleSaveToBrowser = () => {
    if (!hasilPromes) return;
    try {
      savePromesDraft(hasilPromes);
      setDraftsList(getPromesDrafts());
      setSaveSuccessMsg(true);
      setTimeout(() => setSaveSuccessMsg(false), 2500);
    } catch (e: any) {
      setErrorMessage(e.message || 'Gagal menyimpan ke browser.');
    }
  };

  const handleLoadDraft = (draft: SavedPromesDraft) => {
    setHasilPromes(draft.promesData);
    setMataPelajaran(draft.mataPelajaran || DAFTAR_MAPEL[0]);
    setKelas(draft.kelas || 'Kelas 4');
    setFase(draft.fase || 'Fase B');
    setSemester(draft.semester || 'Semester 1 (Ganjil)');
    setTahunPelajaran(draft.tahunPelajaran || '2025/2026');
    setShowDraftsModal(false);
  };

  const handleDeleteDraft = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    deletePromesDraft(id);
    setDraftsList(getPromesDrafts());
  };

  const handleLoadSampleBab = () => {
    const isSem1 = semester.includes('1') || semester.includes('Ganjil');

    if (mataPelajaran.includes('Pendidikan Agama Islam') || mataPelajaran.includes('PAI')) {
      if (isSem1) {
        setDaftarBabBuku(
`Bab 1: Mari Belajar Surah Al-Hujurat dan Hadis Keberagaman
Bab 2: Teladan Mulia Asmaulhusna (Al-Malik, Al-Quddus, As-Salam)
Bab 3: Indahnya Saling Menghargai dalam Keragaman
Bab 4: Menyambut Usia Baligh & Fikih Bersuci
Bab 5: Kisah Hijrah Nabi Muhammad SAW ke Madinah`
        );
      } else {
        setDaftarBabBuku(
`Bab 6: Senangnya Belajar Surah At-Tin
Bab 7: Beriman kepada Rasul-Rasul Allah
Bab 8: Menghiasi Diri dengan Akhlak Terpuji
Bab 9: Mengenal Salat Jumat, Duha, dan Tahajud
Bab 10: Keteladanan Sahabat Nabi Muhammad SAW`
        );
      }
    } else if (mataPelajaran.includes('IPAS')) {
      if (isSem1) {
        setDaftarBabBuku(
`Bab 1: Tumbuhan, Sumber Kehidupan di Bumi
Bab 2: Wujud Zat dan Perubahannya
Bab 3: Gaya di Sekitar Kita
Bab 4: Mengubah Bentuk Energi`
        );
      } else {
        setDaftarBabBuku(
`Bab 5: Cerita Tentang Daerahku
Bab 6: Indonesiaku Kaya Budaya
Bab 7: Bagaimana Mendapatkan Semua Keperluan Kita?
Bab 8: Membangun Masyarakat yang Beradab`
        );
      }
    } else if (mataPelajaran.includes('Bahasa Indonesia')) {
      if (isSem1) {
        setDaftarBabBuku(
`Bab 1: Sudah Besar (Mengenal Perasaan dan Tokoh Cerita)
Bab 2: Di Bawah Atap (Aturan dan Sopan Santun Rumah)
Bab 3: Lihat Sekitar (Lalu Lintas dan Denah Lingkungan)
Bab 4: Meliuk dan Menerjang (Teks Prosedur dan Gerakan Tubuh)`
        );
      } else {
        setDaftarBabBuku(
`Bab 5: Bertukar atau Membayar (Uang dan Barter)
Bab 6: Satu Titik (Bentang Alam dan Keindahan Alam)
Bab 7: Asal-Usul (Cerita Rakyat dan Nenek Moyang)
Bab 8: Sehatlah Ragaku (Kesehatan Makanan dan Istirahat)`
        );
      }
    } else {
      setDaftarBabBuku(
`Bab 1: Pengantar Konseptual & Dasar Pembelajaran
Bab 2: Pendalaman Materi & Latihan Terstruktur
Bab 3: Implementasi Nilai Adab & Keterampilan Praktik
Bab 4: Asesmen Formatif & Proyek Kolaboratif`
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage('');

    try {
      const res = await fetch('/api/evaluation/generate-promes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mataPelajaran,
          kelas,
          fase,
          semester,
          tahunPelajaran,
          jpPerMinggu,
          namaPenyusun,
          namaKepalaSekolah,
          modeAcuan,
          daftarBabBuku,
          fokusMateri,
          pekanEfektif,
          pekanCadangan,
          integrasiIslami,
        }),
      });

      const data = await res.json();
      if (!res.ok || data.status === 'error') {
        throw new Error(data.message || 'Gagal menyusun Program Semester.');
      }

      setHasilPromes(data.promes);
      try {
        savePromesDraft(data.promes);
        setDraftsList(getPromesDrafts());
      } catch (errDraft) {
        console.warn('Gagal autosave draft Promes:', errDraft);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Terjadi kesalahan saat membuat Promes.');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleCopyText = () => {
    const el = document.getElementById('printable-promes-area');
    if (!el) return;
    navigator.clipboard.writeText(el.innerText);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  const handleDownloadWord = () => {
    if (!hasilPromes) return;
    exportPromesToWord(hasilPromes);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center p-0 sm:p-4 bg-slate-900/45 backdrop-blur-sm font-sans">
      <div className="relative w-full max-w-6xl bg-white border border-slate-200 rounded-none sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col h-[100dvh] sm:h-auto sm:max-h-[92dvh] text-slate-900">
        {/* Header Modal */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-6 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3.5 sm:py-3.5 bg-gradient-to-r from-teal-50/80 via-white to-emerald-50/60 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-100 border border-teal-200 flex items-center justify-center text-teal-700 shrink-0">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                  Generator Program Semester (PROMES)
                </h3>
                <span className="hidden sm:inline text-xs font-medium text-teal-700">
                  · Matriks Distribusi Mingguan
                </span>
                {isAutoSaved && (
                  <span className="text-xs font-medium text-teal-700">
                    ✓ Tersimpan
                  </span>
                )}
              </div>
              <p className="hidden sm:block text-xs text-slate-500">
                Pemetaan TP, Materi, Alokasi JP, dan Matriks Mingguan Bulan 1–6 (STS, SAS, Libur)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowDraftsModal(true)}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-xs font-bold transition-all cursor-pointer"
              title="Buka daftar draft Promes yang tersimpan di browser Anda"
            >
              <FolderOpen className="w-3.5 h-3.5 text-teal-600 shrink-0" />
              <span className="hidden sm:inline">Draft Browser</span>
              <span>({draftsList.length})</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-10 h-10 sm:w-9 sm:h-9 rounded-xl sm:rounded-lg text-slate-500 hover:text-slate-900 bg-slate-100 sm:bg-transparent hover:bg-slate-100 flex items-center justify-center transition-all cursor-pointer"
              title="Tutup"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] bg-slate-50/70 text-slate-800 text-xs sm:text-sm">
          {!hasilPromes ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Layout Kompak 2 Kolom: Kiri (Data Pokok & Waktu Semester) & Kanan (Acuan Materi & Daftar Bab) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                
                {/* ================= KOLOM KIRI ================= */}
                <div className="space-y-4">
                  {/* Kartu 1: Identitas & Pendidik */}
                  <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <h5 className="text-xs font-bold text-teal-700 flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5" /> Identitas & Periode Semester
                      </h5>
                      <span className="text-xs text-slate-400 font-medium">SDIT Al Fikri</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Mata Pelajaran
                        </label>
                        <select
                          value={mataPelajaran}
                          onChange={(e) => setMataPelajaran(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                        >
                          {DAFTAR_MAPEL.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Kelas & Fase
                        </label>
                        <select
                          value={kelas}
                          onChange={(e) => handleKelasChange(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                        >
                          {DAFTAR_KELAS_FASE.map((k) => (
                            <option key={k.kelas} value={k.kelas}>
                              {k.kelas} ({k.fase})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Semester
                        </label>
                        <select
                          value={semester}
                          onChange={(e) => setSemester(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                        >
                          <option value="Semester 1 (Ganjil)">Semester 1 (Ganjil - Jul s.d Des)</option>
                          <option value="Semester 2 (Genap)">Semester 2 (Genap - Jan s.d Jun)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Tahun Pelajaran
                        </label>
                        <input
                          type="text"
                          value={tahunPelajaran}
                          onChange={(e) => setTahunPelajaran(e.target.value)}
                          placeholder="2025/2026"
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Guru Pengampu
                        </label>
                        <input
                          type="text"
                          value={namaPenyusun}
                          onChange={(e) => setNamaPenyusun(e.target.value)}
                          placeholder="Guru Pengampu"
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                        />
                      </div>

                      <div className="col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Kepala Sekolah
                        </label>
                        <input
                          type="text"
                          value={namaKepalaSekolah}
                          onChange={(e) => setNamaKepalaSekolah(e.target.value)}
                          placeholder="Kepala Sekolah"
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Kartu 2: Alokasi JP & Kalender Efektif Semester */}
                  <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-2.5">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <h5 className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" /> Beban JP & Minggu Efektif
                      </h5>
                      <span className="text-xs font-bold text-emerald-700 tabular-nums">
                        {pekanEfektif * jpPerMinggu} JP / Semester
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          JP / Minggu
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={12}
                          value={jpPerMinggu}
                          onChange={(e) => setJpPerMinggu(Number(e.target.value) || 4)}
                          className="w-full bg-white border border-slate-300 rounded-xl px-2 py-2 text-xs text-slate-900 text-center font-bold focus:outline-none focus:border-emerald-500 tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Pekan Efektif KBM
                        </label>
                        <input
                          type="number"
                          min={10}
                          max={26}
                          value={pekanEfektif}
                          onChange={(e) => setPekanEfektif(Number(e.target.value) || 18)}
                          className="w-full bg-white border border-slate-300 rounded-xl px-2 py-2 text-xs text-slate-900 text-center font-bold focus:outline-none focus:border-emerald-500 tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Pekan Cadangan/Ujian
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={8}
                          value={pekanCadangan}
                          onChange={(e) => setPekanCadangan(Number(e.target.value) || 2)}
                          className="w-full bg-white border border-slate-300 rounded-xl px-2 py-2 text-xs text-slate-900 text-center font-bold focus:outline-none focus:border-emerald-500 tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                      <span>Bulan: <b>{semester.includes('1') ? 'Juli s.d Desember' : 'Januari s.d Juni'}</b></span>
                      <span>·</span>
                      <span>Cadangan: <b>{pekanCadangan} pekan</b> (STS, SAS, Libur)</span>
                    </div>
                  </div>
                </div>

                {/* ================= KOLOM KANAN ================= */}
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <h5 className="text-xs font-bold text-amber-700 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5" /> Sumber Acuan Materi Semester
                      </h5>
                      <span className="text-xs text-slate-400">Pilih Opsi</span>
                    </div>

                    {/* Toggle Tab Mode Acuan */}
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setModeAcuan('kurikulum_nasional')}
                        className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          modeAcuan === 'kurikulum_nasional'
                            ? 'bg-teal-600 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Kurikulum Nasional</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setModeAcuan('buku_paket')}
                        className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          modeAcuan === 'buku_paket'
                            ? 'bg-amber-600 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Book className="w-3.5 h-3.5" />
                        <span>Daftar Bab Buku Paket</span>
                      </button>
                    </div>

                    {/* Form Sesuai Mode Acuan */}
                    {modeAcuan === 'kurikulum_nasional' ? (
                      <div className="space-y-2.5">
                        <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-xs leading-relaxed">
                          <p className="font-bold flex items-center gap-1.5 mb-0.5 text-teal-900">
                            <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" /> Standar BSKAP 046/H/KR/2025
                          </p>
                          AI membagi materi {semester} ke dalam bulan 1 s.d 6 secara proporsional dengan alokasi STS & SAS.
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Fokus / Catatan Tambahan Guru (Opsional)
                          </label>
                          <input
                            type="text"
                            value={fokusMateri}
                            onChange={(e) => setFokusMateri(e.target.value)}
                            placeholder="Contoh: Fokus pada projek praktikum, literasi hadis, atau penguatan numerasi..."
                            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold text-amber-800 flex items-center gap-1">
                            <Book className="w-3.5 h-3.5" /> Input Bab Buku Paket ({semester})
                          </label>
                          <button
                            type="button"
                            onClick={handleLoadSampleBab}
                            className="text-xs font-bold text-teal-700 hover:text-teal-800 underline cursor-pointer"
                          >
                            + Muat Contoh Bab
                          </button>
                        </div>
                        <p className="text-xs text-slate-500 leading-snug">
                          Tuliskan bab yang diajarkan pada semester ini. AI akan mendistribusikan jam dan minggu ke kolom bulan 1 s.d 6.
                        </p>
                        <textarea
                          rows={4}
                          value={daftarBabBuku}
                          onChange={(e) => setDaftarBabBuku(e.target.value)}
                          placeholder={"Bab 1: Judul Bab Pertama\nBab 2: Judul Bab Kedua\nBab 3: Judul Bab Ketiga\n(1 bab per baris)"}
                          className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-500 font-mono leading-relaxed"
                        />
                      </div>
                    )}

                    {/* Integrasi Karakter Islami JSIT */}
                    <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
                      <input
                        type="checkbox"
                        id="integrasi-islami-promes"
                        checked={integrasiIslami}
                        onChange={(e) => setIntegrasiIslami(e.target.checked)}
                        className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 w-4 h-4 cursor-pointer"
                      />
                      <label htmlFor="integrasi-islami-promes" className="text-xs text-slate-700 cursor-pointer font-medium">
                        Integrasikan Karakter Islami (JSIT) & Profil Pelajar Pancasila
                      </label>
                    </div>
                  </div>

                  {/* Tombol Eksekusi Submit */}
                  <div>
                    {errorMessage && (
                      <div className="mb-2.5 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                        <HelpCircle className="w-4 h-4 shrink-0" />
                        <span>{errorMessage}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold transition-all cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={isLoading}
                        className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                      >
                        {isLoading ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Menyusun Matriks PROMES...</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-4 h-4" />
                            <span>Generate Program Semester</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {/* Toolbar Aksi Atas */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-white border border-slate-200 shadow-xs print:hidden">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setHasilPromes(null)}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Buat Ulang
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditable(!isEditable)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border ${
                      isEditable
                        ? 'bg-amber-500 text-white border-amber-500'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                    }`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    {isEditable ? 'Mode Edit Aktif' : 'Edit Teks'}
                  </button>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleSaveToBrowser}
                    className="px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                    title="Simpan dokumen Promes ini ke penyimpanan lokal browser Anda"
                  >
                    {saveSuccessMsg ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700">Tersimpan di Browser!</span>
                      </>
                    ) : (
                      <>
                        <HardDrive className="w-3.5 h-3.5 text-teal-600" />
                        <span>Simpan ke Browser</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyText}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700">Tersalin!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Salin Teks</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadWord}
                    className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                    title="Unduh dokumen resmi Promes dalam format Microsoft Word (.docx)"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh Word (.docx)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePrint}
                    className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Cetak / PDF</span>
                  </button>
                </div>
              </div>

              {/* DOKUMEN PROMES RESMI BERSIAP CETAK */}
              <div
                id="printable-promes-area"
                contentEditable={isEditable}
                suppressContentEditableWarning={true}
                className="bg-white text-slate-900 p-5 sm:p-8 rounded-2xl shadow-xl border border-slate-200 print:m-0 print:p-0 print:border-none print:shadow-none font-sans leading-relaxed text-[11px]"
              >
                {/* Header Formal Promes */}
                <div className="text-center border-b-2 border-slate-900 pb-3 mb-4">
                  <h1 className="text-sm sm:text-base font-black tracking-wide uppercase text-slate-900">
                    PROGRAM SEMESTER (PROMES)
                  </h1>
                  <h2 className="text-xs sm:text-sm font-bold text-slate-800 uppercase mt-0.5">
                    KURIKULUM MERDEKA - SDIT AL FIKRI
                  </h2>
                  <p className="text-[11px] text-slate-600 mt-0.5 font-medium">
                    Tahun Pelajaran {hasilPromes.identitas.tahunPelajaran} | {hasilPromes.identitas.semester}
                  </p>
                </div>

                {/* Identitas Promes */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1 mb-4 p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px]">
                  <div>
                    <span className="font-bold text-slate-700">Satuan Pendidikan: </span>
                    <span>{hasilPromes.identitas.namaSekolah}</span>
                  </div>
                  <div>
                    <span className="font-bold text-slate-700">Mata Pelajaran: </span>
                    <span>{hasilPromes.identitas.mataPelajaran}</span>
                  </div>
                  <div>
                    <span className="font-bold text-slate-700">Fase / Kelas: </span>
                    <span>{hasilPromes.identitas.fase} / {hasilPromes.identitas.kelas}</span>
                  </div>
                  <div>
                    <span className="font-bold text-slate-700">Alokasi per Minggu: </span>
                    <span>{hasilPromes.identitas.jpPerMinggu} Jam Pelajaran (JP)</span>
                  </div>
                  <div>
                    <span className="font-bold text-slate-700">Minggu Efektif Semester: </span>
                    <span>{hasilPromes.identitas.totalMingguEfektif} Minggu ({hasilPromes.identitas.totalJP} JP)</span>
                  </div>
                  <div>
                    <span className="font-bold text-slate-700">Guru Pengampu: </span>
                    <span>{hasilPromes.identitas.penyusun}</span>
                  </div>
                  {hasilPromes.identitas.modeAcuan && (
                    <div className="col-span-2 sm:col-span-3 pt-1 border-t border-slate-200 text-slate-600">
                      <span className="font-bold text-slate-700">Acuan Penyusunan: </span>
                      <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-800 font-semibold text-[10px]">
                        {hasilPromes.identitas.modeAcuan === 'buku_paket' ? 'Daftar Bab Buku Paket Pegangan Guru' : 'Capaian Pembelajaran Kurikulum Nasional'}
                      </span>
                    </div>
                  )}
                </div>

                {/* MATRIKS PROMES BULANAN & MINGGUAN */}
                <div className="mb-5 overflow-x-auto">
                  <table className="w-full border-collapse border border-slate-400 text-center text-[10.5px]">
                    <thead>
                      <tr className="bg-slate-100 font-bold text-slate-900">
                        <th rowSpan={2} className="border border-slate-400 p-1 w-8">No</th>
                        <th rowSpan={2} className="border border-slate-400 p-1 text-left min-w-[200px]">
                          Tujuan Pembelajaran (TP) & Pokok Bahasan
                        </th>
                        <th rowSpan={2} className="border border-slate-400 p-1 w-12">
                          Alokasi (JP)
                        </th>
                        {hasilPromes.daftarBulan.map((bln) => (
                          <th key={bln} colSpan={5} className="border border-slate-400 p-1 bg-teal-50">
                            {bln}
                          </th>
                        ))}
                        <th rowSpan={2} className="border border-slate-400 p-1 w-44 text-center">
                          Keterangan & Catatan
                        </th>
                      </tr>
                      <tr className="bg-slate-50 font-bold text-slate-700 text-[9.5px]">
                        {hasilPromes.daftarBulan.map((bln) => (
                          <React.Fragment key={bln}>
                            <th className="border border-slate-400 p-0.5 w-6">1</th>
                            <th className="border border-slate-400 p-0.5 w-6">2</th>
                            <th className="border border-slate-400 p-0.5 w-6">3</th>
                            <th className="border border-slate-400 p-0.5 w-6">4</th>
                            <th className="border border-slate-400 p-0.5 w-6">5</th>
                          </React.Fragment>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {hasilPromes.alokasiMateriDanMinggu.map((item, idx) => {
                        const isSpecial =
                          item.materiPokok.includes('STS') ||
                          item.materiPokok.includes('SAS') ||
                          item.materiPokok.includes('SAT') ||
                          item.materiPokok.includes('Cadangan');

                        return (
                          <tr
                            key={idx}
                            className={isSpecial ? 'bg-amber-50/70 font-semibold' : 'hover:bg-slate-50/60'}
                          >
                            <td className="border border-slate-400 p-1 font-bold">{item.no || idx + 1}</td>
                            <td className="border border-slate-400 p-1 text-left leading-tight">
                              <span className="font-bold block text-slate-900">{item.materiPokok}</span>
                              <span className="text-slate-600 text-[10px]">{item.tujuanPembelajaran}</span>
                            </td>
                            <td className="border border-slate-400 p-1 font-bold text-teal-900">
                              {item.alokasiJP} JP
                            </td>

                            {/* Render Matriks 5 Minggu per Bulan */}
                            {hasilPromes.daftarBulan.map((bln) => {
                              const weeks = item.matriksMingguan?.[bln] || ['', '', '', '', ''];
                              return (
                                <React.Fragment key={bln}>
                                  {[0, 1, 2, 3, 4].map((wIdx) => {
                                    const val = weeks[wIdx];
                                    const hasValue = val !== '' && val !== null && val !== undefined && val !== 0;
                                    const isTextBadge = typeof val === 'string' && val.trim().length > 0 && isNaN(Number(val));

                                    return (
                                      <td
                                        key={wIdx}
                                        className={`border border-slate-400 p-0.5 text-[9.5px] ${
                                          hasValue
                                            ? isTextBadge
                                              ? 'bg-amber-200 font-extrabold text-amber-950'
                                              : 'bg-teal-100/80 font-bold text-teal-900'
                                            : ''
                                        }`}
                                      >
                                        {hasValue ? val : ''}
                                      </td>
                                    );
                                  })}
                                </React.Fragment>
                              );
                            })}

                            <td className="border border-slate-400 p-1 text-[9.5px] text-slate-700 text-left leading-tight">
                              {item.keterangan || (isSpecial ? 'Jadwal Asesmen Terprogram' : 'KBM Efektif & Formatif')}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100 font-black text-slate-900">
                        <td colSpan={2} className="border border-slate-400 p-1.5 text-right">
                          TOTAL ALOKASI JP SEMESTER:
                        </td>
                        <td className="border border-slate-400 p-1.5 text-teal-900">
                          {hasilPromes.rekapitulasiAgenda.totalSemesterJP} JP
                        </td>
                        <td colSpan={hasilPromes.daftarBulan.length * 5 + 1} className="border border-slate-400 p-1.5 text-left pl-3 text-slate-700">
                          KBM Efektif: {hasilPromes.rekapitulasiAgenda.kbmEfektifJP} JP | STS: {hasilPromes.rekapitulasiAgenda.asesmenTengahSemesterJP} JP | SAS: {hasilPromes.rekapitulasiAgenda.asesmenAkhirSemesterJP} JP | Cadangan/Remedial: {hasilPromes.rekapitulasiAgenda.cadanganDanRemedialJP} JP
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Lembar Tanda Tangan Pengesahan */}
                <div className="pt-4 border-t border-slate-300 grid grid-cols-2 text-center text-xs">
                  <div>
                    <p>Mengetahui,</p>
                    <p className="font-bold">Kepala SDIT Al Fikri</p>
                    <div className="h-16" />
                    <p className="font-bold underline uppercase">
                      {hasilPromes.identitas.kepalaSekolah}
                    </p>
                  </div>

                  <div>
                    <p>Depok, ......................... 2026</p>
                    <p className="font-bold">Guru Pengampu Mata Pelajaran</p>
                    <div className="h-16" />
                    <p className="font-bold underline uppercase">
                      {hasilPromes.identitas.penyusun}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* MODAL / DRAWER DAFTAR DRAFT PROMES TERSIMPAN DI BROWSER */}
        {showDraftsModal && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-3 bg-slate-900/45 backdrop-blur-sm">
            <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-4 sm:p-5 shadow-2xl space-y-4 text-slate-900">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-teal-100 border border-teal-200 flex items-center justify-center text-teal-700">
                    <HardDrive className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">Draft Promes di Browser</h4>
                    <p className="text-xs text-slate-500">
                      Tersimpan secara lokal di browser Anda (tanpa membebani cloud)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDraftsModal(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {draftsList.length === 0 ? (
                <div className="py-8 text-center text-slate-500 space-y-2">
                  <FolderOpen className="w-8 h-8 mx-auto text-slate-300" />
                  <p className="text-xs font-semibold text-slate-700">Belum ada draft Promes yang tersimpan di browser ini.</p>
                  <p className="text-xs text-slate-500">
                    Setelah menyusun Promes, dokumen akan otomatis tersimpan di sini.
                  </p>
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                  {draftsList.map((draft) => (
                    <div
                      key={draft.id}
                      onClick={() => handleLoadDraft(draft)}
                      className="p-3 rounded-xl bg-slate-50 hover:bg-teal-50/60 border border-slate-200 hover:border-teal-300 transition-all cursor-pointer flex items-center justify-between group"
                    >
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          <span>{draft.mataPelajaran}</span>
                          <span className="text-xs font-medium text-teal-700">
                            · {draft.kelas}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          {draft.semester} · TP {draft.tahunPelajaran} · {draft.totalJP} JP
                        </p>
                        <p className="text-xs text-slate-400">
                          Disimpan: {new Date(draft.updatedAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => handleLoadDraft(draft)}
                          className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Muat
                        </button>
                        <button
                          type="button"
                          onClick={() => exportPromesToWord(draft.promesData)}
                          className="p-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer"
                          title="Unduh Word langsung"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteDraft(draft.id, e)}
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs cursor-pointer"
                          title="Hapus dari browser"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-slate-200 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowDraftsModal(false)}
                  className="px-4 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
