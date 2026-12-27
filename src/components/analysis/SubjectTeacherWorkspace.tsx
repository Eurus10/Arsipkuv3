import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Sparkles,
  Download,
  FolderUp,
  CheckCircle2,
  Clock3,
  Plus,
  ArrowRight,
  Check,
  RotateCcw,
  BarChart3,
  Layers,
  Settings2,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  X,
  AlertCircle,
  Send,
  Printer,
  MessageSquare,
  Trash2,
  ArrowRightLeft,
  Copy,
  User,
  Users,
  FolderOpen,
  FileSpreadsheet,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  AnalysisSession,
  AnalysisSubject,
  ExamType,
  AnalysisQuestionConfig,
  StudentAnswers,
  AnalysisImportContext,
} from '../../types/analysisTypes';
import { createTransferCode } from '../../services/analysis/analysisTransferService';
import { MasterClass } from '../../data/masterExamData';
import { Student, getStoredSchools, DEFAULT_SCHOOL_NAME } from '../../services/studentStorage';
import {
  getAllExamSessionsMap,
  getClassSessionsForExam,
  normalizeExamTypeKey,
  normalizeSchoolYearKey,
  saveSubjectConfigToMultipleClasses,
  deleteSubjectSessionFromClasses,
} from '../../services/analysis/analysisSessionService';
import { exportSingleSubjectToExcel, exportMultiClassSubjectToExcel, } from '../../services/analysis/analysisExcelService';
import { calculateMaxScore, calculateSubjectSummaryStats } from '../../services/analysis/analysisCalculationService';
import {
  findBestSubjectInSession,
  getCanonicalSubjectKey,
  isSameCanonicalSubject,
} from '../../services/analysis/analysisSubjectAliasing';
import { PillStepper } from './PillStepper';
import { SendToPakZakiModal } from './SendToPakZakiModal';
import { AnalysisSubmissionChatModal } from './AnalysisSubmissionChatModal';
import {
  subscribeToAnalysisSubmissions,
  getLocalAnalysisSubmissions,
} from '../../services/analysisSubmissionService';
import { getActiveTeacherSession, silentSyncActiveTeacherSession } from '../../services/teacherStorage';
import { AnalysisSubmissionItem } from '../../types/analysisSubmissionTypes';
import {
  AnalysisAcademicSubject,
  AssignedEraporSubjectScope,
  getEraporSubjectCatalogSync,
  getTeacherAssignedEraporScope,
  syncEraporSubjectCatalog,
} from '../../services/analysis/analysisAcademicBridge';
import {
  fetchSmartAnalysisDefaults,
  resolveSmartAnalysisDefaults,
  SmartAnalysisDefaults,
} from '../../services/analysis/analysisPeriodDefaults';

interface SubjectTeacherWorkspaceProps {
  masterClasses: MasterClass[];
  students: Student[];
  onOpenStudentInput: (session: AnalysisSession, subject: AnalysisSubject) => void;
  onOpenSubjectStats: (session: AnalysisSession, subject: AnalysisSubject) => void;
  onOpenImport: (context?: AnalysisImportContext) => void;

  refreshKey?: number;
  externalSelection?: {
    subjectName: string;
    examType: ExamType;
    schoolYear: string;
    classId: string;
    seq: number;
  } | null;
}

