import React, { useState, useEffect, useRef } from 'react';
import {
  ClipboardList,
  Plus,
  Edit2,
  Trash2,
  ExternalLink,
  Check,
  X,
  FolderPlus,
  RotateCcw,
  Search,
  Award,
  BookOpenCheck,
  GraduationCap,
  Lock,
  LogOut,
  KeyRound,
  ShieldCheck,
  Eye,
  EyeOff,
  Calendar,
  FolderTree,
  Folder,
  CheckSquare,
  Square,
  AlertTriangle,
  Download,
  Upload,
  Cloud,
  CloudCheck,
  FileJson,
  FileSpreadsheet,
  LayoutTemplate,
  FileDown,
  FolderUp,
  FileText,
  CheckCircle2,
  Clock,
  AlertCircle,
  Archive,
  Info,
  Key,
  Users,
  Image as ImageIcon,
  Inbox,
  ChevronLeft,
  ChevronRight,
  BarChart3,
  Megaphone,
} from 'lucide-react';
import {
  DocumentItem,
  DocumentType,
  SchoolTemplateItem,
  ExamUploadConfig,
  DEFAULT_EXAM_CONFIG,
  ExamSubmissionItem,
  CATEGORIES_ADMINISTRASI,
  CATEGORIES_SERTIFIKAT,
  CATEGORIES_RAPOR,
  SEMESTER_TYPES,
  RECIPIENT_TYPES,
  CLASS_LEVELS,
  EXAM_TYPES,
} from '../types';
import { sanitizeDriveUrl, openExternalDriveUrl } from '../utils/driveHelpers';
import { setAdminPassword } from '../services/auth';
import {
  getStoredSchoolYears,
  addStoredSchoolYear,
  deleteStoredSchoolYear,
  getAllSchoolYears,
  exportBackupJSON,
  importBackupJSON,
} from '../services/storage';
import { EditTemplateModal } from './EditTemplateModal';
import { EditExamConfigModal } from './EditExamConfigModal';
import { AdminTokenManagerModal } from './admin/AdminTokenManagerModal';
import { AdminTeacherManagerModal } from './admin/AdminTeacherManagerModal';
import { AdminLogoManagerModal } from './admin/AdminLogoManagerModal';
import { AdminAnalysisSubmissionsModal } from './admin/AdminAnalysisSubmissionsModal';
import { AdminSurveyResultsModal } from './admin/AdminSurveyResultsModal';
import { AdminInfoBoardModal } from './admin/AdminInfoBoardModal';
import { subscribeToAnalysisSubmissions } from '../services/analysisSubmissionService';
import { subscribeToAttendanceSubmissions } from '../services/attendanceSubmissionService';
import { subscribeToAllTeacherSurveys } from '../services/teacherSurveyService';
import { subscribeToTeacherInfoBoardConfig } from '../services/teacherInfoBoardService';
import { AppBranding, DEFAULT_BRANDING } from '../services/brandingStorage';

interface AdminViewProps {
  documents: DocumentItem[];
  templates?: SchoolTemplateItem[];
  examConfig?: ExamUploadConfig;
  examSubmissions?: ExamSubmissionItem[];
  onAddDocument: (doc: Omit<DocumentItem, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateDocument: (id: string, updates: Partial<Omit<DocumentItem, 'id' | 'createdAt'>>) => void;
  onDeleteDocument: (id: string) => void;
  onDeleteMultipleDocuments?: (ids: string[]) => void;
  onClearAllDocuments?: () => void;
  onResetDefaults: () => void;
  onLogout: () => void;
  editingDocId?: string | null;
  onClearEditing?: () => void;
  onUpdateTemplate?: (templateId: string, updates: Partial<SchoolTemplateItem>) => Promise<void>;
  onUpdateExamConfig?: (updates: Partial<ExamUploadConfig>) => Promise<void>;
  onUpdateExamSubmission?: (id: string, updates: Partial<ExamSubmissionItem>) => Promise<void>;
  onDeleteExamSubmission?: (id: string) => Promise<void>;
  onArchiveExamSubmission?: (submission: ExamSubmissionItem) => Promise<DocumentItem>;
  branding?: AppBranding;
  onBrandingUpdated?: (newBranding: AppBranding) => void;
  showNotification?: (message: string, type?: 'success' | 'info') => void;
  onPreviewTeacher?: (teacher: import('../types').TeacherUser) => void;
}

export const AdminView: React.FC<AdminViewProps> = ({
  documents,
  templates = [],
  examConfig = DEFAULT_EXAM_CONFIG,
  examSubmissions = [],
  onAddDocument,
  onUpdateDocument,
  onDeleteDocument,
  onDeleteMultipleDocuments,
  onClearAllDocuments,
  onResetDefaults,
  onLogout,
  editingDocId,
  onClearEditing,
  onUpdateTemplate,
  onUpdateExamConfig,
  onUpdateExamSubmission,
  onDeleteExamSubmission,
  onArchiveExamSubmission,
  branding = DEFAULT_BRANDING,
  onBrandingUpdated,
  showNotification,
  onPreviewTeacher,
}) => {
  // Template editing state
  const [selectedTemplateToEdit, setSelectedTemplateToEdit] = useState<SchoolTemplateItem | null>(null);
  const [isEditExamConfigOpen, setIsEditExamConfigOpen] = useState(false);
  const [archivingSubId, setArchivingSubId] = useState<string | null>(null);
  const [showTokenManagerModal, setShowTokenManagerModal] = useState(false);
  const [showTeacherManagerModal, setShowTeacherManagerModal] = useState(false);
  const [showLogoManagerModal, setShowLogoManagerModal] = useState(false);
  const [showAnalysisSubmissionsModal, setShowAnalysisSubmissionsModal] = useState(false);
  const [showSurveyResultsModal, setShowSurveyResultsModal] = useState(false);
  const [showInfoBoardModal, setShowInfoBoardModal] = useState(false);
  const [infoBoardEnabled, setInfoBoardEnabled] = useState<boolean>(true);
  const [surveyResponsesCount, setSurveyResponsesCount] = useState<number>(0);
  const [pendingAnalysisCount, setPendingAnalysisCount] = useState<number>(0);
  const [pendingAttendanceCount, setPendingAttendanceCount] = useState<number>(0);

  // Real-time listener for incoming teacher submissions (analysis, attendance & survey)
  useEffect(() => {
    const unsubAnalysis = subscribeToAnalysisSubmissions((items) => {
      const pending = items.filter((s) => s.status === 'menunggu').length;
      setPendingAnalysisCount(pending);
    });
    const unsubAttendance = subscribeToAttendanceSubmissions((items) => {
      const pending = items.filter((s) => s.status === 'menunggu').length;
      setPendingAttendanceCount(pending);
    });
    const unsubSurveys = subscribeToAllTeacherSurveys((items) => {
      setSurveyResponsesCount(items.length);
    });
    const unsubInfoBoard = subscribeToTeacherInfoBoardConfig((cfg) => {
      setInfoBoardEnabled(cfg.enabled);
    });
    return () => {
      unsubAnalysis();
      unsubAttendance();
      unsubSurveys();
      unsubInfoBoard();
    };
  }, []);

  // Available school years state
  const [availableYears, setAvailableYears] = useState<string[]>([]);
  const [showAddYearModal, setShowAddYearModal] = useState(false);
  const [newYearInput, setNewYearInput] = useState('');
  const [yearSuccessMsg, setYearSuccessMsg] = useState<string | null>(null);
  const [yearErrorMsg, setYearErrorMsg] = useState<string | null>(null);

  // Tab state for clean admin settings layout
  const [adminActiveTab, setAdminActiveTab] = useState<'arsip' | 'templates' | 'tahun' | 'backup'>('arsip');
  const [isFormExpanded, setIsFormExpanded] = useState<boolean>(!!editingDocId);

  // Form State
  const [isEditing, setIsEditing] = useState<boolean>(!!editingDocId);
  const [currentId, setCurrentId] = useState<string | null>(editingDocId || null);

  const [type, setType] = useState<DocumentType>('administrasi');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(CATEGORIES_ADMINISTRASI[1]);
  const [classLevel, setClassLevel] = useState<string>('Kelas 1');
  const [subject, setSubject] = useState<string>('Semua Mata Pelajaran');
  const [examType, setExamType] = useState<string>(EXAM_TYPES[1] || 'STS Ganjil (Sumatif Tengah Semester 1)');
  const [recipient, setRecipient] = useState<string>('Guru & Tendik');
  const [certificateNumber, setCertificateNumber] = useState<string>('');
  const [semester, setSemester] = useState<string>('Semester 1 (Ganjil)');
  const [schoolYear, setSchoolYear] = useState<string>('2025/2026');
  const [isCustomYearMode, setIsCustomYearMode] = useState(false);
  const [customYearText, setCustomYearText] = useState('');
  const [driveUrl, setDriveUrl] = useState('');
  const [note, setNote] = useState('');

  const [formSuccessMessage, setFormSuccessMessage] = useState<string | null>(null);
  const [formErrorMessage, setFormErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Selection, Pagination and Delete Modals
  const DOCS_PER_PAGE = 5;
  const [adminSearch, setAdminSearch] = useState('');
  const [docPage, setDocPage] = useState(1);
  const [showAllDocs, setShowAllDocs] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    setDocPage(1);
  }, [adminSearch]);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [showBatchDeleteModal, setShowBatchDeleteModal] = useState(false);
  const [showClearAllModal, setShowClearAllModal] = useState(false);
  const [docToDelete, setDocToDelete] = useState<DocumentItem | null>(null);

