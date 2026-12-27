import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  Cloud,
  Check,
  Save,
  BookOpen,
  FileSpreadsheet,
  Award,
  Printer,
  Sparkles,
  School,
  Calendar,
  Layers,
  HelpCircle,
  Lock,
  Unlock,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  LogOut,
  Key,
  ChevronRight,
  ChevronDown,
  Users,
  GraduationCap,
  CircleDot,
  Search,
  Bell,
  Quote,
  LayoutGrid,
  List,
  Star,
  TrendingUp,
  BarChart2,
  FileText,
  Plus,
  Zap,
  X,
  HeartHandshake,
  MessageSquare,
} from 'lucide-react';
import {
  RaporStsClassData,
  RaporStsConfig,
  RaporSubject,
  StudentSubjectRecord,
  StudentAdditionalInfo,
  CharacterDescriptor,
  StudentCharacterRecord,
} from '../../types/raporSts';
import {
  getGradeLevel,
  loadRaporWorkspaceFromSupabase,
  saveRaporWorkspaceToSupabase,
  fetchClassScoredSubjectSummary,
} from '../../services/raporScoreStorageService';
import {
  fetchCanonicalEraporProgress,
  EraporOverallMonitoringProgress,
  SubjectProgressStatus,
  isValidScore,
} from '../../services/eraporProgressService';
import { getStoredStudentsLocal, subscribeToStudents, Student } from '../../services/studentStorage';
import { RaporScoreGrid } from './RaporScoreGrid';
import { RaporAdditionalInput } from './RaporAdditionalInput';
import { RaporCharacterGrid } from './RaporCharacterGrid';
import { RaporPrintPreview } from './RaporPrintPreview';
import { RaporLegerTable } from './RaporLegerTable';
import { RaporAnalysisSyncModal } from './RaporAnalysisSyncModal';
import {
  fetchGlobalRaporConfig,
  exportRekapNilaiKelasGuruToExcel,
  exportRekapNilaiSemuaKelasGuruToExcel,
} from '../../services/raporStsService';
import {
  fetchCharacterDescriptors,
  saveCharacterDescriptors,
  loadClassCharacterRecords,
  saveClassCharacterRecords,
} from '../../services/raporCharacterService';
import {
  AnalysisSyncResult,
  getAvailableSubmissionsForClass,
  extractSubjectsFromSubmission,
  applySubjectScoresToClassData,
  filterAndDeduplicateParsedSubjects,
} from '../../services/analysisToRaporSyncService';
import {
  fetchSubmissionsFromSupabase,
  fetchSubmissionPayloadById,
} from '../../services/analysisSubmissionService';
import { getActiveTeacherSession, logoutTeacher } from '../../services/teacherStorage';
import { clearEraporSession } from '../../services/teacherEraporAuthService';
import {
  fetchRaporSubjectsFromSupabase,
  syncLearningObjectivesToSupabase,
} from '../../services/academicRaporSubjectService';
import type { TeacherUser } from '../../types';
import {
  getTeacherAcademicAccess,
  TeacherAcademicAccess,
  TeacherAcademicContext,
  AcademicClass,
  getSubjectsForClass,
  isHomeroomTeacherForClass,
} from '../../services/teacherAcademicAccessService';
import { RaporNotificationPopover, type RaporNotificationItem } from './RaporNotificationPopover';
import { RaporTeacherProfilePopover } from './RaporTeacherProfilePopover';
import { fetchGradeRangeConfig } from '../../services/academicGradeRangeService';
import { QuickHelpModal } from '../common/QuickHelpModal';

interface RaporWorkspaceProps {
  onBack: () => void;
  isAdmin?: boolean;
  /**
   * Admin Preview Teacher. This is intentionally separate from the normal
   * teacher session and never writes to teacher/e-Rapor session storage.
   */
  previewTeacher?: TeacherUser | null;
  onLogoutTeacher?: () => void;
}

type WorkspaceTab = 'scores' | 'notes' | 'character' | 'print' | 'leger';

