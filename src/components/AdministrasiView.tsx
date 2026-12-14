import React, { useState, useEffect, lazy, Suspense } from 'react';
import {
  GraduationCap,
  ArrowRight,
  UserCheck,
  Calendar,
  Calculator,
  Users,
  FileText,
  Shuffle,
  FileSpreadsheet,
  BookOpen,
  Award,
  HelpCircle,
} from 'lucide-react';
import { DocumentItem } from '../types';
import { subscribeToStudents, type Student } from '../services/studentStorage';
import { LazyViewLoader, LazyModalLoader } from './common/LazyViewLoader';
import { QuickHelpModal } from './common/QuickHelpModal';

// Lazy Loaded Generator Modals & Workspaces
const EvaluationLearningView = lazy(() =>
  import('./evaluation/EvaluationLearningView').then((m) => ({
    default: m.EvaluationLearningView,
  }))
);
const AbsensiGeneratorModal = lazy(() =>
  import('./administrasi/AbsensiGeneratorModal').then((m) => ({
    default: m.AbsensiGeneratorModal,
  }))
);
const JadwalPelajaranGeneratorModal = lazy(() =>
  import('./administrasi/JadwalPelajaranGeneratorModal').then((m) => ({
    default: m.JadwalPelajaranGeneratorModal,
  }))
);
const DaftarNilaiGeneratorModal = lazy(() =>
  import('./administrasi/DaftarNilaiGeneratorModal').then((m) => ({
    default: m.DaftarNilaiGeneratorModal,
  }))
);
const DataUsiaGeneratorModal = lazy(() =>
  import('./administrasi/DataUsiaGeneratorModal').then((m) => ({
    default: m.DataUsiaGeneratorModal,
  }))
);
const SuratOfficialGeneratorModal = lazy(() =>
  import('./administrasi/SuratOfficialGeneratorModal').then((m) => ({
    default: m.SuratOfficialGeneratorModal,
  }))
);
const SimulasiKenaikanKelasWorkspace = lazy(() =>
  import('./administrasi/SimulasiKenaikanKelasWorkspace').then((m) => ({
    default: m.SimulasiKenaikanKelasWorkspace,
  }))
);
const SimulasiTranskripKelas6Workspace = lazy(() =>
  import('./administrasi/SimulasiTranskripKelas6Workspace').then((m) => ({
    default: m.SimulasiTranskripKelas6Workspace,
  }))
);
const LatihanHarianGeneratorModal = lazy(() =>
  import('./administrasi/LatihanHarianGeneratorModal').then((m) => ({
    default: m.LatihanHarianGeneratorModal,
  }))
);
const ModulAjarGeneratorModal = lazy(() =>
  import('./administrasi/ModulAjarGeneratorModal').then((m) => ({
    default: m.ModulAjarGeneratorModal,
  }))
);
const LkpdGeneratorModal = lazy(() =>
  import('./administrasi/LkpdGeneratorModal').then((m) => ({
    default: m.LkpdGeneratorModal,
  }))
);
const ProtaGeneratorModal = lazy(() =>
  import('./administrasi/ProtaGeneratorModal').then((m) => ({
    default: m.ProtaGeneratorModal,
  }))
);
const PromesGeneratorModal = lazy(() =>
  import('./administrasi/PromesGeneratorModal').then((m) => ({
    default: m.PromesGeneratorModal,
  }))
);

interface AdministrasiViewProps {
  documents?: DocumentItem[];
  onEditDocument?: (doc: DocumentItem) => void;
}

type GeneratorCategory = 'all' | 'ai_kbm' | 'administrasi' | 'dokumen';

interface GeneratorCardItem {
  id:
    | 'modul_ajar'
    | 'lkpd'
    | 'prota'
    | 'promes'
    | 'latihan_harian'
    | 'absensi'
    | 'jadwal'
    | 'nilai'
    | 'usia'
    | 'surat'
    | 'simulasi_kenaikan'
    | 'simulasi_transkrip_k6';
  category: 'ai_kbm' | 'administrasi' | 'dokumen';
  title: string;
  description: string;
  icon: React.ReactNode;
}

const CATEGORY_STYLES: Record<
  GeneratorCardItem['category'],
  {
    iconWrap: string;
    hoverBorder: string;
    arrowHover: string;
  }