export const SubjectTeacherWorkspace: React.FC<SubjectTeacherWorkspaceProps> = ({
  masterClasses,
  students,
  onOpenStudentInput,
  onOpenSubjectStats,
  onOpenImport,
  refreshKey,
  externalSelection,
}) => {
  // State sekolah
  const [schoolsList, setSchoolsList] = useState<string[]>(() => getStoredSchools());
  const [selectedSchool, setSelectedSchool] = useState<string>(DEFAULT_SCHOOL_NAME);

  // State katalog mapel resmi e-Rapor & filter penugasan guru login
  const [eraporCatalog, setEraporCatalog] = useState<{
    subjects: AnalysisAcademicSubject[];
    isFromErapor: boolean;
  }>(() => getEraporSubjectCatalogSync());
  const [teacherAssignedSubjects, setTeacherAssignedSubjects] = useState<
    AssignedEraporSubjectScope[]
  >([]);
  const [showAllEraporSubjects, setShowAllEraporSubjects] = useState<boolean>(true);
  const [newSubjShowAllErapor, setNewSubjShowAllErapor] = useState<boolean>(true);

  const presetSubjects = useMemo(
    () => eraporCatalog.subjects.map((s) => s.name),
    [eraporCatalog.subjects]
  );

  // State form setup guru bidang
  const [subjectName, setSubjectName] = useState<string>(
    () => getEraporSubjectCatalogSync().subjects[0]?.name || 'Pendidikan Agama Islam dan Budi Pekerti'
  );
  const [isCustomSubject, setIsCustomSubject] = useState<boolean>(false);
  const [customSubjectText, setCustomSubjectText] = useState<string>('');
  const [smartDefaults, setSmartDefaults] = useState<SmartAnalysisDefaults>(() =>
    resolveSmartAnalysisDefaults(null)
  );
  const userEditedInitialExamRef = useRef<boolean>(false);
  const userEditedInitialYearRef = useRef<boolean>(false);
  const [teacherName, setTeacherName] = useState<string>(
    () => getActiveTeacherSession()?.name || ''
  );
  const [examType, setExamType] = useState<ExamType>(
    () => resolveSmartAnalysisDefaults(null).examType
  );
  const [schoolYear, setSchoolYear] = useState<string>(
    () => resolveSmartAnalysisDefaults(null).schoolYear
  );
  const [kktp, setKktp] = useState<number>(70);
  const [analysisDate, setAnalysisDate] = useState<string>(
    new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
  );

  // Question configuration (Default resmi: 25 PG, 10 Isian, 5 Uraian)
  const [pgCount, setPgCount] = useState<number>(25);
  const [pgWeight, setPgWeight] = useState<number>(1);
  const [isianCount, setIsianCount] = useState<number>(10);
  const [isianWeight, setIsianWeight] = useState<number>(2);
  const [cType, setCType] = useState<'Uraian' | 'Essay' | 'Menjodohkan'>('Uraian');
  const [cCount, setCCount] = useState<number>(5);
  const [cWeight, setCWeight] = useState<number>(2);

  // Kelas yang diampu (Multi-Select)
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>(['1A', '1B']);
  const [activeClassId, setActiveClassId] = useState<string>('1A');

  // Mode status: apakah sudah selesai konfigurasi awal
  const [isConfigured, setIsConfigured] = useState<boolean>(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState<boolean>(false);
  const [isAddSubjectModalOpen, setIsAddSubjectModalOpen] = useState<boolean>(false);
  const [newSubjName, setNewSubjName] = useState<string>(
    () => getEraporSubjectCatalogSync().subjects[0]?.name || 'Pendidikan Agama Islam dan Budi Pekerti'
  );
  const [newSubjIsCustom, setNewSubjIsCustom] = useState<boolean>(false);
  const [newSubjCustomText, setNewSubjCustomText] = useState<string>('');
  const [newSubjTeacherName, setNewSubjTeacherName] = useState<string>('');
  const [newSubjTargetClasses, setNewSubjTargetClasses] = useState<string[]>([]);
  const [newSubjPgCount, setNewSubjPgCount] = useState<number>(20);
  const [newSubjPgWeight, setNewSubjPgWeight] = useState<number>(1);
  const [newSubjIsianCount, setNewSubjIsianCount] = useState<number>(10);
  const [newSubjIsianWeight, setNewSubjIsianWeight] = useState<number>(2);
  const [newSubjCType, setNewSubjCType] = useState<'Uraian' | 'Essay' | 'Menjodohkan'>('Uraian');
  const [newSubjCCount, setNewSubjCCount] = useState<number>(5);
  const [newSubjCWeight, setNewSubjCWeight] = useState<number>(4);
  const [newSubjKktp, setNewSubjKktp] = useState<number>(70);
  const [newSubjExamType, setNewSubjExamType] = useState<ExamType>(
    () => resolveSmartAnalysisDefaults(null).examType
  );
  const [newSubjCustomExam, setNewSubjCustomExam] = useState<string>('');
  const [newSubjSchoolYear, setNewSubjSchoolYear] = useState<string>(
    () => resolveSmartAnalysisDefaults(null).schoolYear
  );
  const [customExamText, setCustomExamText] = useState<string>('');
  const [showAdvancedSetup, setShowAdvancedSetup] = useState<boolean>(false);
  const [showAllClassesInList, setShowAllClassesInList] = useState<boolean>(false);
  const [showWorkspaceSettingsModal, setShowWorkspaceSettingsModal] = useState<boolean>(false);
  const [isAddClassModalOpen, setIsAddClassModalOpen] = useState<boolean>(false);
  const [draftAddClassIds, setDraftAddClassIds] = useState<string[]>([]);
  const [downloadChoiceOpen, setDownloadChoiceOpen] = useState<boolean>(false);
  const [sendChoiceOpen, setSendChoiceOpen] = useState<boolean>(false);
  const [showSwitchSessionModal, setShowSwitchSessionModal] = useState<boolean>(false);
  const [showDeleteSessionModal, setShowDeleteSessionModal] = useState<boolean>(false);
  const [subjectToDelete, setSubjectToDelete] = useState<{
    subjectName: string;
    teacherName: string;
    examType: ExamType;
    schoolYear: string;
    classIds: string[];
    completedStudents: number;
    totalStudents: number;
  } | null>(null);
  const [batchDownloadStatus, setBatchDownloadStatus] = useState<string | null>(null);
  const [isSendToPakZakiOpen, setIsSendToPakZakiOpen] = useState<boolean>(false);
  const [isChatModalOpen, setIsChatModalOpen] = useState<boolean>(false);
  const [sendTargetMode, setSendTargetMode] = useState<'single' | 'all'>('single');

  // Load all exam-scoped sessions map from storage
  const [allExamSessionsMap, setAllExamSessionsMap] = useState<Record<string, AnalysisSession>>({});

  const reloadSessions = () => {
    const allExam = getAllExamSessionsMap(true);
    setAllExamSessionsMap({ ...allExam });
  };

  useEffect(() => {
    reloadSessions();
  }, [refreshKey]);

  useEffect(() => {
    if (!externalSelection) return;
    const allExam = getAllExamSessionsMap(true);
    setAllExamSessionsMap({ ...allExam });
    const targetExamKey = normalizeExamTypeKey(externalSelection.examType);
    const targetYearKey = normalizeSchoolYearKey(externalSelection.schoolYear);

    const matchingSessions = Object.values(allExam).filter(
      (sess) =>
        sess &&
        normalizeExamTypeKey(sess.examType) === targetExamKey &&
        normalizeSchoolYearKey(sess.schoolYear) === targetYearKey &&
        sess.subjects?.some((s) =>
          isSameCanonicalSubject(s.subjectName, externalSelection.subjectName)
        )
    );

    if (matchingSessions.length > 0) {
      const preferredSess =
        matchingSessions.find(
          (s) => s.classId.toLowerCase() === externalSelection.classId.toLowerCase()
        ) || matchingSessions[0];
      const matchedSubj = findBestSubjectInSession(preferredSess, externalSelection.subjectName) || preferredSess.subjects[0];
      if (matchedSubj) {
        const matchedCatalog = eraporCatalog.subjects.find(
          (cat) => cat.name === matchedSubj.subjectName || isSameCanonicalSubject(cat.name, matchedSubj.subjectName)
        );
        const isPreset = Boolean(matchedCatalog) || presetSubjects.includes(matchedSubj.subjectName);
        setSubjectName(matchedCatalog ? matchedCatalog.name : matchedSubj.subjectName);
        setIsCustomSubject(!isPreset);
        if (!isPreset) setCustomSubjectText(matchedSubj.subjectName);
        setTeacherName(matchedSubj.teacherName || preferredSess.teacherName || '');
        setExamType(preferredSess.examType);
        setSchoolYear(preferredSess.schoolYear);
        setKktp(preferredSess.kktp);
        setPgCount(matchedSubj.config.pgCount);
        setPgWeight(matchedSubj.config.pgWeight);
        setIsianCount(matchedSubj.config.isianCount);
        setIsianWeight(matchedSubj.config.isianWeight);
        setCType(matchedSubj.config.cType as any);
        setCCount(matchedSubj.config.cCount);
        setCWeight(matchedSubj.config.cWeight);
        const clsList = matchingSessions.map((s) => s.classId).sort();
        setSelectedClassIds(clsList);
        setActiveClassId(
          clsList.find((id) => id.toLowerCase() === externalSelection.classId.toLowerCase()) ||
            clsList[0] ||
            externalSelection.classId
        );
        setIsConfigured(true);
      }
    }
  }, [externalSelection]);

  // Sesi kelas aktif yang disaring sesuai Jenis Ujian & Tahun Pelajaran yang sedang dibuka
  const classSessionsMap = useMemo(() => {
    const targetExam = normalizeExamTypeKey(examType);
    const targetYear = normalizeSchoolYearKey(schoolYear);
    const filtered: Record<string, AnalysisSession> = {};
    Object.values(allExamSessionsMap).forEach((sess) => {
      if (!sess || !sess.classId) return;
      if (
        normalizeExamTypeKey(sess.examType) === targetExam &&
        normalizeSchoolYearKey(sess.schoolYear) === targetYear
      ) {
        filtered[sess.classId.toLowerCase().trim()] = sess;
      }
    });
    return filtered;
  }, [allExamSessionsMap, examType, schoolYear]);

  // Real-time listener for submissions status and revision notes from Pak Zaki
  const [submissions, setSubmissions] = useState<AnalysisSubmissionItem[]>(() =>
    getLocalAnalysisSubmissions()
  );

  const [transferCodeData, setTransferCodeData] = useState<{ code: string; expiresAt: string } | null>(null);
  const [isGeneratingCode, setIsGeneratingCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const handleGenerateTransferCodeForActiveClass = async () => {
    if (!activeClassSession) {
      alert('Sesi kelas ini belum siap untuk dibuatkan kode tarik.');
      return;
    }
    setIsGeneratingCode(true);
    try {
      const res = await createTransferCode(activeClassSession);
      setTransferCodeData(res);
    } catch (err: any) {
      alert('Gagal membuat kode tarik: ' + (err?.message || 'Error'));
    } finally {
      setIsGeneratingCode(false);
    }
  };

  useEffect(() => {
    const unsubscribe = subscribeToAnalysisSubmissions((items) => {
      setSubmissions(items);
    });
    return () => unsubscribe();
  }, []);

  // Cek apakah ada sesi khusus Guru Bidang yang sudah tersimpan saat awal dibuka
  useEffect(() => {
    const allExam = getAllExamSessionsMap(true);
    setAllExamSessionsMap({ ...allExam });
    const rawList = Object.values(allExam).sort((a, b) => {
      const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime();
      const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime();
      return timeB - timeA;
    });

    // Pisahkan strictly agar sesi Wali Kelas tidak otomatis membuka Mode Guru Bidang
    const explicitTeacherCandidates: Array<{ session: AnalysisSession; subj: AnalysisSubject }> = [];
    const legacyUntaggedCandidates: Array<{ session: AnalysisSession; subj: AnalysisSubject }> = [];

    rawList.forEach((session) => {
      if (!session || !session.subjects || session.subjects.length === 0) return;
      session.subjects.forEach((subj) => {
        if (subj.createdInMode === 'WALI_KELAS') return;
        if (session.createdInMode === 'WALI_KELAS' && !subj.createdInMode) return;
        if (subj.createdInMode === 'GURU_BIDANG' || session.createdInMode === 'GURU_BIDANG') {
          explicitTeacherCandidates.push({ session, subj });
        } else {
          legacyUntaggedCandidates.push({ session, subj });
        }
      });
    });

    const chosenSeed = explicitTeacherCandidates[0] || legacyUntaggedCandidates[0] || null;
    const isExplicitTeacher = explicitTeacherCandidates.length > 0;
    const sessionsList = rawList.filter((s) => s && s.createdInMode !== 'WALI_KELAS');

    if (chosenSeed) {
      const foundSubject: AnalysisSubject = chosenSeed.subj;
      const foundExamType: ExamType = chosenSeed.session.examType;
      const foundYear = chosenSeed.session.schoolYear;
      const foundKktp = chosenSeed.session.kktp;
      const foundTeacher = foundSubject.teacherName || chosenSeed.session.teacherName;
      const matchingClasses: string[] = [];

      rawList.forEach((session) => {
        if (!session || !session.subjects) return;
        session.subjects.forEach((subj) => {
          if (subj.createdInMode === 'WALI_KELAS') return;
          if (session.createdInMode === 'WALI_KELAS' && !subj.createdInMode) return;
          if (
            isSameCanonicalSubject(subj.subjectName, foundSubject.subjectName) &&
            normalizeExamTypeKey(session.examType) === normalizeExamTypeKey(foundExamType) &&
            normalizeSchoolYearKey(session.schoolYear) === normalizeSchoolYearKey(foundYear)
          ) {
            if (!matchingClasses.includes(session.classId)) {
              matchingClasses.push(session.classId);
            }
          }
        });
      });

      // Untuk data lama tanpa tag mode, hanya auto-buka jika memang lintas kelas (>= 2 rombel)
      if (matchingClasses.length > 0 && (isExplicitTeacher || matchingClasses.length >= 2)) {
        const matchedCatalog = eraporCatalog.subjects.find(
          (cat) => cat.name === foundSubject.subjectName || isSameCanonicalSubject(cat.name, foundSubject.subjectName)
        );
        const isPreset = Boolean(matchedCatalog) || presetSubjects.includes(foundSubject.subjectName);
        setSubjectName(matchedCatalog ? matchedCatalog.name : foundSubject.subjectName);
        setIsCustomSubject(!isPreset);
        if (!isPreset) setCustomSubjectText(foundSubject.subjectName);
        setTeacherName(foundTeacher);
        setExamType(foundExamType);
        setSchoolYear(foundYear);
        setKktp(foundKktp);
        setPgCount(foundSubject.config.pgCount);
        setPgWeight(foundSubject.config.pgWeight);
        setIsianCount(foundSubject.config.isianCount);
        setIsianWeight(foundSubject.config.isianWeight);
        setCType(foundSubject.config.cType as any);
        setCCount(foundSubject.config.cCount);
        setCWeight(foundSubject.config.cWeight);
        setSelectedClassIds(matchingClasses.sort());
        setActiveClassId(matchingClasses[0]);
        setIsConfigured(true);
      }
    }

    // Sinkronkan daftar mapel resmi e-Rapor, penugasan guru login, serta periode aktif dari Supabase
    let cancelled = false;
    Promise.all([
      syncEraporSubjectCatalog().catch(() => null),
      getTeacherAssignedEraporScope().catch(() => null),
      fetchSmartAnalysisDefaults().catch(() => null),
    ]).then(([freshCatalog, scope, freshDefaults]) => {
      if (cancelled) return;
      if (freshDefaults) {
        setSmartDefaults(freshDefaults);
        if (sessionsList.length === 0) {
          if (!userEditedInitialExamRef.current) {
            setExamType(freshDefaults.examType);
          }
          if (!userEditedInitialYearRef.current) {
            setSchoolYear(freshDefaults.schoolYear);
          }
        }
      }
      if (freshCatalog && freshCatalog.subjects.length > 0) {
        setEraporCatalog(freshCatalog);
      }

      if (scope?.hasAssignments && scope.assignedSubjects.length > 0) {
        setTeacherAssignedSubjects(scope.assignedSubjects);
        const hasSavedSession = Boolean(chosenSeed);
        if (!hasSavedSession) {
          const firstAssigned = scope.assignedSubjects[0];
          setShowAllEraporSubjects(false);
          setNewSubjShowAllErapor(false);
          setSubjectName(firstAssigned.name);
          setIsCustomSubject(false);
          if (firstAssigned.classIds.length > 0) {
            setSelectedClassIds(firstAssigned.classIds);
            setActiveClassId(firstAssigned.classIds[0]);
          }
          const activeT = getActiveTeacherSession();
          if (activeT?.name) {
            setTeacherName((prev) => prev || activeT.name);
          }
        } else {
          // Pastikan filter aktif jika mapel yang sedang dibuka ada di daftar tugas guru
          setShowAllEraporSubjects(false);
          setNewSubjShowAllErapor(false);
        }
      } else if (freshCatalog && freshCatalog.subjects.length > 0 && sessionsList.length === 0) {
        setSubjectName((prev) => {
          const stillExists = freshCatalog.subjects.some((s) =>
            isSameCanonicalSubject(s.name, prev)
          );
          return stillExists ? prev : freshCatalog.subjects[0].name;
        });
      }
    });

    // Silent session sync in background without disrupting teacher form
    silentSyncActiveTeacherSession().catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  // Daftar mata pelajaran & jenis ujian yang sudah ada dalam seluruh sesi tersimpan
  const availableSubjectsList = useMemo(() => {
    const map: Record<
      string,
      {
        sessionGroupKey: string;
        subjectName: string;
        teacherName: string;
        examType: ExamType;
        schoolYear: string;
        kktp: number;
        classIds: string[];
        totalStudents: number;
        completedStudents: number;
        config: AnalysisQuestionConfig;
        updatedAt: string;
      }
    > = {};

    (Object.values(allExamSessionsMap) as AnalysisSession[]).forEach((sess) => {
      if (!sess || !sess.subjects) return;
      sess.subjects.forEach((subj) => {
        if (subj.createdInMode === 'WALI_KELAS') return;
        if (sess.createdInMode === 'WALI_KELAS' && !subj.createdInMode) return;
        const canonicalKey = getCanonicalSubjectKey(subj.subjectName);
        const examKey = normalizeExamTypeKey(sess.examType);
        const yearKey = normalizeSchoolYearKey(sess.schoolYear);
        const groupKey = `${canonicalKey}__${examKey}__${yearKey}`;
        const subjScoreCount = Object.keys(subj.studentResults || {}).length;

        if (!map[groupKey]) {
          map[groupKey] = {
            sessionGroupKey: groupKey,
            subjectName: subj.subjectName,
            teacherName: subj.teacherName || sess.teacherName,
            examType: sess.examType || 'STS1',
            schoolYear: sess.schoolYear || '2026/2027',
            kktp: sess.kktp,
            classIds: [sess.classId],
            totalStudents: 0,
            completedStudents: 0,
            config: subj.config,
            updatedAt: subj.updatedAt || sess.updatedAt || '',
          };
        } else {
          if (subjScoreCount > 0 && map[groupKey].completedStudents === 0) {
            map[groupKey].subjectName = subj.subjectName;
            map[groupKey].config = subj.config;
            if (subj.teacherName) map[groupKey].teacherName = subj.teacherName;
          }
          if (!map[groupKey].classIds.includes(sess.classId)) {
            map[groupKey].classIds.push(sess.classId);
          }
          if (subj.updatedAt && subj.updatedAt > map[groupKey].updatedAt) {
            map[groupKey].updatedAt = subj.updatedAt;
          }
        }
        const clsStudents = students.filter(
          (s) => s.classId.toLowerCase() === sess.classId.toLowerCase()
        );
        map[groupKey].totalStudents += clsStudents.length;
        map[groupKey].completedStudents += subjScoreCount;
      });
    });

    return Object.values(map).sort((a, b) => {
      const timeA = new Date(a.updatedAt || 0).getTime();
      const timeB = new Date(b.updatedAt || 0).getTime();
      return timeB - timeA;
    });
  }, [allExamSessionsMap, students]);

  // Handler: Beralih ke mata pelajaran & jenis ujian yang sudah ada
  const handleSelectExistingSubject = (item: (typeof availableSubjectsList)[0]) => {
    const inAssigned = teacherAssignedSubjects.some(
      (s) => s.name === item.subjectName || isSameCanonicalSubject(s.name, item.subjectName)
    );
    if (!inAssigned && teacherAssignedSubjects.length > 0) {
      setShowAllEraporSubjects(true);
    }

    const activeOptions =
      teacherAssignedSubjects.length > 0 && inAssigned
        ? teacherAssignedSubjects
        : eraporCatalog.subjects;
    const matchedOpt = activeOptions.find(
      (s) => s.name === item.subjectName || isSameCanonicalSubject(s.name, item.subjectName)
    );

    setSubjectName(matchedOpt ? matchedOpt.name : item.subjectName);
    const isPreset = Boolean(matchedOpt) || presetSubjects.includes(item.subjectName);
    setIsCustomSubject(!isPreset);
    if (!isPreset) {
      setCustomSubjectText(item.subjectName);
    }
    setTeacherName(item.teacherName);
    setExamType(item.examType);
    setSchoolYear(item.schoolYear);
    setKktp(item.kktp);
    setPgCount(item.config.pgCount);
    setPgWeight(item.config.pgWeight);
    setIsianCount(item.config.isianCount);
    setIsianWeight(item.config.isianWeight);
    setCType(item.config.cType as any);
    setCCount(item.config.cCount);
    setCWeight(item.config.cWeight);
    const sortedClasses = [...item.classIds].sort();
    setSelectedClassIds(sortedClasses);
    setActiveClassId(sortedClasses[0] || '1A');
    setIsConfigured(true);
    setShowSwitchSessionModal(false);
  };

  // Opsi dropdown mapel yang ditampilkan (filter tugas guru dulu, atau semua mapel e-Rapor)
  const setupSubjectOptions = useMemo(() => {
    if (teacherAssignedSubjects.length > 0 && !showAllEraporSubjects) {
      return teacherAssignedSubjects;
    }
    return eraporCatalog.subjects;
  }, [teacherAssignedSubjects, showAllEraporSubjects, eraporCatalog.subjects]);

  const addModalSubjectOptions = useMemo(() => {
    if (teacherAssignedSubjects.length > 0 && !newSubjShowAllErapor) {
      return teacherAssignedSubjects;
    }
    return eraporCatalog.subjects;
  }, [teacherAssignedSubjects, newSubjShowAllErapor, eraporCatalog.subjects]);

  const [showAllClasses, setShowAllClasses] = useState(false);

  // Filter siswa per sekolah yang dipilih
  const schoolStudents = useMemo(() => {
    const targetSchool = (selectedSchool || DEFAULT_SCHOOL_NAME).trim().toLowerCase();
    return students.filter(
      (s) => (s.schoolName || DEFAULT_SCHOOL_NAME).trim().toLowerCase() === targetSchool
    );
  }, [students, selectedSchool]);

  // Jumlah siswa per kelas untuk sekolah yang dipilih
  const studentCountPerClass = useMemo(() => {
    const map: Record<string, number> = {};
    schoolStudents.forEach((s) => {
      const cid = s.classId.toUpperCase();
      map[cid] = (map[cid] || 0) + 1;
    });
    return map;
  }, [schoolStudents]);

  // Rombel yang memiliki siswa di sekolah ini (atau semua jika showAllClasses aktif atau belum ada siswa)
  const availableClassesForSchool = useMemo(() => {
    const classesWithStudents = masterClasses.filter(
      (c) => (studentCountPerClass[c.id.toUpperCase()] || 0) > 0
    );
    if (classesWithStudents.length === 0 || showAllClasses) {
      return masterClasses;
    }
    return classesWithStudents;
  }, [masterClasses, studentCountPerClass, showAllClasses]);

  // Handler: Buka Modal Tambah Mapel / Sesi Ujian Baru (Tanpa Ganti Sesi & Tanpa Hilang Data)
  const handleOpenAddSubjectModal = () => {
    const hasAssigned = teacherAssignedSubjects.length > 0;
    setNewSubjShowAllErapor(!hasAssigned);
    const optionsPool = hasAssigned ? teacherAssignedSubjects : eraporCatalog.subjects;
    const defaultOpt =
      optionsPool.find((o) => !isSameCanonicalSubject(o.name, activeSubjectName)) ||
      optionsPool[0];
    const initialName = defaultOpt?.name || activeSubjectName || 'Pendidikan Agama Islam dan Budi Pekerti';
    const isPreset = optionsPool.some((o) => o.name === initialName) || presetSubjects.includes(initialName);

    setNewSubjName(isPreset ? initialName : optionsPool[0]?.name || initialName);
    setNewSubjIsCustom(!isPreset);
    setNewSubjCustomText(!isPreset ? activeSubjectName : '');
    setNewSubjTeacherName(teacherName || getActiveTeacherSession()?.name || '');

    const assignedMatch = teacherAssignedSubjects.find((s) =>
      isSameCanonicalSubject(s.name, initialName)
    );
    setNewSubjTargetClasses(
      assignedMatch && assignedMatch.classIds.length > 0
        ? [...assignedMatch.classIds]
        : selectedClassIds.length > 0
        ? [...selectedClassIds]
        : availableClassesForSchool.slice(0, 4).map((c) => c.id)
    );
    setNewSubjPgCount(pgCount || 25);
    setNewSubjPgWeight(pgWeight || 1);
    setNewSubjIsianCount(isianCount || 10);
    setNewSubjIsianWeight(isianWeight || 2);
    setNewSubjCType(cType || 'Uraian');
    setNewSubjCCount(cCount || 5);
    setNewSubjCWeight(cWeight || 2);
    setNewSubjKktp(kktp || 70);
    setNewSubjExamType(smartDefaults.examType || examType || 'STS1');
    setNewSubjCustomExam('');
    setNewSubjSchoolYear(smartDefaults.schoolYear || schoolYear || '2026/2027');
    setIsAddSubjectModalOpen(true);
  };

  // Handler: Simpan & Buka Mapel / Sesi Ujian Baru
  const handleSaveNewSubject = () => {
    const finalName =
      newSubjIsCustom && newSubjCustomText.trim()
        ? newSubjCustomText.trim()
        : newSubjName.trim();
    if (!finalName) {
      alert('Silakan tentukan nama mata pelajaran.');
      return;
    }
    const finalExamType =
      newSubjExamType === '__CUSTOM__'
        ? newSubjCustomExam.trim() || 'STS1'
        : newSubjExamType;
    const finalSchoolYear = newSubjSchoolYear.trim() || schoolYear || '2026/2027';

    if (newSubjTargetClasses.length === 0) {
      alert('Pilih minimal 1 kelas yang Anda ampu untuk mata pelajaran ini.');
      return;
    }

    const subjectId = `subj-${finalName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
    const newConfig: AnalysisQuestionConfig = {
      pgCount: newSubjPgCount,
      pgWeight: newSubjPgWeight,
      isianCount: newSubjIsianCount,
      isianWeight: newSubjIsianWeight,
      cType: newSubjCType,
      cCount: newSubjCCount,
      cWeight: newSubjCWeight,
    };

    saveSubjectConfigToMultipleClasses({
      schoolName: selectedSchool.trim() || DEFAULT_SCHOOL_NAME,
      subjectId,
      subjectName: finalName,
      teacherName: newSubjTeacherName.trim(),
      config: newConfig,
      targetClassIds: newSubjTargetClasses,
      masterClasses,
      students,
      examType: finalExamType,
      schoolYear: finalSchoolYear,
      kktp: newSubjKktp,
    });

    reloadSessions();
    setSubjectName(finalName);
    setIsCustomSubject(newSubjIsCustom);
    setCustomSubjectText(newSubjCustomText);
    setTeacherName(newSubjTeacherName.trim());
    setExamType(finalExamType);
    setSchoolYear(finalSchoolYear);
    setKktp(newSubjKktp);
    setPgCount(newSubjPgCount);
    setPgWeight(newSubjPgWeight);
    setIsianCount(newSubjIsianCount);
    setIsianWeight(newSubjIsianWeight);
    setCType(newSubjCType);
    setCCount(newSubjCCount);
    setCWeight(newSubjCWeight);
    const sortedTargets = [...newSubjTargetClasses].sort();
    setSelectedClassIds(sortedTargets);
    setActiveClassId(sortedTargets[0] || '1A');
    setIsConfigured(true);
    setIsAddSubjectModalOpen(false);
    setShowSwitchSessionModal(false);
  };

  // Handler: Mulai setup mata pelajaran / sesi baru dari awal
  const handleStartNewSubjectSetup = () => {
    handleOpenAddSubjectModal();
  };

  const activeSubjectName = isCustomSubject && customSubjectText.trim()
    ? customSubjectText.trim()
    : subjectName;

  const currentQuestionConfig: AnalysisQuestionConfig = useMemo(
    () => ({
      pgCount,
      pgWeight,
      isianCount,
      isianWeight,
      cType,
      cCount,
      cWeight,
    }),
    [pgCount, pgWeight, isianCount, isianWeight, cType, cCount, cWeight]
  );

  const maxScore = useMemo(
    () => calculateMaxScore(currentQuestionConfig),
    [currentQuestionConfig]
  );

  const activeSubjectSubmission = useMemo(() => {
    const activeTeacher = getActiveTeacherSession();
    const currentName = (activeTeacher?.name || teacherName || '').trim().toLowerCase();
    const currentId = (activeTeacher?.id || '').trim().toLowerCase();

    return submissions.find((s) => {
      const matchSubject =
        s.subjectName.toLowerCase().trim() === activeSubjectName.toLowerCase().trim() &&
        (s.classId.toLowerCase().includes(activeClassId.toLowerCase()) ||
          s.submissionType === 'multi_class');
      if (!matchSubject) return false;

      // If active teacher is known, ensure this submission belongs to them
      if (currentId && s.teacherId) {
        return s.teacherId.toLowerCase() === currentId;
      }
      if (currentName && s.teacherName) {
        const subTeacher = s.teacherName.toLowerCase();
        return subTeacher.includes(currentName) || currentName.includes(subTeacher);
      }
      return true;
    });
  }, [submissions, activeSubjectName, activeClassId, teacherName]);

  // Helper toggle pilih kelas
  const handleToggleClass = (classId: string) => {
    setSelectedClassIds((prev) => {
      if (prev.includes(classId)) {
        if (prev.length <= 1) return prev; // Minimal 1 kelas
        const next = prev.filter((id) => id !== classId);
        if (activeClassId === classId && next.length > 0) {
          setActiveClassId(next[0]);
        }
        return next;
      } else {
        return [...prev, classId].sort();
      }
    });
  };

  const handleSelectPhase = (phase: 'ALL' | 'FASE_A' | 'FASE_B' | 'FASE_C' | 'CLEAR') => {
    if (phase === 'ALL') {
      setSelectedClassIds(availableClassesForSchool.map((c) => c.id));
    } else if (phase === 'FASE_A') {
      setSelectedClassIds(
        availableClassesForSchool.filter((c) => c.level === 1 || c.level === 2).map((c) => c.id)
      );
    } else if (phase === 'FASE_B') {
      setSelectedClassIds(
        availableClassesForSchool.filter((c) => c.level === 3 || c.level === 4).map((c) => c.id)
      );
    } else if (phase === 'FASE_C') {
      setSelectedClassIds(
        availableClassesForSchool.filter((c) => c.level === 5 || c.level === 6).map((c) => c.id)
      );
    } else if (phase === 'CLEAR') {
      if (availableClassesForSchool.length > 0) {
        setSelectedClassIds([availableClassesForSchool[0].id]);
        setActiveClassId(availableClassesForSchool[0].id);
      }
    }
  };

  // Modal Tambah / Kelola Kelas Diampu (Ringan tanpa membuka form bobot soal)
  const handleOpenAddClassModal = () => {
    setDraftAddClassIds([...selectedClassIds]);
    setIsAddClassModalOpen(true);
  };

  const handleSaveAddClasses = () => {
    if (draftAddClassIds.length === 0) return;
    const finalSubjectName = activeSubjectName;
    const finalExamType =
      examType === '__CUSTOM__' ? customExamText.trim() || 'STS1' : examType;
    const subjectId = `subj-${finalSubjectName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;

    const newlyAddedClassIds = draftAddClassIds.filter((cId) => {
      const existingSess = classSessionsMap[cId.toLowerCase()];
      const existingSubj = existingSess
        ? findBestSubjectInSession(existingSess, finalSubjectName)
        : null;
      return !existingSess || !existingSubj;
    });

    if (newlyAddedClassIds.length > 0) {
      saveSubjectConfigToMultipleClasses({
        schoolName: selectedSchool.trim() || DEFAULT_SCHOOL_NAME,
        subjectId,
        subjectName: finalSubjectName,
        teacherName: teacherName.trim(),
        config: currentQuestionConfig,
        targetClassIds: newlyAddedClassIds,
        masterClasses,
        students,
        examType: finalExamType,
        schoolYear,
        kktp,
      });
      reloadSessions();
    }

    const sorted = [...draftAddClassIds].sort();
    setSelectedClassIds(sorted);
    if (!sorted.includes(activeClassId)) {
      setActiveClassId(sorted[0]);
    }
    setIsAddClassModalOpen(false);
  };

  // 1-Click Direct Card Input untuk kelas diampu
  const handleOpenClassDirect = (cId: string) => {
    setActiveClassId(cId);
    const existingSess = classSessionsMap[cId.toLowerCase()];
    const existingSubj = existingSess
      ? findBestSubjectInSession(existingSess, activeSubjectName)
      : null;

    if (existingSess && existingSubj) {
      onOpenStudentInput(existingSess, existingSubj);
      return;
    }

    const finalSubjectName = activeSubjectName;
    const finalExamType =
      examType === '__CUSTOM__' ? customExamText.trim() || 'STS1' : examType;
    const subjectId = `subj-${finalSubjectName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;

    const updatedMap = saveSubjectConfigToMultipleClasses({
      schoolName: selectedSchool.trim() || DEFAULT_SCHOOL_NAME,
      subjectId,
      subjectName: finalSubjectName,
      teacherName: teacherName.trim(),
      config: currentQuestionConfig,
      targetClassIds: [cId],
      masterClasses,
      students,
      examType: finalExamType,
      schoolYear,
      kktp,
    });
    reloadSessions();

    const newSess = updatedMap[cId.toLowerCase()];
    const newSubj = newSess
      ? findBestSubjectInSession(newSess, finalSubjectName) || newSess.subjects[0]
      : null;
    if (newSess && newSubj) {
      onOpenStudentInput(newSess, newSubj);
    }
  };

  // Simpan / Mulai Workspace Guru Bidang
  const handleApplyConfig = () => {
    if (selectedClassIds.length === 0) return;
    const finalSubjectName = activeSubjectName;
    const finalExamType =
      examType === '__CUSTOM__' ? customExamText.trim() || 'STS1' : examType;
    const subjectId = `subj-${finalSubjectName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;

    saveSubjectConfigToMultipleClasses({
      schoolName: selectedSchool.trim() || DEFAULT_SCHOOL_NAME,
      subjectId,
      subjectName: finalSubjectName,
      teacherName: teacherName.trim(),
      config: currentQuestionConfig,
      targetClassIds: selectedClassIds,
      masterClasses,
      students,
      examType: finalExamType,
      schoolYear,
      kktp,
    });

    if (examType === '__CUSTOM__') {
      setExamType(finalExamType);
    }
    reloadSessions();
    if (!selectedClassIds.includes(activeClassId)) {
      setActiveClassId(selectedClassIds[0]);
    }
    setIsConfigured(true);
    setIsEditModalOpen(false);
  };

  // Sesi dan Subject untuk Kelas yang Sedang Aktif
  const activeClassSession = classSessionsMap[activeClassId.toLowerCase()] || null;
  const activeSubjectInSession: AnalysisSubject | null = useMemo(() => {
    if (!activeClassSession) return null;
    return (
      findBestSubjectInSession(activeClassSession, activeSubjectName) ||
      activeClassSession.subjects[0] ||
      null
    );
  }, [activeClassSession, activeSubjectName]);

  const handleDeleteCurrentSession = () => {
    const subjectId = activeSubjectInSession?.subjectId || `subj-${activeSubjectName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;

    if (!activeSubjectName || selectedClassIds.length === 0) {
      return;
    }

    deleteSubjectSessionFromClasses(
      subjectId,
      activeSubjectName,
      selectedClassIds,
      examType,
      schoolYear
    );

    const updatedExamMap = getAllExamSessionsMap(true);
    setAllExamSessionsMap({ ...updatedExamMap });

    setIsConfigured(false);
    setSelectedClassIds([]);
    setActiveClassId('');
    setShowDeleteSessionModal(false);
    setShowSwitchSessionModal(false);
  };

  const handleConfirmDeleteSubject = (target: {
    subjectName: string;
    teacherName: string;
    examType: ExamType;
    schoolYear: string;
    classIds: string[];
    completedStudents: number;
    totalStudents: number;
  }) => {
    const subjectId = `subj-${target.subjectName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
    deleteSubjectSessionFromClasses(
      subjectId,
      target.subjectName,
      target.classIds,
      target.examType,
      target.schoolYear
    );

    const updatedExamMap = getAllExamSessionsMap(true);
    setAllExamSessionsMap({ ...updatedExamMap });

    const isSameActive =
      isSameCanonicalSubject(target.subjectName, activeSubjectName) &&
      normalizeExamTypeKey(target.examType) === normalizeExamTypeKey(examType) &&
      normalizeSchoolYearKey(target.schoolYear) === normalizeSchoolYearKey(schoolYear);

    if (isSameActive) {
      const remainingEntries: Array<{ sess: AnalysisSession; subj: AnalysisSubject }> = [];
      Object.values(updatedExamMap).forEach((sess) => {
        sess?.subjects?.forEach((s) => {
          if (s.createdInMode === 'WALI_KELAS') return;
          if (sess.createdInMode === 'WALI_KELAS' && !s.createdInMode) return;
          remainingEntries.push({ sess, subj: s });
        });
      });

      if (remainingEntries.length > 0) {
        const first = remainingEntries[0];
        const nextSubj = first.subj;
        const nextSess = first.sess;
        setSubjectName(nextSubj.subjectName);
        const isPreset = presetSubjects.includes(nextSubj.subjectName);
        setIsCustomSubject(!isPreset);
        if (!isPreset) {
          setCustomSubjectText(nextSubj.subjectName);
        }
        setTeacherName(nextSubj.teacherName || nextSess.teacherName || '');
        setExamType(nextSess.examType);
        setSchoolYear(nextSess.schoolYear);
        setKktp(nextSess.kktp);
        setPgCount(nextSubj.config.pgCount);
        setPgWeight(nextSubj.config.pgWeight);
        setIsianCount(nextSubj.config.isianCount);
        setIsianWeight(nextSubj.config.isianWeight);
        setCType(nextSubj.config.cType as any);
        setCCount(nextSubj.config.cCount);
        setCWeight(nextSubj.config.cWeight);

        const classesForNext = Object.values(updatedExamMap)
          .filter(
            (sess) =>
              sess &&
              normalizeExamTypeKey(sess.examType) === normalizeExamTypeKey(nextSess.examType) &&
              normalizeSchoolYearKey(sess.schoolYear) === normalizeSchoolYearKey(nextSess.schoolYear) &&
              sess.subjects?.some((s) => isSameCanonicalSubject(s.subjectName, nextSubj.subjectName))
          )
          .map((s) => s.classId)
          .sort();
        setSelectedClassIds(classesForNext);
        setActiveClassId(classesForNext[0] || '');
        setIsConfigured(true);
      } else {
        setIsConfigured(false);
        setSelectedClassIds([]);
        setActiveClassId('');
      }
    }

    setSubjectToDelete(null);
  };

  // Daftar siswa kelas aktif (disaring berdasarkan sekolah dan kelas)
  const activeClassStudents = useMemo(() => {
    return students
      .filter(
        (s) =>
          s.classId.toLowerCase() === activeClassId.toLowerCase() &&
          (!selectedSchool || (s.schoolName || DEFAULT_SCHOOL_NAME).toLowerCase() === selectedSchool.toLowerCase())
      )
      .sort((a, b) => a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }));
  }, [students, activeClassId, selectedSchool]);

  // Total siswa di seluruh rombel yang diampu
  const totalStudentsAllClasses = useMemo(() => {
    return students.filter(
      (s) =>
        selectedClassIds.some((cid) => cid.toLowerCase() === s.classId.toLowerCase()) &&
        (!selectedSchool || (s.schoolName || DEFAULT_SCHOOL_NAME).toLowerCase() === selectedSchool.toLowerCase())
    ).length;
  }, [students, selectedClassIds, selectedSchool]);

  // Statistik kelas aktif (dipakai ringkas untuk status & pengiriman ke Pak Zaki)
  const activeStats = useMemo(() => {
    if (!activeSubjectInSession || activeClassStudents.length === 0) return null;
    return calculateSubjectSummaryStats(
      activeSubjectInSession,
      activeClassStudents,
      activeClassSession?.kktp || kktp
    );
  }, [activeSubjectInSession, activeClassStudents, activeClassSession, kktp]);

  // Export Excel 1 Kelas Aktif
  const handleExportActiveClass = () => {
    if (!activeClassSession || !activeSubjectInSession) return;
    exportSingleSubjectToExcel(
      activeClassSession,
      activeSubjectInSession,
      activeClassStudents
    );
  };

// Export Excel Semua Kelas Terpilih → 1 FILE MULTI-SHEET
const handleExportAllClasses = () => {
  if (selectedClassIds.length === 0) {
    setBatchDownloadStatus('Belum ada kelas yang dipilih.');
    setTimeout(() => {
      setBatchDownloadStatus(null);
    }, 2500);
    return;
  }

  setBatchDownloadStatus('Membuat 1 berkas Excel untuk semua kelas...');

  try {
    exportMultiClassSubjectToExcel({
      subjectName: activeSubjectName,
      teacherName,
      examType,
      schoolYear,
      kktp,

      // Seluruh session kelas yang sudah tersimpan
      classSessionsMap,

      // Seluruh data siswa
      allStudents: students,

      // Master kelas sekolah
      masterClasses,

      // Kelas yang dipilih guru
      selectedClassIds,
    });

    setBatchDownloadStatus(
      `Berhasil membuat 1 file Excel untuk ${selectedClassIds.length} kelas.`
    );

    setTimeout(() => {
      setBatchDownloadStatus(null);
    }, 3000);
  } catch (err) {
    console.error('Multi-class Excel export failed:', err);
    setBatchDownloadStatus(
      'Gagal membuat berkas Excel semua kelas. Silakan coba lagi.'
    );

    setTimeout(() => {
      setBatchDownloadStatus(null);
    }, 4000);
  }
};

  // ====================================================
  // RENDER 1: FORM SETUP AWAL RINGKAS (JIKA BELUM DISIAPKAN)
  // ====================================================
  if (!isConfigured) {
    const SETUP_EXAM_OPTIONS = [
      { id: 'STS1', label: 'STS 1' },
      { id: 'SAS 1', label: 'SAS 1' },
      { id: 'STS2', label: 'STS 2' },
      { id: 'SAT', label: 'SAT' },
      { id: 'US', label: 'US' },
    ];

    return (
      <div className="space-y-3 animate-[fadeIn_150ms_ease-out] font-sans text-slate-800">
        {/* Lanjut Garap yang Kemarin */}
        {availableSubjectsList.length > 0 && (
          <div className="p-3 rounded-xl bg-white border border-sky-200/80 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-6 h-6 rounded-md bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600 shrink-0">
                  <FolderOpen className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs font-semibold text-slate-900 truncate">
                  Lanjut Garap
                </span>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200 tabular-nums shrink-0">
                {availableSubjectsList.length} Mapel
              </span>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
              {availableSubjectsList.map((item) => (
                <button
                  key={item.sessionGroupKey}
                  type="button"
                  onClick={() => handleSelectExistingSubject(item)}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-sky-50/80 border border-slate-200 hover:border-sky-300 text-left transition-colors shrink-0 cursor-pointer flex items-center gap-2 group"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-900 group-hover:text-sky-700 flex items-center gap-1.5">
                      <span className="max-w-[140px] truncate">{item.subjectName}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-100/80 text-sky-800 font-semibold">
                        {item.examType}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {item.classIds.length} Kelas · {item.completedStudents}/{item.totalStudents} Siswa
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Single Clean Setup Card */}
        <div className="bg-white border border-sky-200/90 rounded-2xl p-3.5 sm:p-4 space-y-3">
          <div className="pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <h3 className="text-[13px] sm:text-sm font-bold text-slate-900">
                Mulai Analisis Guru Bidang
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-[10px] font-semibold text-sky-700">
                Guru Bidang
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Pilih mapel, jenis ujian, dan kelas yang Anda ajar.
            </p>
          </div>

          <div className="space-y-3">
            {/* 1. Mata Pelajaran & Nama Guru */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Mata Pelajaran
                  </label>
                  {teacherAssignedSubjects.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setShowAllEraporSubjects((prev) => !prev)}
                      className="text-[11px] font-medium text-sky-700 hover:text-sky-800 underline underline-offset-2 cursor-pointer"
                    >
                      {showAllEraporSubjects
                        ? `Mapel Saya (${teacherAssignedSubjects.length})`
                        : `Semua e-Rapor (${eraporCatalog.subjects.length})`}
                    </button>
                  ) : (
                    <span className="text-[11px] font-medium text-sky-700">
                      {eraporCatalog.isFromErapor ? 'e-Rapor' : 'Default'}
                    </span>
                  )}
                </div>
                <select
                  value={isCustomSubject ? '__CUSTOM__' : subjectName}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__CUSTOM__') {
                      setIsCustomSubject(true);
                    } else {
                      setIsCustomSubject(false);
                      setSubjectName(val);
                      const matchedAssign = teacherAssignedSubjects.find((s) =>
                        isSameCanonicalSubject(s.name, val)
                      );
                      if (matchedAssign && matchedAssign.classIds.length > 0) {
                        setSelectedClassIds(matchedAssign.classIds);
                        setActiveClassId(matchedAssign.classIds[0]);
                      }
                    }
                  }}
                  className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs sm:text-[13px] text-slate-900 font-semibold outline-none focus:border-sky-500 focus:bg-white cursor-pointer transition-colors"
                >
                  {setupSubjectOptions.map((subj) => (
                    <option key={`${subj.id}-${subj.name}`} value={subj.name}>
                      {subj.name}
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ Ketik Mapel Lainnya...</option>
                </select>
                {!isCustomSubject && (() => {
                  const activeOpt =
                    teacherAssignedSubjects.find((s) => isSameCanonicalSubject(s.name, subjectName)) ||
                    eraporCatalog.subjects.find((s) => isSameCanonicalSubject(s.name, subjectName));
                  const assignedMatch = teacherAssignedSubjects.find((s) =>
                    isSameCanonicalSubject(s.name, subjectName)
                  );
                  if (!activeOpt) return null;
                  return (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Kode: <strong className="font-semibold text-slate-700">{activeOpt.code}</strong>
                      {assignedMatch
                        ? ` · Penugasan (${assignedMatch.classIds.length} kelas)`
                        : ' · Daftar e-Rapor'}
                    </p>
                  );
                })()}
                {isCustomSubject && (
                  <input
                    type="text"
                    placeholder="Ketik nama mapel..."
                    value={customSubjectText}
                    onChange={(e) => setCustomSubjectText(e.target.value)}
                    className="w-full mt-1.5 h-9 bg-white border border-sky-400 rounded-xl px-3 text-xs text-slate-900 font-semibold outline-none placeholder:font-normal"
                    autoFocus
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Guru
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Ust. Ahmad Fauzi, S.Pd.I"
                  value={teacherName}
                  onChange={(e) => setTeacherName(e.target.value)}
                  className="w-full h-10 bg-slate-50 border border-slate-200 focus:border-sky-500 focus:bg-white rounded-xl px-3 text-xs sm:text-[13px] text-slate-900 font-semibold outline-none transition-colors placeholder:text-slate-400 placeholder:font-normal"
                />
              </div>
            </div>

            {/* 2. Jenis Ujian */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Jenis Ujian
                </label>
                <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                  {smartDefaults.periodLabel} · Default {smartDefaults.examType}
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {SETUP_EXAM_OPTIONS.map((exam) => {
                  const isSelected =
                    examType === exam.id ||
                    (exam.id === 'SAS 1' && (examType === 'SAS1' || examType === 'SAS'));
                  return (
                    <button
                      key={exam.id}
                      type="button"
                      onClick={() => {
                        userEditedInitialExamRef.current = true;
                        setExamType(exam.id as ExamType);
                      }}
                      className={`h-9 px-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-sky-600 border-sky-600 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-sky-50/60 hover:border-sky-300'
                      }`}
                    >
                      {exam.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    userEditedInitialExamRef.current = true;
                    setExamType('__CUSTOM__' as ExamType);
                  }}
                  className={`h-9 px-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                    examType === '__CUSTOM__'
                      ? 'bg-sky-600 border-sky-600 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  + Lainnya
                </button>
              </div>
              {examType === '__CUSTOM__' && (
                <input
                  type="text"
                  placeholder="Ketik nama ujian (mis. PH 1)..."
                  value={customExamText}
                  onChange={(e) => setCustomExamText(e.target.value)}
                  className="w-full mt-1.5 h-9 bg-white border border-sky-400 rounded-xl px-3 text-xs text-slate-900 font-semibold outline-none placeholder:font-normal"
                />
              )}
            </div>

            {/* 3. Kelas yang Diajar */}
            <div className="space-y-1.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Kelas yang Diajar ({selectedClassIds.length} Dipilih)
                </label>
                <div className="flex items-center gap-1 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleSelectPhase('ALL')}
                    className="h-6 px-2 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[10px] font-semibold text-slate-700 cursor-pointer"
                  >
                    Semua
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectPhase('FASE_A')}
                    className="h-6 px-2 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[10px] font-semibold text-slate-700 cursor-pointer"
                  >
                    1–2
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectPhase('FASE_B')}
                    className="h-6 px-2 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[10px] font-semibold text-slate-700 cursor-pointer"
                  >
                    3–4
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectPhase('FASE_C')}
                    className="h-6 px-2 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[10px] font-semibold text-slate-700 cursor-pointer"
                  >
                    5–6
                  </button>
                  {masterClasses.length > availableClassesForSchool.length && (
                    <button
                      type="button"
                      onClick={() => setShowAllClasses((prev) => !prev)}
                      className="h-6 px-2 rounded-md bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[10px] font-semibold text-emerald-700 cursor-pointer"
                    >
                      {showAllClasses ? 'Sembunyikan Kosong' : 'Semua Rombel'}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {availableClassesForSchool.map((cls) => {
                  const isSelected = selectedClassIds.includes(cls.id);
                  const count = studentCountPerClass[cls.id.toUpperCase()] || 0;
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => handleToggleClass(cls.id)}
                      className={`py-1.5 px-2 rounded-lg border flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-sky-50 border-sky-400 text-sky-900'
                          : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-1">
                        <span className="font-semibold text-xs">Kelas {cls.name}</span>
                        {isSelected && <Check className="w-3 h-3 text-sky-600 stroke-[2.5]" />}
                      </div>
                      <span className="text-[10px] text-slate-500 tabular-nums">
                        {count} Siswa
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Struktur Soal & Pengaturan Lanjutan (Collapsible) */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAdvancedSetup((v) => !v)}
                className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-slate-100/70 transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Settings2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span className="text-[11px] sm:text-xs font-semibold text-slate-700 truncate tabular-nums">
                    Soal &amp; Opsi · {pgCount} PG, {isianCount} Isian, {cCount} {cType} · KKTP {kktp}
                  </span>
                </div>
                {showAdvancedSetup ? (
                  <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                )}
              </button>

              {showAdvancedSetup && (
                <div className="px-3 pb-3 pt-2.5 border-t border-slate-200/80 space-y-2.5 bg-white">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Sekolah / Lembaga
                      </label>
                      <select
                        value={selectedSchool}
                        onChange={(e) => setSelectedSchool(e.target.value)}
                        className="w-full h-9 bg-slate-50 border border-slate-200 focus:border-emerald-500 rounded-lg px-2.5 text-xs font-semibold text-slate-900 outline-none cursor-pointer"
                      >
                        {schoolsList.map((sch) => (
                          <option key={sch} value={sch}>
                            {sch}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Tahun Pelajaran
                      </label>
                      <input
                        type="text"
                        value={schoolYear}
                        onChange={(e) => {
                          userEditedInitialYearRef.current = true;
                          setSchoolYear(e.target.value);
                        }}
                        placeholder="2026/2027"
                        className="w-full h-9 bg-slate-50 border border-slate-200 focus:border-emerald-500 rounded-lg px-2.5 text-xs font-semibold text-slate-900 outline-none tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Standar KKTP
                      </label>
                      <PillStepper
                        value={kktp}
                        onChange={setKktp}
                        min={0}
                        max={100}
                        step={5}
                        className="w-full"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-0.5">
                    <span className="text-xs font-semibold text-slate-700">
                      Struktur &amp; Bobot Soal
                    </span>
                    <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md tabular-nums">
                      Skor Maks: {maxScore}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-2.5 space-y-2">
                      <span className="text-xs font-semibold text-slate-800 block">1. Pilihan Ganda</span>
                      <div className="grid grid-cols-2 sm:grid-cols-1 gap-2">
                        <div>
                          <label className="block text-[10px] font-medium text-slate-500 mb-1">Jumlah</label>
                          <PillStepper value={pgCount} onChange={setPgCount} min={0} max={100} className="w-full" />
                        </div>
                        <div>
                          <label className="block text-[10px] font-medium text-slate-500 mb-1">Bobot / Soal</label>
                          <PillStepper value={pgWeight} onChange={setPgWeight} min={1} max={20} className="w-full" />
                        </div>
                      </div>
                    </div>

                    <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-2.5 space-y-2">
                      <span className="text-xs font-semibold text-slate-800 block">2. Isian Singkat</span>
                      <div className="grid grid-cols-2 sm:grid-cols-1 gap-2">
                        <div>
                          <label className="block text-[10px] font-medium text-slate-500 mb-1">Jumlah</label>
                          <PillStepper value={isianCount} onChange={setIsianCount} min={0} max={100} className="w-full" />
                        </div>
                        <div>
                          <label className="block text-[10px] font-medium text-slate-500 mb-1">Bobot / Soal</label>
                          <PillStepper value={isianWeight} onChange={setIsianWeight} min={1} max={20} className="w-full" />
                        </div>
                      </div>
                    </div>

                    <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800">3. Bagian C</span>
                        <select
                          value={cType}
                          onChange={(e) => setCType(e.target.value as any)}
                          className="bg-white border border-slate-200 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 outline-none cursor-pointer"
                        >
                          <option value="Uraian">Uraian</option>
                          <option value="Essay">Essay</option>
                          <option value="Menjodohkan">Menjodohkan</option>
                        </select>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-1 gap-2">
                        <div>
                          <label className="block text-[10px] font-medium text-slate-500 mb-1">Jumlah</label>
                          <PillStepper value={cCount} onChange={setCCount} min={0} max={100} className="w-full" />
                        </div>
                        <div>
                          <label className="block text-[10px] font-medium text-slate-500 mb-1">Bobot / Soal</label>
                          <PillStepper value={cWeight} onChange={setCWeight} min={1} max={50} className="w-full" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleApplyConfig}
            disabled={selectedClassIds.length === 0}
            className="w-full h-10 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 active:scale-[0.99] disabled:opacity-50 text-white font-semibold text-xs sm:text-[13px] flex items-center justify-between cursor-pointer transition-colors"
          >
            <span>Lanjut Isi Nilai ({selectedClassIds.length} Kelas)</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>
    );
  }

  // ====================================================
  // RENDER 2: WORKSPACE AKTIF GURU BIDANG (CLEAN MOCKUP DESIGN)
  // ====================================================
  const visibleClassesInList = showAllClassesInList
    ? selectedClassIds
    : selectedClassIds.slice(0, 3);

  return (
    <div className="space-y-3 animate-[fadeIn_150ms_ease-out] font-sans text-slate-800">
      {/* 1. IDENTITY CARD */}
      <div className="relative bg-white border border-sky-200/80 rounded-2xl p-3.5 sm:p-4 shadow-xs overflow-hidden">
        {/* Subtle top-right sky accent */}
        <div className="pointer-events-none absolute -top-6 -right-6 w-28 h-20 rounded-full bg-sky-100/60 blur-2xl" />

        {/* Top Row: Guru & Badge Ujian */}
        <div className="relative flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-full bg-sky-50 border border-sky-200/80 flex items-center justify-center text-sky-700 shrink-0">
              <User className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <span className="inline-block px-1.5 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-semibold leading-none">
                Guru Bidang
              </span>
              <h3 className="text-[13px] sm:text-sm font-bold text-slate-900 truncate mt-1">
                {teacherName || 'Guru Mata Pelajaran'}
              </h3>
            </div>
          </div>

          <span className="px-2 py-1 rounded-full bg-sky-50 border border-sky-200 text-[10.5px] font-semibold text-sky-800 tabular-nums shrink-0">
            {examType} · {schoolYear}
          </span>
        </div>

        {/* Bottom 2-Col Split: Mata Pelajaran & Kelas Diajar */}
        <div className="relative pt-2.5 grid grid-cols-2 divide-x divide-slate-200/80 items-center">
          <div className="flex items-center gap-2 pr-2 min-w-0">
            <div className="w-8 h-8 rounded-full bg-sky-50 border border-sky-200/80 flex items-center justify-center text-sky-700 shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="block text-[10.5px] font-medium text-slate-500 truncate leading-tight">
                Mapel
              </span>
              <span className="block text-xs sm:text-[13px] font-bold text-slate-900 truncate">
                {activeSubjectName}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 pl-3 min-w-0">
            <div className="w-8 h-8 rounded-full bg-amber-50 border border-amber-200/80 flex items-center justify-center text-amber-600 shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="block text-[10.5px] font-medium text-slate-500 truncate leading-tight">
                Kelas Diajar
              </span>
              <span className="block text-xs sm:text-[13px] font-bold text-slate-900 truncate tabular-nums">
                {selectedClassIds.length} Kelas ({totalStudentsAllClasses} Siswa)
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* COMPACT STATUS BANNER DARI PAK ZAKI */}
      {activeSubjectSubmission && (
        <div className="animate-[fadeIn_150ms_ease-out]">
          {activeSubjectSubmission.status === 'revisi' && (
            <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 space-y-2.5 shadow-2xs">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-amber-900">
                      Ada Catatan Revisi dari Pak Zaki ({activeSubjectSubmission.className})
                    </p>
                    <p className="text-xs text-slate-700 mt-0.5 leading-relaxed">
                      "{activeSubjectSubmission.adminNote || 'Cek lagi nilai siswa yang masih kosong ya.'}"
                    </p>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setIsChatModalOpen(true)}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-amber-100/60 border border-amber-300 text-amber-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Chat {activeSubjectSubmission.messages?.length ? `(${activeSubjectSubmission.messages.length})` : ''}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSendTargetMode('single');
                    setIsSendToPakZakiOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Kirim Ulang</span>
                </button>
              </div>
            </div>
          )}

          {activeSubjectSubmission.status === 'telah_diprint' && (
            <div className="bg-cyan-50 border border-cyan-200 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Printer className="w-4 h-4 text-cyan-700 shrink-0" />
                <span className="text-xs font-bold text-cyan-900 truncate">
                  Sudah Diprint Pak Zaki
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsChatModalOpen(true)}
                className="px-2.5 py-1 rounded-lg bg-white border border-cyan-200 text-cyan-800 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <MessageSquare className="w-3 h-3" />
                <span>Chat</span>
              </button>
            </div>
          )}

          {activeSubjectSubmission.status === 'disetujui' && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="text-xs font-bold text-emerald-900 truncate">
                  Sudah Disetujui Pak Zaki
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsChatModalOpen(true)}
                className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-emerald-800 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <MessageSquare className="w-3 h-3" />
                <span>Chat</span>
              </button>
            </div>
          )}

          {activeSubjectSubmission.status === 'menunggu' && (
            <div className="bg-sky-50 border border-sky-200 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Clock3 className="w-4 h-4 text-sky-700 shrink-0" />
                <span className="text-xs font-bold text-sky-900 truncate">
                  Lagi Dicek Pak Zaki
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsChatModalOpen(true)}
                className="px-2.5 py-1 rounded-lg bg-white border border-sky-200 text-sky-800 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <MessageSquare className="w-3 h-3" />
                <span>Chat</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* 2. PRIMARY ACTIONS: 2 TOMBOL SEJAJAR DALAM 1 BARIS */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleOpenAddClassModal}
          className="w-full min-h-[46px] sm:min-h-[52px] py-2 px-2.5 sm:px-3.5 rounded-xl sm:rounded-2xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-700 hover:to-indigo-700 active:scale-[0.99] text-white flex items-center justify-between gap-1.5 sm:gap-2.5 shadow-sm cursor-pointer transition-all"
        >
          <div className="flex items-center gap-2 min-w-0 text-left">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-white/20 border border-white/25 flex items-center justify-center shrink-0">
              <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white" />
            </div>
            <div className="min-w-0">
              <span className="block text-[11.5px] sm:text-[13px] font-bold tracking-tight leading-tight truncate">
                Tambah Kelas
              </span>
              <span className="hidden sm:block text-[10px] font-medium text-sky-100 leading-tight truncate mt-0.5">
                Tambahkan kelas yang diajar
              </span>
            </div>
          </div>
          <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-white/85 hidden sm:block" />
        </button>

        <button
          type="button"
          onClick={() => setDownloadChoiceOpen(true)}
          className="w-full min-h-[46px] sm:min-h-[52px] py-2 px-2.5 sm:px-3.5 rounded-xl sm:rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 active:scale-[0.99] text-white flex items-center justify-between gap-1.5 sm:gap-2.5 shadow-sm cursor-pointer transition-all"
          title="Unduh file Excel hasil analisis agar arsip aman di perangkat Anda"
        >
          <div className="flex items-center gap-2 min-w-0 text-left">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-white/20 border border-white/25 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white" />
            </div>
            <div className="min-w-0">
              <span className="block text-[11.5px] sm:text-[13px] font-bold tracking-tight leading-tight truncate">
                <span className="sm:hidden">Unduh Excel</span>
                <span className="hidden sm:inline">Unduh File Excel (.xlsx)</span>
              </span>
              <span className="hidden sm:block text-[10px] font-medium text-amber-100 leading-tight truncate mt-0.5">
                Simpan cadangan ke perangkat
              </span>
            </div>
          </div>
          <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-white/85 hidden sm:block" />
        </button>
      </div>

      {/* 3. 3-COLUMN QUICK ACTION ROW */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => {
            const currentCls = masterClasses.find(
              (c) => c.id.toLowerCase() === activeClassId.toLowerCase()
            );
            onOpenImport({
              callerMode: 'GURU_BIDANG',
              targetClassId: activeClassId,
              targetClassName: currentCls?.name || activeClassId,
              targetSubjectName: activeSubjectName || subjectName,
              targetClassSession: activeClassSession,
            });
          }}
          className="py-2.5 px-1.5 sm:px-2.5 rounded-xl bg-sky-50/70 hover:bg-sky-100/70 border border-sky-200/90 active:scale-[0.98] text-slate-800 flex flex-col items-center justify-center gap-1 text-center transition-all cursor-pointer"
          title="Buka file Excel nilai untuk kelas ini"
        >
          <FolderUp className="w-4 h-4 text-sky-700" />
          <span className="text-[11px] font-semibold leading-tight truncate max-w-full">
            Buka Excel
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSendChoiceOpen(true)}
          className="py-2.5 px-1.5 sm:px-2.5 rounded-xl bg-sky-50/70 hover:bg-sky-100/70 border border-sky-200/90 active:scale-[0.98] text-slate-800 flex flex-col items-center justify-center gap-1 text-center transition-all cursor-pointer"
          title="Kirim hasil analisis ke Pak Zaki"
        >
          <Send className="w-4 h-4 text-sky-700" />
          <span className="text-[11px] font-semibold leading-tight truncate max-w-full">
            Kirim Admin
          </span>
        </button>

        <button
          type="button"
          onClick={handleGenerateTransferCodeForActiveClass}
          disabled={isGeneratingCode}
          className="py-2.5 px-1.5 sm:px-2.5 rounded-xl bg-sky-50/70 hover:bg-sky-100/70 border border-sky-200/90 active:scale-[0.98] text-slate-800 flex flex-col items-center justify-center gap-1 text-center transition-all cursor-pointer disabled:opacity-50"
          title="Buat kode 6-digit untuk pindah HP/laptop"
        >
          <ArrowRightLeft className="w-4 h-4 text-sky-700" />
          <span className="text-[11px] font-semibold leading-tight truncate max-w-full">
            {isGeneratingCode ? 'Bentar...' : 'Pindah HP'}
          </span>
        </button>
      </div>

      {batchDownloadStatus && (
        <div className="text-[11px] font-semibold text-sky-900 bg-sky-50 border border-sky-200 px-3 py-2 rounded-xl">
          {batchDownloadStatus}
        </div>
      )}

      {/* 4. 2-COLUMN SECONDARY ACTION ROW */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            if (activeClassSession && activeSubjectInSession) {
              onOpenSubjectStats(activeClassSession, activeSubjectInSession);
            }
          }}
          className="h-10 px-3 rounded-xl bg-[#FFF9EC] hover:bg-[#FFF2D6] border border-[#FBE3B3] active:scale-[0.98] text-slate-900 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
        >
          <BarChart3 className="w-4 h-4 text-amber-600 shrink-0" />
          <span className="truncate">Rekap Mapel</span>
        </button>

        <button
          type="button"
          onClick={() => setShowWorkspaceSettingsModal(true)}
          className="h-10 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 active:scale-[0.98] text-slate-900 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
        >
          <Settings2 className="w-4 h-4 text-slate-600 shrink-0" />
          <span className="truncate">Atur Mapel &amp; Soal</span>
        </button>
      </div>

      {/* 5. BOTTOM EXPANDABLE LIST CARD: DAFTAR KELAS YANG ANDA AJAR */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 sm:p-4 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[13px] sm:text-sm font-bold text-slate-900">
            Daftar Kelas yang Anda Ajar
          </h3>
          <span className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-700 text-[11px] font-semibold tabular-nums shrink-0">
            {selectedClassIds.length} Kelas
          </span>
        </div>

        <div className="space-y-2">
          {visibleClassesInList.map((cId) => {
            const session = classSessionsMap[cId.toLowerCase()];
            const clsStudents = students.filter(
              (s) =>
                s.classId.toLowerCase() === cId.toLowerCase() &&
                (!selectedSchool ||
                  (s.schoolName || DEFAULT_SCHOOL_NAME).toLowerCase() ===
                    selectedSchool.toLowerCase())
            );
            const subj = session ? findBestSubjectInSession(session, activeSubjectName) : null;
            const completedCount = subj ? Object.keys(subj.studentResults || {}).length : 0;
            const totalCount = clsStudents.length;
            const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
            const isCompleted = totalCount > 0 && completedCount >= totalCount;
            const isActive = activeClassId === cId;
            const waliKelas = masterClasses.find((c) => c.id === cId)?.waliKelas;

            return (
              <button
                key={cId}
                type="button"
                onClick={() => handleOpenClassDirect(cId)}
                className={`w-full text-left rounded-xl border p-3 flex items-center justify-between gap-2.5 transition-all cursor-pointer ${
                  isCompleted
                    ? 'bg-[#F1FBF6] border-[#BBEAD2] hover:border-emerald-400'
                    : isActive
                    ? 'bg-sky-50/60 border-sky-400'
                    : 'bg-white border-slate-200 hover:border-sky-300 hover:bg-slate-50/70'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs sm:text-[13px] font-bold text-slate-900 truncate">
                      Kelas {cId}
                    </span>
                    {isActive && (
                      <span className="px-1.5 py-0.5 rounded-md bg-sky-100 text-sky-800 text-[10px] font-semibold shrink-0 leading-none">
                        Aktif
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5 tabular-nums">
                    {waliKelas ? `Wali: ${waliKelas} · ` : ''}
                    {totalCount} Siswa
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isCompleted ? (
                    <span className="px-2 py-0.5 rounded-full bg-[#D8F5E5] text-[#047857] text-[11px] font-semibold inline-flex items-center gap-1">
                      <Check className="w-3 h-3 stroke-[2.5]" />
                      <span>Selesai</span>
                    </span>
                  ) : (
                    <div className="text-right space-y-1">
                      <span className="block text-[11px] font-bold text-slate-700 tabular-nums">
                        {completedCount} / {totalCount} ({percent}%)
                      </span>
                      <div className="w-16 sm:w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-sky-600 rounded-full transition-all"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>
                  )}
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </div>
              </button>
            );
          })}
        </div>

        {selectedClassIds.length > 3 && (
          <button
            type="button"
            onClick={() => setShowAllClassesInList((prev) => !prev)}
            className="w-full py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer transition-all"
          >
            <span>
              {showAllClassesInList
                ? 'Tutup Sebagian'
                : `Lihat Semua Kelas (${selectedClassIds.length})`}
            </span>
            {showAllClassesInList ? (
              <ChevronUp className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            )}
          </button>
        )}

        {/* Footer Aksi Bawah: Pindah / Tambah Mapel Lain (tanpa duplikasi Tambah Kelas) */}
        <div className="pt-1">
          <button
            type="button"
            onClick={handleOpenAddSubjectModal}
            className="w-full py-2.5 px-4 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-[0.99]"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Tambah Mapel Baru</span>
          </button>
        </div>
      </div>

      {typeof document !== 'undefined' &&
        createPortal(
          <>
            {/* MODAL PILIH DOWNLOAD (1 KELAS VS SEMUA KELAS) */}
            {downloadChoiceOpen && (
              <div
                className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-none sm:backdrop-blur-sm animate-[fadeIn_150ms_ease-out] font-sans"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setDownloadChoiceOpen(false);
                }}
              >
                <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl sm:rounded-3xl p-5 sm:p-6 shadow-xl space-y-3.5 max-h-[88dvh] overflow-y-auto overscroll-contain">
                  <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                    <h3 className="text-base font-bold text-slate-900">
                      Download Berkas Excel
                    </h3>
                    <button
                      type="button"
                      onClick={() => setDownloadChoiceOpen(false)}
                      className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setDownloadChoiceOpen(false);
                        handleExportActiveClass();
                      }}
                      className="w-full p-3.5 rounded-2xl bg-emerald-50/70 hover:bg-emerald-50 border border-emerald-200 text-left flex items-center justify-between gap-3 cursor-pointer transition-all"
                    >
                      <div>
                        <span className="block text-sm font-bold text-slate-900">
                          Download Kelas {activeClassId}
                        </span>
                        <span className="block text-xs text-slate-500">
                          Unduh lembar analisis khusus Kelas {activeClassId}
                        </span>
                      </div>
                      <Download className="w-4 h-4 text-emerald-700 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setDownloadChoiceOpen(false);
                        handleExportAllClasses();
                      }}
                      className="w-full p-3.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-left flex items-center justify-between gap-3 cursor-pointer transition-all"
                    >
                      <div>
                        <span className="block text-sm font-bold text-slate-900">
                          Download Semua Kelas ({selectedClassIds.length} Rombel)
                        </span>
                        <span className="block text-xs text-slate-500">
                          Gabungkan seluruh kelas ke dalam 1 file Excel multi-sheet
                        </span>
                      </div>
                      <Download className="w-4 h-4 text-slate-600 shrink-0" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* MODAL PILIH KIRIM KE PAK ZAKI (1 KELAS VS SEMUA KELAS) */}
            {sendChoiceOpen && (
              <div
                className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-none sm:backdrop-blur-sm animate-[fadeIn_150ms_ease-out] font-sans"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setSendChoiceOpen(false);
                }}
              >
                <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl sm:rounded-3xl p-5 sm:p-6 shadow-xl space-y-3.5 max-h-[88dvh] overflow-y-auto overscroll-contain">
                  <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                    <h3 className="text-base font-bold text-slate-900">
                      Kirim ke Pak Zaki
                    </h3>
                    <button
                      type="button"
                      onClick={() => setSendChoiceOpen(false)}
                      className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSendChoiceOpen(false);
                        setSendTargetMode('single');
                        setIsSendToPakZakiOpen(true);
                      }}
                      className="w-full p-3.5 rounded-2xl bg-emerald-50/70 hover:bg-emerald-50 border border-emerald-200 text-left flex items-center justify-between gap-3 cursor-pointer transition-all"
                    >
                      <div>
                        <span className="block text-sm font-bold text-slate-900">
                          Kirim Kelas {activeClassId}
                        </span>
                        <span className="block text-xs text-slate-500">
                          Setorkan hasil analisis Kelas {activeClassId} saja
                        </span>
                      </div>
                      <Send className="w-4 h-4 text-emerald-700 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSendChoiceOpen(false);
                        setSendTargetMode('all');
                        setIsSendToPakZakiOpen(true);
                      }}
                      className="w-full p-3.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-left flex items-center justify-between gap-3 cursor-pointer transition-all"
                    >
                      <div>
                        <span className="block text-sm font-bold text-slate-900">
                          Kirim Semua Kelas ({selectedClassIds.length} Rombel)
                        </span>
                        <span className="block text-xs text-slate-500">
                          Setorkan seluruh rombel untuk {activeSubjectName}
                        </span>
                      </div>
                      <Send className="w-4 h-4 text-slate-600 shrink-0" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* MODAL PENGATURAN SESI GURU BIDANG */}
            {showWorkspaceSettingsModal && (
              <div
                className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-none sm:backdrop-blur-sm animate-[fadeIn_150ms_ease-out] font-sans"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setShowWorkspaceSettingsModal(false);
                }}
              >
                <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl sm:rounded-3xl p-5 sm:p-6 shadow-xl space-y-3.5 max-h-[88dvh] overflow-y-auto overscroll-contain">
                  <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-900">
                        Atur Mapel &amp; Soal
                      </h3>
                      <p className="text-xs text-slate-500 truncate">
                        {activeSubjectName} · {examType} · KKTP {kktp}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowWorkspaceSettingsModal(false)}
                      className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowWorkspaceSettingsModal(false);
                        setIsEditModalOpen(true);
                      }}
                      className="w-full p-3.5 rounded-2xl bg-sky-50/70 hover:bg-sky-50 border border-sky-200 text-left flex items-center justify-between gap-3 cursor-pointer transition-all"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Settings2 className="w-4 h-4 text-sky-700 shrink-0" />
                        <div className="min-w-0">
                          <span className="block text-sm font-semibold text-slate-900">
                            Ubah Soal, Bobot &amp; KKTP
                          </span>
                          <span className="block text-xs text-slate-600 truncate tabular-nums">
                            {pgCount} PG (×{pgWeight}) · {isianCount} Isian (×{isianWeight}) · {cCount} {cType} (×{cWeight}) · KKTP {kktp}
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowWorkspaceSettingsModal(false);
                        handleOpenAddSubjectModal();
                      }}
                      className="w-full p-3.5 rounded-2xl bg-indigo-50/70 hover:bg-indigo-50 border border-indigo-200 text-left flex items-center justify-between gap-3 cursor-pointer transition-all"
                    >
                      <div className="flex items-center gap-3">
                        <Plus className="w-4 h-4 text-indigo-700 shrink-0" />
                        <div>
                          <span className="block text-sm font-semibold text-slate-900">
                            Tambah Mapel / Ujian Lain
                          </span>
                          <span className="block text-xs text-slate-500">
                            Buat analisis baru tanpa menimpa yang ini
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowWorkspaceSettingsModal(false);
                        setShowSwitchSessionModal(true);
                      }}
                      className="w-full p-3.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-left flex items-center justify-between gap-3 cursor-pointer transition-all"
                    >
                      <div className="flex items-center gap-3">
                        <RotateCcw className="w-4 h-4 text-slate-600 shrink-0" />
                        <div>
                          <span className="block text-sm font-semibold text-slate-900">
                            Pindah ke Mapel Lain
                          </span>
                          <span className="block text-xs text-slate-500">
                            Buka mapel atau ujian lain yang sudah disimpan
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowWorkspaceSettingsModal(false);
                        setShowDeleteSessionModal(true);
                      }}
                      className="w-full p-3.5 rounded-2xl bg-rose-50/60 hover:bg-rose-50 border border-rose-200 text-left flex items-center justify-between gap-3 cursor-pointer transition-all"
                    >
                      <div className="flex items-center gap-3">
                        <Trash2 className="w-4 h-4 text-rose-600 shrink-0" />
                        <div>
                          <span className="block text-sm font-bold text-rose-800">
                            Hapus Mapel Ini
                          </span>
                          <span className="block text-xs text-rose-600/80">
                            Hapus {activeSubjectName} ({examType}) dari HP/laptop ini
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-rose-400" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Modal 1: Edit Konfigurasi & Atur Bobot Soal */}
            {isEditModalOpen && (
              <div
                className="fixed inset-0 z-[70] flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/60 backdrop-blur-none sm:backdrop-blur-xs animate-[fadeIn_150ms_ease-out] font-sans"
                onMouseDown={(e) => {
                  if (e.target === e.currentTarget) setIsEditModalOpen(false);
                }}
              >
                <div className="w-full max-w-3xl bg-white border border-slate-200/90 rounded-2xl sm:rounded-3xl shadow-xl text-slate-800 max-h-[90dvh] flex flex-col overflow-hidden">
                  <div className="px-4 sm:px-7 py-3.5 sm:py-4 border-b border-slate-200 bg-white flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-600 shadow-2xs shrink-0">
                        <Settings2 className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-slate-900 truncate">
                          Ubah Konfigurasi & Atur Bobot Soal
                        </h3>
                        <p className="text-xs text-slate-500 truncate">
                          Mata Pelajaran: <span className="text-indigo-700 font-semibold">{activeSubjectName}</span>
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsEditModalOpen(false)}
                      className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer transition-all shrink-0"
                    >
                      ✕
                    </button>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-7 space-y-4">
              {/* Info Pengampu & Ujian */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nama Guru Pengampu
                  </label>
                  <input
                    type="text"
                    value={teacherName}
                    onChange={(e) => setTeacherName(e.target.value)}
                    placeholder="Contoh: Ust. Ahmad Fauzi, S.Pd.I"
                    className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-slate-800 font-bold outline-none transition-all shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Standar KKTP / KKM
                  </label>
                  <PillStepper
                    value={kktp}
                    onChange={setKktp}
                    min={0}
                    max={100}
                    step={5}
                    className="w-full"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Jenis Ujian
                  </label>
                  <select
                    value={['STS1', 'SAS 1', 'STS2', 'SAT', 'US'].includes(examType) ? examType : '__CUSTOM__'}
                    onChange={(e) => {
                      if (e.target.value === '__CUSTOM__') {
                        setExamType('__CUSTOM__' as ExamType);
                      } else {
                        setExamType(e.target.value as ExamType);
                      }
                    }}
                    className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-slate-800 font-bold outline-none cursor-pointer transition-all shadow-2xs"
                  >
                    <option value="STS1">STS 1 (Sumatif Tengah Smt 1)</option>
                    <option value="SAS 1">SAS 1 (Sumatif Akhir Smt 1)</option>
                    <option value="STS2">STS 2 (Sumatif Tengah Smt 2)</option>
                    <option value="SAT">SAT (Sumatif Akhir Tahun)</option>
                    <option value="US">US (Ujian Sekolah)</option>
                    <option value="__CUSTOM__">+ Jenis Ujian Lainnya...</option>
                  </select>
                  {examType === '__CUSTOM__' && (
                    <input
                      type="text"
                      placeholder="Ketik nama ujian (mis. PH 1)..."
                      value={customExamText}
                      onChange={(e) => setCustomExamText(e.target.value)}
                      className="w-full mt-2 bg-white border border-indigo-300 rounded-xl px-3.5 py-2 text-base sm:text-xs text-slate-800 font-bold outline-none focus:border-indigo-500 shadow-2xs"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tahun Pelajaran
                  </label>
                  <input
                    type="text"
                    value={schoolYear}
                    onChange={(e) => setSchoolYear(e.target.value)}
                    placeholder="2026/2027"
                    className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-slate-800 font-bold outline-none transition-all shadow-2xs tabular-nums"
                  />
                </div>
              </div>

              {/* Konfigurasi Bobot & Jumlah Soal */}
              <div className="bg-slate-50/70 border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-2xs">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h4 className="text-xs font-bold text-indigo-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-indigo-600" />
                    Pengaturan Bobot & Jumlah Butir Soal
                  </h4>
                  <span className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-lg shadow-2xs">
                    Total Skor Maksimal: {maxScore}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  {/* PG */}
                  <div className="bg-white border border-slate-200/80 rounded-xl p-3 flex flex-col justify-between space-y-2.5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">1. Pilihan Ganda</span>
                      <span className="text-[10px] font-bold text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-md">
                        PG
                      </span>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                        Jumlah Soal PG
                      </label>
                      <PillStepper
                        value={pgCount}
                        onChange={setPgCount}
                        min={0}
                        max={100}
                        className="w-full"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                        Bobot per Nomor
                      </label>
                      <PillStepper
                        value={pgWeight}
                        onChange={setPgWeight}
                        min={1}
                        max={20}
                        className="w-full"
                      />
                    </div>
                  </div>

                  {/* Isian */}
                  <div className="bg-white border border-slate-200/80 rounded-xl p-3 flex flex-col justify-between space-y-2.5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">2. Isian Singkat</span>
                      <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                        IS
                      </span>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                        Jumlah Soal Isian
                      </label>
                      <PillStepper
                        value={isianCount}
                        onChange={setIsianCount}
                        min={0}
                        max={100}
                        className="w-full"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                        Bobot per Nomor
                      </label>
                      <PillStepper
                        value={isianWeight}
                        onChange={setIsianWeight}
                        min={1}
                        max={20}
                        className="w-full"
                      />
                    </div>
                  </div>

                  {/* Bagian C */}
                  <div className="bg-white border border-slate-200/80 rounded-xl p-3 flex flex-col justify-between space-y-2.5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">3. Bagian C</span>
                      <span className="text-[10px] font-bold text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-md">
                        {cType}
                      </span>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                        Jenis Bagian C
                      </label>
                      <select
                        value={cType}
                        onChange={(e) => setCType(e.target.value as any)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-bold outline-none cursor-pointer focus:bg-white focus:border-indigo-500"
                      >
                        <option value="Uraian">Uraian</option>
                        <option value="Essay">Essay</option>
                        <option value="Menjodohkan">Menjodohkan</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                        Jumlah Soal {cType}
                      </label>
                      <PillStepper
                        value={cCount}
                        onChange={setCCount}
                        min={0}
                        max={100}
                        className="w-full"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                        Bobot Maks. per Soal
                      </label>
                      <PillStepper
                        value={cWeight}
                        onChange={setCWeight}
                        min={1}
                        max={50}
                        className="w-full"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Daftar Kelas yang Diampu */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Daftar Kelas yang Diampu ({selectedClassIds.length} Terpilih)
                  </label>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleSelectPhase('ALL')}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[10.5px] font-bold text-slate-700 cursor-pointer transition-all shadow-2xs"
                    >
                      Semua
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectPhase('FASE_A')}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[10.5px] font-bold text-slate-700 cursor-pointer transition-all shadow-2xs"
                    >
                      Kelas 1-2
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectPhase('FASE_B')}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[10.5px] font-bold text-slate-700 cursor-pointer transition-all shadow-2xs"
                    >
                      Kelas 3-4
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectPhase('FASE_C')}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[10.5px] font-bold text-slate-700 cursor-pointer transition-all shadow-2xs"
                    >
                      Kelas 5-6
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {masterClasses.map((cls) => {
                    const isSelected = selectedClassIds.includes(cls.id);
                    return (
                      <button
                        key={cls.id}
                        type="button"
                        onClick={() => handleToggleClass(cls.id)}
                        className={`p-2 rounded-xl border text-center transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-indigo-50 border-indigo-300 text-indigo-900 font-bold shadow-2xs'
                            : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-600 shadow-2xs'
                        }`}
                      >
                        <span className="text-xs">Kelas {cls.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="px-4 sm:px-7 py-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-slate-50/90 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-xs cursor-pointer transition-all shadow-2xs"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleApplyConfig}
                className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white font-bold text-xs cursor-pointer shadow-sm transition-all flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4 text-white" />
                <span>Simpan & Terapkan Perubahan</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Konfirmasi Hapus Sesi */}
      {showDeleteSessionModal && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-none sm:backdrop-blur-sm animate-[fadeIn_150ms_ease-out] font-sans"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setShowDeleteSessionModal(false);
            }
          }}
        >
          <div className="w-full max-w-md bg-white border border-rose-200 rounded-2xl sm:rounded-3xl p-5 sm:p-6 shadow-xl text-slate-800">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0 shadow-2xs">
                <AlertCircle className="w-5 h-5 text-rose-600" />
              </div>

              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Hapus Sesi Analisis?
                </h3>

                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  Sesi{' '}
                  <span className="text-slate-900 font-bold">
                    {activeSubjectName}
                  </span>{' '}
                  untuk{' '}
                  <span className="text-slate-900 font-bold">
                    {selectedClassIds.length} kelas
                  </span>{' '}
                  akan dihapus dari aplikasi.
                </p>
              </div>
            </div>

            <div className="mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 shadow-2xs">
              <p className="text-[11px] text-amber-800 leading-relaxed font-medium">
                Pastikan Anda sudah menyimpan file Excel hasil analisis.
                Setelah sesi dihapus, data yang tersimpan di aplikasi
                tidak dapat dipulihkan kecuali dari file Excel.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 mt-5">
              <button
                type="button"
                onClick={() => setShowDeleteSessionModal(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 font-bold text-xs cursor-pointer transition-all shadow-2xs"
              >
                Batal
              </button>

              <button
                type="button"
                onClick={handleDeleteCurrentSession}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs cursor-pointer transition-all flex items-center gap-1.5 shadow-sm"
              >
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Ya, Hapus Sesi</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Ganti Sesi / Pilih Mata Pelajaran & Ujian Lain */}
      {showSwitchSessionModal && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/60 backdrop-blur-none sm:backdrop-blur-xs animate-[fadeIn_150ms_ease-out] font-sans"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowSwitchSessionModal(false);
          }}
        >
          <div className="w-full max-w-xl bg-white border border-slate-200/90 rounded-2xl sm:rounded-3xl shadow-xl text-slate-800 max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 bg-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600 shadow-2xs shrink-0">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 truncate">
                    Pindah Mapel / Ujian
                  </h3>
                  <p className="text-xs text-slate-500 truncate">
                    Pilih mapel yang mau dilanjutkan atau buat baru
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSwitchSessionModal(false)}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer transition-all shrink-0"
                title="Tutup"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
              {/* Banner Keamanan Data */}
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 shadow-2xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <p className="text-[11.5px] text-emerald-800 leading-relaxed font-medium">
                  Tenang, nilai setiap ujian <strong>disimpan terpisah</strong>. Membuat analisis SAS 1 atau STS 2 tidak menimpa nilai ujian sebelumnya.
                </p>
              </div>

              {/* List Mata Pelajaran & Jenis Ujian yang Tersimpan */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Sesi Mapel &amp; Ujian Tersedia ({availableSubjectsList.length})
                  </label>
                </div>

                {availableSubjectsList.length > 0 ? (
                  <div className="space-y-2">
                    {availableSubjectsList.map((item) => {
                      const isCurrent =
                        isSameCanonicalSubject(item.subjectName, activeSubjectName) &&
                        normalizeExamTypeKey(item.examType) === normalizeExamTypeKey(examType) &&
                        normalizeSchoolYearKey(item.schoolYear) === normalizeSchoolYearKey(schoolYear);
                      return (
                        <div
                          key={item.sessionGroupKey}
                          className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
                            isCurrent
                              ? 'bg-indigo-50/80 border-indigo-300 ring-1 ring-indigo-200 shadow-2xs'
                              : 'bg-white hover:bg-slate-50 border-slate-200 shadow-2xs'
                          }`}
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-sm text-slate-900 truncate">
                                {item.subjectName}
                              </span>
                              <span className="text-[10.5px] font-semibold bg-purple-50 text-purple-700 border border-purple-200 px-2 py-0.5 rounded-md tabular-nums">
                                {item.examType}
                              </span>
                              <span className="text-[10.5px] font-semibold bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded-md tabular-nums">
                                TP {item.schoolYear}
                              </span>
                              {isCurrent && (
                                <span className="text-[10.5px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200 px-2 py-0.5 rounded-full">
                                  Sedang Aktif
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
                              {item.teacherName && (
                                <span className="text-amber-700 font-semibold truncate max-w-[140px]">
                                  {item.teacherName}
                                </span>
                              )}
                              {item.teacherName && <span>•</span>}
                              <span>{item.classIds.length} Rombel ({item.classIds.join(', ')})</span>
                              <span>•</span>
                              <span className="text-sky-700 font-semibold">
                                {item.completedStudents}/{item.totalStudents} Terisi
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSubjectToDelete(item);
                              }}
                              className="p-2 rounded-xl text-rose-500 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200/90 active:scale-95 transition-all cursor-pointer shadow-2xs"
                              title={`Hapus sesi ${item.subjectName} (${item.examType})`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>

                            {!isCurrent ? (
                              <button
                                type="button"
                                onClick={() => handleSelectExistingSubject(item)}
                                className="px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 font-bold text-xs transition-all cursor-pointer shrink-0 shadow-2xs flex items-center gap-1"
                              >
                                <span>Buka Sesi Ini</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <span className="text-xs text-indigo-700 font-bold shrink-0 px-2.5 py-1.5 rounded-lg bg-indigo-100/70">
                                Aktif
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
                    Belum ada riwayat mata pelajaran lain yang tersimpan.
                  </div>
                )}
              </div>

              {/* Opsi Buat / Setup Baru */}
              <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-2xs">
                <div>
                  <h4 className="text-xs font-bold text-sky-900">
                    Ingin Membuat Sesi Ujian / Mapel Baru?
                  </h4>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Pilih mapel &amp; jenis ujian baru (misal SAS 1, STS 2, SAT) tanpa menghapus sesi yang lama.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleStartNewSubjectSetup}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs cursor-pointer transition-all shrink-0 flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5 text-white" />
                  <span>+ Setup Mapel / Ujian Baru</span>
                </button>
              </div>
            </div>

            <div className="px-4 sm:px-6 py-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-slate-50/90 border-t border-slate-200 flex items-center justify-end shrink-0">
              <button
                type="button"
                onClick={() => setShowSwitchSessionModal(false)}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-xs cursor-pointer transition-all shadow-2xs"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Konfirmasi Hapus Sesi Mata Pelajaran dari Modal Ganti Sesi */}
      {subjectToDelete && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-none sm:backdrop-blur-sm animate-[fadeIn_150ms_ease-out] font-sans"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSubjectToDelete(null);
          }}
        >
          <div className="w-full max-w-md bg-white border border-rose-200 rounded-2xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl text-slate-800 space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0 shadow-2xs">
                <AlertCircle className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Hapus Sesi Mapel {subjectToDelete.subjectName}?
                </h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Seluruh data konfigurasi butir soal dan{' '}
                  <strong className="text-slate-900 font-bold">
                    {subjectToDelete.completedStudents} nilai siswa
                  </strong>{' '}
                  pada mata pelajaran ini di{' '}
                  <strong className="text-slate-900 font-bold">
                    {subjectToDelete.classIds.length} rombel kelas ({subjectToDelete.classIds.join(', ')})
                  </strong>{' '}
                  akan dihapus permanen dari browser lokal.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 font-medium leading-relaxed">
              Pastikan Anda sudah mengunduh file Excel sebelum menghapus sesi.
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setSubjectToDelete(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 font-bold text-xs cursor-pointer transition-all shadow-2xs"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleConfirmDeleteSubject(subjectToDelete)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 active:scale-95 text-white font-bold text-xs cursor-pointer transition-all flex items-center gap-1.5 shadow-sm"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Ya, Hapus Sesi Mapel</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Kirim ke Pak Zaki */}
      <SendToPakZakiModal
        isOpen={isSendToPakZakiOpen}
        onClose={() => setIsSendToPakZakiOpen(false)}
        submissionType={sendTargetMode === 'all' ? 'multi_class' : 'single_class'}
        subjectName={activeSubjectName}
        classId={sendTargetMode === 'all' ? selectedClassIds.join(', ') : activeClassId}
        className={
          sendTargetMode === 'all'
            ? selectedClassIds.map((c) => `Kelas ${c}`).join(', ')
            : `Kelas ${activeClassId}`
        }
        examType={examType}
        schoolYear={schoolYear}
        teacherName={teacherName}
        kktp={kktp}
        totalStudents={
          sendTargetMode === 'all'
            ? students.filter((s) => selectedClassIds.map((c) => c.toLowerCase()).includes(s.classId.toLowerCase())).length
            : activeClassStudents.length
        }
        completedStudents={
          sendTargetMode === 'all'
            ? Object.values(classSessionsMap).reduce((acc, sess) => {
                const subj = sess ? findBestSubjectInSession(sess, activeSubjectName) : null;
                return acc + (subj ? Object.keys(subj.studentResults || {}).length : 0);
              }, 0)
            : (activeStats?.completedStudents || 0)
        }
        passedStudents={activeStats?.passedCount}
        averageGrade={activeStats ? Math.round(activeStats.averageGrade) : undefined}
        payload={
          sendTargetMode === 'all'
            ? {
                mode: 'multi_class',
                subjectName: activeSubjectName,
                teacherName,
                examType,
                schoolYear,
                kktp,
                classSessionsMap,
                selectedClassIds,
                allStudents: students,
                masterClasses,
              }
            : {
                mode: 'single_class',
                activeClassSession,
                activeSubjectInSession,
                activeClassStudents,
              }
        }
      />

      {/* Analysis Submission Chat / Discussion Modal */}
      {activeSubjectSubmission && (
        <AnalysisSubmissionChatModal
          isOpen={isChatModalOpen}
          onClose={() => setIsChatModalOpen(false)}
          submission={activeSubjectSubmission}
          currentUserRole="guru"
          currentUserName={getActiveTeacherSession()?.name || teacherName || 'Guru Mata Pelajaran'}
        />
      )}

      {/* Modal: Tambah Mata Pelajaran / Sesi Ujian Baru (Tanpa Ganti Sesi & Tanpa Hilang Data) */}
      {isAddSubjectModalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/60 backdrop-blur-none sm:backdrop-blur-xs animate-[fadeIn_150ms_ease-out] font-sans"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIsAddSubjectModalOpen(false);
          }}
        >
          <div className="w-full max-w-3xl bg-white border border-slate-200/90 rounded-2xl sm:rounded-3xl shadow-xl text-slate-800 max-h-[90dvh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-4 sm:px-7 py-3.5 sm:py-4 border-b border-slate-200 bg-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shadow-2xs shrink-0">
                  <Plus className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 truncate">
                    Tambah Mapel / Sesi Ujian Baru
                  </h3>
                  <p className="text-xs text-slate-500 truncate">
                    Sesi saat ini ({activeSubjectName} · {examType}) tetap tersimpan aman
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddSubjectModalOpen(false)}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer transition-all shrink-0"
              >
                ✕
              </button>
            </div>

            {/* Modal Form */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-7 space-y-4">
              {/* Pilihan Mapel */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Pilih Mata Pelajaran (e-Rapor)
                  </label>
                  {teacherAssignedSubjects.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setNewSubjShowAllErapor((prev) => !prev)}
                      className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 underline underline-offset-2 cursor-pointer"
                    >
                      {newSubjShowAllErapor
                        ? `Hanya Mapel Saya (${teacherAssignedSubjects.length})`
                        : `Lihat Semua Mapel e-Rapor (${eraporCatalog.subjects.length})`}
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <select
                      value={newSubjIsCustom ? 'CUSTOM' : newSubjName}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === 'CUSTOM') {
                          setNewSubjIsCustom(true);
                        } else {
                          setNewSubjIsCustom(false);
                          setNewSubjName(val);
                          const matchedAssign = teacherAssignedSubjects.find((s) =>
                            isSameCanonicalSubject(s.name, val)
                          );
                          if (matchedAssign && matchedAssign.classIds.length > 0) {
                            setNewSubjTargetClasses(matchedAssign.classIds);
                          }
                        }
                      }}
                      className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-500 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-slate-800 font-semibold outline-none cursor-pointer shadow-2xs"
                    >
                      {addModalSubjectOptions.map((subj) => (
                        <option key={`${subj.id}-${subj.name}`} value={subj.name}>
                          {subj.name}
                        </option>
                      ))}
                      <option value="CUSTOM">+ Mata Pelajaran Lainnya (Ketik Manual)</option>
                    </select>
                  </div>
                  {newSubjIsCustom && (
                    <div>
                      <input
                        type="text"
                        value={newSubjCustomText}
                        onChange={(e) => setNewSubjCustomText(e.target.value)}
                        placeholder="Ketik nama mata pelajaran baru..."
                        className="w-full bg-white border border-emerald-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-slate-800 font-semibold outline-none focus:border-emerald-500 shadow-2xs"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Jenis Ujian & Tahun Pelajaran */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-500">
                    Periode aktif sekolah &amp; jenis ujian otomatis
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                    {smartDefaults.periodLabel} · Rekomendasi {smartDefaults.examType}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">
                      Jenis Ujian
                    </label>
                  <select
                    value={
                      ['STS1', 'SAS 1', 'STS2', 'SAT', 'US'].includes(newSubjExamType)
                        ? newSubjExamType
                        : '__CUSTOM__'
                    }
                    onChange={(e) => {
                      if (e.target.value === '__CUSTOM__') {
                        setNewSubjExamType('__CUSTOM__' as ExamType);
                      } else {
                        setNewSubjExamType(e.target.value as ExamType);
                      }
                    }}
                    className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-500 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-slate-800 font-bold outline-none cursor-pointer shadow-2xs"
                  >
                    <option value="STS1">STS 1 (Sumatif Tengah Smt 1)</option>
                    <option value="SAS 1">SAS 1 (Sumatif Akhir Smt 1)</option>
                    <option value="STS2">STS 2 (Sumatif Tengah Smt 2)</option>
                    <option value="SAT">SAT (Sumatif Akhir Tahun)</option>
                    <option value="US">US (Ujian Sekolah)</option>
                    <option value="__CUSTOM__">+ Jenis Ujian Lainnya...</option>
                  </select>
                  {newSubjExamType === '__CUSTOM__' && (
                    <input
                      type="text"
                      value={newSubjCustomExam}
                      onChange={(e) => setNewSubjCustomExam(e.target.value)}
                      placeholder="Ketik nama ujian (mis. PH 1)..."
                      className="w-full mt-2 bg-white border border-emerald-300 rounded-xl px-3.5 py-2 text-base sm:text-xs text-slate-800 font-bold outline-none focus:border-emerald-500 shadow-2xs"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">
                    Tahun Pelajaran
                  </label>
                  <input
                    type="text"
                    value={newSubjSchoolYear}
                    onChange={(e) => setNewSubjSchoolYear(e.target.value)}
                    placeholder="2026/2027"
                    className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-500 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-slate-800 font-bold outline-none transition-all shadow-2xs tabular-nums"
                  />
                </div>
              </div>
            </div>

              {/* Guru & KKTP */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nama Guru Pengampu
                  </label>
                  <input
                    type="text"
                    value={newSubjTeacherName}
                    onChange={(e) => setNewSubjTeacherName(e.target.value)}
                    placeholder="Contoh: Ust. Ahmad Fauzi, S.Pd.I"
                    className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-500 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-slate-800 font-bold outline-none transition-all shadow-2xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Standar KKTP / KKM (≥ Nilai Lulus)
                  </label>
                  <PillStepper
                    value={newSubjKktp}
                    onChange={setNewSubjKktp}
                    min={0}
                    max={100}
                    step={5}
                    className="w-full"
                  />
                </div>
              </div>

              {/* Bobot Soal */}
              <div className="bg-slate-50/70 border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-2xs">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h4 className="text-xs font-bold text-emerald-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-emerald-600" />
                    Pengaturan Bobot &amp; Butir Soal
                  </h4>
                  <span className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-lg shadow-2xs">
                    Total Skor: {newSubjPgCount * newSubjPgWeight + newSubjIsianCount * newSubjIsianWeight + newSubjCCount * newSubjCWeight}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  {/* PG */}
                  <div className="bg-white border border-slate-200/80 rounded-xl p-3 flex flex-col justify-between space-y-2.5 shadow-2xs">
                    <span className="text-xs font-bold text-slate-800">1. Pilihan Ganda (PG)</span>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">Jumlah Soal</label>
                      <PillStepper value={newSubjPgCount} onChange={setNewSubjPgCount} min={0} max={100} className="w-full" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">Bobot / Soal</label>
                      <PillStepper value={newSubjPgWeight} onChange={setNewSubjPgWeight} min={1} max={20} className="w-full" />
                    </div>
                  </div>

                  {/* Isian */}
                  <div className="bg-white border border-slate-200/80 rounded-xl p-3 flex flex-col justify-between space-y-2.5 shadow-2xs">
                    <span className="text-xs font-bold text-slate-800">2. Isian Singkat</span>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">Jumlah Soal</label>
                      <PillStepper value={newSubjIsianCount} onChange={setNewSubjIsianCount} min={0} max={100} className="w-full" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">Bobot / Soal</label>
                      <PillStepper value={newSubjIsianWeight} onChange={setNewSubjIsianWeight} min={1} max={20} className="w-full" />
                    </div>
                  </div>

                  {/* Bagian C */}
                  <div className="bg-white border border-slate-200/80 rounded-xl p-3 flex flex-col justify-between space-y-2.5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">3. Bagian C</span>
                      <select
                        value={newSubjCType}
                        onChange={(e) => setNewSubjCType(e.target.value as any)}
                        className="bg-slate-50 border border-slate-200 rounded px-1.5 py-0.5 text-[10px] text-purple-700 font-bold focus:bg-white"
                      >
                        <option value="Uraian">Uraian</option>
                        <option value="Essay">Essay</option>
                        <option value="Menjodohkan">Menjodohkan</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">Jumlah Soal</label>
                      <PillStepper value={newSubjCCount} onChange={setNewSubjCCount} min={0} max={100} className="w-full" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">Bobot / Soal</label>
                      <PillStepper value={newSubjCWeight} onChange={setNewSubjCWeight} min={1} max={50} className="w-full" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Rombel Kelas yang Diampu */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Pilih Rombel Kelas yang Diampu ({newSubjTargetClasses.length} Terpilih)
                  </label>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setNewSubjTargetClasses(availableClassesForSchool.map(c => c.id))}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[10.5px] font-bold text-slate-700 cursor-pointer shadow-2xs"
                    >
                      Semua
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewSubjTargetClasses(availableClassesForSchool.filter(c => c.level === 1 || c.level === 2).map(c => c.id))}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[10.5px] font-bold text-slate-700 cursor-pointer shadow-2xs"
                    >
                      Kelas 1-2
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewSubjTargetClasses(availableClassesForSchool.filter(c => c.level === 3 || c.level === 4).map(c => c.id))}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[10.5px] font-bold text-slate-700 cursor-pointer shadow-2xs"
                    >
                      Kelas 3-4
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewSubjTargetClasses(availableClassesForSchool.filter(c => c.level === 5 || c.level === 6).map(c => c.id))}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[10.5px] font-bold text-slate-700 cursor-pointer shadow-2xs"
                    >
                      Kelas 5-6
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {masterClasses.map((cls) => {
                    const isSelected = newSubjTargetClasses.includes(cls.id);
                    return (
                      <button
                        key={cls.id}
                        type="button"
                        onClick={() => {
                          setNewSubjTargetClasses(prev =>
                            prev.includes(cls.id) ? prev.filter(id => id !== cls.id) : [...prev, cls.id].sort()
                          );
                        }}
                        className={`p-2 rounded-xl border text-center transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-bold shadow-2xs'
                            : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-600 shadow-2xs'
                        }`}
                      >
                        <span className="text-xs">Kelas {cls.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-4 sm:px-7 py-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-slate-50/90 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsAddSubjectModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-xs cursor-pointer transition-all shadow-2xs"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveNewSubject}
                className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-bold text-xs cursor-pointer shadow-sm transition-all flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4 text-white" />
                <span>Simpan &amp; Buka Mapel Ini</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL KODE TARIK ANALISIS (PINDAH HP ↔ LAPTOP)
          ==================================================== */}
      {transferCodeData && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-none sm:backdrop-blur-md animate-[fadeIn_150ms_ease-out]"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setTransferCodeData(null);
              setCopiedCode(false);
            }
          }}
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6 shadow-2xl text-slate-800 space-y-4 max-h-[90dvh] overflow-y-auto overscroll-contain">
            {/* Header */}
            <div className="flex items-start justify-between pb-3 border-b border-slate-100 gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-sky-50 border border-sky-200 text-sky-600 flex items-center justify-center shrink-0 shadow-xs">
                  <ArrowRightLeft className="w-5 h-5 stroke-[2.2]" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 tracking-tight">
                    Kode Tarik Analisis
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    {activeSubjectName} • Kelas {activeClassId}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setTransferCodeData(null);
                  setCopiedCode(false);
                }}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer transition-all"
                title="Tutup dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Display Box for 6-Digit Code */}
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-b from-sky-50/70 to-slate-50 border-2 border-sky-200/90 text-center space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-sky-900">
                Gunakan 6-Digit Kode Ini di Laptop / HP Lain
              </p>

              {/* Big spaced 6-digit number */}
              <div className="py-2.5 px-4 bg-white rounded-2xl border border-sky-200/80 shadow-xs inline-block">
                <span className="font-mono text-3xl sm:text-4xl font-bold text-sky-600 tracking-[0.35em] pl-[0.35em] select-all">
                  {transferCodeData.code}
                </span>
              </div>

              {/* Copy Button */}
              <div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(transferCodeData.code);
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 2500);
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-xs ${
                    copiedCode
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white hover:bg-sky-50 text-sky-700 border border-sky-200'
                  }`}
                >
                  {copiedCode ? (
                    <>
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>✓ Kode Berhasil Disalin!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin Kode</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 3 Step Instruction Guide */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs">
              <p className="font-bold text-slate-800 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Cara Buka di HP / Laptop Lain:</span>
              </p>
              <ol className="list-decimal list-inside space-y-1 text-slate-600 text-[11px] font-medium leading-relaxed">
                <li>Buka menu Analisis Soal di perangkat satunya.</li>
                <li>
                  Klik kartu <strong className="text-slate-800">"Buka / Pindah HP"</strong> di bagian atas.
                </li>
                <li>
                  Pilih tab <strong className="text-sky-700">"Tarik Kode"</strong> lalu ketik kode 6-digit di atas.
                </li>
              </ol>
            </div>

            {/* Meta info: Expiry & light payload */}
            <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium px-1">
              <span className="flex items-center gap-1 text-slate-600">
                <Clock3 className="w-3.5 h-3.5 text-slate-400" />
                Masa berlaku: 24 Jam
              </span>
              <span className="text-emerald-700 font-semibold">Tersimpan di Cloud</span>
            </div>

            {/* Action button */}
            <div className="pt-2 border-t border-slate-100 flex items-center justify-end">
              <button
                type="button"
                onClick={() => {
                  setTransferCodeData(null);
                  setCopiedCode(false);
                }}
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer transition-all shadow-xs"
              >
                Selesai / Tutup
              </button>
            </div>
          </div>
        </div>
            )}

            {/* Modal: Tambah / Kelola Kelas Baru (Ringkas di Tengah Layar) */}
            {isAddClassModalOpen && (
              <div
                className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-none sm:backdrop-blur-sm animate-[fadeIn_150ms_ease-out] font-sans"
                onMouseDown={(e) => {
                  if (e.target === e.currentTarget) setIsAddClassModalOpen(false);
                }}
              >
                <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl sm:rounded-3xl shadow-xl text-slate-800 max-h-[88dvh] flex flex-col overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-900 truncate">
                        Tambah / Kelola Kelas Diampu
                      </h3>
                      <p className="text-xs text-slate-500 truncate">
                        {activeSubjectName} · {examType} ({draftAddClassIds.length} Rombel dipilih)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsAddClassModalOpen(false)}
                      className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setDraftAddClassIds(masterClasses.map((c) => c.id))}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
                      >
                        Semua
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftAddClassIds(
                            masterClasses.filter((c) => c.level === 1 || c.level === 2).map((c) => c.id)
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
                      >
                        Kelas 1-2
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftAddClassIds(
                            masterClasses.filter((c) => c.level === 3 || c.level === 4).map((c) => c.id)
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
                      >
                        Kelas 3-4
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftAddClassIds(
                            masterClasses.filter((c) => c.level === 5 || c.level === 6).map((c) => c.id)
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
                      >
                        Kelas 5-6
                      </button>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {masterClasses.map((cls) => {
                        const isChecked = draftAddClassIds.includes(cls.id);
                        const clsCount = studentCountPerClass[cls.id.toUpperCase()] || 0;
                        return (
                          <button
                            key={cls.id}
                            type="button"
                            onClick={() => {
                              setDraftAddClassIds((prev) => {
                                if (prev.includes(cls.id)) {
                                  if (prev.length <= 1) return prev;
                                  return prev.filter((id) => id !== cls.id);
                                }
                                return [...prev, cls.id].sort();
                              });
                            }}
                            className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                              isChecked
                                ? 'bg-emerald-50 border-emerald-400 text-emerald-900 shadow-2xs'
                                : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-semibold">Kelas {cls.name}</span>
                              {isChecked && <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />}
                            </div>
                            <span className="block text-[10.5px] text-slate-500 mt-0.5 tabular-nums">
                              {clsCount} Siswa
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2.5 leading-relaxed">
                      Kelas yang baru ditambahkan otomatis memakai jumlah &amp; bobot soal{' '}
                      <strong className="text-slate-700 font-semibold">{activeSubjectName}</strong> yang sedang aktif. Nilai pada kelas lama tetap aman.
                    </p>
                  </div>

                  <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsAddClassModalOpen(false)}
                      className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-xs cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveAddClasses}
                      disabled={draftAddClassIds.length === 0}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <Check className="w-4 h-4" />
                      <span>Simpan Daftar Kelas ({draftAddClassIds.length})</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>,
          document.body
        )}
    </div>
  );
};