export const RaporWorkspace: React.FC<RaporWorkspaceProps> = ({
  onBack,
  isAdmin = false,
  previewTeacher = null,
  onLogoutTeacher,
}) => {
  // Resolve the teacher session once when this workspace mounts.
  // Calling getActiveTeacherSession() directly during every render returns a new
  // object reference, which can retrigger callbacks/effects and cause visible
  // flicker while the workspace is loading. The teacher identity is stable for
  // the lifetime of this workspace; App.tsx remounts the workspace when the
  // logged-in teacher changes.
  const activeTeacher = useMemo(
    () => previewTeacher ?? getActiveTeacherSession(),
    [previewTeacher?.id]
  );
  const activeTeacherId = activeTeacher?.id || null;

  const [academicAccess, setAcademicAccess] = useState<TeacherAcademicAccess | null>(null);
  const [isAccessLoading, setIsAccessLoading] = useState<boolean>(true);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [selectedContext, setSelectedContext] = useState<TeacherAcademicContext | null>(null);

  const selectedClass = selectedContext?.className || '';
  const selectedSemester: '1' | '2' =
    academicAccess?.academicPeriod?.semester === 'Genap' ? '2' : '1';
  const selectedSchoolYear = academicAccess?.academicPeriod?.schoolYear || '';
  const isAuthorized = !!selectedContext;

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('scores');
  const [characterDescriptors, setCharacterDescriptors] = useState<CharacterDescriptor[]>([]);
  const [characterRecords, setCharacterRecords] = useState<Record<string, StudentCharacterRecord>>({});
  const [isSavingCharacter, setIsSavingCharacter] = useState<boolean>(false);
  const [allStudents, setAllStudents] = useState<Student[]>(() => getStoredStudentsLocal());
  const [classData, setClassData] = useState<RaporStsClassData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSavingCloud, setIsSavingCloud] = useState<boolean>(false);
  const [cloudStatus, setCloudStatus] = useState<'saved' | 'unsaved' | 'saving' | 'error' | null>(null);
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [canonicalProgress, setCanonicalProgress] = useState<EraporOverallMonitoringProgress | null>(null);

  // Landing UI State
  const [landingSearchQuery, setLandingSearchQuery] = useState<string>('');
  const [landingViewMode, setLandingViewMode] = useState<'card' | 'list'>('card');

  // Popover States for Bell & Teacher Profile
  const [isNotificationOpen, setIsNotificationOpen] = useState<boolean>(false);
  const [isProfileOpen, setIsProfileOpen] = useState<boolean>(false);

  // Modals & Navigation guard
  const [showExitConfirmModal, setShowExitConfirmModal] = useState<boolean>(false);
  const [pendingExitAction, setPendingExitAction] = useState<'back' | 'change_class' | null>(null);
  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(false);

  // Load canonical progress for the active academic period
  const loadCanonicalProgress = useCallback(async () => {
    const periodId = academicAccess?.academicPeriod?.id;
    if (!periodId) return;
    try {
      const data = await fetchCanonicalEraporProgress(periodId);
      setCanonicalProgress(data);
    } catch (err) {
      console.warn('Could not load canonical e-Rapor progress:', err);
    }
  }, [academicAccess?.academicPeriod?.id]);

  useEffect(() => {
    loadCanonicalProgress();
  }, [loadCanonicalProgress]);

  // Sync latest grade range (A, B, C, D) from Cloud Firestore
  useEffect(() => {
    void fetchGradeRangeConfig();
  }, []);

  // Resolve academic access from the logged-in teacher assignment.
  useEffect(() => {
    let cancelled = false;

    const loadAcademicAccess = async () => {
      if (!activeTeacher?.id) {
        setAcademicAccess(null);
        setSelectedContext(null);
        setAccessError('Sesi guru aktif tidak ditemukan. Silakan login sebagai guru terlebih dahulu.');
        setIsAccessLoading(false);
        return;
      }

      setIsAccessLoading(true);
      setAccessError(null);

      try {
        const access = await getTeacherAcademicAccess(activeTeacher.id);
        if (cancelled) return;

        setAcademicAccess(access);

        if (!access.academicPeriod) {
          setSelectedContext(null);
          setAccessError('Belum ada periode akademik aktif. Silakan aktifkan periode akademik terlebih dahulu.');
          return;
        }

        if (access.contexts.length === 0) {
          setSelectedContext(null);
          setAccessError('Belum ada assignment akademik untuk guru ini pada periode aktif.');
          return;
        }

        setSelectedContext((current) => {
          if (current) {
            const stillValid = access.contexts.find(
              (context) =>
                context.classId === current.classId &&
                context.subjectId === current.subjectId
            );
            if (stillValid) return stillValid;
          }
          return null;
        });
      } catch (error) {
        console.error('Error loading teacher academic access:', error);
        if (!cancelled) {
          setAcademicAccess(null);
          setSelectedContext(null);
          setAccessError('Gagal memuat akses akademik guru. Silakan coba lagi.');
        }
      } finally {
        if (!cancelled) setIsAccessLoading(false);
      }
    };

    void loadAcademicAccess();

    return () => {
      cancelled = true;
    };
  }, [activeTeacherId]);

  // Filter student list to the selected assigned class.
  const classStudents = useMemo(() => {
    if (!selectedClass) return [];
    return allStudents.filter(
      (st) => (st.classId || '').trim().toUpperCase() === selectedClass.trim().toUpperCase()
    );
  }, [allStudents, selectedClass]);

  // Keep a ref to classStudents to prevent re-fetching Firestore when background student list changes
  const classStudentsRef = useRef(classStudents);
  useEffect(() => {
    classStudentsRef.current = classStudents;
  }, [classStudents]);

  // Subscribe to student storage
  useEffect(() => {
    const unsub = subscribeToStudents((list) => {
      setAllStudents(list);
    });
    return () => unsub();
  }, []);

  // Track currently loaded class and period to prevent reload on subject switches
  const loadedClassRef = useRef<{ classId: string; periodId: string } | null>(null);

  const targetClassId = selectedContext?.classId;
  const targetAcademicLevelId = selectedContext?.academicLevelId;
  const activePeriodId = academicAccess?.academicPeriod?.id;

  // Load Class Data ONLY from Supabase when authorized and class changes
  const loadCurrentClassData = useCallback(async () => {
    if (!isAuthorized || !activePeriodId || !targetClassId) return;

    setIsLoading(true);
    setCloudStatus(null);
    try {
      const academicLevelId =
        targetAcademicLevelId ||
        academicAccess?.classes.find((item) => item.id === targetClassId)?.academicLevelId ||
        `grade_${getGradeLevel(selectedClass)}`;

      const data = await loadRaporWorkspaceFromSupabase({
        academicPeriodId: activePeriodId,
        classId: targetClassId,
        className: selectedClass,
        semester: selectedSemester,
        schoolYear: selectedSchoolYear,
        academicLevelId,
        students: classStudentsRef.current,
        teacherName: activeTeacher?.name,
      });

      // Ensure latest global admin settings (kop sekolah, titimangsa, kepsek, passingGrade, walas) are merged
      try {
        const globalConfig = await fetchGlobalRaporConfig();
        if (globalConfig) {
          const classWalas = globalConfig.classTeachers?.[selectedClass];
          data.config = {
            ...data.config,
            ...globalConfig,
            classLevel: selectedClass,
            semester: selectedSemester,
            schoolYear: selectedSchoolYear,
            teacherName: activeTeacher?.name || classWalas?.name || globalConfig.teacherName || data.config.teacherName,
            teacherNip: classWalas?.nip || globalConfig.teacherNip || data.config.teacherNip,
          };
        }
      } catch (configErr) {
        console.warn('Could not refresh global config on load:', configErr);
      }

      setClassData(data);
      loadedClassRef.current = { classId: targetClassId, periodId: activePeriodId };
      setCloudStatus('saved');
      setHasUnsavedChanges(false);
      setLastSavedTime(
        new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
      );

      // Refresh canonical progress for entire academic period
      void loadCanonicalProgress();
    } catch (err) {
      console.error('Error loading class data from Supabase:', err);
      setCloudStatus('error');
    } finally {
      setIsLoading(false);
    }
  }, [
    isAuthorized,
    activePeriodId,
    targetClassId,
    targetAcademicLevelId,
    academicAccess?.classes,
    selectedClass,
    selectedSemester,
    selectedSchoolYear,
    activeTeacher?.name,
  ]);

  useEffect(() => {
    if (!isAuthorized || !targetClassId || !activePeriodId) {
      loadedClassRef.current = null;
      return;
    }

    const isSameClassAndPeriod =
      loadedClassRef.current &&
      loadedClassRef.current.classId === targetClassId &&
      loadedClassRef.current.periodId === activePeriodId &&
      classData !== null;

    if (!isSameClassAndPeriod) {
      loadCurrentClassData();
    }
  }, [loadCurrentClassData, isAuthorized, targetClassId, activePeriodId, classData]);

  const [isAnalysisSyncModalOpen, setIsAnalysisSyncModalOpen] = useState<boolean>(false);
  const [syncSuccessToast, setSyncSuccessToast] = useState<string | null>(null);
  const [isExportingRekapClassId, setIsExportingRekapClassId] = useState<string | null>(null);
  const [isLoadingSyncClassId, setIsLoadingSyncClassId] = useState<string | null>(null);
  const [syncTargetClass, setSyncTargetClass] = useState<{
    academicClass: AcademicClass;
    contexts: TeacherAcademicContext[];
    classData: RaporStsClassData;
    students: Student[];
    isHomeroom: boolean;
  } | null>(null);
  const [isBatchSyncing, setIsBatchSyncing] = useState<boolean>(false);
  const [batchSyncStatusText, setBatchSyncStatusText] = useState<string>('');
  const [isExportingAllRekap, setIsExportingAllRekap] = useState<boolean>(false);

  // Load character descriptors and class character records
  useEffect(() => {
    let isMounted = true;
    async function loadCharData() {
      if (!selectedClass) return;
      try {
        const descs = await fetchCharacterDescriptors();
        if (isMounted) setCharacterDescriptors(descs);

        const cleanClass = (selectedClass || '1A').replace(/[^a-zA-Z0-9]/g, '_');
        const cleanYear = (selectedSchoolYear || '2024/2025').replace(/[^a-zA-Z0-9]/g, '-');
        const classKey = `${cleanClass}_sem${selectedSemester}_${cleanYear}`.toLowerCase();

        const records = await loadClassCharacterRecords(classKey);
        if (isMounted) {
          setCharacterRecords(records);
          setClassData((prev) => (prev ? { ...prev, characterRecords: records } : null));
        }
      } catch (err) {
        console.warn('Error loading character data:', err);
      }
    }
    void loadCharData();
    return () => {
      isMounted = false;
    };
  }, [selectedClass, selectedSemester, selectedSchoolYear]);

  const handleUpdateCharacterRecords = (updated: Record<string, StudentCharacterRecord>) => {
    setCharacterRecords(updated);
    setHasUnsavedChanges(true);
    setClassData((prev) => (prev ? { ...prev, characterRecords: updated } : null));
  };

  const handleSaveCharacterRecords = async () => {
    if (!selectedClass) return;
    setIsSavingCharacter(true);
    try {
      const cleanClass = (selectedClass || '1A').replace(/[^a-zA-Z0-9]/g, '_');
      const cleanYear = (selectedSchoolYear || '2024/2025').replace(/[^a-zA-Z0-9]/g, '-');
      const classKey = `${cleanClass}_sem${selectedSemester}_${cleanYear}`.toLowerCase();

      await saveClassCharacterRecords(classKey, characterRecords);
      setHasUnsavedChanges(false);
      setLastSavedTime(
        new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
      );
    } catch (err) {
      console.error('Failed to save character records:', err);
    } finally {
      setIsSavingCharacter(false);
    }
  };

  // Save to Supabase
  const handleSaveToCloud = async (dataToSave?: RaporStsClassData) => {
    const targetData = dataToSave || classData;
    if (!targetData || !selectedContext || !academicAccess?.academicPeriod) return;

    setIsSavingCloud(true);
    setCloudStatus('saving');
    try {
      const res = await saveRaporWorkspaceToSupabase({
        academicPeriodId: academicAccess.academicPeriod.id,
        classId: selectedContext.classId,
        teacherId: activeTeacherId,
        classData: targetData,
      });

      if (Object.keys(characterRecords).length > 0) {
        void handleSaveCharacterRecords();
      }

      if (res.success) {
        setCloudStatus('saved');
        setHasUnsavedChanges(false);
        setLastSavedTime(
          new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
        );

        // Refresh canonical progress for entire academic period
        void loadCanonicalProgress();
      } else {
        setCloudStatus('error');
      }
    } catch (err) {
      console.error('Error saving class data to Supabase:', err);
      setCloudStatus('error');
    } finally {
      setIsSavingCloud(false);
    }
  };

  // Quick export rekap nilai seluruh mapel yang diampu guru di kelas ini dari halaman Kelas Saya
  const handleExportClassRekap = async (
    academicClass: AcademicClass,
    contexts: TeacherAcademicContext[]
  ) => {
    setIsExportingRekapClassId(academicClass.id);
    try {
      const activePeriodId = academicAccess?.academicPeriod?.id;
      if (!activePeriodId) throw new Error('Periode akademik aktif tidak ditemukan.');

      const studentsForClass = allStudents.filter(
        (st) => (st.classId || '').trim().toUpperCase() === academicClass.id.trim().toUpperCase()
      );

      let targetClassData = classData;
      if (!targetClassData || loadedClassRef.current?.classId !== academicClass.id) {
        const academicLevelId =
          academicClass.academicLevelId ||
          `grade_${getGradeLevel(academicClass.name)}`;

        targetClassData = await loadRaporWorkspaceFromSupabase({
          academicPeriodId: activePeriodId,
          classId: academicClass.id,
          className: academicClass.name,
          semester: selectedSemester,
          schoolYear: selectedSchoolYear,
          academicLevelId,
          students: studentsForClass,
          teacherName: activeTeacher?.name,
        });

        // Merge global config if available
        try {
          const globalConfig = await fetchGlobalRaporConfig();
          if (globalConfig) {
            const classWalas = globalConfig.classTeachers?.[academicClass.name];
            targetClassData.config = {
              ...targetClassData.config,
              ...globalConfig,
              classLevel: academicClass.name,
              semester: selectedSemester,
              schoolYear: selectedSchoolYear,
              teacherName: activeTeacher?.name || classWalas?.name || globalConfig.teacherName || targetClassData.config.teacherName,
              teacherNip: classWalas?.nip || globalConfig.teacherNip || targetClassData.config.teacherNip,
            };
          }
        } catch {
          // ignore
        }
      }

      exportRekapNilaiKelasGuruToExcel({
        academicClass,
        classData: targetClassData,
        students: studentsForClass,
        teacherContexts: contexts,
        teacherName: activeTeacher?.name || targetClassData.config.teacherName,
      });
    } catch (err) {
      console.error('Gagal mengekspor rekap nilai:', err);
      alert('Terjadi kendala saat menyiapkan berkas Excel rekap nilai.');
    } finally {
      setIsExportingRekapClassId(null);
    }
  };

  // Quick trigger Tarik Nilai Analisis langsung dari halaman Kelas Saya tanpa membuka kelas
  const handleOpenAnalysisSyncForClass = async (
    academicClass: AcademicClass,
    contexts: TeacherAcademicContext[]
  ) => {
    setIsLoadingSyncClassId(academicClass.id);
    try {
      const activePeriodId = academicAccess?.academicPeriod?.id;
      if (!activePeriodId) throw new Error('Periode akademik aktif tidak ditemukan.');

      const studentsForClass = allStudents.filter(
        (st) => (st.classId || '').trim().toUpperCase() === academicClass.id.trim().toUpperCase()
      );

      let targetClassData = classData;
      if (!targetClassData || loadedClassRef.current?.classId !== academicClass.id) {
        const academicLevelId =
          academicClass.academicLevelId ||
          `grade_${getGradeLevel(academicClass.name)}`;

        targetClassData = await loadRaporWorkspaceFromSupabase({
          academicPeriodId: activePeriodId,
          classId: academicClass.id,
          className: academicClass.name,
          semester: selectedSemester,
          schoolYear: selectedSchoolYear,
          academicLevelId,
          students: studentsForClass,
          teacherName: activeTeacher?.name,
        });

        try {
          const globalConfig = await fetchGlobalRaporConfig();
          if (globalConfig) {
            const classWalas = globalConfig.classTeachers?.[academicClass.name];
            targetClassData.config = {
              ...targetClassData.config,
              ...globalConfig,
              classLevel: academicClass.name,
              semester: selectedSemester,
              schoolYear: selectedSchoolYear,
              teacherName: activeTeacher?.name || classWalas?.name || globalConfig.teacherName || targetClassData.config.teacherName,
              teacherNip: classWalas?.nip || globalConfig.teacherNip || targetClassData.config.teacherNip,
            };
          }
        } catch {
          // ignore
        }
      }

      const matchingCard = classCards.find((c) => c.academicClass.id === academicClass.id);
      const isHomeroomForTarget = Boolean(
        isAdmin ||
          matchingCard?.isHomeroom ||
          (academicAccess && isHomeroomTeacherForClass(academicAccess, academicClass.id))
      );

      setSyncTargetClass({
        academicClass,
        contexts,
        classData: targetClassData,
        students: studentsForClass,
        isHomeroom: isHomeroomForTarget,
      });
      setIsAnalysisSyncModalOpen(true);
    } catch (err) {
      console.error('Gagal memuat data kelas untuk tarik analisis:', err);
      alert('Gagal memuat data kelas untuk penarikan nilai analisis.');
    } finally {
      setIsLoadingSyncClassId(null);
    }
  };

  const handleAnalysisSyncComplete = async (
    updatedData: RaporStsClassData,
    result: AnalysisSyncResult
  ) => {
    const targetedSubjectIds =
      result.syncedSubjectIds.length > 0 ? result.syncedSubjectIds : undefined;

    if (syncTargetClass) {
      try {
        await saveRaporWorkspaceToSupabase({
          academicPeriodId: academicAccess?.academicPeriod?.id || '',
          classId: syncTargetClass.academicClass.id,
          teacherId: activeTeacherId,
          classData: updatedData,
          subjectIdFilters: targetedSubjectIds,
          skipLoSave: true,
        });
      } catch (err) {
        console.error('Error saving synced data to Supabase:', err);
      }

      // If this class happens to be currently loaded in workspace, update it
      if (classData && loadedClassRef.current?.classId === syncTargetClass.academicClass.id) {
        setClassData(updatedData);
      }
    } else {
      setClassData(updatedData);
      if (selectedContext && academicAccess?.academicPeriod?.id) {
        setIsSavingCloud(true);
        setCloudStatus('saving');
        try {
          const res = await saveRaporWorkspaceToSupabase({
            academicPeriodId: academicAccess.academicPeriod.id,
            classId: selectedContext.classId,
            teacherId: activeTeacherId,
            classData: updatedData,
            subjectIdFilters: targetedSubjectIds,
            skipLoSave: true,
          });
          if (res.success) {
            setCloudStatus('saved');
            setHasUnsavedChanges(false);
            setLastSavedTime(
              new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
            );
          } else {
            setCloudStatus('error');
            setHasUnsavedChanges(true);
          }
        } catch (err) {
          console.error('Error saving synced workspace data to Supabase:', err);
          setCloudStatus('error');
          setHasUnsavedChanges(true);
        } finally {
          setIsSavingCloud(false);
        }
      } else {
        setHasUnsavedChanges(true);
      }
    }

    // Refresh canonical progress for entire academic period
    void loadCanonicalProgress();

    setSyncSuccessToast(
      `Alhamdulillah, berhasil menyinkronkan ${result.syncedSubjects.length} mata pelajaran (${result.totalStudentsUpdated} siswa) dari Analisis Soal!`
    );
    setTimeout(() => setSyncSuccessToast(null), 7000);
  };

  // Batch Auto-Sync: 1 klik tarik nilai analisis otomatis untuk seluruh kelas yang diampu guru
  const handleBatchSyncAllClasses = async () => {
    if (!classCards.length) return;
    const activePeriodId = academicAccess?.academicPeriod?.id;
    if (!activePeriodId) {
      alert('Periode akademik aktif tidak ditemukan.');
      return;
    }

    setIsBatchSyncing(true);
    let totalClassesUpdated = 0;
    let totalSubjectsUpdated = 0;
    let totalStudentsUpdated = 0;

    try {
      setBatchSyncStatusText('Mengambil daftar setoran analisis terbaru dari Cloud...');
      await fetchSubmissionsFromSupabase(true);

      let globalConfig: any = null;
      try {
        globalConfig = await fetchGlobalRaporConfig();
      } catch {
        // ignore
      }

      for (let i = 0; i < classCards.length; i++) {
        const { academicClass, contexts, isHomeroom } = classCards[i];
        setBatchSyncStatusText(`Memproses Kelas ${academicClass.name} (${i + 1}/${classCards.length})...`);

        const studentsForClass = allStudents.filter(
          (st) => (st.classId || '').trim().toUpperCase() === academicClass.id.trim().toUpperCase()
        );

        let targetClassData: RaporStsClassData;
        if (classData && loadedClassRef.current?.classId === academicClass.id) {
          targetClassData = JSON.parse(JSON.stringify(classData));
        } else {
          const academicLevelId =
            academicClass.academicLevelId ||
            `grade_${getGradeLevel(academicClass.name)}`;

          targetClassData = await loadRaporWorkspaceFromSupabase({
            academicPeriodId: activePeriodId,
            classId: academicClass.id,
            className: academicClass.name,
            semester: selectedSemester,
            schoolYear: selectedSchoolYear,
            academicLevelId,
            students: studentsForClass,
            teacherName: activeTeacher?.name,
          });

          if (globalConfig) {
            const classWalas = globalConfig.classTeachers?.[academicClass.name];
            targetClassData.config = {
              ...targetClassData.config,
              ...globalConfig,
              classLevel: academicClass.name,
              semester: selectedSemester,
              schoolYear: selectedSchoolYear,
              teacherName: activeTeacher?.name || classWalas?.name || globalConfig.teacherName || targetClassData.config.teacherName,
              teacherNip: classWalas?.nip || globalConfig.teacherNip || targetClassData.config.teacherNip,
            };
          }
        }

        const effectiveIsHomeroom = Boolean(isAdmin || isHomeroom);
        const roleAllowedSubjectNames = effectiveIsHomeroom
          ? undefined
          : contexts.map((ctx) => ctx.subjectName);

        // Cari setoran analisis STS sesuai semester aktif & peran guru untuk kelas ini
        const subs = getAvailableSubmissionsForClass(
          academicClass.name,
          targetClassData.config.schoolYear,
          {
            semester: selectedSemester,
            allowedSubjectNames: roleAllowedSubjectNames,
          }
        );

        if (!subs || subs.length === 0) continue;

        // Ambil payload detail nilai secara on-demand bila belum ada di memori
        for (const sub of subs) {
          if (!sub.payload || Object.keys(sub.payload).length === 0) {
            const loadedPayload = await fetchSubmissionPayloadById(sub.id);
            if (loadedPayload) {
              sub.payload = loadedPayload;
            }
          }
        }

        // Ekstrak data nilai & deduplikasi (utamakan setoran terbaru per mapel)
        const rawExtracted = subs.flatMap((s) =>
          extractSubjectsFromSubmission(s, academicClass.name)
        );

        const targetExtracted = filterAndDeduplicateParsedSubjects(
          rawExtracted,
          roleAllowedSubjectNames
        );

        if (targetExtracted.length === 0) continue;

        // Terapkan nilai STS murni (Opsi 1)
        const syncResult = applySubjectScoresToClassData(
          targetClassData,
          targetExtracted,
          studentsForClass
        );

        if (syncResult.syncedSubjects.length > 0) {
          await saveRaporWorkspaceToSupabase({
            academicPeriodId: activePeriodId,
            classId: academicClass.id,
            teacherId: activeTeacherId,
            classData: syncResult.updatedClassData,
            subjectIdFilters:
              syncResult.syncedSubjectIds.length > 0
                ? syncResult.syncedSubjectIds
                : undefined,
            skipLoSave: true,
          });

          totalClassesUpdated++;
          totalSubjectsUpdated += syncResult.syncedSubjects.length;
          totalStudentsUpdated += syncResult.totalStudentsUpdated;

          if (classData && loadedClassRef.current?.classId === academicClass.id) {
            setClassData(syncResult.updatedClassData);
          }
        }
      }

      void loadCanonicalProgress();

      if (totalClassesUpdated > 0) {
        setSyncSuccessToast(
          `Alhamdulillah, berhasil menarik nilai otomatis untuk ${totalClassesUpdated} Kelas (${totalSubjectsUpdated} Mapel, ${totalStudentsUpdated} Siswa) dari Analisis Soal!`
        );
      } else {
        alert(
          `Tidak ditemukan setoran nilai STS ${selectedSemester === '2' ? '2 (Genap)' : '1 (Ganjil)'} dari Analisis Soal yang cocok untuk kelas dan mata pelajaran yang Anda ampu.`
        );
      }
    } catch (err) {
      console.error('Gagal melakukan penarikan analisis massal:', err);
      alert('Terjadi kendala saat melakukan penarikan nilai analisis secara massal.');
    } finally {
      setIsBatchSyncing(false);
      setBatchSyncStatusText('');
    }
  };

  // Batch Export: 1 klik mengunduh rekap nilai seluruh kelas dalam 1 berkas Excel multi-sheet (.xlsx)
  const handleExportAllClassesRekap = async () => {
    if (!classCards.length) return;
    const activePeriodId = academicAccess?.academicPeriod?.id;
    if (!activePeriodId) {
      alert('Periode akademik aktif tidak ditemukan.');
      return;
    }

    setIsExportingAllRekap(true);
    try {
      let globalConfig: any = null;
      try {
        globalConfig = await fetchGlobalRaporConfig();
      } catch {
        // ignore
      }

      const classesDataForExport: {
        academicClass: AcademicClass;
        classData: RaporStsClassData;
        students: Student[];
        teacherContexts: TeacherAcademicContext[];
      }[] = [];

      for (const card of classCards) {
        const { academicClass, contexts } = card;
        const studentsForClass = allStudents.filter(
          (st) => (st.classId || '').trim().toUpperCase() === academicClass.id.trim().toUpperCase()
        );

        let targetClassData = classData;
        if (!targetClassData || loadedClassRef.current?.classId !== academicClass.id) {
          const academicLevelId =
            academicClass.academicLevelId ||
            `grade_${getGradeLevel(academicClass.name)}`;

          targetClassData = await loadRaporWorkspaceFromSupabase({
            academicPeriodId: activePeriodId,
            classId: academicClass.id,
            className: academicClass.name,
            semester: selectedSemester,
            schoolYear: selectedSchoolYear,
            academicLevelId,
            students: studentsForClass,
            teacherName: activeTeacher?.name,
          });

          if (globalConfig) {
            const classWalas = globalConfig.classTeachers?.[academicClass.name];
            targetClassData.config = {
              ...targetClassData.config,
              ...globalConfig,
              classLevel: academicClass.name,
              semester: selectedSemester,
              schoolYear: selectedSchoolYear,
              teacherName: activeTeacher?.name || classWalas?.name || globalConfig.teacherName || targetClassData.config.teacherName,
              teacherNip: classWalas?.nip || globalConfig.teacherNip || targetClassData.config.teacherNip,
            };
          }
        }

        classesDataForExport.push({
          academicClass,
          classData: targetClassData,
          students: studentsForClass,
          teacherContexts: contexts,
        });
      }

      exportRekapNilaiSemuaKelasGuruToExcel({
        classes: classesDataForExport,
        teacherName: activeTeacher?.name || teacherName,
        semester: selectedSemester,
        schoolYear: selectedSchoolYear,
      });

      setSyncSuccessToast('Alhamdulillah, berkas Excel Rekap Nilai Seluruh Kelas berhasil diunduh!');
    } catch (err) {
      console.error('Gagal mengekspor rekap semua kelas:', err);
      alert('Terjadi kendala saat menyiapkan berkas Excel rekap seluruh kelas.');
    } finally {
      setIsExportingAllRekap(false);
    }
  };

  // Update TP dari workspace e-Rapor.
  // Mapel tidak dibuat/dihapus oleh guru; Mapel berasal dari master Supabase.
  // Yang dapat berubah di sini hanya TP pada Mapel yang sudah ditetapkan.
  const handleUpdateSubjects = async (updatedSubjects: RaporSubject[]) => {
    if (!classData || !selectedContext || !academicAccess?.academicPeriod) return;

    // Sanitize: pastikan tidak ada TP dengan deskripsi kosong yang dikirim ke sinkronisasi
    const cleanUpdatedSubjects = updatedSubjects.map((s) => ({
      ...s,
      tpList: (s.tpList || []).filter((tp) => Boolean(tp.desc && tp.desc.trim())),
    }));

    const previousSubjects = (classData.subjects || []).map((s) => ({
      ...s,
      tpList: (s.tpList || []).filter((tp) => Boolean(tp.desc && tp.desc.trim())),
    }));

    try {
      setCloudStatus('saving');

      await syncLearningObjectivesToSupabase(previousSubjects, cleanUpdatedSubjects);

      const academicLevelId =
        selectedContext.academicLevelId ||
        academicAccess.classes.find((item) => item.id === selectedContext.classId)?.academicLevelId ||
        `grade_${getGradeLevel(selectedClass)}`;

      const refreshedSubjects = await fetchRaporSubjectsFromSupabase(academicLevelId);

      // Reconcile subjectRecords with refreshedSubjects
      const nextRecords = { ...classData.subjectRecords };
      for (const subj of refreshedSubjects) {
        const existingRecord = nextRecords[subj.id];
        if (existingRecord) {
          const updatedScores = { ...existingRecord.scores };
          for (const [studentId, scoreDetail] of Object.entries(updatedScores)) {
            const nextTpScores = { ...scoreDetail.tpScores };
            const nextTpAchieved = { ...scoreDetail.tpAchieved };
            for (const tp of subj.tpList) {
              if (nextTpScores[tp.id] === undefined) {
                nextTpScores[tp.id] = null;
              }
              if (nextTpAchieved[tp.id] === undefined) {
                nextTpAchieved[tp.id] = false;
              }
            }
            updatedScores[studentId] = {
              ...scoreDetail,
              tpScores: nextTpScores,
              tpAchieved: nextTpAchieved,
            };
          }
          nextRecords[subj.id] = {
            ...existingRecord,
            scores: updatedScores,
          };
        } else {
          const emptyScores: Record<string, any> = {};
          for (const st of classStudentsRef.current) {
            const tpScores: Record<string, number | null> = {};
            const tpAchieved: Record<string, boolean> = {};
            for (const tp of subj.tpList) {
              tpScores[tp.id] = null;
              tpAchieved[tp.id] = false;
            }
            emptyScores[st.id] = {
              studentId: st.id,
              studentName: st.name,
              nisn: st.nisn || '',
              nis: st.nim || '',
              tpScores,
              tpAchieved,
              stsScore: null,
              finalScore: null,
              autoDescription: '',
              customDescription: '',
              teacherNote: '',
            };
          }
          nextRecords[subj.id] = {
            subjectId: subj.id,
            scores: emptyScores,
          };
        }
      }

      const updatedClassData: RaporStsClassData = {
        ...classData,
        subjects: refreshedSubjects,
        subjectRecords: nextRecords,
        lastModified: new Date().toISOString(),
      };

      setClassData(updatedClassData);
      setCloudStatus('saved');
      setHasUnsavedChanges(false);
    } catch (err) {
      console.error('Error saving learning objectives to Supabase:', err);
      setCloudStatus('unsaved');
      setHasUnsavedChanges(true);
      throw err;
    }
  };

  // Update a single subject record (from Score Grid)
  const handleUpdateSubjectRecord = (subjectId: string, record: StudentSubjectRecord) => {
    if (!classData) return;
    const updatedRecords = {
      ...classData.subjectRecords,
      [subjectId]: record,
    };
    const updated: RaporStsClassData = {
      ...classData,
      subjectRecords: updatedRecords,
      lastModified: new Date().toISOString(),
    };
    setClassData(updated);
    setHasUnsavedChanges(true);
    setCloudStatus('unsaved');
  };

  // Update Additional Info (Attendance, Ekstra, Notes)
  const handleUpdateAdditionalInfo = (updatedAdditional: Record<string, StudentAdditionalInfo>) => {
    if (!classData) return;
    const updated: RaporStsClassData = {
      ...classData,
      additionalInfo: updatedAdditional,
      lastModified: new Date().toISOString(),
    };
    setClassData(updated);
    setHasUnsavedChanges(true);
    setCloudStatus('unsaved');
  };

  // Update Config
  const handleUpdateConfig = (newConfig: Partial<RaporStsConfig>) => {
    if (!classData) return;

    const updated: RaporStsClassData = {
      ...classData,
      config: {
        ...classData.config,
        ...newConfig,
        classLevel: selectedClass,
        semester: selectedSemester,
        schoolYear: selectedSchoolYear,
        teacherName: activeTeacher?.name || newConfig.teacherName || classData.config.teacherName,
        teacherNip: newConfig.teacherNip || classData.config.teacherNip,
      },
      lastModified: new Date().toISOString(),
    };

    setClassData(updated);
    setCloudStatus('saved');
    setHasUnsavedChanges(false);
  };

  // Select an already-authorized class + subject context. No class PIN is used.
  const handleSelectContext = (context: TeacherAcademicContext) => {
    if (hasUnsavedChanges) {
      setPendingExitAction('change_class');
      setShowExitConfirmModal(true);
      return;
    }

    setSelectedContext(context);
    setActiveTab('scores');
  };

  // Handle Back to Dashboard with Unsaved Check
  const handleRequestBack = () => {
    if (hasUnsavedChanges) {
      setPendingExitAction('back');
      setShowExitConfirmModal(true);
    } else {
      onBack();
    }
  };

  // Handle Request Change Class with Unsaved Check
  const handleRequestChangeClass = () => {
    if (hasUnsavedChanges) {
      setPendingExitAction('change_class');
      setShowExitConfirmModal(true);
    } else {
      setSelectedContext(null);
    }
  };

  // Confirm Save & Exit
  const handleConfirmSaveAndExit = async () => {
    if (classData) {
      await handleSaveToCloud();
    }
    setShowExitConfirmModal(false);
    if (pendingExitAction === 'back') {
      onBack();
    } else if (pendingExitAction === 'change_class') {
      setSelectedContext(null);
    }
    setPendingExitAction(null);
  };

  // Confirm Exit Without Saving to Cloud
  const handleConfirmExitWithoutSave = () => {
    setShowExitConfirmModal(false);
    setHasUnsavedChanges(false);
    if (pendingExitAction === 'back') {
      onBack();
    } else if (pendingExitAction === 'change_class') {
      setSelectedContext(null);
    }
    setPendingExitAction(null);
  };

  const classCards = useMemo(() => {
    if (!academicAccess) return [];

    return academicAccess.classes.map((academicClass) => {
      const contexts = getSubjectsForClass(academicAccess, academicClass.id);
      const normalizedClassId = (academicClass.id || '').trim().toLowerCase();
      const normalizedClassName = (academicClass.name || '').trim().toLowerCase();

      const isHomeroom =
        isHomeroomTeacherForClass(academicAccess, academicClass.id) ||
        academicAccess.homeroomAssignments.some((a) => {
          const aId = (a.classId || '').trim().toLowerCase();
          return aId === normalizedClassId || aId === normalizedClassName;
        }) ||
        Boolean(
          activeTeacher?.roleTitle &&
            activeTeacher.roleTitle.toLowerCase().includes('wali') &&
            (activeTeacher.roleTitle.toLowerCase().includes(normalizedClassName) ||
              activeTeacher.roleTitle.toLowerCase().includes(normalizedClassId))
        );

      return {
        academicClass,
        contexts,
        isHomeroom,
      };
    });
  }, [academicAccess, activeTeacher]);

  const teacherName = academicAccess?.teacherName || activeTeacher?.name || 'Bapak/Ibu Guru';
  const teacherInitials = useMemo(() => {
    const parts = (teacherName || '').replace(/[^a-zA-Z\s]/g, '').trim().split(/\s+/);
    if (!parts.length || !parts[0]) return 'GR';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }, [teacherName]);

  const teacherRoleSubtitle = useMemo(() => {
    if (!academicAccess || !academicAccess.classes.length) return 'Guru Mata Pelajaran';
    const isAnyHomeroom = academicAccess.classes.some((c) =>
      isHomeroomTeacherForClass(academicAccess, c.id)
    );
    if (isAnyHomeroom) return 'Wali Kelas';
    return 'Guru Mapel';
  }, [academicAccess]);

  const totalTeacherSubjectsCount = useMemo(() => {
    return classCards.reduce((sum, card) => sum + card.contexts.length, 0);
  }, [classCards]);

  const totalAssignedStudentsCount = useMemo(() => {
    if (!classCards.length) return allStudents.length;
    const ids = new Set<string>();
    classCards.forEach(({ academicClass }) => {
      allStudents
        .filter((st) => (st.classId || '').trim().toUpperCase() === academicClass.id.trim().toUpperCase())
        .forEach((st) => ids.add(st.id));
    });
    return ids.size || allStudents.length;
  }, [classCards, allStudents]);

  const filteredClassCards = useMemo(() => {
    if (!landingSearchQuery.trim()) return classCards;
    const q = landingSearchQuery.toLowerCase().trim();
    return classCards.filter(
      (card) =>
        card.academicClass.name.toLowerCase().includes(q) ||
        (card.academicClass.grade && String(card.academicClass.grade).toLowerCase().includes(q)) ||
        card.contexts.some((ctx) => ctx.subjectName.toLowerCase().includes(q))
    );
  }, [classCards, landingSearchQuery]);

  const selectedClassContexts = useMemo(() => {
    if (!academicAccess || !selectedContext) return [];
    return getSubjectsForClass(academicAccess, selectedContext.classId);
  }, [academicAccess, selectedContext]);

  const selectedIsHomeroom = useMemo(() => {
    if (isAdmin) return true;
    if (!academicAccess || !selectedContext) return false;
    const directMatch = isHomeroomTeacherForClass(academicAccess, selectedContext.classId);
    if (directMatch) return true;

    const normalizedClassId = (selectedContext.classId || '').trim().toLowerCase();
    const normalizedClassName = (selectedContext.className || '').trim().toLowerCase();

    const assignmentMatch = academicAccess.homeroomAssignments.some((assignment) => {
      const aClassId = (assignment.classId || '').trim().toLowerCase();
      return aClassId === normalizedClassId || (normalizedClassName && aClassId === normalizedClassName);
    });
    if (assignmentMatch) return true;

    if (activeTeacher?.roleTitle) {
      const rt = activeTeacher.roleTitle.toLowerCase();
      if (rt.includes('wali') && (rt.includes(normalizedClassName) || (normalizedClassId && rt.includes(normalizedClassId)))) {
        return true;
      }
    }

    return false;
  }, [isAdmin, academicAccess, selectedContext, activeTeacher]);

  // Guard: Penilaian Karakter hanya dapat diakses oleh Wali Kelas atau Admin
  useEffect(() => {
    if (!selectedIsHomeroom && !isAdmin && activeTab === 'character') {
      setActiveTab('scores');
    }
  }, [selectedIsHomeroom, isAdmin, activeTab]);

  const renderCloudStatus = () => {
    if (cloudStatus === 'saving') {
      return <><RefreshCw className="w-3.5 h-3.5 animate-spin" /><span>Menyimpan</span></>;
    }
    if (cloudStatus === 'error') {
      return <><AlertCircle className="w-3.5 h-3.5" /><span>Gagal sinkron</span></>;
    }
    if (hasUnsavedChanges) {
      return <><CircleDot className="w-3.5 h-3.5 fill-current" /><span>Belum disimpan</span></>;
    }
    return <><CheckCircle2 className="w-3.5 h-3.5" /><span>Tersimpan{lastSavedTime ? ` • ${lastSavedTime}` : ''}</span></>;
  };

  const getScoredSubjectStats = useCallback(
    (classTarget: AcademicClass | string, contexts: TeacherAcademicContext[]) => {
      const total = contexts.length;
      if (total === 0) {
        return { scoredCount: 0, total: 0, percentage: 0, subjectDetails: [] };
      }

      const targetId =
        typeof classTarget === 'string'
          ? classTarget.trim()
          : (classTarget?.id || classTarget?.name || '').trim();
      const targetName =
        typeof classTarget === 'string'
          ? classTarget.trim()
          : (classTarget?.name || classTarget?.id || '').trim();

      // Find class in canonicalProgress
      const classProgress = canonicalProgress?.classes.find(
        (c) =>
          c.classId.toUpperCase() === targetId.toUpperCase() ||
          c.className.toUpperCase() === targetName.toUpperCase()
      );

      let completedCount = 0;
      let totalPercentageSum = 0;

      const subjectDetails: Array<{
        subjectId: string;
        subjectName: string;
        isScored: boolean;
        progressPercentage: number;
        scoredStudents: number;
        totalStudents: number;
        status: SubjectProgressStatus;
      }> = [];

      for (const ctx of contexts) {
        const canonicalSubj = classProgress?.subjects.find(
          (s) =>
            s.subjectId === ctx.subjectId ||
            (ctx.subjectCode && s.subjectCode?.toUpperCase() === ctx.subjectCode.toUpperCase()) ||
            s.subjectName.toLowerCase() === ctx.subjectName.toLowerCase()
        );

        let scoredStudents = canonicalSubj?.scoredStudents || 0;
        let totalStudents = canonicalSubj?.totalStudents || (classStudents.length > 0 ? classStudents.length : 0);
        let progressPercentage = canonicalSubj?.progressPercentage || 0;
        let status: SubjectProgressStatus = canonicalSubj?.status || 'not_started';

        // Check if active in-memory classData has real-time edits for the currently selected class
        if (
          classData &&
          selectedClass &&
          (selectedClass.toUpperCase() === targetId.toUpperCase() || selectedClass.toUpperCase() === targetName.toUpperCase())
        ) {
          const activeRec = classData.subjectRecords?.[ctx.subjectId];
          if (activeRec?.scores) {
            const activeKeys = Object.keys(activeRec.scores);
            if (activeKeys.length > 0) {
              totalStudents = classStudents.length > 0 ? classStudents.length : activeKeys.length;
              let activeScored = 0;
              for (const s of Object.values(activeRec.scores)) {
                if (isValidScore(s.stsScore) || isValidScore(s.finalScore)) {
                  activeScored++;
                }
              }
              scoredStudents = activeScored;
              progressPercentage =
                totalStudents > 0 ? Math.min(100, Math.round((scoredStudents / totalStudents) * 100)) : 0;
              status =
                progressPercentage === 100 && totalStudents > 0
                  ? 'completed'
                  : progressPercentage > 0
                  ? 'in_progress'
                  : 'not_started';
            }
          }
        }

        const isCompleted = status === 'completed';
        if (isCompleted) {
          completedCount++;
        }
        totalPercentageSum += progressPercentage;

        subjectDetails.push({
          subjectId: ctx.subjectId,
          subjectName: ctx.subjectName,
          isScored: isCompleted,
          progressPercentage,
          scoredStudents,
          totalStudents,
          status,
        });
      }

      const avgPercentage = total > 0 ? Math.round(totalPercentageSum / total) : 0;

      return {
        scoredCount: completedCount,
        total,
        percentage: avgPercentage,
        subjectDetails,
      };
    },
    [canonicalProgress, classData, selectedClass, classStudents]
  );

  // Period text for Profile popover
  const academicPeriodText = useMemo(() => {
    if (!academicAccess?.academicPeriod) return undefined;
    return `T.A. ${academicAccess.academicPeriod.schoolYear} • Semester ${academicAccess.academicPeriod.semester}`;
  }, [academicAccess?.academicPeriod]);

  // Actual stats for Teacher Profile popover
  const teacherStats = useMemo(() => {
    const totalClasses = classCards.length;
    const uniqueSubjectIds = new Set(
      (academicAccess?.contexts || []).map((c) => c.subjectId)
    );
    const totalSubjects = uniqueSubjectIds.size;
    const totalStudents = allStudents.filter((st) =>
      classCards.some(
        (c) =>
          c.academicClass.id.trim().toUpperCase() ===
          (st.classId || '').trim().toUpperCase()
      )
    ).length;

    return {
      totalClasses,
      totalSubjects,
      totalStudents,
    };
  }, [classCards, academicAccess?.contexts, allStudents]);

  // Derived real notifications from actual workspace data
  const derivedNotifications = useMemo<RaporNotificationItem[]>(() => {
    const list: RaporNotificationItem[] = [];

    // 1. Unsaved changes warning
    if (hasUnsavedChanges && selectedClass) {
      list.push({
        id: 'unsaved-changes',
        type: 'alert',
        title: 'Perubahan Belum Disimpan',
        subtitle: `Kelas ${selectedClass}`,
        description: 'Ada catatan atau nilai yang belum disimpan ke server sekolah.',
        timestamp: 'Saat ini',
      });
    }

    // 2. Incomplete subjects / scores across teacher's classes
    classCards.forEach(({ academicClass, contexts }) => {
      const stats = getScoredSubjectStats(academicClass.name, contexts);
      if (stats.total > 0 && stats.scoredCount < stats.total) {
        list.push({
          id: `incomplete-${academicClass.id}`,
          type: 'warning',
          title: 'Nilai Belum Lengkap',
          subtitle: `Kelas ${academicClass.name}`,
          description: `${stats.total - stats.scoredCount} dari ${stats.total} mapel belum selesai dinilai.`,
          classId: academicClass.id,
        });
      }
    });

    // 3. Incomplete TP description warning for currently opened class
    if (classData && classData.subjects) {
      const emptyTpSubjects = classData.subjects.filter((subj) => {
        const activeTps = (subj.tpList || []).filter((t) => t.isActive);
        return activeTps.length === 0 || activeTps.every((t) => !t.desc || !t.desc.trim());
      });

      if (emptyTpSubjects.length > 0) {
        list.push({
          id: 'incomplete-tps',
          type: 'info',
          title: 'Tujuan Pembelajaran Belum Lengkap',
          subtitle: `Kelas ${selectedClass}`,
          description: `${emptyTpSubjects.length} mata pelajaran belum memiliki butir TP terdefinisi.`,
        });
      }
    }

    // 4. Server sync status notification
    if (cloudStatus === 'saved' || lastSavedTime) {
      list.push({
        id: 'cloud-synced',
        type: 'success',
        title: 'Data Tersimpan di Server',
        subtitle: 'Penyimpanan Aman',
        description: lastSavedTime
          ? `Data penilaian terakhir berhasil disimpan pada ${lastSavedTime}.`
          : 'Data sudah tersimpan aman di server sekolah.',
      });
    }

    return list;
  }, [hasUnsavedChanges, selectedClass, classCards, getScoredSubjectStats, classData, cloudStatus, lastSavedTime]);

  const pendingNotificationCount = useMemo(() => {
    return derivedNotifications.filter((n) => n.type !== 'success').length;
  }, [derivedNotifications]);

  const handleSelectNotification = (item: RaporNotificationItem) => {
    setIsNotificationOpen(false);
    if (item.classId) {
      const foundCard = classCards.find((c) => c.academicClass.id === item.classId);
      if (foundCard && foundCard.contexts[0]) {
        handleSelectContext(foundCard.contexts[0]);
      }
    }
  };

  const handleTeacherLogoutAction = () => {
    setIsProfileOpen(false);
    if (onLogoutTeacher) {
      onLogoutTeacher();
    } else {
      clearEraporSession();
      logoutTeacher();
      onBack();
    }
  };

  return (
    <div className="relative min-h-[calc(100vh-2rem)] text-slate-800 font-sans selection:bg-emerald-500/20 selection:text-emerald-900">
      {/* Ambient background glow - soft clean tints */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-48 left-[8%] h-[30rem] w-[30rem] rounded-full bg-emerald-500/[0.03] blur-[120px]" />
        <div className="absolute top-[35%] right-[4%] h-[26rem] w-[26rem] rounded-full bg-teal-500/[0.02] blur-[130px]" />
        <div className="absolute -bottom-24 left-[42%] h-[24rem] w-[24rem] rounded-full bg-amber-500/[0.02] blur-[120px]" />
      </div>

      <div className="mx-auto w-full max-w-[1680px] px-2.5 sm:px-4 lg:px-5 xl:px-6 py-2.5 sm:py-3 pb-20 md:pb-6">
        {/* ============================================================
            GLOBAL HEADER (Clean White Executive Academic Top Bar)
        ============================================================ */}
        <header className="sticky top-0 z-40 mb-4 rounded-2xl border border-slate-200/90 bg-white/95 backdrop-blur-xl shadow-xs">
          <div className="h-16 px-3 sm:px-4 flex items-center justify-between gap-3">
            {/* Left: Back & Academic Period Indicators */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={handleRequestBack}
                className="group shrink-0 w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 hover:border-slate-300 text-slate-700 hover:text-slate-900 flex items-center justify-center transition-all duration-200 cursor-pointer active:scale-95"
                title="Kembali ke Dashboard"
              >
                <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
              </button>

              <div className="flex items-center gap-2 min-w-0">
                <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50/80">
                  <Calendar className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <div className="text-[11px] leading-tight">
                    <span className="text-slate-500">Tahun Pelajaran </span>
                    <span className="font-semibold text-slate-900">{academicAccess?.academicPeriod?.schoolYear || '2026/2027'}</span>
                  </div>
                </div>

                <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50/80">
                  <Layers className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <div className="text-[11px] leading-tight">
                    <span className="text-slate-500">Semester </span>
                    <span className="font-semibold text-emerald-700">{academicAccess?.academicPeriod?.semester || 'Ganjil'}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Center: Global Search */}
            <div className="hidden lg:flex items-center flex-1 max-w-md mx-4">
              <div className="relative w-full">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={landingSearchQuery}
                  onChange={(e) => setLandingSearchQuery(e.target.value)}
                  placeholder="Cari fitur, kelas, atau bantuan..."
                  className="w-full h-9 pl-9 pr-14 rounded-xl border border-slate-200 bg-slate-50 text-xs font-normal text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 transition-all"
                />
                <div className="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded border border-slate-200 bg-white text-[11px] font-medium text-slate-500 tracking-wider">
                  Ctrl K
                </div>
              </div>
            </div>

            {/* Right: Cloud Status, Notifications & Profile Chip */}
            <div className="flex items-center gap-2 shrink-0">
              {isAuthorized && (
                <div
                  className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border text-[10px] sm:text-[11px] font-medium transition-all ${
                    cloudStatus === 'error'
                      ? 'border-rose-200 bg-rose-50 text-rose-700'
                      : hasUnsavedChanges
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  }`}
                >
                  {renderCloudStatus()}
                </div>
              )}

              {isAuthorized && (
                <button
                  type="button"
                  onClick={handleRequestChangeClass}
                  className="h-9 px-2.5 sm:px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 hover:border-slate-300 text-slate-700 text-[11px] sm:text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95"
                  title="Ganti atau lihat daftar kelas"
                >
                  <School className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="hidden sm:inline">Kelas Saya</span>
                </button>
              )}

              {/* Notification Bell */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setIsNotificationOpen((prev) => !prev);
                    setIsProfileOpen(false);
                  }}
                  className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl border transition-all cursor-pointer active:scale-95 flex items-center justify-center ${
                    isNotificationOpen
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-900'
                  }`}
                  title="Notifikasi"
                >
                  <Bell className="w-4 h-4" />
                  {pendingNotificationCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-[11px] font-bold text-white flex items-center justify-center shadow-xs">
                      {pendingNotificationCount}
                    </span>
                  )}
                </button>

                <RaporNotificationPopover
                  isOpen={isNotificationOpen}
                  onClose={() => setIsNotificationOpen(false)}
                  notifications={derivedNotifications}
                  onSelectNotification={handleSelectNotification}
                />
              </div>

              {/* Teacher Profile Chip */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setIsProfileOpen((prev) => !prev);
                    setIsNotificationOpen(false);
                  }}
                  className={`flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-xl border transition-all cursor-pointer active:scale-95 text-left ${
                    isProfileOpen
                      ? 'border-emerald-300 bg-emerald-50/60 shadow-xs'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                  title="Profil Guru & Ringkasan Akademik"
                >
                  <div className="w-8 h-8 rounded-full bg-emerald-600 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
                    {teacherInitials}
                  </div>
                  <div className="hidden sm:block text-left min-w-0 max-w-[140px]">
                    <p className="text-xs font-semibold text-slate-900 truncate">{teacherName}</p>
                    <p className="text-[10px] text-slate-500 font-normal truncate">{teacherRoleSubtitle}</p>
                  </div>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:block transition-transform duration-200 ${
                      isProfileOpen ? 'rotate-180 text-emerald-600' : ''
                    }`}
                  />
                </button>

                <RaporTeacherProfilePopover
                  isOpen={isProfileOpen}
                  onClose={() => setIsProfileOpen(false)}
                  teacherName={teacherName}
                  teacherInitials={teacherInitials}
                  teacherRoleSubtitle={teacherRoleSubtitle}
                  academicPeriodName={academicPeriodText}
                  stats={teacherStats}
                  onLogout={handleTeacherLogoutAction}
                />
              </div>

              {isAuthorized && classData && (
                <button
                  type="button"
                  onClick={() => setIsAnalysisSyncModalOpen(true)}
                  className="h-9 sm:h-10 px-3 sm:px-3.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] sm:text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs active:scale-95"
                  title="Tarik & Impor Nilai dari Analisis Soal"
                >
                  <Zap className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="hidden md:inline">Tarik Nilai Analisis</span>
                  <span className="md:hidden">Analisis</span>
                </button>
              )}

              {isAuthorized && (
                <button
                  type="button"
                  onClick={() => handleSaveToCloud()}
                  disabled={isSavingCloud || !classData}
                  className={`h-9 sm:h-10 px-3 sm:px-3.5 rounded-xl border text-[11px] sm:text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed ${
                    hasUnsavedChanges
                      ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-xs hover:bg-amber-300 font-bold'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                  }`}
                >
                  {isSavingCloud ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-700" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{hasUnsavedChanges ? 'Simpan' : 'Tersimpan'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsHelpOpen(true)}
                className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 text-[11px] sm:text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
                title="Panduan singkat cara isi Rapor STS"
              >
                <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Cara Pakai</span>
              </button>
            </div>
          </div>
        </header>

        {isAccessLoading ? (
          <div className="min-h-[55vh] flex items-center justify-center">
            <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white px-6 py-12 text-center shadow-lg">
              <div className="w-10 h-10 border-[3px] border-emerald-500/25 border-t-emerald-600 rounded-full animate-spin mx-auto" />
              <p className="mt-5 text-sm font-bold text-slate-800">Menyiapkan Pengisian Nilai Rapor...</p>
              <p className="mt-1 text-xs text-slate-500">Membaca periode aktif dan penugasan guru.</p>
            </div>
          </div>
        ) : !selectedContext ? (
          /* ============================================================
             CLASS SELECTION / LANDING (Visual Exact Redesign - Clean Light SaaS)
          ============================================================ */
          <main className="space-y-4 sm:space-y-5">
            {accessError && (
              <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{accessError}</span>
              </div>
            )}

            {/* 1. HERO BANNER (Clean Light Executive Style) */}
            {academicAccess && (
              <section className="relative overflow-hidden rounded-2xl border border-emerald-100/90 bg-gradient-to-r from-emerald-50/80 via-teal-50/40 to-white shadow-xs">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_35%,rgba(16,185,129,0.06),transparent_40%),radial-gradient(circle_at_15%_80%,rgba(14,165,233,0.04),transparent_35%)] pointer-events-none" />

                <div className="relative flex flex-col gap-2.5 p-2.5 sm:gap-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between lg:px-6 lg:py-4.5">
                  {/* Left Side: Greeting & Inline Quote */}
                  <div className="min-w-0 w-full max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-100/70 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                        <Sparkles className="h-2.5 w-2.5 text-emerald-600" />
                        Pengisian Nilai Rapor
                      </span>
                      <span className="text-[11px] text-slate-400 hidden sm:inline">•</span>
                      <span className="text-[11px] text-slate-500 hidden sm:inline font-medium">Kurikulum Merdeka</span>
                    </div>

                    <h2 className="mt-1 text-base sm:mt-1.5 sm:text-2xl lg:text-[25px] font-bold leading-tight tracking-tight text-slate-900 font-heading">
                      Halo, {teacherName} <span className="inline-block">👋</span>
                    </h2>

                    {/* Inline Compact Inspiration Quote */}
                    <div className="mt-1.5 flex min-w-0 items-center gap-1.5 rounded-xl border border-emerald-100/90 bg-white/80 px-2 py-1.5 sm:mt-2 sm:gap-2 sm:px-3 sm:py-1.5 backdrop-blur-xs">
                      <Quote className="h-3 w-3 text-emerald-600 shrink-0" />
                      <p className="min-w-0 truncate text-[11px] italic font-normal text-slate-600 sm:text-xs">
                        “Setiap anak memiliki potensi, tugas kita adalah membantu mereka menemukannya.”
                      </p>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 shrink-0 hidden md:inline">
                        — Ki Hajar Dewantara
                      </span>
                    </div>
                  </div>

                  {/* Quick menu: 3 kolom ringkas di mobile, tetap horizontal di desktop */}
                  <div className="grid w-full grid-cols-3 gap-1.5 sm:flex sm:w-auto sm:flex-nowrap sm:items-center sm:gap-2 lg:shrink-0">
                    <div className="flex h-11 min-w-0 flex-row items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/90 px-1.5 py-1.5 text-center shadow-xs transition-colors sm:h-auto sm:justify-start sm:gap-2 sm:px-3 sm:py-2 sm:text-left">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 sm:h-7 sm:w-7">
                        <BarChart2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                      </div>
                      <div className="min-w-0 leading-tight">
                        <p className="whitespace-nowrap text-[11px] font-bold leading-tight text-slate-900 sm:text-xs">Kelola Nilai</p>
                        <p className="hidden text-[10px] font-normal text-slate-500 sm:block">Lebih terstruktur</p>
                      </div>
                    </div>

                    <div className="flex h-11 min-w-0 flex-row items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/90 px-1.5 py-1.5 text-center shadow-xs transition-colors sm:h-auto sm:justify-start sm:gap-2 sm:px-3 sm:py-2 sm:text-left">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-sky-200 bg-sky-50 text-sky-700 sm:h-7 sm:w-7">
                        <Users className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                      </div>
                      <div className="min-w-0 leading-tight">
                        <p className="whitespace-nowrap text-[11px] font-bold leading-tight text-slate-900 sm:text-xs">Pantau Siswa</p>
                        <p className="hidden text-[10px] font-normal text-slate-500 sm:block">Capaian belajar</p>
                      </div>
                    </div>

                    <div className="flex h-11 min-w-0 flex-row items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/90 px-1.5 py-1.5 text-center shadow-xs transition-colors sm:h-auto sm:justify-start sm:gap-2 sm:px-3 sm:py-2 sm:text-left">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700 sm:h-7 sm:w-7">
                        <FileText className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                      </div>
                      <div className="min-w-0 leading-tight">
                        <p className="whitespace-nowrap text-[11px] font-bold leading-tight text-slate-900 sm:text-xs">Rapor Siap</p>
                        <p className="hidden text-[10px] font-normal text-slate-500 sm:block">Cetak & ekspor</p>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* 3. SECTION "KELAS SAYA" */}
            {academicAccess && classCards.length > 0 && (
              <section className="space-y-3">
                {/* Section Header & Controls */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-0.5">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                      <Layers className="h-3.5 w-3.5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 font-heading">Kelas Saya</h2>
                        <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          {classCards.length} Kelas
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 font-normal">Pilih kelas binaan atau penugasan mapel Anda.</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Aksi global: dua kartu ringkas sejajar pada mobile */}
                    <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
                      {/* Tombol 1 Global: Tarik Analisis (Semua Kelas) */}
                      <button
                        type="button"
                        onClick={handleBatchSyncAllClasses}
                        disabled={isBatchSyncing || isExportingAllRekap}
                        className="flex min-h-[58px] min-w-0 items-center justify-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-left text-xs font-bold text-emerald-800 shadow-sm transition-all hover:bg-emerald-100 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 sm:h-9 sm:min-h-9 sm:w-auto sm:justify-center sm:px-3 sm:py-1.5"
                        title="Tarik nilai dari Analisis Soal otomatis untuk seluruh kelas yang Anda ampu sekaligus"
                      >
                        {isBatchSyncing ? (
                          <RefreshCw className="h-4 w-4 shrink-0 animate-spin text-emerald-700" />
                        ) : (
                          <Zap className="h-4 w-4 shrink-0 text-emerald-700" />
                        )}
                        <span className="flex min-w-0 flex-col items-start gap-0.5 leading-tight">
                          <span className="truncate">{isBatchSyncing ? (batchSyncStatusText || 'Menarik nilai...') : 'Tarik Analisis'}</span>
                          <span className="text-[10px] font-medium text-emerald-700/80">Semua kelas</span>
                        </span>
                      </button>

                      {/* Tombol 2 Global: Rekap Nilai Semua Kelas (.xlsx) */}
                      <button
                        type="button"
                        onClick={handleExportAllClassesRekap}
                        disabled={isExportingAllRekap || isBatchSyncing}
                        className="flex min-h-[58px] min-w-0 items-center justify-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-2 text-left text-xs font-bold text-amber-800 shadow-sm transition-all hover:bg-amber-100 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 sm:h-9 sm:min-h-9 sm:w-auto sm:justify-center sm:px-3 sm:py-1.5"
                        title="Download rekap nilai Excel seluruh kelas yang Anda ampu dalam 1 berkas multi-sheet (.xlsx)"
                      >
                        {isExportingAllRekap ? (
                          <RefreshCw className="h-4 w-4 shrink-0 animate-spin text-amber-600" />
                        ) : (
                          <FileSpreadsheet className="h-4 w-4 shrink-0 text-amber-600" />
                        )}
                        <span className="flex min-w-0 flex-col items-start gap-0.5 leading-tight">
                          <span className="truncate">{isExportingAllRekap ? 'Menyiapkan Excel...' : 'Rekap Nilai'}</span>
                          <span className="text-[10px] font-medium text-amber-700/80">Excel · XLSX</span>
                        </span>
                      </button>
                    </div>

                    {/* Class Search input */}
                    <div className="relative">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                      <input
                        type="text"
                        value={landingSearchQuery}
                        onChange={(e) => setLandingSearchQuery(e.target.value)}
                        placeholder="Cari kelas..."
                        className="h-8.5 sm:h-9 pl-8 pr-3 rounded-xl border border-slate-200 bg-white text-xs font-normal text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 w-28 sm:w-36 shadow-xs"
                      />
                    </div>

                    {/* View Mode Toggle */}
                    <div className="flex items-center rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setLandingViewMode('card')}
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all cursor-pointer ${
                          landingViewMode === 'card'
                            ? 'bg-white text-emerald-800 shadow-xs font-bold'
                            : 'text-slate-500 hover:text-slate-900'
                        }`}
                        title="Tampilan Kartu"
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Kartu</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setLandingViewMode('list')}
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all cursor-pointer ${
                          landingViewMode === 'list'
                            ? 'bg-white text-emerald-800 shadow-xs font-bold'
                            : 'text-slate-500 hover:text-slate-900'
                        }`}
                        title="Tampilan Daftar"
                      >
                        <List className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Daftar</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Grid of Class Cards */}
                {landingViewMode === 'card' ? (
                  <div
                    className={
                      filteredClassCards.length === 1
                        ? 'grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-stretch'
                        : 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 items-stretch'
                    }
                  >
                    {filteredClassCards.map(({ academicClass, contexts, isHomeroom }) => {
                      const studentCount = allStudents.filter(
                        (student) => (student.classId || '').trim().toUpperCase() === academicClass.id.trim().toUpperCase()
                      ).length;

                      const { scoredCount, total: totalContextMapel, percentage: scoredPercentage } = getScoredSubjectStats(
                        academicClass,
                        contexts
                      );

                      const isAllScored = totalContextMapel > 0 && scoredCount === totalContextMapel;
                      const isPartiallyScored = scoredCount > 0 && scoredCount < totalContextMapel;

                      // Proportional Circular Gauge calculation (Size: 48px)
                      const gaugeSize = 48;
                      const strokeWidth = 4;
                      const radius = (gaugeSize - strokeWidth) / 2;
                      const circumference = 2 * Math.PI * radius;
                      const strokeOffset = circumference - (scoredPercentage / 100) * circumference;

                      return (
                        <article
                          key={academicClass.id}
                          className="group relative overflow-hidden rounded-2xl sm:rounded-3xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md flex flex-col justify-between gap-3.5"
                        >
                          {/* SISI ATAS: ICON BUKU + IDENTITAS KELAS + METADATA */}
                          <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
                            {/* C1. Icon Utama Kiri: BookOpen akademis rounded-2xl subtle emerald */}
                            <div className="w-12 h-12 sm:w-13 sm:h-13 shrink-0 rounded-2xl border border-emerald-200 bg-emerald-50 flex items-center justify-center text-emerald-700 shadow-xs">
                              <BookOpen className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2]" />
                            </div>

                            {/* C2. Identitas Kelas & Metadata */}
                            <div className="min-w-0 flex-1">
                              {/* Badges di atas nama: WALI KELAS / GURU MAPEL + ROMBEL */}
                              <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                                    isHomeroom
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                      : 'border-sky-200 bg-sky-50 text-sky-800'
                                  }`}
                                >
                                  {isHomeroom ? 'Wali Kelas' : 'Guru Mapel'}
                                </span>

                                <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-800">
                                  Rombel
                                </span>
                              </div>

                              {/* Nama Kelas */}
                              <h3 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 truncate leading-tight font-heading">
                                Kelas {academicClass.name}
                              </h3>

                              {/* Metadata Satu Baris: Compact & whitespace-nowrap agar selalu pas satu baris */}
                              <div className="mt-1 flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-slate-500 font-medium whitespace-nowrap overflow-hidden">
                                <div className="flex items-center gap-1 shrink-0">
                                  <Layers className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span>Tingkat {academicClass.grade ?? '-'}</span>
                                </div>
                                <span className="text-slate-300 text-[11px]">•</span>
                                <div className="flex items-center gap-1 shrink-0">
                                  <BookOpen className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span>{totalContextMapel} Mapel</span>
                                </div>
                                <span className="text-slate-300 text-[11px]">•</span>
                                <div className="flex items-center gap-1 shrink-0">
                                  <Users className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span>{studentCount} Siswa</span>
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* DAFTAR MATA PELAJARAN & INDIKATOR STATUS VISUAL */}
                          {contexts && contexts.length > 0 && (
                            <div className="pt-2 pb-0.5 border-t border-slate-100">
                              <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 mb-1.5">
                                <span>Status Mapel:</span>
                                <span className={isAllScored ? 'text-emerald-700 font-bold' : scoredPercentage > 0 ? 'text-amber-700 font-bold' : 'text-slate-400'}>
                                  {scoredCount} dari {totalContextMapel} Selesai
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto custom-scrollbar pr-0.5">
                                {contexts.map((ctx) => {
                                  const isScored = getScoredSubjectStats(academicClass, [ctx]).scoredCount > 0;

                                  return (
                                    <span
                                      key={ctx.subjectId}
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium border transition-colors ${
                                        isScored
                                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800 font-semibold'
                                          : 'bg-slate-50 border-slate-200 text-slate-600'
                                      }`}
                                      title={`${ctx.subjectName}: ${isScored ? 'Nilai sudah terisi (Selesai)' : 'Nilai belum diisi'}`}
                                    >
                                      <span
                                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                          isScored ? 'bg-emerald-600 ring-2 ring-emerald-200' : 'bg-slate-400'
                                        }`}
                                      />
                                      <span className="truncate max-w-[130px]">{ctx.subjectName}</span>
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* SISI BAWAH / AKSI: MINI PROGRESS CONTAINER + TOMBOL BUKA KELAS */}
                          <div className="flex items-center justify-between gap-2.5 pt-3 border-t border-slate-100">
                            {/* C3. Area Progress */}
                            <div className="flex items-center gap-2.5 sm:gap-3 bg-slate-50 rounded-2xl border border-slate-200 px-3 py-2 shadow-xs min-w-0">
                              <div className="relative flex items-center justify-center shrink-0" style={{ width: gaugeSize, height: gaugeSize }}>
                                <svg width={gaugeSize} height={gaugeSize} className="transform -rotate-90">
                                  <circle
                                    cx={gaugeSize / 2}
                                    cy={gaugeSize / 2}
                                    r={radius}
                                    stroke="currentColor"
                                    strokeWidth={strokeWidth}
                                    fill="transparent"
                                    className="text-slate-200"
                                  />
                                  <circle
                                    cx={gaugeSize / 2}
                                    cy={gaugeSize / 2}
                                    r={radius}
                                    stroke="currentColor"
                                    strokeWidth={strokeWidth}
                                    fill="transparent"
                                    strokeDasharray={circumference}
                                    strokeDashoffset={strokeOffset}
                                    strokeLinecap="round"
                                    className={
                                      isAllScored
                                        ? 'text-emerald-600'
                                        : scoredPercentage > 0
                                        ? 'text-amber-500'
                                        : 'text-slate-300'
                                    }
                                  />
                                </svg>
                                <span className="absolute text-[11px] font-bold text-slate-800">{scoredPercentage}%</span>
                              </div>

                              <div className="text-left leading-tight pr-1 min-w-0">
                                <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">{scoredCount} / {totalContextMapel} Mapel</p>
                                <p className={`mt-0.5 text-[10px] sm:text-[11px] font-semibold truncate ${
                                  isAllScored ? 'text-emerald-700' : scoredPercentage > 0 ? 'text-amber-700' : 'text-slate-400'
                                }`}>
                                  {isAllScored ? 'Selesai' : scoredPercentage > 0 ? 'Sedang dikerjakan' : 'Belum diisi'}
                                </p>
                              </div>
                            </div>

                            {/* C4. Tombol Buka Kelas: Emerald / Sky modern */}
                            <button
                              type="button"
                              onClick={() => contexts[0] && handleSelectContext(contexts[0])}
                              disabled={!contexts[0]}
                              className={`inline-flex h-10 sm:h-11 items-center justify-center gap-2 rounded-2xl font-bold px-3.5 sm:px-4.5 text-xs sm:text-sm transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer shrink-0 ${
                                isAllScored
                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                                  : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                              }`}
                            >
                              {isAllScored ? (
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                              ) : (
                                <BookOpen className="w-4 h-4 shrink-0" />
                              )}
                              <span>Buka Kelas</span>
                              <ChevronRight className="w-4 h-4 shrink-0" />
                            </button>
                          </div>
                        </article>
                      );
                    })}

                    {/* Placeholder Slot for Other Classes */}
                    {filteredClassCards.length === 1 && (
                      <aside className="h-full min-h-[110px] flex items-center rounded-2xl sm:rounded-3xl border border-dashed border-slate-300 bg-white p-5 text-left">
                        <div className="flex items-center gap-3.5">
                          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-400 shrink-0">
                            <Plus className="h-5 w-5" />
                          </div>
                          <div>
                            <h3 className="text-xs sm:text-sm font-semibold text-slate-800">Belum ada kelas lainnya</h3>
                            <p className="text-[11px] sm:text-xs leading-relaxed text-slate-500 font-normal mt-0.5">
                              Kelas lain akan muncul otomatis jika terdapat penugasan tambahan dari administrator.
                            </p>
                          </div>
                        </div>
                      </aside>
                    )}
                  </div>
                ) : (
                  /* List View Mode */
                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 bg-slate-50 text-slate-700 uppercase tracking-normal text-[11px] font-semibold">
                          <tr>
                            <th className="py-3 px-4">Kelas / Rombel</th>
                            <th className="py-3 px-4">Peran</th>
                            <th className="py-3 px-4">Tingkat</th>
                            <th className="py-3 px-4">Peserta Didik</th>
                            <th className="py-3 px-4">Mata Pelajaran</th>
                            <th className="py-3 px-4">Progres Pengisian</th>
                            <th className="py-3 px-4 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredClassCards.map(({ academicClass, contexts, isHomeroom }) => {
                            const studentCount = allStudents.filter(
                              (student) => (student.classId || '').trim().toUpperCase() === academicClass.id.trim().toUpperCase()
                            ).length;

                            const { scoredCount, total: totalContextMapel, percentage: scoredPercentage } = getScoredSubjectStats(
                              academicClass,
                              contexts
                            );

                            return (
                              <tr key={academicClass.id} className="hover:bg-slate-50/80 transition-colors">
                                <td className="py-3 px-4 font-bold text-slate-900 text-[13px]">Kelas {academicClass.name}</td>
                                <td className="py-3 px-4">
                                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                                    isHomeroom ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-sky-200 bg-sky-50 text-sky-800'
                                  }`}>
                                    {isHomeroom ? 'Wali Kelas' : 'Guru Mapel'}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-slate-600 font-normal">Tingkat {academicClass.grade ?? '-'}</td>
                                <td className="py-3 px-4 text-slate-600 font-normal">{studentCount} Siswa</td>
                                <td className="py-3 px-4 text-slate-600 font-normal">{totalContextMapel} Mapel</td>
                                <td className="py-3 px-4">
                                  <div className="flex items-center gap-2">
                                    <div className="w-16 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                                      <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${scoredPercentage}%` }} />
                                    </div>
                                    <span className="font-bold text-slate-800 text-[11px]">{scoredPercentage}%</span>
                                  </div>
                                </td>
                                <td className="py-3 px-4 text-right">
                                  <button
                                    type="button"
                                    onClick={() => contexts[0] && handleSelectContext(contexts[0])}
                                    disabled={!contexts[0]}
                                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 text-xs font-semibold transition-all cursor-pointer shadow-xs"
                                  >
                                    <span>Buka</span>
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Empty State when no classes assigned */}
            {academicAccess && classCards.length === 0 && !accessError && (
              <section className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-400">
                  <School className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-800">Belum ada penugasan aktif</h3>
                <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-500 font-normal">
                  Belum ada kelas dan mata pelajaran yang dapat dikelola pada periode akademik aktif. Silakan hubungi admin sekolah.
                </p>
              </section>
            )}

            {/* 4. FOOTER (Identitas & Educational Quote) */}
            <footer className="mt-8 pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-slate-500 text-[11px]">
              <div>
                <p className="font-bold text-slate-700">e-Rapor Kurikulum Merdeka</p>
                <p className="text-[10px] text-slate-500 font-normal">Sistem Penilaian & Laporan Hasil Belajar Peserta Didik</p>
              </div>
              <div className="italic text-right text-slate-500 text-[10px] font-normal">
                “Pendidikan adalah investasi terbaik untuk masa depan.” — Ki Hajar Dewantara
              </div>
            </footer>
          </main>
        ) : isLoading || !classData ? (
          <div className="min-h-[55vh] flex items-center justify-center">
            <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white px-6 py-12 text-center shadow-lg">
              <div className="w-10 h-10 border-[3px] border-emerald-500/25 border-t-emerald-600 rounded-full animate-spin mx-auto" />
              <p className="mt-5 text-sm font-bold text-slate-800">Membuka Kelas {selectedClass}...</p>
              <p className="mt-1 text-xs text-slate-500 font-normal">Menyiapkan {selectedContext.subjectName} dan data siswa.</p>
            </div>
          </div>
        ) : (
          /* ============================================================
             ACTIVE RAPOR WORKSPACE
             Executive Header with Integrated Navigation & Quick Stats
          ============================================================ */
          <main className="space-y-3.5">
            <section className="rounded-2xl border border-slate-200/90 bg-white shadow-xs p-3.5 sm:p-4 print:hidden">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
                {/* Top Row on Mobile / Left Column on Desktop: Class Identity & Quick Metrics */}
                <div className="flex items-center justify-between lg:justify-start gap-3 min-w-0 w-full lg:w-auto">
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl border border-emerald-200 bg-emerald-50 flex items-center justify-center text-emerald-700 shrink-0 shadow-xs">
                      <GraduationCap className="w-5 h-5 sm:w-5.5 sm:h-5.5" />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                        <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight font-heading">
                          Kelas {selectedClass}
                        </h2>
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider ${
                          selectedIsHomeroom
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-sky-200 bg-sky-50 text-sky-800'
                        }`}>
                          {selectedIsHomeroom ? 'Wali Kelas' : 'Guru Mapel'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 font-normal truncate">
                        {selectedSchoolYear} <span className="text-slate-300 mx-1">•</span>
                        Semester {academicAccess?.academicPeriod?.semester || selectedSemester}
                      </p>
                    </div>
                  </div>

                  {/* 3 Quick Metric Chips (Top Right on Mobile) */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-2 py-1 sm:px-2.5 sm:py-1.5 text-center min-w-[54px] sm:min-w-[68px]">
                      <p className="text-[11px] sm:text-[11px] uppercase tracking-wider text-slate-400 font-bold">Siswa</p>
                      <p className="text-xs sm:text-base font-bold text-slate-900 leading-tight mt-0.5">{classStudents.length}</p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-2 py-1 sm:px-2.5 sm:py-1.5 text-center min-w-[54px] sm:min-w-[68px]">
                      <p className="text-[11px] sm:text-[11px] uppercase tracking-wider text-slate-400 font-bold">Mapel</p>
                      <p className="text-xs sm:text-base font-bold text-slate-900 leading-tight mt-0.5">{selectedClassContexts.length}</p>
                    </div>
                  </div>
                </div>

                {/* Bottom Row on Mobile / Center Column on Desktop: Segmented Navigation Pills */}
                <nav className="flex items-center justify-start lg:justify-center gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200 overflow-x-auto custom-scrollbar w-full lg:w-auto">
                  {(
                    [
                      ['scores', BookOpen, 'Isi Nilai Mapel'],
                      ...(selectedIsHomeroom || isAdmin
                        ? [
                            ['notes', MessageSquare, 'Catatan & Absen'] as const,
                            ...(!classData?.config?.printOnlyPage1
                              ? [['character', HeartHandshake, 'Penilaian Karakter'] as const]
                              : []),
                          ]
                        : []),
                      ['leger', FileSpreadsheet, 'Rekap Nilai Semua Mapel'],
                      [
                        'print',
                        Printer,
                        classData?.config?.printOnlyPage1
                          ? 'Cetak Rapor (1 Lembar)'
                          : 'Cetak Rapor (2 Lembar)',
                      ],
                    ] as const
                  ).map(([tab, Icon, label]) => {
                    const isActive = activeTab === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setActiveTab(tab)}
                        className={`h-9 px-3 sm:px-3.5 rounded-lg font-semibold text-xs flex items-center gap-1.5 sm:gap-2 transition-all duration-200 whitespace-nowrap cursor-pointer active:scale-95 ${
                          isActive
                            ? 'bg-white text-emerald-800 shadow-xs border border-emerald-300 font-bold'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-emerald-700' : 'text-slate-400'}`} />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>

              {/* Alur Kerja 4 Langkah Rapor STS */}
              <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 lg:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={handleRequestChangeClass}
                  className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 border border-emerald-200/80 bg-emerald-50/50 text-emerald-900 text-xs font-semibold text-left hover:bg-emerald-50 cursor-pointer"
                >
                  <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">1</span>
                  <span className="truncate">Kelas &amp; Mapel</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('scores')}
                  className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 border text-xs text-left cursor-pointer ${
                    activeTab === 'scores' || activeTab === 'notes' || activeTab === 'character'
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-950 font-bold'
                      : 'border-slate-200/80 bg-slate-50/70 text-slate-700 font-medium hover:bg-slate-100'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">2</span>
                  <span className="truncate">Isi / Tarik Nilai</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveToCloud()}
                  disabled={isSavingCloud}
                  className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 border text-xs text-left cursor-pointer ${
                    hasUnsavedChanges
                      ? 'border-amber-300 bg-amber-50 text-amber-950 font-bold hover:bg-amber-100'
                      : 'border-emerald-200/80 bg-emerald-50/50 text-emerald-900 font-semibold'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full text-white text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums ${
                      hasUnsavedChanges ? 'bg-amber-500' : 'bg-emerald-600'
                    }`}
                  >
                    3
                  </span>
                  <span className="truncate">{hasUnsavedChanges ? 'Klik Simpan Nilai' : 'Nilai Tersimpan'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('print')}
                  className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 border text-xs text-left cursor-pointer ${
                    activeTab === 'leger' || activeTab === 'print'
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-950 font-bold'
                      : 'border-slate-200/80 bg-slate-50/70 text-slate-700 font-medium hover:bg-slate-100'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-slate-700 text-white text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">4</span>
                  <span className="truncate">Rekap / Cetak Rapor</span>
                </button>
              </div>
            </section>

            {/* Active content: deliberately not wrapped in another decorative
                card so child components can own their own visual hierarchy. */}
            <section className="min-h-[calc(100vh-13rem)]">
              {activeTab === 'scores' && (
                <RaporScoreGrid
                  subjects={classData.subjects}
                  students={classStudents}
                  subjectRecords={classData.subjectRecords}
                  config={classData.config}
                  gradeLevel={getGradeLevel(selectedClass)}
                  classLevel={selectedClass}
                  semester={selectedSemester}
                  schoolYear={selectedSchoolYear}
                  initialSubjectId={selectedContext.subjectId}
                  additionalInfo={classData.additionalInfo}
                  onSelectSubject={(subjectId) => {
                    const ctx = selectedClassContexts.find((c) => c.subjectId === subjectId);
                    if (ctx) {
                      setSelectedContext(ctx);
                    } else {
                      const subj = classData.subjects.find((s) => s.id === subjectId);
                      if (subj) {
                        setSelectedContext((prev) => ({
                          ...prev!,
                          subjectId: subj.id,
                          subjectName: subj.name,
                          subjectCode: subj.code || null,
                        }));
                      }
                    }
                  }}
                  onUpdateAdditionalInfo={handleUpdateAdditionalInfo}
                  onUpdateSubjectRecord={handleUpdateSubjectRecord}
                  onOpenAnalysisSync={() => setIsAnalysisSyncModalOpen(true)}
                />
              )}

              {activeTab === 'notes' && classData && (
                <RaporAdditionalInput
                  students={classStudents}
                  additionalInfo={classData.additionalInfo || {}}
                  onUpdateAdditionalInfo={handleUpdateAdditionalInfo}
                  classData={classData}
                  onSaveAdditionalInfo={() => handleSaveToCloud()}
                  isSavingCloud={isSavingCloud}
                  hasUnsavedChanges={hasUnsavedChanges}
                  lastSavedTime={lastSavedTime}
                />
              )}

              {activeTab === 'character' && classData && (
                selectedIsHomeroom || isAdmin ? (
                  <RaporCharacterGrid
                    classData={classData}
                    students={classStudents}
                    descriptors={characterDescriptors}
                    characterRecords={characterRecords}
                    onUpdateCharacterRecords={handleUpdateCharacterRecords}
                    onSaveCharacterRecords={handleSaveCharacterRecords}
                    isSaving={isSavingCharacter}
                  />
                ) : (
                  <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600 shadow-xs">
                    <AlertCircle className="w-8 h-8 text-amber-500 mx-auto mb-2" />
                    <p className="font-bold text-sm text-slate-800">Akses Khusus Wali Kelas</p>
                    <p className="text-xs text-slate-500 mt-1">Penilaian Karakter (18 Karakter) hanya dapat dikelola oleh Wali Kelas {selectedClass}.</p>
                  </div>
                )
              )}

              {activeTab === 'leger' && (
                <RaporLegerTable
                  classData={classData}
                  students={classStudents}
                />
              )}

              {activeTab === 'print' && (
                <RaporPrintPreview
                  classData={classData}
                  students={classStudents}
                  semester={selectedSemester}
                  schoolYear={selectedSchoolYear}
                  descriptors={characterDescriptors}
                  characterRecords={characterRecords}
                />
              )}
            </section>
          </main>
        )}
        {/* Exit Confirmation Dialog Modal */}
        {showExitConfirmModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
            <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
              <div className="p-6">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shadow-xs">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <h3 className="mt-4 text-base sm:text-lg font-bold text-slate-900 tracking-tight font-heading">Ada Nilai yang Belum Disimpan</h3>
                <p className="mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed font-normal">
                  Perubahan di Kelas <span className="text-amber-800 font-bold">{selectedClass}</span> belum disimpan ke server sekolah. Simpan dulu sebelum berpindah?
                </p>
                <div className="grid sm:grid-cols-2 gap-2.5 mt-6">
                  <button
                    type="button"
                    onClick={handleConfirmSaveAndExit}
                    className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs transition-colors cursor-pointer active:scale-95 shadow-xs"
                  >
                    Simpan & Lanjutkan
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmExitWithoutSave}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-xs transition-colors cursor-pointer active:scale-95"
                  >
                    Keluar Tanpa Simpan
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowExitConfirmModal(false)}
                  className="w-full mt-2.5 px-4 py-2 rounded-xl text-slate-500 hover:text-slate-800 font-medium text-xs transition-colors cursor-pointer"
                >
                  Batal
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Analysis To e-Rapor Sync Modal */}
        {(syncTargetClass?.classData || classData) && (
          <RaporAnalysisSyncModal
            isOpen={isAnalysisSyncModalOpen}
            onClose={() => {
              setIsAnalysisSyncModalOpen(false);
              setSyncTargetClass(null);
            }}
            classData={syncTargetClass?.classData || classData!}
            students={syncTargetClass?.students || classStudents}
            isHomeroom={syncTargetClass ? syncTargetClass.isHomeroom : Boolean(isAdmin || selectedIsHomeroom)}
            allowedSubjectNames={(syncTargetClass ? syncTargetClass.contexts : selectedClassContexts).map(
              (c) => c.subjectName
            )}
            onSyncComplete={handleAnalysisSyncComplete}
          />
        )}

        {/* Sticky Bottom Save Reminder Bar */}
        {isAuthorized && hasUnsavedChanges && activeTab !== 'print' && (
          <div className="fixed bottom-3 inset-x-3 sm:left-1/2 sm:-translate-x-1/2 sm:inset-x-auto sm:w-full sm:max-w-xl z-40 print:hidden">
            <div className="bg-slate-900 text-white border border-amber-400/40 rounded-2xl px-4 py-2.5 shadow-2xl flex items-center justify-between gap-3">
              <div className="min-w-0 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                <p className="text-xs font-semibold truncate">
                  Ada nilai atau catatan Kelas {selectedClass} yang belum disimpan
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSaveToCloud()}
                disabled={isSavingCloud || !classData}
                className="h-9 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSavingCloud ? 'Menyimpan...' : 'Simpan Sekarang'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Quick Help Modal (Cara Pakai 1-Klik) */}
        <QuickHelpModal
          isOpen={isHelpOpen}
          onClose={() => setIsHelpOpen(false)}
          title="Cara Pakai Pengisian Rapor STS"
          subtitle="Panduan singkat 4 langkah untuk Bapak/Ibu Guru"
          steps={[
            {
              title: 'Pilih Kelas yang Diampu',
              description:
                'Klik tombol "Buka Kelas" pada daftar kelas Anda. Jika mengajar beberapa kelas, gunakan tombol "Kelas Saya" di atas untuk berpindah.',
            },
            {
              title: 'Isi Nilai atau Tarik dari Analisis Soal',
              description:
                'Ketik nilai langsung pada daftar siswa, atau klik tombol "Tarik Nilai Analisis" jika Anda sudah mengerjakan analisis nilai STS sebelumnya.',
            },
            {
              title: 'Wajib Klik Tombol Simpan',
              description:
                'Setiap selesai mengisi nilai, catatan wali kelas, atau absensi, klik tombol "Simpan" (warna kuning/hijau) agar nilai masuk ke server sekolah.',
            },
            {
              title: 'Lihat Rekap & Cetak Rapor',
              description:
                'Wali Kelas dapat membuka tab "Rekap Nilai Semua Mapel" untuk mengecek nilai seluruh mata pelajaran atau tab "Cetak Rapor" untuk mencetak.',
            },
          ]}
          tipText="Jangan khawatir salah pencet saat berpindah kelas atau keluar: jika masih ada nilai yang belum disimpan, aplikasi akan mengingatkan Anda terlebih dahulu."
        />

        {/* Global Sync Success Notification Pop-up */}
        {syncSuccessToast && (
          <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[100] w-full max-w-lg px-4 pointer-events-auto">
            <div className="bg-white border-2 border-emerald-500 text-slate-800 rounded-3xl p-4 sm:p-5 shadow-2xl backdrop-blur-xl flex items-start gap-3.5 animate-[fadeIn_200ms_ease-out]">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0 shadow-xs">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="flex-1 text-xs space-y-1">
                <div className="flex items-center gap-2">
                  <h5 className="font-bold text-sm text-slate-900">Nilai Berhasil Masuk ke Rapor!</h5>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200">
                    Otomatis Tersimpan
                  </span>
                </div>
                <p className="text-slate-600 text-xs leading-relaxed">{syncSuccessToast}</p>
                <div className="pt-1 flex items-center gap-1.5 text-[11px] text-emerald-700 font-semibold">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Nilai STS dan Nilai Akhir rapor telah otomatis terisi.</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSyncSuccessToast(null)}
                className="w-7 h-7 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
