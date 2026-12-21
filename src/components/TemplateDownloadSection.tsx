import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  FileSpreadsheet,
  LayoutTemplate,
  GraduationCap,
  Download,
  ExternalLink,
  Edit2,
  FileDown,
  FileText,
  FolderUp,
  FolderOpen,
  Info,
  ClipboardList,
  ArrowRight,
  Clock3,
  Calendar,
  Settings2,
  X,
  Sparkles,
  Calculator,
  Plus,
  Trash2,
  Check,
  ChevronsRight,
  Copy,
  BarChart2,
  CheckCircle2,
  FlaskConical,
  CheckSquare,
  BookOpen,
  Globe,
  FolderArchive,
} from 'lucide-react';

import {
  SchoolTemplateItem,
  ExamBreakdownItem,
  ExamUploadConfig,
  ExamScheduleSet,
  ExamScheduleRow,
  ActiveExamSchedule,
  DEFAULT_EXAM_BREAKDOWNS,
  DEFAULT_EXAM_SCHEDULES,
  DEFAULT_ACTIVE_EXAM_SCHEDULE,
} from '../types';

import {
  sanitizeDriveUrl,
} from '../utils/driveHelpers';

import { checkFeatureAccess, verifyActiveTokenRealtime } from '../services/tokenAuthService';
import { getActiveTeacherSession, verifyActiveTeacherSessionRealtime } from '../services/teacherStorage';
import { LazyModalLoader } from './common/LazyViewLoader';

const EditTemplateModal = React.lazy(() =>
  import('./EditTemplateModal').then((m) => ({
    default: m.EditTemplateModal,
  }))
);
const AnalisisSoalGeneratorModal = React.lazy(() =>
  import('./AnalisisSoalGeneratorModal').then((m) => ({
    default: m.AnalisisSoalGeneratorModal,
  }))
);
const DaftarNilaiGeneratorModal = React.lazy(() =>
  import('./administrasi/DaftarNilaiGeneratorModal').then((m) => ({
    default: m.DaftarNilaiGeneratorModal,
  }))
);
const ActiveExamScheduleModal = React.lazy(() =>
  import('./ActiveExamScheduleModal').then((m) => ({
    default: m.ActiveExamScheduleModal,
  }))
);
const PbsCopyModal = React.lazy(() =>
  import('./PbsCopyModal').then((m) => ({
    default: m.PbsCopyModal,
  }))
);
const TokenAccessModal = React.lazy(() =>
  import('./auth/TokenAccessModal').then((m) => ({
    default: m.TokenAccessModal,
  }))
);
const DriveFolderTransitionModal = React.lazy(() =>
  import('./DriveFolderTransitionModal').then((m) => ({
    default: m.DriveFolderTransitionModal,
  }))
);
const EditCustomWebLinkModal = React.lazy(() =>
  import('./EditCustomWebLinkModal').then((m) => ({
    default: m.EditCustomWebLinkModal,
  }))
);
const RaporTypeSelectionModal = React.lazy(() =>
  import('./RaporTypeSelectionModal').then((m) => ({
    default: m.RaporTypeSelectionModal,
  }))
);
const CompletedAnalysisDownloadBoxModal = React.lazy(() =>
  import('./analysis/CompletedAnalysisDownloadBoxModal').then((m) => ({
    default: m.CompletedAnalysisDownloadBoxModal,
  }))
);

interface TemplateDownloadSectionProps {
  templates: SchoolTemplateItem[];

  examBreakdowns?: ExamBreakdownItem[];

  examSchedules?: ExamScheduleSet[];

  activeExamSchedule?: ActiveExamSchedule;

  examConfig?: ExamUploadConfig;

  isAdmin?: boolean;

  onRequestTeacherAuth?: (targetName: string, onSuccessCallback?: () => void) => void;

  onUpdateTemplate?: (
    templateId: string,
    updates: Partial<SchoolTemplateItem>
  ) => Promise<void>;

  onUpdateExamConfig?: (
    updates: Partial<ExamUploadConfig>
  ) => Promise<void>;

  onNavigateToTracking?: () => void;

  onOpenEvaluation?: () => void;

  onOpenRaporSts?: () => void;

  onOpenRaporAgama?: () => void;
}

type TemplateMenuConfig = {
  title: string;
  description: string;
  fileFormat: string;
  buttonLabel: string;
};

/**
 * Shortcut Salin Data (PBS) sengaja disembunyikan sementara.
 * Ubah menjadi true jika suatu saat shortcut ini ingin ditampilkan kembali.
 * Fitur/modal aslinya tetap dipertahankan.
 */
const SHOW_PBS_COPY_SHORTCUT = false;

const TEMPLATE_MENU_CONFIG: Record<
  SchoolTemplateItem['category'],
  TemplateMenuConfig
> = {
  analisis_soal: {
    title: 'Olah Nilai & Analisis Soal',
    description:
      'Olah nilai ulangan/ujian, cek ketuntasan (KKTP), & unduh file Excel.',
    fileFormat: 'Excel (.xlsx)',
    buttonLabel: 'Buat Analisis',
  },

  rapor: {
    title: 'Rapor STS & Penilaian',
    description:
      'Pengisian nilai rapor tengah semester, catatan wali kelas, dan rekap nilai.',
    fileFormat: 'Excel (.xlsx)',
    buttonLabel: 'Buka Rapor STS',
  },

  folder_soal: {
    title: 'Setor Naskah Soal',
    description:
      'Unggah berkas naskah soal siap cetak ke folder Drive panitia.',
    fileFormat: 'Google Drive',
    buttonLabel: 'Buka Folder Drive',
  },

  tracking_soal: {
    title: 'Pantau Pengumpulan Soal',
    description:
      'Lihat status pengumpulan dan pencetakan naskah soal seluruh kelas.',
    fileFormat: 'Menu Pantau Soal',
    buttonLabel: 'Buka Pantau Soal',
  },
};

/**
 * ============================================================
 * HELPER INFO BUTIR SOAL
 * ============================================================
 */

/**
 * Mengambil angka pertama dari teks seperti:
 *
 * "20 Soal Pilihan Ganda (Bobot 1)"
 * menjadi:
 *
 * 20
 */
const extractQuestionCount = (
  value?: string
): number => {
  if (!value) return 0;

  const match =
    String(value).match(/\d+/);

  return match
    ? Number(match[0]) || 0
    : 0;
};

/**
 * Label singkat tab Info Butir Soal.
 *
 * Hanya 3 jenis ujian:
 * 0 = STS
 * 1 = SAS
 * 2 = US
 */
const getExamShortLabel = (
  index: number
): string => {
  switch (index) {
    case 0:
      return 'STS';

    case 1:
      return 'SAS';

    case 2:
      return 'US';

    default:
      return 'Ujian';
  }
};

/**
 * Label Bagian C dibuat tetap dinamis.
 *
 * Contoh:
 * "5 Soal Uraian"
 * "5 Soal Essay"
 * "5 Soal Menjodohkan"
 */
const getPartCLabel = (
  value?: string
): string => {
  const text =
    String(value || '').toLowerCase();

  if (
    text.includes('menjodohkan')
  ) {
    return 'Menjodohkan';
  }

  if (
    text.includes('essay')
  ) {
    return 'Essay';
  }

  return 'Uraian';
};

/**
 * ============================================================
 * KETENTUAN BUTIR SOAL
 * ============================================================
 *
 * Data ini hanya digunakan untuk tampilan Info Butir Soal.
 * Struktur dibuat terpisah dari examBreakdowns agar tidak
 * mengganggu fungsi lama yang memakai detail ujian.
 *
 * STS, SAS, dan US memiliki konfigurasi masing-masing.
 * Untuk saat ini nilainya mengikuti ketentuan yang diberikan.
 */
type QuestionRuleRow = {
  label: string;
  pg: number;
  isian: number;
  essay: number;
};

type QuestionRuleSet = {
  label: string;
  rows: QuestionRuleRow[];
};

const DEFAULT_QUESTION_RULES: QuestionRuleSet[] = [
  {
    label: 'STS',
    rows: [
      { label: '1–2', pg: 20, isian: 10, essay: 5 },
      { label: '3', pg: 25, isian: 10, essay: 5 },
      { label: '4–6', pg: 30, isian: 5, essay: 5 },
      { label: 'B. Arab', pg: 30, isian: 5, essay: 5 },
      { label: 'B. Inggris', pg: 30, isian: 5, essay: 5 },
      { label: 'Matematika', pg: 30, isian: 5, essay: 5 },
    ],
  },
  {
    label: 'SAS',
    rows: [
      { label: '1–2', pg: 20, isian: 10, essay: 5 },
      { label: '3', pg: 25, isian: 10, essay: 5 },
      { label: '4–6', pg: 30, isian: 5, essay: 5 },
      { label: 'B. Arab', pg: 30, isian: 5, essay: 5 },
      { label: 'B. Inggris', pg: 30, isian: 5, essay: 5 },
      { label: 'Matematika', pg: 30, isian: 5, essay: 5 },
    ],
  },
  {
    label: 'US',
    rows: [
      { label: '1–2', pg: 20, isian: 10, essay: 5 },
      { label: '3', pg: 25, isian: 10, essay: 5 },
      { label: '4–6', pg: 30, isian: 5, essay: 5 },
      { label: 'B. Arab', pg: 30, isian: 5, essay: 5 },
      { label: 'B. Inggris', pg: 30, isian: 5, essay: 5 },
      { label: 'Matematika', pg: 30, isian: 5, essay: 5 },
    ],
  },
];

export const TemplateDownloadSection: React.FC<
  TemplateDownloadSectionProps