  // Password Change Modal / Section
  const [showPasswordChangeModal, setShowPasswordChangeModal] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassText, setShowPassText] = useState(false);
  const [passChangeSuccess, setPassChangeSuccess] = useState<string | null>(null);
  const [passChangeError, setPassChangeError] = useState<string | null>(null);

  // Backup and Restore State
  const [backupMessage, setBackupMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExportBackup = () => {
    try {
      exportBackupJSON(documents);
      setBackupMessage({
        text: `Cadangan JSON berhasil diunduh (${documents.length} arsip dokumen).`,
        type: 'success',
      });
      setTimeout(() => setBackupMessage(null), 4000);
    } catch (err) {
      setBackupMessage({
        text: 'Gagal mengunduh file cadangan.',
        type: 'error',
      });
    }
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImporting(true);
    setBackupMessage(null);

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const result = await importBackupJSON(parsed);

      if (result.success) {
        setBackupMessage({
          text: result.message,
          type: 'success',
        });
        refreshSchoolYears();
      } else {
        setBackupMessage({
          text: result.message,
          type: 'error',
        });
      }
    } catch (err) {
      setBackupMessage({
        text: 'Gagal membaca file cadangan. Pastikan file berformat JSON valid.',
        type: 'error',
      });
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setTimeout(() => setBackupMessage(null), 6000);
    }
  };

  // Sync available school years
  const refreshSchoolYears = () => {
    const years = getAllSchoolYears(documents);
    setAvailableYears(years);
    if (!schoolYear && years.length > 0) {
      setSchoolYear(years[0]);
    }
  };

  useEffect(() => {
    refreshSchoolYears();
  }, [documents]);

  // When editingDocId prop changes or user clicks edit
  useEffect(() => {
    if (editingDocId) {
      const doc = documents.find((d) => d.id === editingDocId);
      if (doc) {
        populateForm(doc);
      }
    }
  }, [editingDocId, documents]);

  const populateForm = (doc: DocumentItem) => {
    setAdminActiveTab('arsip');
    setIsFormExpanded(true);
    setIsEditing(true);
    setCurrentId(doc.id);
    setType(doc.type);
    setTitle(doc.title);
    setCategory(
      doc.category ||
        (doc.type === 'sertifikat'
          ? CATEGORIES_SERTIFIKAT[1]
          : doc.type === 'rapor'
          ? CATEGORIES_RAPOR[1]
          : CATEGORIES_ADMINISTRASI[1])
    );
    setClassLevel(doc.classLevel || 'Kelas 1');
    setSubject(doc.subject || 'Semua Mata Pelajaran');
    setExamType(doc.examType || 'STS');
    setRecipient(doc.recipient || 'Guru & Tendik');
    setCertificateNumber(doc.certificateNumber || '');
    setSemester(doc.semester || 'Semester 1 (Ganjil)');
    setSchoolYear(doc.schoolYear || '2025/2026');
    setIsCustomYearMode(false);
    setCustomYearText('');
    setDriveUrl(doc.driveUrl || '');
    setNote(doc.note || '');
    setFormSuccessMessage(null);
    setFormErrorMessage(null);
  };

  const resetForm = () => {
    setIsEditing(false);
    setIsFormExpanded(false);
    setCurrentId(null);
    setTitle('');
    setType('administrasi');
    setCategory(CATEGORIES_ADMINISTRASI[1]);
    setClassLevel('Kelas 1');
    setSubject('Semua Mata Pelajaran');
    setExamType('STS');
    setRecipient('Guru & Tendik');
    setCertificateNumber('');
    setSemester('Semester 1 (Ganjil)');
    const defaultY = availableYears[0] || '2025/2026';
    setSchoolYear(defaultY);
    setIsCustomYearMode(false);
    setCustomYearText('');
    setDriveUrl('');
    setNote('');
    setFormErrorMessage(null);
    if (onClearEditing) onClearEditing();
  };

  // Quick school year creation handler
  const handleAddNewSchoolYear = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanYear = newYearInput.trim();
    if (!cleanYear) {
      setYearErrorMsg('Tahun pelajaran tidak boleh kosong (contoh: 2026/2027 atau 2025-2026).');
      return;
    }
    const updated = await addStoredSchoolYear(cleanYear);
    setAvailableYears(updated);
    setSchoolYear(cleanYear);
    setNewYearInput('');
    setYearSuccessMsg(`Tahun pelajaran "${cleanYear}" berhasil ditambahkan dan siap digunakan.`);
    setYearErrorMsg(null);
    setTimeout(() => {
      setYearSuccessMsg(null);
      setShowAddYearModal(false);
    }, 2000);
  };

  const handleDeleteSchoolYear = async (yearToDelete: string) => {
    if (window.confirm(`Hapus tahun pelajaran "${yearToDelete}" dari daftar pilihan?`)) {
      const updated = await deleteStoredSchoolYear(yearToDelete);
      setAvailableYears(updated);
      if (schoolYear === yearToDelete) {
        setSchoolYear(updated[0] || '2025/2026');
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormErrorMessage('Nama dokumen wajib diisi.');
      return;
    }

    if (!driveUrl.trim()) {
      setFormErrorMessage('Link Google Drive wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    setFormErrorMessage(null);

    try {
      // Determine school year
      let finalSchoolYear = schoolYear;
      if (isCustomYearMode && customYearText.trim()) {
        finalSchoolYear = customYearText.trim();
        await addStoredSchoolYear(finalSchoolYear);
        refreshSchoolYears();
      }

      const cleanedUrl = sanitizeDriveUrl(driveUrl);

      let docCategory = category;
      if (type === 'soal') {
        docCategory = 'Bank Soal';
      }

      const docPayload: Omit<DocumentItem, 'id' | 'createdAt' | 'updatedAt'> = {
        type,
        title: title.trim(),
        category: docCategory,
        classLevel: type === 'sertifikat' ? (classLevel || 'Umum / Guru') : classLevel,
        subject: type === 'soal' ? 'Semua Mata Pelajaran' : undefined,
        examType: type === 'soal' ? examType : undefined,
        recipient: type === 'sertifikat' ? recipient : undefined,
        certificateNumber: type === 'sertifikat' && certificateNumber.trim() ? certificateNumber.trim() : undefined,
        semester: type === 'rapor' ? semester : undefined,
        schoolYear: finalSchoolYear,
        driveUrl: cleanedUrl,
        note: note.trim() || undefined,
      };

      if (isEditing && currentId) {
        await onUpdateDocument(currentId, docPayload);
        setFormSuccessMessage(`Dokumen "${title}" berhasil diperbarui.`);
      } else {
        await onAddDocument(docPayload);
        setFormSuccessMessage(`Dokumen "${title}" berhasil disimpan dan tersinkronisasi.`);
      }

      // Auto clear success message after 3.5 seconds
      setTimeout(() => {
        setFormSuccessMessage(null);
      }, 3500);

      resetForm();
    } catch (err: any) {
      console.error('Gagal menyimpan dokumen:', err);
      setFormErrorMessage('Gagal menyimpan dokumen: ' + (err?.message || 'Terjadi kesalahan sistem'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (id: string) => {
    const doc = documents.find((d) => d.id === id);
    if (doc) {
      setDocToDelete(doc);
    } else {
      onDeleteDocument(id);
      setDeleteConfirmId(null);
      if (currentId === id) {
        resetForm();
      }
    }
  };

  const handleConfirmSingleDelete = () => {
    if (docToDelete) {
      onDeleteDocument(docToDelete.id);
      if (currentId === docToDelete.id) {
        resetForm();
      }
      setSelectedIds((prev) => prev.filter((x) => x !== docToDelete.id));
      setDocToDelete(null);
      setDeleteConfirmId(null);
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAll = () => {
    const visibleIds = visibleAdminDocs.map((d) => d.id);
    const allVisibleSelected =
      visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleConfirmBatchDelete = () => {
    if (onDeleteMultipleDocuments) {
      onDeleteMultipleDocuments(selectedIds);
    } else {
      selectedIds.forEach((id) => onDeleteDocument(id));
    }
    if (currentId && selectedIds.includes(currentId)) {
      resetForm();
    }
    setSelectedIds([]);
    setShowBatchDeleteModal(false);
  };

  const handleConfirmClearAll = () => {
    if (onClearAllDocuments) {
      onClearAllDocuments();
    } else {
      documents.forEach((d) => onDeleteDocument(d.id));
    }
    setSelectedIds([]);
    setShowClearAllModal(false);
    resetForm();
  };

  const handlePasswordChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword.trim() || newPassword.trim().length < 3) {
      setPassChangeError('Kata sandi baru minimal 3 karakter.');
      return;
    }
    if (newPassword.trim() !== confirmPassword.trim()) {
      setPassChangeError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    try {
      const success = await setAdminPassword(newPassword.trim());
      if (success) {
        setPassChangeSuccess('Kata sandi admin berhasil diperbarui!');
        setPassChangeError(null);
        setNewPassword('');
        setConfirmPassword('');
        setTimeout(() => {
          setShowPasswordChangeModal(false);
          setPassChangeSuccess(null);
        }, 2000);
      } else {
        setPassChangeError('Gagal menyimpan kata sandi baru. Pastikan sesi admin aktif.');
      }
    } catch (err) {
      setPassChangeError('Terjadi kesalahan saat memperbarui kata sandi.');
    }
  };

  const filteredAdminDocs = documents.filter((d) => {
    if (!adminSearch.trim()) return true;
    const q = adminSearch.toLowerCase().trim();
    return (
      d.title.toLowerCase().includes(q) ||
      (d.subject && d.subject.toLowerCase().includes(q)) ||
      (d.category && d.category.toLowerCase().includes(q)) ||
      (d.recipient && d.recipient.toLowerCase().includes(q)) ||
      (d.certificateNumber && d.certificateNumber.toLowerCase().includes(q)) ||
      d.classLevel.toLowerCase().includes(q) ||
      (d.schoolYear && d.schoolYear.toLowerCase().includes(q)) ||
      (d.examType && d.examType.toLowerCase().includes(q))
    );
  });

  const totalFilteredDocs = filteredAdminDocs.length;
  const totalDocPages = Math.max(1, Math.ceil(totalFilteredDocs / DOCS_PER_PAGE));
  const currentDocPage = Math.min(docPage, totalDocPages);
  const docStartIndex = (currentDocPage - 1) * DOCS_PER_PAGE;
  const visibleAdminDocs = showAllDocs
    ? filteredAdminDocs
    : filteredAdminDocs.slice(docStartIndex, docStartIndex + DOCS_PER_PAGE);
  const allVisibleSelected =
    visibleAdminDocs.length > 0 &&
    visibleAdminDocs.every((d) => selectedIds.includes(d.id));

  const pendingSubmissionsCount = pendingAnalysisCount + pendingAttendanceCount;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-8 py-6 sm:py-8 pb-28 md:pb-12 text-slate-900 font-sans [&_h1]:font-sans [&_h2]:font-sans [&_h3]:font-sans [&_h4]:font-sans">
      {/* Compact Single-Line Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 mb-2 border-b border-slate-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
            Pengaturan Admin
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Kelola arsip dokumen, template Drive, tahun pelajaran, dan konfigurasi sistem.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-700">
            <span className="w-2 h-2 rounded-full bg-emerald-600" />
            <span>Sesi Aktif</span>
          </span>

          <button
            type="button"
            onClick={() => setShowPasswordChangeModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white hover:bg-amber-50 hover:text-amber-800 border border-slate-200 hover:border-amber-200 rounded-lg transition-colors cursor-pointer"
            title="Ubah kata sandi akun admin"
          >
            <KeyRound className="w-4 h-4 text-amber-600" />
            <span>Ganti Sandi</span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-rose-700 bg-rose-50/70 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer"
            title="Keluar dari mode admin & kunci menu pengelola"
          >
            <LogOut className="w-4 h-4 text-rose-600" />
            <span>Keluar</span>
          </button>
        </div>
      </div>

      {/* Colorful Navigation Tabs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 pt-4 mb-4">
        <button
          type="button"
          onClick={() => setAdminActiveTab('arsip')}
          className={`flex items-center justify-between gap-2.5 px-3.5 py-3 rounded-xl border text-left transition-all cursor-pointer ${
            adminActiveTab === 'arsip'
              ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
              : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/60'
          }`}
        >
          <span className="inline-flex items-center gap-2.5 min-w-0">
            <span
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                adminActiveTab === 'arsip'
                  ? 'bg-white/20 text-white'
                  : 'bg-emerald-50 text-emerald-600 border border-emerald-200'
              }`}
            >
              <Folder className="w-4 h-4" />
            </span>
            <span className="text-sm font-semibold truncate">Arsip Dokumen</span>
          </span>
          <span
            className={`px-2 py-0.5 rounded-md text-xs font-semibold tabular-nums shrink-0 ${
              adminActiveTab === 'arsip'
                ? 'bg-white/20 text-white'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            }`}
          >
            {documents.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setAdminActiveTab('templates')}
          className={`flex items-center gap-2.5 px-3.5 py-3 rounded-xl border text-left transition-all cursor-pointer ${
            adminActiveTab === 'templates'
              ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
              : 'bg-white text-slate-700 border-slate-200 hover:border-sky-300 hover:bg-sky-50/60'
          }`}
        >
          <span
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              adminActiveTab === 'templates'
                ? 'bg-white/20 text-white'
                : 'bg-sky-50 text-sky-600 border border-sky-200'
            }`}
          >
            <FileDown className="w-4 h-4" />
          </span>
          <span className="text-sm font-semibold truncate">Template Drive</span>
        </button>

        <button
          type="button"
          onClick={() => setAdminActiveTab('tahun')}
          className={`flex items-center justify-between gap-2.5 px-3.5 py-3 rounded-xl border text-left transition-all cursor-pointer ${
            adminActiveTab === 'tahun'
              ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
              : 'bg-white text-slate-700 border-slate-200 hover:border-amber-300 hover:bg-amber-50/60'
          }`}
        >
          <span className="inline-flex items-center gap-2.5 min-w-0">
            <span
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                adminActiveTab === 'tahun'
                  ? 'bg-white/20 text-white'
                  : 'bg-amber-50 text-amber-600 border border-amber-200'
              }`}
            >
              <Calendar className="w-4 h-4" />
            </span>
            <span className="text-sm font-semibold truncate">Tahun Pelajaran</span>
          </span>
          <span
            className={`px-2 py-0.5 rounded-md text-xs font-semibold tabular-nums shrink-0 ${
              adminActiveTab === 'tahun'
                ? 'bg-white/20 text-white'
                : 'bg-amber-50 text-amber-700 border border-amber-200'
            }`}
          >
            {availableYears.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setAdminActiveTab('backup')}
          className={`flex items-center gap-2.5 px-3.5 py-3 rounded-xl border text-left transition-all cursor-pointer ${
            adminActiveTab === 'backup'
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
              : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/60'
          }`}
        >
          <span
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              adminActiveTab === 'backup'
                ? 'bg-white/20 text-white'
                : 'bg-indigo-50 text-indigo-600 border border-indigo-200'
            }`}
          >
            <Cloud className="w-4 h-4" />
          </span>
          <span className="text-sm font-semibold truncate">Cadangan &amp; Sistem</span>
        </button>
      </div>

      {/* Colorful Quick-Access Utility Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2.5 mb-6">
        <button
          type="button"
          onClick={() => setShowAnalysisSubmissionsModal(true)}
          className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-teal-50/70 hover:bg-teal-50 border border-teal-200 hover:border-teal-300 text-left transition-colors cursor-pointer"
          title="Pusat Setoran & Antrean Cetak Berkas Guru (Analisis Soal & Rekap Absensi)"
        >
          <span className="inline-flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0">
              <Inbox className="w-4 h-4" />
            </span>
            <span className="text-sm font-medium text-teal-950 truncate">
              Pusat Setoran Guru
            </span>
          </span>
          {pendingSubmissionsCount > 0 && (
            <span className="px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-900 text-xs font-semibold tabular-nums shrink-0">
              {pendingSubmissionsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setShowTeacherManagerModal(true)}
          className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-emerald-50/70 hover:bg-emerald-50 border border-emerald-200 hover:border-emerald-300 text-left transition-colors cursor-pointer"
        >
          <span className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </span>
          <span className="text-sm font-medium text-emerald-950 truncate">
            Whitelist Guru
          </span>
        </button>

        <button
          type="button"
          onClick={() => setShowTokenManagerModal(true)}
          className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-amber-50/70 hover:bg-amber-50 border border-amber-200 hover:border-amber-300 text-left transition-colors cursor-pointer"
        >
          <span className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0">
            <Key className="w-4 h-4" />
          </span>
          <span className="text-sm font-medium text-amber-950 truncate">
            Lisensi &amp; Token
          </span>
        </button>

        <button
          type="button"
          onClick={() => setShowLogoManagerModal(true)}
          className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-violet-50/70 hover:bg-violet-50 border border-violet-200 hover:border-violet-300 text-left transition-colors cursor-pointer"
        >
          <span className="w-8 h-8 rounded-lg bg-violet-600 text-white flex items-center justify-center shrink-0">
            <ImageIcon className="w-4 h-4" />
          </span>
          <span className="text-sm font-medium text-violet-950 truncate">
            Logo Sekolah
          </span>
        </button>

        <button
          type="button"
          onClick={() => setShowSurveyResultsModal(true)}
          className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-sky-50/70 hover:bg-sky-50 border border-sky-200 hover:border-sky-300 text-left transition-colors cursor-pointer"
          title="Lihat hasil survei kepuasan guru, catatan, dan daftar yang belum mengisi"
        >
          <span className="inline-flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0">
              <BarChart3 className="w-4 h-4" />
            </span>
            <span className="text-sm font-medium text-sky-950 truncate">
              Survei Guru
            </span>
          </span>
          <span className="px-2 py-0.5 rounded-md bg-white border border-sky-200 text-sky-800 text-xs font-semibold tabular-nums shrink-0">
            {surveyResponsesCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setShowInfoBoardModal(true)}
          className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-orange-50/70 hover:bg-orange-50 border border-orange-200 hover:border-orange-300 text-left transition-colors cursor-pointer"
          title="Kelola pop-up papan informasi himbauan wajib download arsip untuk guru"
        >
          <span className="inline-flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-orange-600 text-white flex items-center justify-center shrink-0">
              <Megaphone className="w-4 h-4" />
            </span>
            <span className="text-sm font-medium text-orange-950 truncate">
              Papan Info Guru
            </span>
          </span>
          <span
            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0 border ${
              infoBoardEnabled
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-slate-100 border-slate-200 text-slate-600'
            }`}
          >
            {infoBoardEnabled ? 'Aktif' : 'Mati'}
          </span>
        </button>
      </div>

      {/* Tab 1: Arsip Dokumen */}
      {adminActiveTab === 'arsip' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Card Header with Search & Single Primary CTA */}
          <div className="p-5 sm:p-6 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-base sm:text-lg font-semibold text-slate-900 tabular-nums">
                Daftar Arsip Dokumen ({documents.length})
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Tambah arsip baru, edit metadata, atau kelola tautan Google Drive sekolah.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={adminSearch}
                  onChange={(e) => setAdminSearch(e.target.value)}
                  placeholder="Cari arsip..."
                  className="w-full pl-9 pr-3.5 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-emerald-600 transition-colors"
                />
              </div>

              {!isFormExpanded && !isEditing ? (
                <button
                  type="button"
                  onClick={() => setIsFormExpanded(true)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Arsip Baru</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={resetForm}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4 text-slate-500" />
                  <span>{isEditing ? 'Batal Edit' : 'Tutup Form'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Inline Form Feedback when Collapsed */}
          {!isFormExpanded && !isEditing && formSuccessMessage && (
            <div className="mx-5 sm:mx-6 mt-5 p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-lg flex items-center gap-2.5">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{formSuccessMessage}</span>
            </div>
          )}

          {/* Collapsible Add / Edit Form */}
          {(isFormExpanded || isEditing) && (
            <div className="p-5 sm:p-6 bg-slate-50/70 border-b border-slate-200">
              <div className="flex items-center justify-between mb-5 pb-4 border-b border-slate-200">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-emerald-700 flex items-center justify-center shrink-0">
                    {isEditing ? <Edit2 className="w-4 h-4" /> : <FolderPlus className="w-4 h-4" />}
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      {isEditing ? 'Edit Metadata Dokumen' : 'Tambah Dokumen Baru'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Tautan Google Drive yang disimpan akan langsung tersedia bagi guru &amp; staf.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={resetForm}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>{isEditing ? 'Batal' : 'Tutup'}</span>
                </button>
              </div>

              {formSuccessMessage && (
                <div className="mb-5 p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-lg flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{formSuccessMessage}</span>
                </div>
              )}

              {formErrorMessage && (
                <div className="mb-5 p-3.5 bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-lg flex items-center gap-2.5">
                  <X className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formErrorMessage}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Document Type Selector */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-2">
                    Jenis Dokumen Arsip <span className="text-rose-600">*</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <button
                      type="button"
                      id="btn-select-type-administrasi"
                      onClick={() => {
                        setType('administrasi');
                        setCategory(CATEGORIES_ADMINISTRASI[1]);
                      }}
                      className={`py-2.5 px-3.5 text-sm font-medium rounded-lg border transition-colors cursor-pointer ${
                        type === 'administrasi'
                          ? 'bg-emerald-50 border-emerald-600 text-emerald-800 font-semibold'
                          : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      1. Administrasi
                    </button>
                    <button
                      type="button"
                      id="btn-select-type-soal"
                      onClick={() => {
                        setType('soal');
                        if (!examType || examType === 'STS') {
                          setExamType(EXAM_TYPES[1] || 'STS Ganjil (Sumatif Tengah Semester 1)');
                        }
                      }}
                      className={`py-2.5 px-3.5 text-sm font-medium rounded-lg border transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                        type === 'soal'
                          ? 'bg-emerald-50 border-emerald-600 text-emerald-800 font-semibold'
                          : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      <BookOpenCheck className="w-4 h-4 shrink-0" />
                      <span>2. Bank Soal</span>
                    </button>
                    <button
                      type="button"
                      id="btn-select-type-sertifikat"
                      onClick={() => {
                        setType('sertifikat');
                        setCategory(CATEGORIES_SERTIFIKAT[1]);
                      }}
                      className={`py-2.5 px-3.5 text-sm font-medium rounded-lg border transition-colors cursor-pointer ${
                        type === 'sertifikat'
                          ? 'bg-emerald-50 border-emerald-600 text-emerald-800 font-semibold'
                          : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      3. Arsip Sertifikat
                    </button>
                    <button
                      type="button"
                      id="btn-select-type-rapor"
                      onClick={() => {
                        setType('rapor');
                        setCategory(CATEGORIES_RAPOR[1]);
                      }}
                      className={`py-2.5 px-3.5 text-sm font-medium rounded-lg border transition-colors cursor-pointer ${
                        type === 'rapor'
                          ? 'bg-emerald-50 border-emerald-600 text-emerald-800 font-semibold'
                          : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      4. Arsip Rapor
                    </button>
                  </div>
                </div>

                {/* Folder Induk Bank Soal Notice */}
                {type === 'soal' && (
                  <div className="p-3.5 bg-white border border-slate-200 rounded-lg flex items-start gap-3">
                    <FolderTree className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                    <div className="text-xs text-slate-600 leading-relaxed">
                      <span className="font-semibold text-slate-900 block mb-0.5">
                        Struktur Folder Induk Berdasarkan Jenis Ujian
                      </span>
                      Link Google Drive yang dimasukkan adalah Folder Induk Jenis Ujian (misal: STS Ganjil, SAS Ganjil, SAT Genap, Ujian Sekolah) yang sudah memuat subfolder jenjang kelas (1–6) dan seluruh mapel.
                    </div>
                  </div>
                )}

                {/* Arsip Rapor Notice */}
                {type === 'rapor' && (
                  <div className="p-3.5 bg-white border border-slate-200 rounded-lg flex items-start gap-3">
                    <GraduationCap className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                    <div className="text-xs text-slate-600 leading-relaxed">
                      <span className="font-semibold text-slate-900 block mb-0.5">
                        Arsip Buku Rapor, Leger Nilai &amp; P5
                      </span>
                      Pilih jenjang kelas, semester, kategori rapor, lalu tempelkan tautan Google Drive agar tersimpan rapi di menu Arsip Rapor.
                    </div>
                  </div>
                )}

                {/* Nama Dokumen */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Judul / Nama Dokumen <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="admin-input-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      type === 'administrasi'
                        ? 'Contoh: Administrasi Kelas 5 atau Modul Ajar IPAS Fase B'
                        : type === 'soal'
                        ? 'Contoh: STS Ganjil 2024-2025 atau SAT Genap 2024/2025'
                        : type === 'rapor'
                        ? 'Contoh: Rapor Semester Ganjil Kelas 4A atau Rapor P5'
                        : 'Contoh: Sertifikat Pelatihan Guru Kurikulum Merdeka'
                    }
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600 transition-colors"
                  />
                </div>

                {/* Conditional fields for Sertifikat */}
                {type === 'sertifikat' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Penerima Sertifikat
                      </label>
                      <select
                        value={recipient}
                        onChange={(e) => setRecipient(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:border-emerald-600 transition-colors"
                      >
                        {RECIPIENT_TYPES.filter((r) => r !== 'Semua Penerima').map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Kategori Sertifikat
                      </label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:border-emerald-600 transition-colors"
                      >
                        {CATEGORIES_SERTIFIKAT.filter((cat) => cat !== 'Semua Kategori').map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Nomor Sertifikat / Piagam (Opsional)
                      </label>
                      <input
                        type="text"
                        value={certificateNumber}
                        onChange={(e) => setCertificateNumber(e.target.value)}
                        placeholder="Contoh: 088/DIKNAS/PKM-SD/2025"
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600 transition-colors"
                      />
                    </div>
                  </div>
                )}

                {/* Conditional fields for Soal vs Administrasi */}
                {type === 'soal' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Jenis Ujian / Evaluasi <span className="text-rose-600">*</span>
                      </label>
                      <select
                        id="admin-select-exam-type"
                        value={examType}
                        onChange={(e) => {
                          const newExam = e.target.value;
                          setExamType(newExam);
                          if (!title || title.startsWith('STS') || title.startsWith('SAS') || title.startsWith('SAT') || title.startsWith('Ujian') || title.startsWith('Folder')) {
                            const short = newExam.split('(')[0].trim();
                            const yr = schoolYear ? schoolYear.replace('/', '-') : '2024-2025';
                            setTitle(`${short} ${yr}`);
                          }
                        }}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:border-emerald-600 transition-colors"
                      >
                        {EXAM_TYPES.filter((ex) => ex !== 'Semua Jenis Ujian').map((ex) => (
                          <option key={ex} value={ex}>
                            {ex}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-semibold text-slate-700">
                          Tahun Pelajaran <span className="text-rose-600">*</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => setIsCustomYearMode(!isCustomYearMode)}
                          className="text-xs text-emerald-700 hover:text-emerald-800 font-medium cursor-pointer"
                        >
                          {isCustomYearMode ? 'Pilih dari Daftar' : '+ Ketik Tahun Baru'}
                        </button>
                      </div>

                      {isCustomYearMode ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            required
                            value={customYearText}
                            onChange={(e) => setCustomYearText(e.target.value)}
                            placeholder="Contoh: 2026/2027"
                            className="flex-1 px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600 transition-colors"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (customYearText.trim()) {
                                addStoredSchoolYear(customYearText.trim());
                                refreshSchoolYears();
                                setSchoolYear(customYearText.trim());
                                setIsCustomYearMode(false);
                              }
                            }}
                            className="px-3.5 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                          >
                            Simpan
                          </button>
                        </div>
                      ) : (
                        <select
                          id="admin-select-year"
                          value={schoolYear}
                          onChange={(e) => setSchoolYear(e.target.value)}
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:border-emerald-600 transition-colors"
                        >
                          {availableYears.map((y) => (
                            <option key={y} value={y}>
                              {y}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div className="sm:col-span-2 px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                      <span className="font-semibold text-slate-800">Cakupan Folder Induk</span>
                      <span>Seluruh Tingkat Kelas (1–6) &amp; Seluruh Mata Pelajaran</span>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Tingkat Kelas <span className="text-rose-600">*</span>
                      </label>
                      <select
                        id="admin-select-class"
                        value={classLevel}
                        onChange={(e) => setClassLevel(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:border-emerald-600 transition-colors"
                      >
                        {CLASS_LEVELS.filter((c) => c !== 'Semua Kelas').map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-semibold text-slate-700">
                          Tahun Pelajaran <span className="text-rose-600">*</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => setIsCustomYearMode(!isCustomYearMode)}
                          className="text-xs text-emerald-700 hover:text-emerald-800 font-medium cursor-pointer"
                        >
                          {isCustomYearMode ? 'Pilih dari Daftar' : '+ Ketik Tahun Baru'}
                        </button>
                      </div>

                      {isCustomYearMode ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            required
                            value={customYearText}
                            onChange={(e) => setCustomYearText(e.target.value)}
                            placeholder="Contoh: 2026/2027"
                            className="flex-1 px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600 transition-colors"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (customYearText.trim()) {
                                addStoredSchoolYear(customYearText.trim());
                                refreshSchoolYears();
                                setSchoolYear(customYearText.trim());
                                setIsCustomYearMode(false);
                              }
                            }}
                            className="px-3.5 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                          >
                            Simpan
                          </button>
                        </div>
                      ) : (
                        <select
                          id="admin-select-year"
                          value={schoolYear}
                          onChange={(e) => setSchoolYear(e.target.value)}
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:border-emerald-600 transition-colors"
                        >
                          {availableYears.map((y) => (
                            <option key={y} value={y}>
                              {y}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                )}

                {/* If type is Administrasi -> Show Kategori */}
                {type === 'administrasi' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Kategori Administrasi
                    </label>
                    <select
                      id="admin-select-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:border-emerald-600 transition-colors"
                    >
                      {CATEGORIES_ADMINISTRASI.filter((cat) => cat !== 'Semua Kategori').map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* If type is Rapor -> Show Semester & Kategori Rapor */}
                {type === 'rapor' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Semester Rapor
                      </label>
                      <select
                        id="admin-select-rapor-semester"
                        value={semester}
                        onChange={(e) => setSemester(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:border-emerald-600 transition-colors"
                      >
                        {SEMESTER_TYPES.filter((s) => s !== 'Semua Semester').map((sem) => (
                          <option key={sem} value={sem}>
                            {sem}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Kategori Rapor &amp; Nilai
                      </label>
                      <select
                        id="admin-select-rapor-category"
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:border-emerald-600 transition-colors"
                      >
                        {CATEGORIES_RAPOR.filter((cat) => cat !== 'Semua Kategori Rapor').map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {/* Link Google Drive */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Link Google Drive {type === 'soal' ? '(Folder Induk)' : ''} <span className="text-rose-600">*</span>
                    </label>
                    {driveUrl && (
                      <a
                        href={sanitizeDriveUrl(driveUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 font-medium"
                      >
                        <span>Tes Tautan Drive</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <input
                    id="admin-input-drive-url"
                    type="text"
                    required
                    value={driveUrl}
                    onChange={(e) => setDriveUrl(e.target.value)}
                    placeholder="https://drive.google.com/drive/folders/... atau docs.google.com/..."
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600 transition-colors"
                  />
                  <p className="text-xs text-slate-500 mt-1">
                    {type === 'soal'
                      ? 'Masukkan link folder induk Google Drive yang berisi subfolder rombel dan seluruh mapel.'
                      : 'Masukkan tautan Google Drive, Docs, atau Sheets yang dapat dibuka oleh guru & staf.'}
                  </p>
                </div>

                {/* Catatan Singkat */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Catatan / Keterangan (Opsional)
                  </label>
                  <input
                    id="admin-input-note"
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={
                      type === 'soal'
                        ? 'Contoh: Memuat rombel 1A, 1B, 1C & kunci jawaban seluruh mapel'
                        : 'Contoh: Termasuk modul ajar dan lembar penilaian'
                    }
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600 transition-colors"
                  />
                </div>

                {/* Submit Buttons */}
                <div className="flex items-center justify-end gap-2.5 pt-2">
                  {isEditing && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="px-4 py-2 text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                    >
                      Batal
                    </button>
                  )}
                  <button
                    id="admin-submit-btn"
                    type="submit"
                    disabled={isSubmitting}
                    className={`px-5 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-2 ${
                      isSubmitting ? 'opacity-70 cursor-not-allowed' : ''
                    }`}
                  >
                    {isSubmitting ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Menyimpan...</span>
                      </>
                    ) : isEditing ? (
                      'Simpan Perubahan'
                    ) : (
                      'Simpan Dokumen'
                    )}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Batch Selection Action Bar */}
          {selectedIds.length > 0 && (
            <div className="px-5 sm:px-6 py-3 bg-rose-50 border-b border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-medium text-rose-800 tabular-nums">
                <CheckSquare className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{selectedIds.length} arsip dipilih</span>
              </div>
              <div className="flex items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg border border-slate-200 cursor-pointer"
                >
                  Batal Pilihan
                </button>
                <button
                  type="button"
                  onClick={() => setShowBatchDeleteModal(true)}
                  className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer tabular-nums"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus ({selectedIds.length}) Terpilih</span>
                </button>
              </div>
            </div>
          )}

          {/* Document Table */}
          {filteredAdminDocs.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              <Folder className="w-8 h-8 text-slate-400 mx-auto mb-2.5" />
              <p className="font-medium text-slate-700">
                {documents.length === 0
                  ? 'Belum ada data arsip yang tersimpan.'
                  : 'Tidak ada dokumen yang sesuai dengan pencarian.'}
              </p>
              {documents.length === 0 && (
                <p className="text-xs text-slate-500 mt-1">
                  Klik &ldquo;Tambah Arsip Baru&rdquo; di kanan atas untuk menambahkan tautan Google Drive.
                </p>
              )}
            </div>
          ) : (
            <div>
              {/* Table Header */}
              <div className="px-5 sm:px-6 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-medium text-slate-500">
                <label className="inline-flex items-center gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={handleToggleSelectAll}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 cursor-pointer w-4 h-4"
                  />
                  <span className="tabular-nums">
                    Pilih yang Tampil ({visibleAdminDocs.length})
                  </span>
                </label>

                <span>Aksi</span>
              </div>

              {/* Document Rows */}
              <div className="divide-y divide-slate-200">
                {visibleAdminDocs.map((doc) => {
                  const isSelected = selectedIds.includes(doc.id);
                  const typeLabel =
                    doc.type === 'soal'
                      ? 'Bank Soal'
                      : doc.type === 'rapor'
                      ? 'Arsip Rapor'
                      : doc.type === 'sertifikat'
                      ? 'Sertifikat'
                      : 'Administrasi';

                  const typeBadgeClass =
                    doc.type === 'administrasi'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : doc.type === 'soal'
                      ? 'bg-sky-50 text-sky-800 border-sky-200'
                      : doc.type === 'sertifikat'
                      ? 'bg-violet-50 text-violet-800 border-violet-200'
                      : 'bg-rose-50 text-rose-800 border-rose-200';

                  const metaText =
                    doc.type === 'soal'
                      ? `${doc.examType || 'Bank Soal'} (Kelas 1–6) • T.P. ${doc.schoolYear}`
                      : doc.type === 'rapor'
                      ? `${doc.classLevel || 'Semua Kelas'} • ${doc.semester || 'Semester 1'} • T.P. ${doc.schoolYear}${
                          doc.category ? ` • ${doc.category}` : ''
                        }`
                      : `${doc.classLevel || doc.recipient} • T.P. ${doc.schoolYear}${
                          doc.category ? ` • ${doc.category}` : ''
                        }`;

                  return (
                    <div
                      key={doc.id}
                      className={`px-5 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                        isSelected ? 'bg-rose-50/40' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelect(doc.id)}
                          className="mt-1 sm:mt-0 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 cursor-pointer w-4 h-4 shrink-0"
                        />

                        <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
                          <span
                            className={`inline-block w-fit text-xs font-medium px-2.5 py-0.5 rounded-md border shrink-0 ${typeBadgeClass}`}
                          >
                            {typeLabel}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium text-slate-900 truncate">
                              {doc.title}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5 truncate">
                              {metaText}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 self-end sm:self-center shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            openExternalDriveUrl(doc.driveUrl);
                          }}
                          className="p-2 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                          title="Buka tautan Drive"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            populateForm(doc);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                          title="Edit Dokumen"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setDocToDelete(doc)}
                          className="p-2 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          title="Hapus Arsip Ini"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pagination & Limit Footer */}
              {totalFilteredDocs > DOCS_PER_PAGE && (
                <div className="px-5 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-slate-600 tabular-nums">
                    {showAllDocs
                      ? `Menampilkan seluruh ${totalFilteredDocs} arsip`
                      : `Menampilkan ${docStartIndex + 1}–${Math.min(
                          docStartIndex + DOCS_PER_PAGE,
                          totalFilteredDocs
                        )} dari ${totalFilteredDocs} arsip`}
                  </p>

                  <div className="flex items-center gap-2 flex-wrap">
                    {!showAllDocs && (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDocPage((p) => Math.max(1, p - 1))}
                          disabled={currentDocPage <= 1}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                          <span>Sebelumnya</span>
                        </button>
                        <span className="px-2 text-xs font-medium text-slate-600 tabular-nums">
                          {currentDocPage} / {totalDocPages}
                        </span>
                        <button
                          type="button"
                          onClick={() => setDocPage((p) => Math.min(totalDocPages, p + 1))}
                          disabled={currentDocPage >= totalDocPages}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <span>Berikutnya</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setShowAllDocs((prev) => !prev);
                        setDocPage(1);
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer tabular-nums"
                    >
                      {showAllDocs
                        ? 'Ringkas (5 per halaman)'
                        : `Tampilkan Semua (${totalFilteredDocs})`}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Template Drive */}
      {adminActiveTab === 'templates' && (
        <div className="space-y-4">
          {templates && templates.length > 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
              <div className="flex items-center gap-3 pb-4 mb-5 border-b border-slate-200">
                <div className="w-9 h-9 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                  <FileDown className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Akses Cepat Ujian &amp; Template Drive
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500">
                    Kelola tautan Google Drive yang tampil pada halaman utama guru.
                  </p>
                </div>
              </div>

              {(() => {
                const editableCategories: SchoolTemplateItem['category'][] = [
                  'analisis_soal',
                  'rapor',
                  'folder_soal',
                ];

                const templateLabels: Record<
                  SchoolTemplateItem['category'],
                  {
                    title: string;
                    description: string;
                  }
                > = {
                  analisis_soal: {
                    title: 'Template Analisis Soal & Kop',
                    description: 'Template analisis butir soal dan kop naskah ujian.',
                  },
                  rapor: {
                    title: 'Template Rapor',
                    description: 'Template pengolahan nilai dan rekap rapor.',
                  },
                  folder_soal: {
                    title: 'Folder Kosong Pengumpulan Soal',
                    description: 'Folder Google Drive untuk pengumpulan naskah soal guru.',
                  },
                  tracking_soal: {
                    title: 'Tracking Pengumpulan Soal',
                    description: 'Menu internal untuk monitoring pengumpulan soal.',
                  },
                };

                const editableTemplates = editableCategories
                  .map((cat) => templates.find((template) => template.category === cat))
                  .filter(Boolean) as SchoolTemplateItem[];

                return (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {editableTemplates.map((tpl) => {
                        const label = templateLabels[tpl.category];

                        return (
                          <div
                            key={tpl.id}
                            className="p-4 bg-white border border-slate-200 rounded-xl flex flex-col justify-between"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2 mb-2.5">
                                <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                                  {tpl.fileFormat}
                                </span>

                                <span className="text-xs font-medium text-emerald-700">
                                  Google Drive
                                </span>
                              </div>

                              <h3 className="text-sm font-semibold text-slate-900 mb-1">
                                {label.title}
                              </h3>

                              <p className="text-xs text-slate-500 line-clamp-2 mb-3">
                                {label.description}
                              </p>

                              <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 mb-3">
                                <p className="text-xs text-slate-500 mb-0.5">
                                  Tautan tersimpan
                                </p>
                                <p className="text-xs text-slate-700 truncate">
                                  {tpl.driveUrl || 'Belum ada tautan'}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200">
                              <button
                                type="button"
                                onClick={() => openExternalDriveUrl(tpl.driveUrl)}
                                disabled={!tpl.driveUrl}
                                className="inline-flex items-center gap-1.5 text-xs text-slate-700 hover:text-emerald-700 font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>Buka</span>
                              </button>

                              {onUpdateTemplate && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedTemplateToEdit(tpl)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-medium transition-colors cursor-pointer"
                                >
                                  <Edit2 className="w-3.5 h-3.5 text-slate-500" />
                                  <span>Edit Link</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-3">
                      <ClipboardList className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">
                          Tracking Pengumpulan Soal
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Menu ini merupakan fitur internal aplikasi (bukan tautan Google Drive) dan diakses langsung melalui halaman utama.
                        </p>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          ) : (
            <div className="p-8 text-center bg-white border border-slate-200 rounded-xl text-sm text-slate-500">
              Belum ada konfigurasi template tersimpan.
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Tahun Pelajaran */}
      {adminActiveTab === 'tahun' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 mb-5 border-b border-slate-200">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 tabular-nums">
                  Daftar Tahun Pelajaran ({availableYears.length})
                </h2>
                <p className="text-xs sm:text-sm text-slate-500">
                  Tahun pelajaran ini otomatis muncul pada seluruh filter arsip aplikasi.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowAddYearModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors self-start sm:self-auto cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Tahun Baru</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {availableYears.map((year) => (
              <div
                key={year}
                className="flex items-center gap-2 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium text-slate-800 tabular-nums"
              >
                <Calendar className="w-4 h-4 text-slate-500" />
                <span>{year}</span>
                {availableYears.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteSchoolYear(year)}
                    className="p-0.5 text-slate-400 hover:text-rose-600 rounded transition-colors ml-1 cursor-pointer"
                    title={`Hapus tahun ${year}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 4: Cadangan & Sistem */}
      {adminActiveTab === 'backup' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 mb-5 border-b border-slate-200">
              <div className="flex items-start sm:items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                  <Cloud className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-semibold text-slate-900">
                      Sinkronisasi Cloud &amp; Cadangan Data
                    </h2>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <CloudCheck className="w-3.5 h-3.5" />
                      <span>Cloud Aktif</span>
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                    Tautan Google Drive otomatis tersinkronisasi ke cloud agar aman diakses lintas perangkat.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer"
                  title="Unduh file JSON cadangan seluruh link dan data arsip"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh Cadangan JSON</span>
                </button>

                <input
                  type="file"
                  ref={fileInputRef}
                  accept=".json"
                  onChange={handleImportFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isImporting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  title="Pulihkan data arsip dari file JSON cadangan"
                >
                  <Upload className="w-4 h-4 text-slate-500" />
                  <span>{isImporting ? 'Mengimpor...' : 'Impor Cadangan JSON'}</span>
                </button>
              </div>
            </div>

            {backupMessage && (
              <div
                className={`p-3.5 rounded-lg text-sm flex items-center gap-2.5 mb-4 border ${
                  backupMessage.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {backupMessage.type === 'success' ? (
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <X className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{backupMessage.text}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div className="flex items-start gap-2.5">
                <FileJson className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-slate-900 block">File Cadangan Portabel</span>
                  <p className="text-slate-500 text-xs mt-0.5">
                    Simpan file JSON sebagai cadangan lokal sekolah kapan pun dibutuhkan.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <CloudCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-slate-900 block">Sinkronisasi Otomatis</span>
                  <p className="text-slate-500 text-xs mt-0.5">
                    Perubahan yang disimpan langsung terbaca oleh seluruh guru dan perangkat lain.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Zona Berbahaya: Aksi Pemeliharaan & Hapus Massal */}
          <div className="bg-white border border-rose-200 rounded-xl p-5 sm:p-6">
            <div className="mb-4">
              <h3 className="text-base font-semibold text-rose-900">
                Zona Berbahaya &amp; Pemeliharaan Data
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Tindakan berikut memengaruhi seluruh data arsip secara massal. Gunakan dengan hati-hati.
              </p>
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
              <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-slate-900">
                    Reset ke Data Awal Bawaan
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Mengembalikan daftar arsip ke contoh bawaan awal aplikasi sekolah.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('Kembalikan data arsip ke data awal bawaan sekolah?')) {
                      onResetDefaults();
                      refreshSchoolYears();
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-4 h-4 text-slate-500" />
                  <span>Reset Data Default</span>
                </button>
              </div>

              {documents.length > 0 && (
                <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-slate-900">
                      Kosongkan Seluruh Arsip Dokumen
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      Menghapus seluruh {documents.length} arsip dokumen yang tersimpan saat ini.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowClearAllModal(true)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Kosongkan Semua Arsip</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Single Archive Modal */}
      {docToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/35 backdrop-blur-sm"
            onClick={() => setDocToDelete(null)}
          />
          <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-xl z-10 text-slate-900 animate-scale-in">
            <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mb-4">
              <Trash2 className="w-5 h-5" />
            </div>

            <h3 className="text-base font-semibold text-slate-900 mb-1">Hapus Data Arsip?</h3>
            <p className="text-sm text-slate-500 mb-4 leading-relaxed">
              Anda akan menghapus arsip berikut dari sistem:
            </p>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl mb-5 space-y-1">
              <div className="text-sm font-medium text-slate-900 truncate">{docToDelete.title}</div>
              <div className="text-xs text-slate-500">
                {docToDelete.type === 'soal'
                  ? `Bank Soal • ${docToDelete.examType || 'Folder Induk'} • ${docToDelete.schoolYear}`
                  : docToDelete.type === 'rapor'
                  ? `Arsip Rapor • ${docToDelete.classLevel || ''} • ${docToDelete.semester || ''} • ${docToDelete.schoolYear}`
                  : `${docToDelete.category || docToDelete.recipient} • ${docToDelete.schoolYear}`}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDocToDelete(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmSingleDelete}
                className="px-4 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
              >
                Ya, Hapus Arsip
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Delete Modal */}
      {showBatchDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/35 backdrop-blur-sm"
            onClick={() => setShowBatchDeleteModal(false)}
          />
          <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-xl z-10 text-slate-900 animate-scale-in">
            <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mb-4">
              <AlertTriangle className="w-5 h-5" />
            </div>

            <h3 className="text-base font-semibold text-slate-900 mb-1 tabular-nums">
              Hapus {selectedIds.length} Arsip Terpilih?
            </h3>
            <p className="text-sm text-slate-500 mb-5 leading-relaxed tabular-nums">
              Semua data arsip yang dipilih ({selectedIds.length} item) akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.
            </p>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowBatchDeleteModal(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmBatchDelete}
                className="px-4 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer tabular-nums"
              >
                Hapus {selectedIds.length} Arsip
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear All Archives Modal */}
      {showClearAllModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/35 backdrop-blur-sm"
            onClick={() => setShowClearAllModal(false)}
          />
          <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-xl z-10 text-slate-900 animate-scale-in">
            <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mb-4">
              <Trash2 className="w-5 h-5" />
            </div>

            <h3 className="text-base font-semibold text-slate-900 mb-1">
              Kosongkan Seluruh Data Arsip?
            </h3>
            <p className="text-sm text-slate-500 mb-5 leading-relaxed tabular-nums">
              Tindakan ini akan menghapus seluruh data arsip ({documents.length} dokumen). Halaman arsip akan kembali bersih agar Anda dapat menginput tautan Google Drive dari awal.
            </p>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowClearAllModal(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmClearAll}
                className="px-4 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
              >
                Ya, Kosongkan Semua
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add School Year Modal */}
      {showAddYearModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/35 backdrop-blur-sm"
            onClick={() => setShowAddYearModal(false)}
          />
          <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-xl z-10 text-slate-900">
            <button
              type="button"
              onClick={() => setShowAddYearModal(false)}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Tambah Tahun Pelajaran Baru
                </h3>
                <p className="text-xs text-slate-500">
                  Otomatis muncul di seluruh filter aplikasi.
                </p>
              </div>
            </div>

            {yearSuccessMsg && (
              <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{yearSuccessMsg}</span>
              </div>
            )}

            {yearErrorMsg && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-lg flex items-center gap-2">
                <X className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{yearErrorMsg}</span>
              </div>
            )}

            <form onSubmit={handleAddNewSchoolYear} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Format Tahun Pelajaran <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newYearInput}
                  onChange={(e) => setNewYearInput(e.target.value)}
                  placeholder="Contoh: 2026/2027 atau 2025-2026"
                  className="w-full bg-white border border-slate-200 text-sm text-slate-900 px-3.5 py-2.5 rounded-lg focus:outline-none focus:border-emerald-600"
                />
                <p className="text-xs text-slate-500 mt-1.5">
                  Gunakan format garis miring (2026/2027) atau strip (2025-2026).
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddYearModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer"
                >
                  Tambahkan Tahun
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Password Change Dialog Modal */}
      {showPasswordChangeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/35 backdrop-blur-sm"
            onClick={() => setShowPasswordChangeModal(false)}
          />
          <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-xl z-10 text-slate-900">
            <button
              type="button"
              onClick={() => setShowPasswordChangeModal(false)}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 flex items-center justify-center">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Ganti Kata Sandi Admin
                </h3>
                <p className="text-xs text-slate-500">
                  Atur kata sandi baru untuk akses Pengaturan Admin.
                </p>
              </div>
            </div>

            {passChangeSuccess && (
              <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{passChangeSuccess}</span>
              </div>
            )}

            {passChangeError && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-lg flex items-center gap-2">
                <X className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{passChangeError}</span>
              </div>
            )}

            <form onSubmit={handlePasswordChangeSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Kata Sandi Baru
                </label>
                <div className="relative">
                  <input
                    type={showPassText ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 3 karakter"
                    className="w-full bg-white border border-slate-200 text-sm text-slate-900 px-3.5 py-2.5 pr-10 rounded-lg focus:outline-none focus:border-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassText(!showPassText)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPassText ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Konfirmasi Kata Sandi Baru
                </label>
                <input
                  type={showPassText ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ulangi kata sandi baru"
                  className="w-full bg-white border border-slate-200 text-sm text-slate-900 px-3.5 py-2.5 rounded-lg focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPasswordChangeModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  Simpan Kata Sandi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Template Link Modal for Admin */}
      {selectedTemplateToEdit && onUpdateTemplate && (
        <EditTemplateModal
          isOpen={!!selectedTemplateToEdit}
          template={selectedTemplateToEdit}
          onClose={() => setSelectedTemplateToEdit(null)}
          onSave={async (id, updates) => {
            await onUpdateTemplate(id, updates);
            setSelectedTemplateToEdit(null);
          }}
        />
      )}

      {/* Edit Exam Upload Config Modal for Admin */}
      {isEditExamConfigOpen && onUpdateExamConfig && (
        <EditExamConfigModal
          isOpen={isEditExamConfigOpen}
          config={examConfig}
          onClose={() => setIsEditExamConfigOpen(false)}
          onSave={async (updates) => {
            await onUpdateExamConfig(updates);
            setIsEditExamConfigOpen(false);
          }}
        />
      )}

      {/* Admin Token & License Manager Modal */}
      <AdminTokenManagerModal
        isOpen={showTokenManagerModal}
        onClose={() => setShowTokenManagerModal(false)}
      />

      {/* Admin Teacher Whitelist Manager Modal */}
      <AdminTeacherManagerModal
        isOpen={showTeacherManagerModal}
        onClose={() => setShowTeacherManagerModal(false)}
        onPreviewTeacher={onPreviewTeacher}
      />

      {/* Admin Logo & Branding Manager Modal */}
      <AdminLogoManagerModal
        isOpen={showLogoManagerModal}
        onClose={() => setShowLogoManagerModal(false)}
        currentBranding={branding}
        onBrandingUpdated={(newBranding) => {
          if (onBrandingUpdated) onBrandingUpdated(newBranding);
        }}
        showNotification={showNotification}
      />

      {/* Admin Analysis Submissions Modal (Pak Zaki) */}
      <AdminAnalysisSubmissionsModal
        isOpen={showAnalysisSubmissionsModal}
        onClose={() => setShowAnalysisSubmissionsModal(false)}
      />

      {/* Admin Teacher Satisfaction Survey Results Modal */}
      <AdminSurveyResultsModal
        isOpen={showSurveyResultsModal}
        onClose={() => setShowSurveyResultsModal(false)}
      />

      {/* Admin Teacher Important Info Board Modal */}
      <AdminInfoBoardModal
        isOpen={showInfoBoardModal}
        onClose={() => setShowInfoBoardModal(false)}
        showNotification={showNotification}
      />
    </div>
  );
};