> = {
  ai_kbm: {
    iconWrap: 'bg-emerald-50 border-emerald-200/80 text-emerald-700',
    hoverBorder: 'hover:border-emerald-300',
    arrowHover: 'group-hover:text-emerald-600',
  },
  administrasi: {
    iconWrap: 'bg-sky-50 border-sky-200/80 text-sky-700',
    hoverBorder: 'hover:border-sky-300',
    arrowHover: 'group-hover:text-sky-600',
  },
  dokumen: {
    iconWrap: 'bg-indigo-50 border-indigo-200/80 text-indigo-700',
    hoverBorder: 'hover:border-indigo-300',
    arrowHover: 'group-hover:text-indigo-600',
  },
};

export const AdministrasiView: React.FC<AdministrasiViewProps> = () => {
  const [showEvaluationModule, setShowEvaluationModule] = useState(false);
  const [activeWorkspace, setActiveWorkspace] = useState<
    'none' | 'simulasi_kenaikan' | 'simulasi_transkrip_k6'
  >('none');
  const [selectedCategory, setSelectedCategory] = useState<GeneratorCategory>('all');

  // Generator Modals state
  const [activeModal, setActiveModal] = useState<
    | 'none'
    | 'modul_ajar'
    | 'lkpd'
    | 'prota'
    | 'promes'
    | 'latihan_harian'
    | 'absensi'
    | 'jadwal'
    | 'nilai'
    | 'usia'
    | 'surat'
  >('none');

  const [studentsList, setStudentsList] = useState<Student[]>([]);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeToStudents((res) => {
      if (res) setStudentsList(res);
    });
    return () => unsubscribe();
  }, []);

  const generatorCards: GeneratorCardItem[] = [
    {
      id: 'modul_ajar',
      category: 'ai_kbm',
      title: 'Modul Ajar',
      description: 'Rencana mengajar lengkap siap pakai',
      icon: <BookOpen className="w-4 h-4" />,
    },
    {
      id: 'lkpd',
      category: 'ai_kbm',
      title: 'LKPD Siswa',
      description: 'Lembar kerja dan aktivitas siswa',
      icon: <FileSpreadsheet className="w-4 h-4" />,
    },
    {
      id: 'prota',
      category: 'ai_kbm',
      title: 'Program Tahunan (PROTA)',
      description: 'Rencana materi dan minggu efektif setahun',
      icon: <Calendar className="w-4 h-4" />,
    },
    {
      id: 'promes',
      category: 'ai_kbm',
      title: 'Program Semester (PROMES)',
      description: 'Pembagian jadwal materi per minggu',
      icon: <FileSpreadsheet className="w-4 h-4" />,
    },
    {
      id: 'latihan_harian',
      category: 'ai_kbm',
      title: 'Latihan Harian',
      description: 'Soal latihan per bab dan kunci jawaban',
      icon: <FileText className="w-4 h-4" />,
    },
    {
      id: 'absensi',
      category: 'administrasi',
      title: 'Absensi Kelas',
      description: 'Daftar hadir dan rekap grafik bulanan',
      icon: <UserCheck className="w-4 h-4" />,
    },
    {
      id: 'jadwal',
      category: 'administrasi',
      title: 'Jadwal Pelajaran',
      description: 'Susun jadwal mengajar mingguan',
      icon: <Calendar className="w-4 h-4" />,
    },
    {
      id: 'nilai',
      category: 'administrasi',
      title: 'Daftar Nilai & Legger',
      description: 'Format rekap nilai otomatis Excel',
      icon: <Calculator className="w-4 h-4" />,
    },
    {
      id: 'simulasi_transkrip_k6',
      category: 'administrasi',
      title: 'Transkrip Kelas 6',
      description: 'Simulasi nilai ijazah 4 semester',
      icon: <Award className="w-4 h-4" />,
    },
    {
      id: 'usia',
      category: 'administrasi',
      title: 'Data Usia Siswa',
      description: 'Hitung otomatis umur siswa per 1 Juli',
      icon: <Users className="w-4 h-4" />,
    },
    {
      id: 'surat',
      category: 'dokumen',
      title: 'Surat Resmi',
      description: 'Buat surat dinas dan izin berkop sekolah',
      icon: <FileText className="w-4 h-4" />,
    },
    {
      id: 'simulasi_kenaikan',
      category: 'dokumen',
      title: 'Kenaikan Kelas',
      description: 'Atur dan bagi rombel kelas baru',
      icon: <Shuffle className="w-4 h-4" />,
    },
  ];

  const filteredCards = generatorCards.filter((card) => {
    if (selectedCategory === 'all') return true;
    return card.category === selectedCategory;
  });

  const handleCardClick = (id: GeneratorCardItem['id']) => {
    if (id === 'simulasi_kenaikan') {
      setActiveWorkspace('simulasi_kenaikan');
    } else if (id === 'simulasi_transkrip_k6') {
      setActiveWorkspace('simulasi_transkrip_k6');
    } else {
      setActiveModal(id);
    }
  };

  if (showEvaluationModule) {
    return (
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-4 sm:py-6 pb-24 md:pb-10 text-slate-900 font-sans">
        <Suspense fallback={<LazyViewLoader label="Memuat Modul Evaluasi Pembelajaran..." />}>
          <EvaluationLearningView onBack={() => setShowEvaluationModule(false)} />
        </Suspense>
      </div>
    );
  }

  if (activeWorkspace === 'simulasi_kenaikan') {
    return (
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-4 sm:py-6 pb-24 md:pb-10 text-slate-900 font-sans">
        <Suspense fallback={<LazyViewLoader label="Memuat Simulasi Kenaikan Kelas..." />}>
          <SimulasiKenaikanKelasWorkspace
            studentsList={studentsList}
            onBack={() => setActiveWorkspace('none')}
          />
        </Suspense>
      </div>
    );
  }

  if (activeWorkspace === 'simulasi_transkrip_k6') {
    return (
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-4 sm:py-6 pb-24 md:pb-10 text-slate-900 font-sans">
        <Suspense fallback={<LazyViewLoader label="Memuat Simulasi Transkrip Nilai Kelas 6..." />}>
          <SimulasiTranskripKelas6Workspace
            studentsList={studentsList}
            onBack={() => setActiveWorkspace('none')}
          />
        </Suspense>
      </div>
    );
  }

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-24 md:pb-10 text-slate-900 font-sans space-y-5">
      {/* 1. Header Utama Bersih + Filter Kategori */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-slate-200/80">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight text-balance">
            Administrasi &amp; Perangkat Ajar
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Pilih perangkat ajar, format kelas, atau surat yang mau dibuat.
          </p>
        </div>

        {/* Filter Kategori Ringkas + Bantuan Cara Pakai */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/80 overflow-x-auto scrollbar-none">
            {[
              { id: 'all' as const, label: 'Semua' },
              { id: 'ai_kbm' as const, label: 'Perangkat Ajar' },
              { id: 'administrasi' as const, label: 'Administrasi Kelas' },
              { id: 'dokumen' as const, label: 'Surat & Rombel' },
            ].map((tab) => {
              const isActive = selectedCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedCategory(tab.id)}
                  className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                    isActive
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setIsHelpOpen(true)}
            className="h-[44px] px-3 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            title="Panduan singkat cara membuat perangkat ajar & administrasi"
          >
            <HelpCircle className="w-3.5 h-3.5 shrink-0" />
            <span>Cara Pakai</span>
          </button>
        </div>
      </div>

      {/* 2. Strip Akses Cepat 1 Baris: Evaluasi Pembelajaran (Opsi A) */}
      <div className="px-4 py-3 rounded-2xl bg-white border border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-700 shrink-0">
            <GraduationCap className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 truncate">
              Ujian &amp; Kisi-Kisi
            </h2>
            <p className="text-xs text-slate-500 truncate">
              Buat kisi-kisi, kartu soal, dan naskah ujian resmi
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowEvaluationModule(true)}
          className="w-full sm:w-auto min-h-[40px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
        >
          <span>Buka</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 3. Grid Kartu Menu Ramping (3 Elemen: Ikon + Judul + 1 Baris Keterangan) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
        {filteredCards.map((card) => {
          const style = CATEGORY_STYLES[card.category];
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => handleCardClick(card.id)}
              className={`group text-left p-4 rounded-2xl bg-white border border-slate-200/90 ${style.hoverBorder} hover:shadow-sm transition-all duration-150 cursor-pointer flex items-start gap-3.5 min-h-[88px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500`}
            >
              <div
                className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${style.iconWrap}`}
              >
                {card.icon}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 truncate">
                    {card.title}
                  </h3>
                  <ArrowRight
                    className={`w-3.5 h-3.5 text-slate-300 shrink-0 transition-all duration-150 group-hover:translate-x-0.5 ${style.arrowHover}`}
                  />
                </div>
                <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                  {card.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Render Lazy Generator Modals On-Demand (Preserved 100% Functionality) */}
      {activeModal === 'modul_ajar' && (
        <Suspense fallback={<LazyModalLoader title="Modul Ajar" />}>
          <ModulAjarGeneratorModal
            isOpen={true}
            onClose={() => setActiveModal('none')}
          />
        </Suspense>
      )}

      {activeModal === 'lkpd' && (
        <Suspense fallback={<LazyModalLoader title="Lembar Kerja Peserta Didik" />}>
          <LkpdGeneratorModal
            isOpen={true}
            onClose={() => setActiveModal('none')}
          />
        </Suspense>
      )}

      {activeModal === 'prota' && (
        <Suspense fallback={<LazyModalLoader title="Program Tahunan (Prota)" />}>
          <ProtaGeneratorModal
            isOpen={true}
            onClose={() => setActiveModal('none')}
          />
        </Suspense>
      )}

      {activeModal === 'promes' && (
        <Suspense fallback={<LazyModalLoader title="Program Semester (Promes)" />}>
          <PromesGeneratorModal
            isOpen={true}
            onClose={() => setActiveModal('none')}
          />
        </Suspense>
      )}

      {activeModal === 'latihan_harian' && (
        <Suspense fallback={<LazyModalLoader title="Latihan Harian" />}>
          <LatihanHarianGeneratorModal
            isOpen={true}
            onClose={() => setActiveModal('none')}
          />
        </Suspense>
      )}

      {activeModal === 'absensi' && (
        <Suspense fallback={<LazyModalLoader title="Absensi Bulanan" />}>
          <AbsensiGeneratorModal
            isOpen={true}
            onClose={() => setActiveModal('none')}
            studentsList={studentsList}
          />
        </Suspense>
      )}

      {activeModal === 'jadwal' && (
        <Suspense fallback={<LazyModalLoader title="Jadwal Pelajaran" />}>
          <JadwalPelajaranGeneratorModal
            isOpen={true}
            onClose={() => setActiveModal('none')}
          />
        </Suspense>
      )}

      {activeModal === 'nilai' && (
        <Suspense fallback={<LazyModalLoader title="Daftar Nilai" />}>
          <DaftarNilaiGeneratorModal
            isOpen={true}
            onClose={() => setActiveModal('none')}
            studentsList={studentsList}
          />
        </Suspense>
      )}

      {activeModal === 'usia' && (
        <Suspense fallback={<LazyModalLoader title="Data Usia Siswa" />}>
          <DataUsiaGeneratorModal
            isOpen={true}
            onClose={() => setActiveModal('none')}
            studentsList={studentsList}
          />
        </Suspense>
      )}

      {activeModal === 'surat' && (
        <Suspense fallback={<LazyModalLoader title="Surat Resmi" />}>
          <SuratOfficialGeneratorModal
            isOpen={true}
            onClose={() => setActiveModal('none')}
            studentsList={studentsList}
          />
        </Suspense>
      )}

      <QuickHelpModal
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        title="Cara Pakai Administrasi & Perangkat Ajar"
        subtitle="Panduan singkat 4 langkah membuat berkas siap cetak"
        steps={[
          {
            title: 'Pilih Kategori atau Langsung Klik Kartu',
            description:
              'Pilih kartu dokumen yang ingin dibuat (Modul Ajar, LKPD, Absensi, Jadwal, Daftar Nilai, atau Surat Resmi).',
          },
          {
            title: 'Isi Kelas, Mapel & Keterangan Singkat',
            description:
              'Lengkapi kolom yang tersedia sesuai kelas dan kebutuhan mengajar Anda. Data nama siswa kelas sudah otomatis siap dipilih.',
          },
          {
            title: 'Klik Buat / Pratinjau Hasil',
            description:
              'Tunggu beberapa detik hingga dokumen selesai disusun dan tampil di layar untuk Anda periksa.',
          },
          {
            title: 'Wajib Unduh File ke HP / Laptop',
            description:
              'Klik tombol Unduh Word/Excel/PDF agar file tersimpan aman di perangkat Anda sendiri untuk dicetak.',
          },
        ]}
        tipText="Hasil pembuatan dokumen tidak disimpan otomatis selamanya di Admin. Pastikan selalu mengunduh berkas setelah selesai."
      />
    </div>
  );
};