> = ({
  templates,
  examBreakdowns = DEFAULT_EXAM_BREAKDOWNS,
  examSchedules = DEFAULT_EXAM_SCHEDULES,
  activeExamSchedule = DEFAULT_ACTIVE_EXAM_SCHEDULE,
  examConfig,
  isAdmin = false,
  onRequestTeacherAuth,
  onUpdateTemplate,
  onUpdateExamConfig,
  onNavigateToTracking,
  onOpenEvaluation,
  onOpenRaporSts,
  onOpenRaporAgama,
}) => {
  const [showEditCustomWebLinkModal, setShowEditCustomWebLinkModal] = useState(false);
  const [showRaporTypeModal, setShowRaporTypeModal] = useState(false);
  const [quickLinkNotice, setQuickLinkNotice] = useState<string | null>(null);

  const [
    editingTemplate,
    setEditingTemplate,
  ] = useState<SchoolTemplateItem | null>(
    null
  );

  const [
    selectedExamBreakdown,
    setSelectedExamBreakdown,
  ] = useState<ExamBreakdownItem | null>(
    null
  );

  const [
    showBreakdownSelector,
    setShowBreakdownSelector,
  ] = useState(false);

  const [
    selectedExamIndex,
    setSelectedExamIndex,
  ] = useState(0);

  // ============================================================
  // JADWAL UJIAN
  // ============================================================

  const [
    showScheduleModal,
    setShowScheduleModal,
  ] = useState(false);

  const [
    selectedScheduleIndex,
    setSelectedScheduleIndex,
  ] = useState(0);

  const [schedulesData, setSchedulesData] = useState<ExamScheduleSet[]>(
    examSchedules && examSchedules.length > 0 ? examSchedules : DEFAULT_EXAM_SCHEDULES
  );

  const [isEditingSchedule, setIsEditingSchedule] = useState(false);
  const [editingScheduleRows, setEditingScheduleRows] = useState<ExamScheduleRow[]>([]);
  const [editingSchedulePeriod, setEditingSchedulePeriod] = useState('');
  const [editingScheduleDuration, setEditingScheduleDuration] = useState('');
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);

  // ============================================================
  // KALKULATOR SKOR NILAI
  // ============================================================

  const [
    showScoreCalculator,
    setShowScoreCalculator,
  ] = useState(false);

  const [
    scoreTotalQuestions,
    setScoreTotalQuestions,
  ] = useState('');

  const [
    scoreCorrectAnswers,
    setScoreCorrectAnswers,
  ] = useState('');
  const [
    isEditingBreakdown,
    setIsEditingBreakdown,
  ] = useState(false);

  const [editingQuestionRules, setEditingQuestionRules] =
    useState<QuestionRuleRow[]>([]);

  const [isSavingBreakdown, setIsSavingBreakdown] =
    useState(false);

  const [
    showOlahNilaiChoiceModal,
    setShowOlahNilaiChoiceModal,
  ] = useState(false);

  const [
    isAnalisisGeneratorOpen,
    setIsAnalisisGeneratorOpen,
  ] = useState(false);

  const [
    isDaftarNilaiOpen,
    setIsDaftarNilaiOpen,
  ] = useState(false);

  const [isCompletedDownloadBoxOpen, setIsCompletedDownloadBoxOpen] = useState(false);

  useEffect(() => {
    if (!showOlahNilaiChoiceModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowOlahNilaiChoiceModal(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showOlahNilaiChoiceModal]);

  const [
    isTokenModalOpen,
    setIsTokenModalOpen,
  ] = useState(false);

  const [isPbsModalOpen, setIsPbsModalOpen] = useState(false);

  const [pendingFeatureType, setPendingFeatureType] = useState<'analysis' | 'evaluation' | null>(null);

  const [driveTransitionModal, setDriveTransitionModal] = useState<{
    isOpen: boolean;
    targetUrl: string;
    title: string;
  }>({
    isOpen: false,
    targetUrl: '',
    title: '',
  });

  const launchDriveLink = (tpl: SchoolTemplateItem) => {
    const url = sanitizeDriveUrl(tpl.driveUrl);
    if (!url) return;

    if (tpl.category === 'folder_soal' || tpl.id === 'tmpl_folder_soal') {
      setDriveTransitionModal({
        isOpen: true,
        targetUrl: url,
        title:
          tpl.title && tpl.title !== 'Folder Kosong Pengumpulan Soal'
            ? tpl.title
            : 'Setor Naskah Soal',
      });
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  // Handler for opening protected drive templates (Template Rapor & Folder Kosong)
  const handleOpenDriveTemplate = async (tpl: SchoolTemplateItem) => {
    const config = TEMPLATE_MENU_CONFIG[tpl.category];
    const featureTitle = config ? config.title : 'Template';

    if (!isAdmin) {
      const activeTeacher = getActiveTeacherSession();
      if (!activeTeacher) {
        if (onRequestTeacherAuth) {
          onRequestTeacherAuth(featureTitle, () => {
            launchDriveLink(tpl);
          });
        }
        return;
      }

      // JIT Real-time verification (check if kicked / blocked in Firestore)
      const verification = await verifyActiveTeacherSessionRealtime();
      if (!verification.isValid) {
        if (onRequestTeacherAuth) {
          onRequestTeacherAuth(featureTitle, () => {
            launchDriveLink(tpl);
          });
        }
        return;
      }
    }

    launchDriveLink(tpl);
  };

  const handleOpenAnalisisGenerator = async () => {
    // 1. Instant local fast check
    const { hasAccess } = checkFeatureAccess('analysis', !!isAdmin);
    if (!hasAccess) {
      setPendingFeatureType('analysis');
      setIsTokenModalOpen(true);
      return;
    }

    // 2. Realtime Cloud Firestore validation (check revoked / expired / kicked device)
    if (!isAdmin) {
      const { isValid } = await verifyActiveTokenRealtime('analysis', false);
      if (!isValid) {
        setPendingFeatureType('analysis');
        setIsTokenModalOpen(true);
        return;
      }
    }

    setShowOlahNilaiChoiceModal(true);
  };

  const handleOpenCompletedAnalysisBox = async () => {
    if (!isAdmin) {
      const activeTeacher = getActiveTeacherSession();
      if (!activeTeacher) {
        if (onRequestTeacherAuth) {
          onRequestTeacherAuth('Kotak Unduhan Berkas Analisis Lengkap', () => {
            setIsCompletedDownloadBoxOpen(true);
          });
        }
        return;
      }

      const verification = await verifyActiveTeacherSessionRealtime();
      if (!verification.isValid) {
        if (onRequestTeacherAuth) {
          onRequestTeacherAuth('Kotak Unduhan Berkas Analisis Lengkap', () => {
            setIsCompletedDownloadBoxOpen(true);
          });
        }
        return;
      }
    }

    setIsCompletedDownloadBoxOpen(true);
  };

  const handleOpenEvaluationFeature = async () => {
    // 1. Instant local fast check
    const { hasAccess } = checkFeatureAccess('evaluation', !!isAdmin);
    if (!hasAccess) {
      setPendingFeatureType('evaluation');
      setIsTokenModalOpen(true);
      return;
    }

    // 2. Realtime Cloud Firestore validation
    if (!isAdmin) {
      const { isValid } = await verifyActiveTokenRealtime('evaluation', false);
      if (!isValid) {
        setPendingFeatureType('evaluation');
        setIsTokenModalOpen(true);
        return;
      }
    }

    if (onOpenEvaluation) {
      onOpenEvaluation();
    }
  };

  const handleOpenQuickCustomWebLink = () => {
    const rawUrl = (examConfig?.customWebLinkUrl || '').trim();
    if (rawUrl) {
      let finalUrl = rawUrl;
      if (!/^https?:\/\//i.test(finalUrl)) {
        finalUrl = 'https://' + finalUrl;
      }
      window.open(finalUrl, '_blank', 'noopener,noreferrer');
      setQuickLinkNotice(null);
      return;
    }

    if (isAdmin) {
      setShowEditCustomWebLinkModal(true);
      return;
    }

    setQuickLinkNotice(
      'Link e-Rapor belum diatur oleh Admin sekolah. Silakan hubungi Admin.'
    );
    setTimeout(() => {
      setQuickLinkNotice((prev) =>
        prev?.includes('Link e-Rapor') ? null : prev
      );
    }, 4500);
  };

  const effectiveBreakdowns = (
    examBreakdowns.length > 0
      ? examBreakdowns
      : DEFAULT_EXAM_BREAKDOWNS
  )
    .filter(
      (item) =>
        item.id !== 'penilaian-harian' &&
        !item.name.toLowerCase().includes('penilaian harian')
    )
    .slice(0, 3);

  const activeBreakdown =
    effectiveBreakdowns[
      selectedExamIndex
    ] ??
    effectiveBreakdowns[0] ??
    null;

  /**
   * ============================================================
   * MENU TEMPLATE
   * ============================================================
   *
   * Tiga menu berikut berasal dari Firestore.
   * Tracking dibuat sebagai menu internal terpisah.
   */
  const templateCategories:
    SchoolTemplateItem['category'][] = [
      'analisis_soal',
      'rapor',
      'folder_soal',
    ];

  const getTemplateItem = (category: SchoolTemplateItem['category']): SchoolTemplateItem => {
    const existing = templates.find((t) => t.category === category);
    if (existing) return existing;
    return {
      id: `tmpl_${category}`,
      category: category,
      title: TEMPLATE_MENU_CONFIG[category]?.title || '',
      description: TEMPLATE_MENU_CONFIG[category]?.description || '',
      fileFormat: TEMPLATE_MENU_CONFIG[category]?.fileFormat || '',
      driveUrl: '',
      updatedAt: '',
    };
  };

  /**
   * Component Latar Belakang Awan Lembut & Volumetric Multi-Layer
   * Menghasilkan efek awan bercahaya multi-layer di belakang aset 3D yang memenuhi area card
   * dengan opacity rendah yang elegan sehingga tidak mengganggu teks maupun tombol.
   */
  const CardCloudBackground = ({
    theme,
  }: {
    theme: 'indigo' | 'cyan' | 'amber' | 'emerald' | 'purple';
  }) => {
    const themeStyles = {
      indigo: {
        nebula: 'from-indigo-600/20 via-purple-600/10 to-transparent',
        puffsPrimary: 'rgba(129, 140, 248, 0.18)',
        puffsSecondary: 'rgba(167, 139, 250, 0.14)',
        puffsTertiary: 'rgba(192, 132, 252, 0.10)',
        mistBase: 'from-indigo-600/25 via-indigo-950/15 to-transparent',
      },
      cyan: {
        nebula: 'from-cyan-500/20 via-teal-500/10 to-transparent',
        puffsPrimary: 'rgba(34, 211, 238, 0.18)',
        puffsSecondary: 'rgba(45, 212, 191, 0.14)',
        puffsTertiary: 'rgba(56, 189, 248, 0.10)',
        mistBase: 'from-cyan-500/25 via-cyan-950/15 to-transparent',
      },
      amber: {
        nebula: 'from-amber-500/20 via-orange-500/10 to-transparent',
        puffsPrimary: 'rgba(251, 191, 36, 0.18)',
        puffsSecondary: 'rgba(251, 146, 60, 0.14)',
        puffsTertiary: 'rgba(253, 224, 71, 0.10)',
        mistBase: 'from-amber-500/25 via-amber-950/15 to-transparent',
      },
      emerald: {
        nebula: 'from-emerald-500/20 via-teal-500/10 to-transparent',
        puffsPrimary: 'rgba(52, 211, 153, 0.18)',
        puffsSecondary: 'rgba(45, 212, 191, 0.14)',
        puffsTertiary: 'rgba(110, 231, 183, 0.10)',
        mistBase: 'from-emerald-500/25 via-emerald-950/15 to-transparent',
      },
      purple: {
        nebula: 'from-purple-500/20 via-fuchsia-500/10 to-transparent',
        puffsPrimary: 'rgba(192, 132, 252, 0.18)',
        puffsSecondary: 'rgba(232, 121, 249, 0.14)',
        puffsTertiary: 'rgba(216, 180, 254, 0.10)',
        mistBase: 'from-purple-500/25 via-purple-950/15 to-transparent',
      },
    };

    const cur = themeStyles[theme];

    return (
      <div className="absolute inset-0 pointer-events-none overflow-hidden select-none">
        {/* Layer 1: Ambient Radial Nebula covering full card */}
        <div
          className={`absolute -inset-4 bg-radial ${cur.nebula} blur-xl sm:blur-3xl opacity-60 group-hover:opacity-90 group-hover:scale-110 transition-all duration-700`}
        />

        {/* Mobile Light Ambient Glow (Zero SVG filter overhead on mobile phones) */}
        <div
          className="block sm:hidden absolute inset-0 bg-radial from-white/10 via-transparent to-transparent opacity-40 pointer-events-none"
        />

        {/* Layer 2 (Tablet/Desktop only): Wide Background Cloud Layer (Distant Soft Clouds) */}
        <svg
          viewBox="0 0 200 120"
          preserveAspectRatio="none"
          className="hidden sm:block absolute inset-0 w-full h-full opacity-60 group-hover:opacity-85 transition-opacity duration-700 filter blur-[6px]"
          fill="none"
        >
          {/* Broad soft cloud masses covering upper and middle card */}
          <circle cx="35" cy="50" r="45" fill={cur.puffsTertiary} />
          <circle cx="100" cy="45" r="55" fill={cur.puffsSecondary} />
          <circle cx="165" cy="50" r="45" fill={cur.puffsTertiary} />
          <ellipse cx="100" cy="70" rx="90" ry="35" fill={cur.puffsTertiary} />
        </svg>

        {/* Layer 3 (Tablet/Desktop only): Mid-ground Organic Cloud Formation directly framing the 3D Asset */}
        <div className="hidden sm:flex absolute inset-0 items-center justify-center">
          <svg
            viewBox="0 0 160 100"
            className="w-[115%] h-auto opacity-75 group-hover:opacity-95 group-hover:scale-105 transition-all duration-700 filter blur-[2.5px]"
            fill="none"
          >
            {/* Base lower puff */}
            <ellipse cx="80" cy="65" rx="68" ry="26" fill={cur.puffsPrimary} />
            {/* Left flank puff */}
            <circle cx="44" cy="52" r="30" fill={cur.puffsSecondary} />
            {/* Main center top puff */}
            <circle cx="80" cy="40" r="35" fill={cur.puffsPrimary} />
            {/* Right flank puff */}
            <circle cx="118" cy="52" r="30" fill={cur.puffsSecondary} />
            {/* Upper secondary puff */}
            <circle cx="98" cy="32" r="22" fill={cur.puffsTertiary} />
            <circle cx="62" cy="34" r="20" fill={cur.puffsTertiary} />
          </svg>
        </div>

        {/* Layer 4: Volumetric Mist Floor to fuse bottom seamlessly */}
        <div
          className={`absolute bottom-0 inset-x-0 h-16 bg-gradient-to-t ${cur.mistBase} blur-sm sm:blur-md opacity-70 group-hover:opacity-90 transition-opacity duration-500`}
        />
      </div>
    );
  };

  const visibleTemplates =
    templateCategories
      .map((category) =>
        templates.find(
          (template) =>
            template.category ===
            category
        )
      )
      .filter(Boolean) as SchoolTemplateItem[];

  /**
   * ============================================================
   * THEME TEMPLATE
   * ============================================================
   */

  const getTemplateTheme = (
    category: SchoolTemplateItem['category']
  ) => {
    switch (category) {
      case 'analisis_soal':
        return {
          cardBg:
            'bg-gradient-to-br from-[#121E28] via-[#14232F] to-[#111A24]',
          cardBorder:
            'border-cyan-500/30 hover:border-cyan-400/70',
          hoverGlow:
            'group-hover:shadow-cyan-500/15',
          ambientGradient:
            'from-cyan-500/20 to-teal-500/0',
          iconBg:
            'bg-cyan-500/15 border border-cyan-500/30 text-cyan-300',
          badgeBg:
            'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
          btnBg:
            'bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold shadow-cyan-500/20',
          titleHover:
            'group-hover:text-cyan-300',
          buttonIcon: Download,
        };

      case 'rapor':
        return {
          cardBg:
            'bg-gradient-to-br from-[#241A14] via-[#2A1E14] to-[#1A1412]',
          cardBorder:
            'border-amber-500/30 hover:border-amber-400/70',
          hoverGlow:
            'group-hover:shadow-amber-500/15',
          ambientGradient:
            'from-amber-500/20 to-orange-500/0',
          iconBg:
            'bg-amber-500/15 border border-amber-500/30 text-amber-300',
          badgeBg:
            'bg-amber-500/15 text-amber-300 border-amber-500/30',
          btnBg:
            'bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold shadow-amber-500/20',
          titleHover:
            'group-hover:text-amber-300',
          buttonIcon: Download,
        };

      case 'folder_soal':
        return {
          cardBg:
            'bg-gradient-to-br from-[#12221E] via-[#142A24] to-[#0F1B18]',
          cardBorder:
            'border-emerald-500/30 hover:border-emerald-400/70',
          hoverGlow:
            'group-hover:shadow-emerald-500/15',
          ambientGradient:
            'from-emerald-500/20 to-teal-500/0',
          iconBg:
            'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300',
          badgeBg:
            'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
          btnBg:
            'bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold shadow-emerald-500/20',
          titleHover:
            'group-hover:text-emerald-300',
          buttonIcon: FolderOpen,
        };

      case 'tracking_soal':
        return {
          cardBg:
            'bg-gradient-to-br from-[#1E122E] via-[#251538] to-[#180E24]',
          cardBorder:
            'border-purple-500/30 hover:border-purple-400/70',
          hoverGlow:
            'group-hover:shadow-purple-500/15',
          ambientGradient:
            'from-purple-500/20 to-indigo-500/0',
          iconBg:
            'bg-purple-500/15 border border-purple-500/30 text-purple-300',
          badgeBg:
            'bg-purple-500/15 text-purple-300 border-purple-500/30',
          btnBg:
            'bg-purple-500 hover:bg-purple-400 text-white font-bold shadow-purple-500/20',
          titleHover:
            'group-hover:text-purple-300',
          buttonIcon: ClipboardList,
        };
    }
  };

  /**
   * ============================================================
   * TEMPLATE ICON
   * ============================================================
   */

  const getTemplateIcon = (
    category: SchoolTemplateItem['category']
  ) => {
    switch (category) {
      case 'analisis_soal':
        return (
          <FileSpreadsheet className="w-6 h-6 text-cyan-400" />
        );

      case 'rapor':
        return (
          <GraduationCap className="w-6 h-6 text-amber-400" />
        );

      case 'folder_soal':
        return (
          <FolderUp className="w-6 h-6 text-emerald-400" />
        );

      case 'tracking_soal':
        return (
          <ClipboardList className="w-6 h-6 text-purple-400" />
        );

      default:
        return (
          <LayoutTemplate className="w-6 h-6 text-indigo-400" />
        );
    }
  };

  /**
   * ============================================================
   * BUKA INFO BUTIR SOAL
   * ============================================================
   */

  const getQuestionRulesForIndex = (index: number): QuestionRuleRow[] => {
    const savedRules = effectiveBreakdowns[index]?.questionRules;

    if (Array.isArray(savedRules) && savedRules.length > 0) {
      return savedRules.map((row) => ({
        label: row.label,
        pg: Number(row.pg) || 0,
        isian: Number(row.isian) || 0,
        essay: Number(row.essay) || 0,
      }));
    }

    return (
      DEFAULT_QUESTION_RULES[
        Math.min(index, DEFAULT_QUESTION_RULES.length - 1)
      ]?.rows.map((row) => ({ ...row })) || []
    );
  };

  const beginEditingBreakdown = () => {
    setEditingQuestionRules(
      getQuestionRulesForIndex(selectedExamIndex)
    );
    setIsEditingBreakdown(true);
  };

  const updateEditingQuestionRule = (
    rowIndex: number,
    field: 'label' | 'pg' | 'isian' | 'essay',
    value: string
  ) => {
    setEditingQuestionRules((current) =>
      current.map((row, index) =>
        index === rowIndex
          ? {
              ...row,
              [field]:
                field === 'label'
                  ? value
                  : Math.max(0, Number(value) || 0),
            }
          : row
      )
    );
  };

  const addEditingQuestionRule = () => {
    setEditingQuestionRules((current) => [
      ...current,
      {
        label: 'Mapel Baru',
        pg: 0,
        isian: 0,
        essay: 0,
      },
    ]);
  };

  const deleteEditingQuestionRule = (rowIndex: number) => {
    setEditingQuestionRules((current) => {
      if (current.length <= 1) {
        return current;
      }

      return current.filter((_, index) => index !== rowIndex);
    });
  };

  const saveBreakdownRules = async () => {
    if (!onUpdateExamConfig) {
      setIsEditingBreakdown(false);
      return;
    }

    try {
      setIsSavingBreakdown(true);

      const updatedBreakdowns = effectiveBreakdowns
        .filter(
          (item) =>
            item.id !== 'penilaian-harian' &&
            !item.name.toLowerCase().includes('penilaian harian')
        )
        .slice(0, 3)
        .map((item, index) =>
          index === selectedExamIndex
            ? {
                ...item,
                questionRules: editingQuestionRules.map(
                  (row, rowIndex) => ({
                    id: `${item.id}-rule-${rowIndex}`,
                    label: row.label,
                    pg: Number(row.pg) || 0,
                    isian: Number(row.isian) || 0,
                    essay: Number(row.essay) || 0,
                  })
                ),
              }
            : item
        );

      await onUpdateExamConfig({
        examBreakdowns: updatedBreakdowns,
      });

      setIsEditingBreakdown(false);
    } catch (error) {
      console.error('Gagal menyimpan ketentuan butir soal:', error);
      window.alert(
        'Gagal menyimpan ketentuan butir soal. Silakan coba lagi.'
      );
    } finally {
      setIsSavingBreakdown(false);
    }
  };

  const openBreakdownModal = () => {
    setSelectedExamIndex(0);
    setSelectedExamBreakdown(null);
    setEditingQuestionRules(getQuestionRulesForIndex(0));
    setIsEditingBreakdown(false);
    setShowBreakdownSelector(true);
  };

  const closeBreakdownModal = () => {
    setShowBreakdownSelector(false);
    setSelectedExamBreakdown(null);
    setIsEditingBreakdown(false);
  };

  // ============================================================
  // HANDLER JADWAL UJIAN
  // ============================================================
  const activeSchedule =
    schedulesData[selectedScheduleIndex] || DEFAULT_EXAM_SCHEDULES[0];

  const openScheduleModal = () => {
    setSelectedScheduleIndex(0);
    setIsEditingSchedule(false);
    setShowScheduleModal(true);
  };

  const closeScheduleModal = () => {
    setShowScheduleModal(false);
    setIsEditingSchedule(false);
  };

  const handleStartEditSchedule = () => {
    setEditingScheduleRows(
      JSON.parse(JSON.stringify(activeSchedule.rows || []))
    );
    setEditingSchedulePeriod(activeSchedule.period || '');
    setEditingScheduleDuration(activeSchedule.duration || '');
    setIsEditingSchedule(true);
  };

  const handleSaveSchedule = async () => {
    setIsSavingSchedule(true);
    try {
      const updatedSchedules = schedulesData.map((s, idx) => {
        if (idx === selectedScheduleIndex) {
          return {
            ...s,
            period: editingSchedulePeriod,
            duration: editingScheduleDuration,
            rows: editingScheduleRows,
          };
        }
        return s;
      });
      setSchedulesData(updatedSchedules);
      if (onUpdateExamConfig) {
        await onUpdateExamConfig({ examSchedules: updatedSchedules });
      }
      setIsEditingSchedule(false);
    } catch (error) {
      console.error('Gagal menyimpan jadwal ujian:', error);
      window.alert('Gagal menyimpan jadwal ujian. Silakan coba lagi.');
    } finally {
      setIsSavingSchedule(false);
    }
  };

  const handleAddScheduleRow = () => {
    const newRow: ExamScheduleRow = {
      id: `sched-row-${Date.now()}`,
      day: 'Senin',
      session: '07.30 – 09.00',
      subject: '',
      classes: 'Kelas 1–6',
    };
    setEditingScheduleRows((prev) => [...prev, newRow]);
  };

  const handleDeleteScheduleRow = (rowId: string) => {
    setEditingScheduleRows((prev) => prev.filter((r) => r.id !== rowId));
  };

  const handleUpdateScheduleRowField = (
    index: number,
    field: keyof ExamScheduleRow,
    value: string
  ) => {
    setEditingScheduleRows((prev) => {
      const copy = [...prev];
      if (copy[index]) {
        copy[index] = { ...copy[index], [field]: value };
      }
      return copy;
    });
  };

  return (
    <section className="mb-6">
      {/* ======================================================
          QUICK ACCESS BAR — COMPACT & ESTETIK
          Fokus UI: shortcut ringkas 1 baris dengan ikon berwarna
          dan label utuh tanpa memakan banyak ruang vertikal.
          ====================================================== */}

      <div className="mb-4 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-2xs sm:px-4 sm:py-3">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
          {/* Identitas ringkas di kiri */}
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-100 bg-emerald-50 text-emerald-700">
              <FileDown className="h-4 w-4" aria-hidden="true" />
            </div>

            <div className="min-w-0">
              <h2 className="font-heading truncate text-sm font-bold tracking-tight text-slate-800 sm:text-[15px]">
                Akses Cepat Ujian &amp; Template
              </h2>
              <p className="truncate text-[11px] leading-tight text-slate-500">
                Jalan pintas format ujian, pantau soal, jadwal &amp; berkas nilai lengkap
              </p>
            </div>
          </div>

          {/* Shortcut ringkas & proporsional */}
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:flex lg:flex-wrap lg:items-center lg:justify-end lg:gap-2">
            {/* 1. INFO BUTIR SOAL */}
            <button
              type="button"
              onClick={openBreakdownModal}
              className="group inline-flex min-h-[40px] min-w-0 items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-2.5 py-1.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-50/50 hover:shadow-2xs focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 active:translate-y-0 cursor-pointer"
              title="Informasi Butir Soal & Kisi-Kisi Ujian"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-100 bg-white text-emerald-700 transition-colors duration-150 group-hover:border-emerald-200 group-hover:bg-emerald-100">
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="truncate text-xs font-semibold text-slate-700 transition-colors group-hover:text-emerald-800 whitespace-nowrap">
                Info Soal
              </span>
            </button>

            {/* 2. JADWAL UJIAN */}
            <button
              type="button"
              onClick={openScheduleModal}
              className="group inline-flex min-h-[40px] min-w-0 items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-2.5 py-1.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-50/50 hover:shadow-2xs focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 active:translate-y-0 cursor-pointer"
              title="Jadwal Pelaksanaan Ujian"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-100 bg-white text-emerald-700 transition-colors duration-150 group-hover:border-emerald-200 group-hover:bg-emerald-100">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="truncate text-xs font-semibold text-slate-700 transition-colors group-hover:text-emerald-800 whitespace-nowrap">
                Jadwal
              </span>
            </button>

            {/* 3. PANTAU SETORAN SOAL */}
            <button
              type="button"
              onClick={() => onNavigateToTracking?.()}
              className="group inline-flex min-h-[40px] min-w-0 items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-2.5 py-1.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-purple-300 hover:bg-purple-50/50 hover:shadow-2xs focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 focus-visible:ring-offset-1 active:translate-y-0 cursor-pointer"
              title="Pantau Pengumpulan Naskah Soal"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-purple-100 bg-white text-purple-700 transition-colors duration-150 group-hover:border-purple-200 group-hover:bg-purple-100">
                <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="truncate text-xs font-semibold text-slate-700 transition-colors group-hover:text-purple-800 whitespace-nowrap">
                Pantau Soal
              </span>
            </button>

            {/* 4. KALKULATOR SKOR NILAI */}
            <button
              type="button"
              onClick={() => setShowScoreCalculator(true)}
              className="group inline-flex min-h-[40px] min-w-0 items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-2.5 py-1.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-amber-300 hover:bg-amber-50/50 hover:shadow-2xs focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-1 active:translate-y-0 cursor-pointer"
              title="Kalkulator Skor Nilai Ujian"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-100 bg-white text-amber-700 transition-colors duration-150 group-hover:border-amber-200 group-hover:bg-amber-100">
                <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="truncate text-xs font-semibold text-slate-700 transition-colors group-hover:text-amber-800 whitespace-nowrap">
                Skor Nilai
              </span>
            </button>

            {/* 5. KOTAK UNDUHAN BERKAS ANALISIS LENGKAP */}
            <button
              type="button"
              onClick={handleOpenCompletedAnalysisBox}
              className="group inline-flex min-h-[40px] min-w-0 items-center gap-2 rounded-xl border border-teal-200/90 bg-teal-50/70 px-2.5 py-1.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-teal-400 hover:bg-teal-50 hover:shadow-2xs focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-1 active:translate-y-0 cursor-pointer"
              title="Unduh langsung berkas analisis STS/SAS yang sudah 100% selesai tanpa pilih sesi"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-teal-100 bg-white text-teal-700 transition-colors duration-150 group-hover:border-teal-200 group-hover:bg-teal-100">
                <FolderArchive className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="truncate text-xs font-semibold text-teal-900 transition-colors group-hover:text-teal-950 whitespace-nowrap">
                Berkas Analisis
              </span>
            </button>

            {/* 5. LINK E-RAPOR (TAUTAN WEB EKSTERNAL) */}
            {examConfig?.customWebLinkEnabled !== false && (
              <div className="inline-flex min-h-[40px] min-w-0 items-stretch rounded-xl border border-sky-200/90 bg-sky-50/70 transition-all duration-150 hover:-translate-y-0.5 hover:border-sky-300 hover:bg-sky-50 hover:shadow-2xs">
                <button
                  type="button"
                  onClick={handleOpenQuickCustomWebLink}
                  className="group inline-flex flex-1 min-w-0 items-center gap-2 rounded-l-xl px-2.5 py-1.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-1 cursor-pointer"
                  title={
                    (examConfig?.customWebLinkSubtitle || '').trim() ||
                    'Buka tautan portal e-Rapor sekolah'
                  }
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-sky-100 bg-white text-sky-700 transition-colors duration-150 group-hover:border-sky-200 group-hover:bg-sky-100">
                    <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span className="truncate text-xs font-semibold text-slate-700 transition-colors group-hover:text-sky-900 whitespace-nowrap">
                    {(examConfig?.customWebLinkTitle || '').trim() || 'Link e-Rapor'}
                  </span>
                  <ExternalLink
                    className="h-3 w-3 shrink-0 text-sky-600/80 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setShowEditCustomWebLinkModal(true)}
                    className="inline-flex items-center justify-center rounded-r-xl border-l border-sky-200/80 px-2 text-sky-700 hover:bg-sky-100 hover:text-sky-900 transition-colors cursor-pointer"
                    title="Atur Link e-Rapor (Khusus Admin)"
                    aria-label="Atur Link e-Rapor"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {/*
              SHORTCUT SALIN DATA (PBS) DINONAKTIFKAN SEMENTARA.
              Untuk menampilkannya kembali, ubah SHOW_PBS_COPY_SHORTCUT
              di bagian konfigurasi menjadi true. State, import, dan modal
              PbsCopyModal sengaja tetap dipertahankan.
            */}
            {SHOW_PBS_COPY_SHORTCUT && (
              <button
                type="button"
                onClick={() => setIsPbsModalOpen(true)}
                className="group inline-flex min-h-[40px] min-w-0 items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-2.5 py-1.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-violet-300 hover:bg-violet-50/50 hover:shadow-2xs focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-1 active:translate-y-0 cursor-pointer"
                title="Salin Data Nama Siswa, NISN, atau Nama Guru untuk Aplikasi PBS"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-violet-100 bg-white text-violet-700 transition-colors duration-150 group-hover:border-violet-200 group-hover:bg-violet-100">
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="truncate text-xs font-semibold text-slate-700 transition-colors group-hover:text-violet-800 whitespace-nowrap">
                  Salin Data
                </span>
              </button>
            )}
          </div>
        </div>

        {quickLinkNotice && (
          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
            <span className="flex items-center gap-2">
              <Info className="h-3.5 w-3.5 shrink-0 text-amber-700" />
              <span>{quickLinkNotice}</span>
            </span>
            <button
              type="button"
              onClick={() => setQuickLinkNotice(null)}
              className="rounded-md p-1 text-amber-700 hover:bg-amber-100 cursor-pointer"
              aria-label="Tutup pemberitahuan"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* ======================================================
          MENU AKSES CEPAT UJIAN & TEMPLATE
          ====================================================== */}

      {/* ======================================================
          MENU AKSES CEPAT UJIAN & TEMPLATE (KONSEP A - RAMPING & AKURAT)
          ====================================================== */}

      <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-4">

        {/* ====================================================
            CARD 1 — EVALUASI PEMBELAJARAN
            ==================================================== */}
        <div
          id="card-template-evaluasi_pembelajaran"
          role="button"
          tabIndex={0}
          onClick={() => handleOpenEvaluationFeature()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              handleOpenEvaluationFeature();
            }
          }}
          className="group relative flex flex-col justify-between p-3 sm:p-4 rounded-2xl border border-slate-200/90 hover:border-indigo-300 bg-white hover:bg-slate-50/50 transition-all duration-200 hover:-translate-y-0.5 shadow-xs hover:shadow-md cursor-pointer overflow-hidden min-h-[185px] sm:min-h-[255px] select-none text-left"
        >
          <div className="relative z-10 flex flex-col flex-1">
            {/* Compact Top Label Row (No Pill, No Duplicate Arrow) */}
            <div className="flex items-center justify-between w-full gap-2 min-h-[24px]">
              <span className="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold tracking-wider uppercase text-indigo-700 truncate">
                <Sparkles className="w-3 h-3 text-indigo-600 shrink-0" aria-hidden="true" />
                <span className="truncate">KISI &amp; NASKAH SOAL</span>
              </span>
            </div>

            {/* Compact Centered Illustration */}
            <div className="my-2 sm:my-2.5 flex-1 flex items-center justify-center min-h-[54px] sm:min-h-[92px]">
              <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-xl sm:rounded-2xl bg-indigo-50/70 border border-indigo-100 flex items-center justify-center p-1.5 sm:p-2">
                <img
                  src="/assets/Asetlogo/icon-evaluasi-ai.webp"
                  alt="Evaluasi Pembelajaran"
                  className="w-full h-full object-contain transition-transform duration-200 ease-out group-hover:scale-105"
                  loading="lazy"
                />
              </div>
            </div>

            {/* Aligned Title & Description */}
            <div className="mt-auto pt-1">
              <h3 className="text-[13px] sm:text-[15px] font-bold text-slate-900 font-heading tracking-tight leading-snug truncate transition-colors group-hover:text-indigo-700">
                Evaluasi Pembelajaran
              </h3>
              <p className="text-[10.5px] sm:text-[11.5px] text-slate-500 mt-1 leading-relaxed line-clamp-2 font-normal">
                Susun kisi-kisi, naskah soal otomatis.
              </p>
            </div>
          </div>

          {/* Action Button */}
          <div className="pt-2.5 sm:pt-3 relative z-10 w-full">
            <span className="w-full py-2 px-2.5 sm:py-2 sm:px-3 rounded-xl text-[10.5px] sm:text-[12px] font-bold tracking-wide flex items-center justify-center gap-1.5 transition-all bg-indigo-50 group-hover:bg-indigo-600 text-indigo-700 group-hover:text-white border border-indigo-200 group-hover:border-indigo-600 shadow-2xs whitespace-nowrap">
              <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Buka Modul</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-90 group-hover:translate-x-0.5 transition-transform shrink-0" aria-hidden="true" />
            </span>
          </div>
        </div>

        {/* ====================================================
            CARD 2 — GENERATOR ANALISIS SOAL (100% EXCEL)
            ==================================================== */}
        <div
          id="card-template-analisis_soal"
          role="button"
          tabIndex={0}
          onClick={() => handleOpenAnalisisGenerator()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              handleOpenAnalisisGenerator();
            }
          }}
          className="group relative flex flex-col justify-between p-3 sm:p-4 rounded-2xl border border-slate-200/90 hover:border-cyan-300 bg-white hover:bg-slate-50/50 transition-all duration-200 hover:-translate-y-0.5 shadow-xs hover:shadow-md cursor-pointer overflow-hidden min-h-[185px] sm:min-h-[255px] select-none text-left"
        >
          <div className="relative z-10 flex flex-col flex-1">
            {/* Compact Top Label Row + Admin Edit */}
            <div className="flex items-center justify-between w-full gap-2 min-h-[24px]">
              <span className="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold tracking-wider uppercase text-cyan-700 truncate">
                <FileSpreadsheet className="w-3 h-3 text-cyan-600 shrink-0" aria-hidden="true" />
                <span className="truncate">EXCEL &amp; KIRIM NILAI</span>
              </span>

              {isAdmin && onUpdateTemplate && (
                <button
                  type="button"
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    const tplAnalisis = getTemplateItem('analisis_soal');
                    setEditingTemplate(tplAnalisis);
                  }}
                  className="p-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 border border-slate-200 transition-colors cursor-pointer shrink-0"
                  title="Edit tautan"
                  aria-label="Edit tautan Generator Analisis Soal"
                >
                  <Edit2 className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Compact Custom Excel & Analytics Illustration (No Word Logo) */}
            <div className="my-2 sm:my-2.5 flex-1 flex items-center justify-center min-h-[54px] sm:min-h-[92px]">
              <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-xl sm:rounded-2xl bg-cyan-50/70 border border-cyan-100 flex items-center justify-center p-1.5 sm:p-2">
                <svg
                  viewBox="0 0 80 80"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-full h-full transition-transform duration-200 ease-out group-hover:scale-105"
                  aria-hidden="true"
                >
                  <rect x="12" y="10" width="52" height="60" rx="10" fill="#ffffff" stroke="#a5f3fc" strokeWidth="2.5" />
                  <rect x="12" y="10" width="52" height="16" rx="10" fill="#059669" />
                  <rect x="12" y="18" width="52" height="8" fill="#059669" />
                  <rect x="20" y="33" width="16" height="7" rx="2.5" fill="#d1fae5" />
                  <rect x="40" y="33" width="16" height="7" rx="2.5" fill="#ecfeff" />
                  <rect x="20" y="44" width="16" height="7" rx="2.5" fill="#ecfeff" />
                  <rect x="40" y="44" width="16" height="7" rx="2.5" fill="#d1fae5" />
                  <rect x="20" y="55" width="16" height="7" rx="2.5" fill="#d1fae5" />
                  <rect x="40" y="55" width="16" height="7" rx="2.5" fill="#ecfeff" />
                  <text x="38" y="21.5" textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="800" fontFamily="Plus Jakarta Sans, sans-serif">
                    XLSX
                  </text>
                  <circle cx="58" cy="56" r="14" fill="#0891b2" stroke="#ffffff" strokeWidth="2.5" />
                  <rect x="51" y="56" width="3.5" height="6" rx="1.2" fill="#ffffff" />
                  <rect x="56.2" y="52" width="3.5" height="10" rx="1.2" fill="#a5f3fc" />
                  <rect x="61.5" y="48.5" width="3.5" height="13.5" rx="1.2" fill="#ffffff" />
                </svg>
              </div>
            </div>

            {/* Aligned Title & Description */}
            <div className="mt-auto pt-1">
              <h3 className="text-[13px] sm:text-[15px] font-bold text-slate-900 font-heading tracking-tight leading-snug truncate transition-colors group-hover:text-cyan-700">
                Olah Nilai &amp; Analisis Soal
              </h3>
              <p className="text-[10.5px] sm:text-[11.5px] text-slate-500 mt-1 leading-relaxed line-clamp-2 font-normal">
                Olah nilai butir soal, cek KKTP, &amp; unduh file Excel.
              </p>
            </div>
          </div>

          {/* Action Button */}
          <div className="pt-2.5 sm:pt-3 relative z-10 w-full">
            <span className="w-full py-2 px-2.5 sm:py-2 sm:px-3 rounded-xl text-[10.5px] sm:text-[12px] font-bold tracking-wide flex items-center justify-center gap-1.5 transition-all bg-cyan-50 group-hover:bg-cyan-600 text-cyan-800 group-hover:text-white border border-cyan-200 group-hover:border-cyan-600 shadow-2xs whitespace-nowrap">
              <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Buat Analisis</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-90 group-hover:translate-x-0.5 transition-transform shrink-0" aria-hidden="true" />
            </span>
          </div>
        </div>

        {/* ====================================================
            CARD 3 — MENU RAPOR TERPADU (STS, LINK AKHIR, AGAMA)
            ==================================================== */}
        <div
          id="card-template-rapor"
          role="button"
          tabIndex={0}
          onClick={() => setShowRaporTypeModal(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setShowRaporTypeModal(true);
            }
          }}
          className="group relative flex flex-col justify-between p-3 sm:p-4 rounded-2xl border border-amber-200/90 hover:border-amber-400 bg-amber-50/25 hover:bg-amber-50/55 transition-all duration-200 hover:-translate-y-0.5 shadow-xs hover:shadow-md cursor-pointer overflow-hidden min-h-[185px] sm:min-h-[255px] select-none text-left"
        >
          <div className="relative z-10 flex flex-col flex-1">
            {/* Compact Top Label Row + Admin Edit */}
            <div className="flex items-center justify-between w-full gap-2 min-h-[24px]">
              <span className="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold tracking-wider uppercase text-amber-800 truncate">
                <BookOpen className="w-3 h-3 text-amber-600 shrink-0" aria-hidden="true" />
                <span className="truncate">RAPOR SISWA</span>
              </span>

              {isAdmin && (
                <button
                  type="button"
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    setShowEditCustomWebLinkModal(true);
                  }}
                  className="p-1 rounded-md bg-white hover:bg-amber-100 text-slate-500 hover:text-slate-800 border border-slate-200 transition-colors cursor-pointer shrink-0"
                  title="Atur Link Rapor Semester Akhir"
                  aria-label="Atur Link Rapor Semester Akhir"
                >
                  <Settings2 className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Compact Centered Illustration */}
            <div className="my-2 sm:my-2.5 flex-1 flex items-center justify-center min-h-[54px] sm:min-h-[92px]">
              <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-xl sm:rounded-2xl bg-amber-100/70 border border-amber-200 flex items-center justify-center p-1.5 sm:p-2">
                <img
                  src="/assets/Asetlogo/icon-template-rapor.webp"
                  alt="Rapor Siswa"
                  className="w-full h-full object-contain transition-transform duration-200 ease-out group-hover:scale-105"
                  loading="lazy"
                />
              </div>
            </div>

            {/* Aligned Title & Description */}
            <div className="mt-auto pt-1">
              <h3 className="text-[13px] sm:text-[15px] font-bold text-slate-900 font-heading tracking-tight leading-snug truncate transition-colors group-hover:text-amber-800">
                Rapor &amp; Penilaian
              </h3>
              <p className="text-[10.5px] sm:text-[11.5px] text-slate-600 mt-1 leading-relaxed line-clamp-2 font-normal">
                Rapor Tengah Semester, Link Rapor Akhir, &amp; Rapor Agama.
              </p>
            </div>
          </div>

          {/* Action Button */}
          <div className="pt-2.5 sm:pt-3 relative z-10 w-full">
            <span className="w-full py-2 px-2.5 sm:py-2 sm:px-3 rounded-xl text-[10.5px] sm:text-[12px] font-bold tracking-wide flex items-center justify-center gap-1.5 transition-all bg-amber-100/80 group-hover:bg-amber-600 text-amber-900 group-hover:text-white border border-amber-300/80 group-hover:border-amber-600 shadow-2xs whitespace-nowrap">
              <GraduationCap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Pilih Jenis Rapor</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-85 group-hover:translate-x-0.5 transition-transform shrink-0" aria-hidden="true" />
            </span>
          </div>
        </div>

        {/* ====================================================
            CARD 4 — SETOR NASKAH SOAL (GOOGLE DRIVE)
            ==================================================== */}
        <div
          id="card-template-folder_soal"
          role="button"
          tabIndex={0}
          onClick={() => {
            const tplFolder = getTemplateItem('folder_soal');
            handleOpenDriveTemplate(tplFolder);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              const tplFolder = getTemplateItem('folder_soal');
              handleOpenDriveTemplate(tplFolder);
            }
          }}
          className="group relative flex flex-col justify-between p-3 sm:p-4 rounded-2xl border border-slate-200/90 hover:border-emerald-300 bg-white hover:bg-slate-50/50 transition-all duration-200 hover:-translate-y-0.5 shadow-xs hover:shadow-md cursor-pointer overflow-hidden min-h-[185px] sm:min-h-[255px] select-none text-left"
        >
          <div className="relative z-10 flex flex-col flex-1">
            {/* Compact Top Label Row + Admin Edit */}
            <div className="flex items-center justify-between w-full gap-2 min-h-[24px]">
              <span className="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold tracking-wider uppercase text-emerald-700 truncate">
                <FolderUp className="w-3 h-3 text-emerald-600 shrink-0" aria-hidden="true" />
                <span className="truncate">GOOGLE DRIVE</span>
              </span>

              {isAdmin && onUpdateTemplate && (
                <button
                  type="button"
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    const tplFolder = getTemplateItem('folder_soal');
                    setEditingTemplate(tplFolder);
                  }}
                  className="p-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 border border-slate-200 transition-colors cursor-pointer shrink-0"
                  title="Edit tautan"
                  aria-label="Edit tautan Setor Naskah Soal"
                >
                  <Edit2 className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Compact Centered Illustration */}
            <div className="my-2 sm:my-2.5 flex-1 flex items-center justify-center min-h-[54px] sm:min-h-[92px]">
              <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-xl sm:rounded-2xl bg-emerald-50/70 border border-emerald-100 flex items-center justify-center p-1.5 sm:p-2">
                <img
                  src="/assets/Asetlogo/icon-folder-drive.webp"
                  alt="Setor Naskah Soal"
                  className="w-full h-full object-contain transition-transform duration-200 ease-out group-hover:scale-105"
                  loading="lazy"
                />
              </div>
            </div>

            {/* Aligned Title & Description */}
            <div className="mt-auto pt-1">
              <h3 className="text-[13px] sm:text-[15px] font-bold text-slate-900 font-heading tracking-tight leading-snug truncate transition-colors group-hover:text-emerald-700">
                Setor Naskah Soal
              </h3>
              <p className="text-[10.5px] sm:text-[11.5px] text-slate-500 mt-1 leading-relaxed line-clamp-2 font-normal">
                Unggah berkas naskah soal siap cetak ke folder Drive.
              </p>
            </div>
          </div>

          {/* Action Button */}
          <div className="pt-2.5 sm:pt-3 relative z-10 w-full">
            <span className="w-full py-2 px-2.5 sm:py-2 sm:px-3 rounded-xl text-[10.5px] sm:text-[12px] font-bold tracking-wide flex items-center justify-center gap-1.5 transition-all bg-emerald-50 group-hover:bg-emerald-600 text-emerald-800 group-hover:text-white border border-emerald-200 group-hover:border-emerald-600 shadow-2xs whitespace-nowrap">
              <FolderOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Buka Folder Drive</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-90 group-hover:translate-x-0.5 transition-transform shrink-0" aria-hidden="true" />
            </span>
          </div>
        </div>

      </div>

      {/* ======================================================
          KALKULATOR SKOR NILAI
          COMPACT MODAL
          ====================================================== */}

      {showScoreCalculator && (
        <div
          className="fixed inset-0 z-[65] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md"
          onMouseDown={(event) => {
            if (
              event.target ===
              event.currentTarget
            ) {
              setShowScoreCalculator(false);
            }
          }}
        >

          <div className="w-full max-w-[440px] rounded-[28px] bg-[#0B101D]/95 backdrop-blur-2xl border border-cyan-500/25 shadow-[0_20px_60px_rgba(0,0,0,0.85)] text-slate-100 overflow-hidden relative transition-all">

            {/* Decorative Background Elements */}
            <div className="absolute top-0 right-0 w-48 h-48 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute bottom-0 left-0 w-48 h-48 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />

            {/* ==================================================
                HEADER POPUP
                ================================================== */}
            <div className="relative px-5 pt-5 pb-4 border-b border-slate-800/80">
              {/* Subtle A+ Watermark in Top Right Background */}
              <div className="absolute top-2 right-14 opacity-10 select-none pointer-events-none flex items-center gap-1 text-cyan-300 font-black text-4xl tracking-tighter">
                <GraduationCap className="w-10 h-10" />
                <span>A+</span>
              </div>

              <div className="relative z-10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400/20 to-amber-600/10 border border-amber-400/35 flex items-center justify-center flex-shrink-0 shadow-[0_0_15px_rgba(251,191,36,0.15)] text-amber-400">
                    <Calculator className="w-5 h-5 drop-shadow-[0_0_6px_rgba(251,191,36,0.5)]" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-black text-white tracking-tight flex items-center gap-1.5">
                      Kalkulator Skor Nilai
                      <Sparkles className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Hitung nilai berdasarkan jumlah soal dan jawaban benar.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowScoreCalculator(false)}
                  className="w-8 h-8 rounded-full bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-all cursor-pointer flex-shrink-0 border border-slate-700/60"
                  aria-label="Tutup kalkulator"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* ==================================================
                FORM KALKULATOR (INPUTS)
                ================================================== */}
            <div className="p-5 space-y-3.5">
              
              {/* JUMLAH SOAL */}
              <div className="p-3 rounded-2xl bg-[#0F1626]/80 border border-slate-800/90 transition-all focus-within:border-slate-600">
                <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-400 mb-1.5">
                  <div className="w-5 h-5 rounded-md bg-slate-800 flex items-center justify-center text-slate-300">
                    <FileText className="w-3 h-3" />
                  </div>
                  <span>Jumlah Soal</span>
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  value={scoreTotalQuestions}
                  onChange={(e) => setScoreTotalQuestions(e.target.value)}
                  placeholder="Contoh: 40"
                  className="w-full bg-transparent px-1 text-base font-black text-white outline-none placeholder:text-slate-600"
                />
              </div>

              {/* SOAL BENAR */}
              <div className="p-3 rounded-2xl bg-[#0F1626]/90 border border-cyan-400/60 shadow-[0_0_15px_rgba(34,211,238,0.12)] transition-all focus-within:border-cyan-300 focus-within:shadow-[0_0_20px_rgba(34,211,238,0.25)]">
                <label className="flex items-center gap-2 text-[11px] font-bold text-cyan-400 mb-1.5">
                  <div className="w-5 h-5 rounded-md bg-cyan-500/20 text-cyan-300 flex items-center justify-center">
                    <CheckSquare className="w-3 h-3" />
                  </div>
                  <span>Jumlah Soal Benar</span>
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  value={scoreCorrectAnswers}
                  onChange={(e) => setScoreCorrectAnswers(e.target.value)}
                  placeholder="Contoh: 33"
                  className="w-full bg-transparent px-1 text-base font-black text-white outline-none placeholder:text-slate-600"
                />
              </div>

              {/* ==================================================
                  HASIL SKOR (CIRCULAR PROGRESS RING + HERO CARD)
                  ================================================== */}
              {(() => {
                const total = Number(scoreTotalQuestions);
                const correct = Number(scoreCorrectAnswers);
                const hasTotal = scoreTotalQuestions !== '';
                const hasCorrect = scoreCorrectAnswers !== '';

                const invalid =
                  hasTotal &&
                  hasCorrect &&
                  (!Number.isFinite(total) ||
                    total <= 0 ||
                    !Number.isFinite(correct) ||
                    correct < 0 ||
                    correct > total);

                if (invalid) {
                  return (
                    <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-center">
                      <p className="text-xs font-bold text-rose-300">
                        Jumlah soal benar tidak boleh lebih banyak dari jumlah soal.
                      </p>
                    </div>
                  );
                }

                if (!hasTotal || !hasCorrect) {
                  return (
                    <div className="rounded-2xl border border-slate-800 bg-[#0F1626]/60 p-5 text-center">
                      <div className="flex items-center justify-center gap-1.5 text-xs font-black uppercase tracking-wider text-slate-500">
                        <BarChart2 className="w-3.5 h-3.5 text-slate-500" />
                        <span>Hasil Skor Nilai</span>
                      </div>
                      <div className="mt-3 text-4xl font-black text-slate-700">
                        —
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Masukkan jumlah soal dan jawaban benar.
                      </p>
                    </div>
                  );
                }

                const finalScore = Math.round((correct / total) * 100);
                const percentage = Math.min(100, Math.max(0, finalScore));

                // SVG Circle calculation
                const radius = 42;
                const circumference = 2 * Math.PI * radius;
                const strokeDashoffset =
                  circumference - (percentage / 100) * circumference;

                // Motivational badge
                let motivation = 'Terus tingkatkan hasil belajarnya!';
                if (percentage >= 90)
                  motivation = 'Sempurna! Pertahankan prestasimu!';
                else if (percentage >= 80)
                  motivation = 'Sangat baik! Terus tingkatkan hasil belajarnya!';
                else if (percentage >= 70)
                  motivation = 'Bagus! Cukup memuaskan!';
                else motivation = 'Semangat belajar dan tingkatkan lagi!';

                return (
                  <div className="relative rounded-2xl border border-cyan-500/35 bg-gradient-to-br from-cyan-950/40 via-[#0C1525]/90 to-emerald-950/30 p-4 sm:p-5 shadow-[0_0_30px_rgba(34,211,238,0.12)] overflow-hidden space-y-3.5">
                    {/* Card Title */}
                    <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-cyan-400">
                      <BarChart2 className="w-4 h-4 text-cyan-400" />
                      <span>Hasil Skor Nilai</span>
                    </div>

                    {/* Main Score Area: Ring + Detail */}
                    <div className="flex items-center justify-between gap-3 pt-1">
                      {/* Left: Circular Progress Ring */}
                      <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
                        <svg className="w-28 h-28 transform -rotate-90">
                          {/* Track Ring */}
                          <circle
                            cx="56"
                            cy="56"
                            r={radius}
                            className="stroke-slate-800/80"
                            strokeWidth="9"
                            fill="transparent"
                          />
                          {/* Progress Ring */}
                          <circle
                            cx="56"
                            cy="56"
                            r={radius}
                            className="stroke-cyan-400 transition-all duration-700 ease-out"
                            strokeWidth="9"
                            strokeDasharray={circumference}
                            strokeDashoffset={strokeDashoffset}
                            strokeLinecap="round"
                            fill="transparent"
                            style={{
                              filter:
                                'drop-shadow(0px 0px 8px rgba(34, 211, 238, 0.7))',
                            }}
                          />
                        </svg>

                        {/* Text inside ring */}
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                          <span className="text-3xl sm:text-4xl font-black text-white leading-none tracking-tight">
                            {finalScore}
                          </span>
                          <span className="text-[10px] font-bold text-slate-400 mt-0.5">
                            / 100
                          </span>
                        </div>
                      </div>

                      {/* Right: Badge & Motivational Message */}
                      <div className="flex-1 space-y-2 text-left pl-1">
                        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 text-xs font-bold shadow-inner">
                          <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
                          <span>
                            <strong className="text-white font-extrabold">
                              {correct} dari {total}
                            </strong>{' '}
                            soal benar
                          </span>
                        </div>

                        <p className="text-[11px] font-medium italic text-slate-300 leading-snug">
                          "{motivation}"
                        </p>
                      </div>
                    </div>

                    {/* Bottom Formula Box */}
                    <div className="pt-2.5 border-t border-cyan-500/15 flex items-center justify-center gap-1.5 text-[10.5px] font-medium text-cyan-300/80 bg-cyan-950/30 rounded-xl py-1.5 px-3">
                      <FlaskConical className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span>
                        <strong className="font-bold text-cyan-200">
                          Rumus:
                        </strong>{' '}
                        (Soal Benar ÷ Jumlah Soal) × 100
                      </span>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* ==================================================
                FOOTER
                ================================================== */}
            <div className="px-5 py-3.5 border-t border-slate-800/80 flex items-center justify-end bg-[#080C16]/50">
              <button
                type="button"
                onClick={() => setShowScoreCalculator(false)}
                className="px-4 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-200 hover:text-white text-xs font-bold transition-all cursor-pointer border border-slate-700/60 flex items-center gap-1.5 shadow-md active:scale-95"
              >
                <X className="w-3.5 h-3.5" />
                <span>Tutup</span>
              </button>
            </div>

          </div>

        </div>
      )}

      {/* ======================================================
          INFO BUTIR SOAL UJIAN
          COMPACT MODAL
          ====================================================== */}

      {showBreakdownSelector && (
        <div
          className="fixed inset-0 z-[60] flex items-stretch sm:items-center justify-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-none sm:backdrop-blur-sm animate-fadeIn"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeBreakdownModal();
            }
          }}
        >
          <div className="w-full sm:max-w-[760px] h-[100dvh] sm:h-auto sm:max-h-[88dvh] flex flex-col rounded-none sm:rounded-3xl bg-white border-0 sm:border sm:border-slate-200/90 shadow-2xl shadow-slate-900/15 text-slate-800 overflow-hidden">
            {/* ==================================================
                HEADER
                ================================================== */}
            <div className="px-4 sm:px-5 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3.5 sm:py-4 border-b border-slate-200/80 bg-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-700 shadow-sm shadow-emerald-700/10 shrink-0">
                  <ClipboardList className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-heading text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
                      Info Butir Soal Ujian
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    Komposisi dan jumlah butir soal per mata pelajaran serta jenjang kelas
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeBreakdownModal}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* ==================================================
                TAB UJIAN (STS / SAS / US)
                ================================================== */}
            <div className="px-5 pt-4 pb-1 shrink-0">
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100/90 rounded-2xl border border-slate-200/70">
                {DEFAULT_QUESTION_RULES.map((rule, index) => {
                  const isActive = index === selectedExamIndex;
                  return (
                    <button
                      key={rule.label}
                      type="button"
                      onClick={() => {
                        setSelectedExamIndex(index);
                        setSelectedExamBreakdown(null);
                        setEditingQuestionRules(getQuestionRulesForIndex(index));
                        setIsEditingBreakdown(false);
                      }}
                      className={`relative rounded-xl px-3 py-2 text-xs sm:text-sm font-bold transition-all duration-200 cursor-pointer ${
                        isActive
                          ? 'bg-emerald-700 text-white shadow-sm shadow-emerald-800/25'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                      }`}
                    >
                      {rule.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ==================================================
                SCROLLABLE BODY CONTENT
                ================================================== */}
            <div className="px-5 py-3.5 overflow-y-auto overflow-x-hidden flex-1 space-y-3">
              {isEditingBreakdown ? (
                <div className="rounded-2xl border border-amber-200/90 bg-amber-50/20 overflow-hidden shadow-sm">
                  <div className="px-4 py-3 bg-amber-50/80 border-b border-amber-200/80 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-amber-100/90 border border-amber-300/80 flex items-center justify-center text-amber-800 shrink-0">
                        <Settings2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] uppercase tracking-wider text-amber-800 font-bold">
                          Mode Pengaturan
                        </div>
                        <h4 className="font-heading text-sm sm:text-base font-bold text-slate-900 truncate">
                          Atur {getExamShortLabel(selectedExamIndex)}
                        </h4>
                      </div>
                    </div>
                    <span className="text-xs text-amber-900/80 font-medium hidden sm:inline">
                      Simpan perubahan setelah selesai mengedit
                    </span>
                  </div>

                  <div className="p-3 sm:p-4 space-y-3">
                    <div className="w-full overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
                      <table className="w-full min-w-[500px] table-fixed border-collapse">
                        <colgroup>
                          <col className="w-[40%]" />
                          <col className="w-[15%]" />
                          <col className="w-[15%]" />
                          <col className="w-[15%]" />
                          <col className="w-[15%]" />
                        </colgroup>
                        <thead>
                          <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-700">
                            <th className="px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wider">
                              Kelas / Mapel
                            </th>
                            <th className="px-1 py-2.5 text-center text-xs font-bold text-sky-800">
                              PG (A)
                            </th>
                            <th className="px-1 py-2.5 text-center text-xs font-bold text-amber-800">
                              Isian (B)
                            </th>
                            <th className="px-1 py-2.5 text-center text-xs font-bold text-purple-800">
                              Uraian (C)
                            </th>
                            <th className="px-1 py-2.5 text-center text-xs font-bold text-rose-800">
                              Aksi
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {editingQuestionRules.map((row, rowIndex) => (
                            <tr
                              key={`${selectedExamIndex}-${rowIndex}`}
                              className="hover:bg-slate-50/50 transition-colors"
                            >
                              <td className="px-2 py-2">
                                <input
                                  type="text"
                                  value={row.label}
                                  onChange={(e) =>
                                    updateEditingQuestionRule(
                                      rowIndex,
                                      'label',
                                      e.target.value
                                    )
                                  }
                                  placeholder="Nama mapel / kelas"
                                  className="block w-full h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-all"
                                />
                              </td>
                              <td className="px-1 py-2">
                                <input
                                  type="number"
                                  min={0}
                                  step={1}
                                  inputMode="numeric"
                                  value={row.pg}
                                  onChange={(e) =>
                                    updateEditingQuestionRule(
                                      rowIndex,
                                      'pg',
                                      e.target.value
                                    )
                                  }
                                  className="block w-full h-9 rounded-xl border border-slate-200 bg-white px-1 text-center text-xs sm:text-sm font-bold text-slate-800 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-all"
                                />
                              </td>
                              <td className="px-1 py-2">
                                <input
                                  type="number"
                                  min={0}
                                  step={1}
                                  inputMode="numeric"
                                  value={row.isian}
                                  onChange={(e) =>
                                    updateEditingQuestionRule(
                                      rowIndex,
                                      'isian',
                                      e.target.value
                                    )
                                  }
                                  className="block w-full h-9 rounded-xl border border-slate-200 bg-white px-1 text-center text-xs sm:text-sm font-bold text-slate-800 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-all"
                                />
                              </td>
                              <td className="px-1 py-2">
                                <input
                                  type="number"
                                  min={0}
                                  step={1}
                                  inputMode="numeric"
                                  value={row.essay}
                                  onChange={(e) =>
                                    updateEditingQuestionRule(
                                      rowIndex,
                                      'essay',
                                      e.target.value
                                    )
                                  }
                                  className="block w-full h-9 rounded-xl border border-slate-200 bg-white px-1 text-center text-xs sm:text-sm font-bold text-slate-800 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-all"
                                />
                              </td>
                              <td className="px-1 py-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    deleteEditingQuestionRule(rowIndex)
                                  }
                                  disabled={editingQuestionRules.length <= 1}
                                  className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 hover:text-rose-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                  title={
                                    editingQuestionRules.length <= 1
                                      ? 'Minimal satu ketentuan harus tersisa'
                                      : 'Hapus ketentuan'
                                  }
                                  aria-label="Hapus ketentuan"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <button
                      type="button"
                      onClick={addEditingQuestionRule}
                      className="w-full h-9 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 hover:bg-emerald-50 hover:border-emerald-400 text-xs font-bold text-emerald-800 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Tambah Ketentuan Baru
                    </button>
                  </div>

                  <div className="px-4 py-3 bg-amber-50/60 border-t border-amber-200/80 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingQuestionRules(
                          getQuestionRulesForIndex(selectedExamIndex)
                        );
                        setIsEditingBreakdown(false);
                      }}
                      disabled={isSavingBreakdown}
                      className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold disabled:opacity-50 transition-colors cursor-pointer shadow-xs"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={saveBreakdownRules}
                      disabled={isSavingBreakdown || !onUpdateExamConfig}
                      className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-50 flex items-center gap-1.5 transition-all cursor-pointer shadow-sm shadow-emerald-700/20"
                    >
                      {isSavingBreakdown ? 'Menyimpan...' : 'Simpan Perubahan'}
                    </button>
                  </div>
                </div>
              ) : (
                (() => {
                  const fallbackRules =
                    DEFAULT_QUESTION_RULES[
                      Math.min(
                        selectedExamIndex,
                        DEFAULT_QUESTION_RULES.length - 1
                      )
                    ];

                  const persistedRules =
                    effectiveBreakdowns[selectedExamIndex]?.questionRules;

                  const activeRules = {
                    label:
                      fallbackRules?.label ||
                      getExamShortLabel(selectedExamIndex),
                    rows:
                      persistedRules && persistedRules.length > 0
                        ? persistedRules.map((row) => ({
                            label: row.label,
                            pg: Number(row.pg) || 0,
                            isian: Number(row.isian) || 0,
                            essay: Number(row.essay) || 0,
                          }))
                        : fallbackRules?.rows || [],
                  };

                  return (
                    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
                      {/* Subheader */}
                      <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between gap-3">
                        <div>
                          <span className="text-[11px] uppercase tracking-wider text-emerald-800 font-bold block">
                            Ketentuan Format Soal
                          </span>
                          <h4 className="font-heading text-base font-bold text-slate-900 tracking-tight mt-0.5">
                            {activeRules.label}
                          </h4>
                        </div>
                        <div className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200/80 text-xs font-bold text-emerald-800 whitespace-nowrap">
                          {activeRules.rows.length} Ketentuan Mapel
                        </div>
                      </div>

                      {/* Tabel Komposisi */}
                      <div className="w-full max-w-full overflow-x-auto">
                        <table className="w-full min-w-[460px] table-fixed border-collapse">
                          <colgroup>
                            <col className="w-[38%]" />
                            <col className="w-[15%]" />
                            <col className="w-[15%]" />
                            <col className="w-[16%]" />
                            <col className="w-[16%]" />
                          </colgroup>
                          <thead>
                            <tr className="bg-slate-50/90 border-b border-slate-200">
                              <th className="px-3.5 py-2.5 text-left text-xs font-bold uppercase tracking-wider text-slate-700">
                                Mata Pelajaran
                              </th>
                              <th className="px-1 py-2.5 text-center">
                                <span className="inline-block text-xs font-bold text-sky-800 bg-sky-50 px-2 py-0.5 rounded-md border border-sky-200/70">
                                  PG (A)
                                </span>
                              </th>
                              <th className="px-1 py-2.5 text-center">
                                <span className="inline-block text-xs font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200/70">
                                  Isian (B)
                                </span>
                              </th>
                              <th className="px-1 py-2.5 text-center">
                                <span className="inline-block text-xs font-bold text-purple-800 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200/70">
                                  Uraian (C)
                                </span>
                              </th>
                              <th className="px-1 py-2.5 text-center">
                                <span className="inline-block text-xs font-extrabold text-emerald-900 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/80">
                                  Total
                                </span>
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {activeRules.rows.map((row, index) => (
                              <tr
                                key={`${activeRules.label}-${row.label}`}
                                className={`transition-colors hover:bg-emerald-50/30 ${
                                  index % 2 === 0 ? 'bg-white' : 'bg-slate-50/40'
                                }`}
                              >
                                <td className="min-w-0 px-3.5 py-2.5">
                                  <div className="text-xs sm:text-sm font-semibold text-slate-800 leading-snug truncate">
                                    {row.label}
                                  </div>
                                </td>
                                <td className="px-1 py-2.5 text-center text-xs sm:text-sm font-bold text-slate-700 tabular-nums">
                                  {row.pg}
                                </td>
                                <td className="px-1 py-2.5 text-center text-xs sm:text-sm font-bold text-slate-700 tabular-nums">
                                  {row.isian}
                                </td>
                                <td className="px-1 py-2.5 text-center text-xs sm:text-sm font-bold text-slate-700 tabular-nums">
                                  {row.essay}
                                </td>
                                <td className="px-1 py-2.5 text-center">
                                  <span className="inline-flex min-w-[32px] h-6 px-1.5 items-center justify-center rounded-md bg-emerald-50 border border-emerald-200/80 text-xs sm:text-sm font-extrabold text-emerald-800 tabular-nums">
                                    {Number(row.pg || 0) +
                                      Number(row.isian || 0) +
                                      Number(row.essay || 0)}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Keterangan Bagian & Legend */}
                      <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/60">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div className="rounded-xl border border-sky-200/80 bg-sky-50/50 px-3 py-2">
                            <div className="text-xs font-bold text-sky-800">
                              A · Pilihan Ganda (PG)
                            </div>
                          </div>
                          <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 px-3 py-2">
                            <div className="text-xs font-bold text-amber-800">
                              B · Soal Isian Singkat
                            </div>
                          </div>
                          <div className="rounded-xl border border-purple-200/80 bg-purple-50/50 px-3 py-2">
                            <div className="text-xs font-bold text-purple-800">
                              C · Uraian / Menjodohkan
                            </div>
                          </div>
                        </div>

                        <div className="flex items-start gap-2 mt-2.5 text-xs text-slate-500">
                          <Info className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                          <p className="leading-relaxed">
                            Jumlah butir pada kolom A, B, dan C menunjukkan alokasi soal pada masing-masing lembar ujian.
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })()
              )}
            </div>

            {/* ==================================================
                FOOTER
                ================================================== */}
            {!isEditingBreakdown && (
              <div className="px-5 py-3 border-t border-slate-200/80 bg-slate-50/50 flex items-center justify-between gap-3 shrink-0">
                {isAdmin ? (
                  <button
                    type="button"
                    onClick={beginEditingBreakdown}
                    className="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200/80 text-amber-800 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                  >
                    <Settings2 className="w-3.5 h-3.5 text-amber-700" />
                    Atur Butir Soal
                  </button>
                ) : (
                  <span className="text-xs text-slate-400">
                    Informasi resmi format dan butir soal ujian
                  </span>
                )}

                <button
                  type="button"
                  onClick={closeBreakdownModal}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================================================
          MODAL JADWAL UJIAN & PENGAWAS RUANG TERPADU
          ====================================================== */}

      {showScheduleModal && (
        <React.Suspense fallback={<LazyModalLoader title="Jadwal Ujian" />}>
          <ActiveExamScheduleModal
            isOpen={true}
            onClose={closeScheduleModal}
            schedule={activeExamSchedule || DEFAULT_ACTIVE_EXAM_SCHEDULE}
            isAdmin={isAdmin}
            onSaveSchedule={async (updatedSchedule) => {
              if (onUpdateExamConfig) {
                await onUpdateExamConfig({
                  activeExamSchedule: updatedSchedule,
                });
              }
            }}
          />
        </React.Suspense>
      )}

      {/* ======================================================
          EDIT TEMPLATE
          ====================================================== */}

      {editingTemplate && onUpdateTemplate && (
        <React.Suspense fallback={<LazyModalLoader title="Edit Template" />}>
          <EditTemplateModal
            isOpen={true}
            template={editingTemplate}
            onClose={() => setEditingTemplate(null)}
            onSave={async (id, updates) => {
              await onUpdateTemplate(id, updates);
              setEditingTemplate(null);
            }}
          />
        </React.Suspense>
      )}

      {showOlahNilaiChoiceModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[92] flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-none sm:backdrop-blur-xs animate-[fadeIn_150ms_ease-out]"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setShowOlahNilaiChoiceModal(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="olah-nilai-choice-title"
              className="w-full max-w-lg bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden text-slate-800"
            >
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
                <div>
                  <h3
                    id="olah-nilai-choice-title"
                    className="text-base sm:text-lg font-bold text-slate-900"
                  >
                    Pilih Menu Olah Nilai
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Silakan pilih pekerjaan yang ingin Anda buka sekarang.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowOlahNilaiChoiceModal(false)}
                  aria-label="Tutup pilihan olah nilai"
                  className="w-9 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-900 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3 bg-slate-50/60">
                <button
                  type="button"
                  onClick={() => {
                    setShowOlahNilaiChoiceModal(false);
                    setIsAnalisisGeneratorOpen(true);
                  }}
                  className="w-full text-left p-4 rounded-2xl border border-slate-200 hover:border-emerald-500 bg-white hover:bg-emerald-50/40 transition-all flex items-start justify-between gap-3 group cursor-pointer shadow-2xs"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <BarChart2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm sm:text-base font-bold text-slate-900 group-hover:text-emerald-800">
                        Mau Analisis Nilai
                      </p>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        Analisis butir soal STS / SAS, ketuntasan KKM, dan unduh file Excel analisis. Akan muncul pengingat unduh berkas terlebih dahulu.
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-emerald-600 shrink-0 mt-1 transition-transform group-hover:translate-x-0.5" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowOlahNilaiChoiceModal(false);
                    setIsDaftarNilaiOpen(true);
                  }}
                  className="w-full text-left p-4 rounded-2xl border border-slate-200 hover:border-sky-500 bg-white hover:bg-sky-50/40 transition-all flex items-start justify-between gap-3 group cursor-pointer shadow-2xs"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
                      <Calculator className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm sm:text-base font-bold text-slate-900 group-hover:text-sky-900">
                        Olah Nilai Akhir
                      </p>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        Isi nilai Harian &amp; Bab, tarik nilai STS/SAS dari hasil Analisis secara otomatis, lalu susun Leger / Daftar Nilai Akhir.
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-sky-600 shrink-0 mt-1 transition-transform group-hover:translate-x-0.5" />
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {isAnalisisGeneratorOpen && (
        <React.Suspense fallback={<LazyModalLoader title="Analisis Nilai & Butir Soal" />}>
          <AnalisisSoalGeneratorModal
            isOpen={true}
            onClose={() => setIsAnalisisGeneratorOpen(false)}
          />
        </React.Suspense>
      )}

      {isDaftarNilaiOpen && (
        <React.Suspense fallback={<LazyModalLoader title="Olah Nilai Akhir" />}>
          <DaftarNilaiGeneratorModal
            isOpen={true}
            onClose={() => setIsDaftarNilaiOpen(false)}
            studentsList={[]}
          />
        </React.Suspense>
      )}

      {isCompletedDownloadBoxOpen && (
        <React.Suspense fallback={<LazyModalLoader title="Kotak Unduhan Berkas Analisis" />}>
          <CompletedAnalysisDownloadBoxModal
            isOpen={true}
            onClose={() => setIsCompletedDownloadBoxOpen(false)}
          />
        </React.Suspense>
      )}

      {isTokenModalOpen && (
        <React.Suspense fallback={null}>
          <TokenAccessModal
            isOpen={true}
            featureName={
              pendingFeatureType === 'evaluation'
                ? 'Modul Kisi-Kisi & Naskah Soal'
                : 'Olah Nilai & Analisis Soal'
            }
            onClose={() => {
              setIsTokenModalOpen(false);
              setPendingFeatureType(null);
            }}
            onSuccess={() => {
              setIsTokenModalOpen(false);
              if (pendingFeatureType === 'evaluation') {
                setPendingFeatureType(null);
                if (onOpenEvaluation) onOpenEvaluation();
              } else {
                setPendingFeatureType(null);
                setShowOlahNilaiChoiceModal(true);
              }
            }}
          />
        </React.Suspense>
      )}

      {isPbsModalOpen && (
        <React.Suspense fallback={<LazyModalLoader title="Template PBS" />}>
          <PbsCopyModal
            isOpen={true}
            onClose={() => setIsPbsModalOpen(false)}
          />
        </React.Suspense>
      )}

      {driveTransitionModal.isOpen && (
        <React.Suspense fallback={null}>
          <DriveFolderTransitionModal
            isOpen={true}
            targetUrl={driveTransitionModal.targetUrl}
            folderTitle={driveTransitionModal.title}
            onClose={() =>
              setDriveTransitionModal({ isOpen: false, targetUrl: '', title: '' })
            }
          />
        </React.Suspense>
      )}

      {showEditCustomWebLinkModal && (
        <React.Suspense fallback={<LazyModalLoader title="Pengaturan Tautan Web" />}>
          <EditCustomWebLinkModal
            isOpen={true}
            config={examConfig}
            onClose={() => setShowEditCustomWebLinkModal(false)}
            onSave={async (updates) => {
              if (onUpdateExamConfig) {
                await onUpdateExamConfig(updates);
              }
            }}
          />
        </React.Suspense>
      )}

      {showRaporTypeModal && (
        <React.Suspense fallback={<LazyModalLoader title="Pilih Jenis Rapor" />}>
          <RaporTypeSelectionModal
            isOpen={true}
            onClose={() => setShowRaporTypeModal(false)}
            isAdmin={isAdmin}
            examConfig={examConfig}
            onSelectRaporSts={() => {
              if (onOpenRaporSts) {
                onOpenRaporSts();
              } else {
                const tplRapor = getTemplateItem('rapor');
                handleOpenDriveTemplate(tplRapor);
              }
            }}
            onSelectRaporAgama={() => {
              if (onOpenRaporAgama) {
                onOpenRaporAgama();
              }
            }}
            onOpenEditLinkModal={() => setShowEditCustomWebLinkModal(true)}
          />
        </React.Suspense>
      )}

    </section>
  );
};