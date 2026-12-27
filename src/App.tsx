import React, { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import { Lock, Shield } from 'lucide-react';
import {
  NavTab,
  DocumentItem,
  SchoolTemplateItem,
  ExamUploadConfig,
  ExamSubmissionItem,
  ExamTrackingItem,
  TeacherUser,
  TeacherProfileData,
  DEFAULT_EXAM_CONFIG,
  DEFAULT_SCHOOL_YEAR_OPTIONS,
} from './types';
import { getCachedTeacherProfile, getTeacherProfile } from './services/teacherProfileService';
import {
  getLocalDocuments,
  subscribeToDocuments,
  addDocument,
  updateDocument,
  deleteDocument,
  deleteMultipleDocuments,
  clearAllDocuments,
  resetToDefaultDocuments,
  getStoredTemplates,
  subscribeToTemplates,
  updateStoredTemplate,
  getStoredExamConfig,
  subscribeToExamConfig,
  updateStoredExamConfig,
  getStoredExamSubmissions,
  subscribeToExamSubmissions,
  addExamSubmission,
  updateExamSubmission,
  deleteExamSubmission,
  archiveExamSubmissionToBankSoal,
  getLocalExamTrackings,
  subscribeToExamTrackings,
  toggleExamTrackingCollected,
  toggleExamTrackingPrinted,
  addExamTracking,
  updateExamTracking,
  deleteExamTracking,
  resetToDefaultExamTrackings,
} from './services/storage';
import { subscribeToStudents, getStoredStudentsLocal, type Student } from './services/studentStorage';
import { isAdminLoggedIn, logoutAdmin, subscribeToAuth } from './services/auth';
import {
  getActiveTeacherSession,
  logoutTeacher,
  verifyActiveTeacherSessionRealtime,
  subscribeToCurrentTeacherSession,
  silentSyncActiveTeacherSession,
} from './services/teacherStorage';
import { AppBranding, getLocalBranding, subscribeToBranding, updateStoredBranding } from './services/brandingStorage';
import { subscribeToAnalysisSubmissions } from './services/analysisSubmissionService';
import { fetchGradeRangeConfig } from './services/academicGradeRangeService';
import { syncRaporAgamaSupabaseConfigFromCloud } from './services/supabaseRaporAgama';
import { syncSupabaseConfigFromCloud } from './services/supabase';
import {
  clearPortalSessionToken,
  verifyTeacherPortalSession,
  type TeacherPortalGateState,
} from './services/teacherPortalAuthService';
import { PortalGateScreen } from './components/PortalGateScreen';
import { LoginModal } from './components/LoginModal';
import { TeacherAuthModal } from './components/TeacherAuthModal';
import { ForceTeacherPasswordModal } from './components/ForceTeacherPasswordModal';
import { Navbar } from './components/Navbar';
import { DashboardView } from './components/DashboardView';
import { LazyViewLoader } from './components/common/LazyViewLoader';

// Lazy-loaded Views for Maximum Initial Mobile Performance
const AdministrasiView = lazy(() =>
  import('./components/AdministrasiView').then((m) => ({
    default: m.AdministrasiView,
  }))
);
const SoalView = lazy(() =>
  import('./components/SoalView').then((m) => ({
    default: m.SoalView,
  }))
);
const SertifikatView = lazy(() =>
  import('./components/SertifikatView').then((m) => ({
    default: m.SertifikatView,
  }))
);
const RaporView = lazy(() =>
  import('./components/RaporView').then((m) => ({
    default: m.RaporView,
  }))
);
const RaporWorkspace = lazy(() =>
  import('./components/rapor/RaporWorkspace').then((m) => ({
    default: m.RaporWorkspace,
  }))
);
const RaporAgamaWorkspace = lazy(() =>
  import('./components/rapor/RaporAgamaWorkspace').then((m) => ({
    default: m.RaporAgamaWorkspace,
  }))
);
const EraporAdminDashboard = lazy(() =>
  import('./components/rapor/EraporAdminDashboard').then((m) => ({
    default: m.EraporAdminDashboard || m.default,
  }))
);
const AdminView = lazy(() =>
  import('./components/AdminView').then((m) => ({
    default: m.AdminView,
  }))
);
const TrackingSoalView = lazy(() =>
  import('./components/TrackingSoalView').then((m) => ({
    default: m.TrackingSoalView,
  }))
);
const StudentDatabaseView = lazy(() => import('./components/StudentDatabaseView'));
const AcademicSettingsView = lazy(() => import('./components/academic/AcademicSettingsView'));

// Lazy-loaded Global Modals
const UploadSoalModal = lazy(() =>
  import('./components/UploadSoalModal').then((m) => ({
    default: m.UploadSoalModal,
  }))
);
const EraporAuthModal = lazy(() =>
  import('./components/EraporAuthModal').then((m) => ({
    default: m.EraporAuthModal,
  }))
);
const RaporTypeSelectionModal = lazy(() =>
  import('./components/RaporTypeSelectionModal').then((m) => ({
    default: m.RaporTypeSelectionModal,
  }))
);
const EditCustomWebLinkModal = lazy(() =>
  import('./components/EditCustomWebLinkModal').then((m) => ({
    default: m.EditCustomWebLinkModal,
  }))
);
const EditDocumentModal = lazy(() =>
  import('./components/EditDocumentModal').then((m) => ({
    default: m.EditDocumentModal,
  }))
);
const PersonalQrisModal = lazy(() =>
  import('./components/PersonalQrisModal').then((m) => ({
    default: m.PersonalQrisModal,
  }))
);
const TeacherSurveyModal = lazy(() =>
  import('./components/TeacherSurveyModal').then((m) => ({
    default: m.TeacherSurveyModal,
  }))
);
const TeacherToolsInfoModal = lazy(() =>
  import('./components/dashboard/TeacherToolsInfoModal').then((m) => ({
    default: m.TeacherToolsInfoModal,
  }))
);
const TeacherProfileModal = lazy(() =>
  import('./components/TeacherProfileModal').then((m) => ({
    default: m.TeacherProfileModal,
  }))
);

import { handleModalPopState } from './utils/modalNavigation';
import { getTabFromCurrentPath, syncUrlWithTab, TAB_TO_PATH } from './utils/urlRouter';
import { clearEraporSession, getActiveEraporSession } from './services/teacherEraporAuthService';
import {
  subscribeToTeacherSurveyStatus,
  subscribeToSurveyConfig,
  TeacherSurveyItem,
} from './services/teacherSurveyService';
import {
  subscribeToTeacherInfoBoardConfig,
  getCachedTeacherInfoBoardConfig,
  shouldShowInfoBoardThisVisit,
  markInfoBoardSeen,
  TeacherInfoBoardConfig,
} from './services/teacherInfoBoardService';
import {
  getUserActivatedToken,
  syncCurrentAccountToActivatedToken,
  verifyActivatedTokenStatus,
  TOKEN_STATE_CHANGED_EVENT,
} from './services/tokenAuthService';

export default function App() {
  const [currentTab, setCurrentTab] = useState<NavTab>(() => getTabFromCurrentPath());
  const [raporAgamaDirtyCount, setRaporAgamaDirtyCount] = useState<number>(0);
  const [pendingTabAfterAgamaGuard, setPendingTabAfterAgamaGuard] = useState<NavTab | null>(null);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [templates, setTemplates] = useState<SchoolTemplateItem[]>([]);
  const [examConfig, setExamConfig] = useState<ExamUploadConfig>(DEFAULT_EXAM_CONFIG);
  const [examSubmissions, setExamSubmissions] = useState<ExamSubmissionItem[]>([]);
  const [examTrackings, setExamTrackings] = useState<ExamTrackingItem[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [branding, setBranding] = useState<AppBranding>(() => getLocalBranding());
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [isCloudSynced, setIsCloudSynced] = useState<boolean>(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState<boolean>(false);
  const [pendingAnalysisCount, setPendingAnalysisCount] = useState<number>(0);
  const [globalSearch, setGlobalSearch] = useState<string>('');

  // Admin Authentication State
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);
  const [pendingDocToEdit, setPendingDocToEdit] = useState<DocumentItem | null>(null);

  // In-Place Document Edit Modal State
  const [docToEditModal, setDocToEditModal] = useState<DocumentItem | null>(null);
  const [isEditDocModalOpen, setIsEditDocModalOpen] = useState<boolean>(false);

  // App-level QRIS modal for mobile header
  const [isAppQrisModalOpen, setIsAppQrisModalOpen] = useState<boolean>(false);

  // Teacher Whitelist Authentication State
  const [activeTeacher, setActiveTeacher] = useState<TeacherUser | null>(() => getActiveTeacherSession());
  // Admin Preview Teacher: ephemeral UI state only. It never replaces the real teacher session.
  const [previewTeacher, setPreviewTeacher] = useState<TeacherUser | null>(null);
  const [isTeacherModalOpen, setIsTeacherModalOpen] = useState<boolean>(false);
  const [pendingTabForTeacher, setPendingTabForTeacher] = useState<NavTab | null>(null);
  const [teacherTargetName, setTeacherTargetName] = useState<string>('Folder Arsip Guru');
  const [teacherSuccessCallback, setTeacherSuccessCallback] = useState<(() => void) | null>(null);
  const [isEraporAuthModalOpen, setIsEraporAuthModalOpen] = useState<boolean>(false);
  const [isRaporSelectorModalOpen, setIsRaporSelectorModalOpen] = useState<boolean>(false);
  const [isEditLinkFromAppModalOpen, setIsEditLinkFromAppModalOpen] = useState<boolean>(false);
  const [teacherProfile, setTeacherProfile] = useState<TeacherProfileData | null>(null);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);
  const [profileModalTab, setProfileModalTab] = useState<'profile' | 'security'>('profile');

  const activeTeacherWithProfile = useMemo<TeacherUser | null>(() => {
    if (!activeTeacher) return null;
    if (!teacherProfile || teacherProfile.id !== activeTeacher.id) return activeTeacher;
    return {
      ...activeTeacher,
      nickname: teacherProfile.nickname || activeTeacher.nickname,
      roleTitle: teacherProfile.roleTitle || activeTeacher.roleTitle,
      phone: teacherProfile.phone || activeTeacher.phone,
      email: teacherProfile.email || activeTeacher.email,
      subjectsNote: teacherProfile.subjectsNote || activeTeacher.subjectsNote,
      bio: teacherProfile.bio || activeTeacher.bio,
      photoUrl: teacherProfile.photoUrl ?? activeTeacher.photoUrl,
      profileUpdatedAt: teacherProfile.updatedAt || activeTeacher.profileUpdatedAt,
    };
  }, [activeTeacher, teacherProfile]);

  const [authNotification, setAuthNotification] = useState<{
    message: string;
    type: 'success' | 'info';
  } | null>(null);

  // Teacher Password Gate State (for Portal Privacy & Existing Sessions)
  const [portalPasswordGateState, setPortalPasswordGateState] = useState<
    'checking' | TeacherPortalGateState
  >(() => (isAdminLoggedIn() ? 'verified' : getActiveTeacherSession() ? 'checking' : 'needs_verify'));
  const [portalPasswordMessage, setPortalPasswordMessage] = useState<string>('');
  const [passwordRetryNonce, setPasswordRetryNonce] = useState<number>(0);
  const justAuthenticatedTeacherIdRef = useRef<string | null>(null);

  const isPortalContentAllowed = Boolean(
    isAdmin || (activeTeacher && portalPasswordGateState === 'verified')
  );

  // Guest Token Detection State: devices holding an active token without a logged-in teacher/admin account
  const [guestTokenAuthRequired, setGuestTokenAuthRequired] = useState<boolean>(false);

  const isMandatoryTokenIdentityRequired = Boolean(
    guestTokenAuthRequired &&
      !activeTeacher &&
      !isAdmin &&
      !previewTeacher &&
      !isLoginModalOpen
  );

  // Teacher Satisfaction Survey State (cross-device Firestore check by teacherId)
  const [surveyState, setSurveyState] = useState<{
    teacherId: string | null;
    checked: boolean;
    submittedSurvey: TeacherSurveyItem | null;
  }>({
    teacherId: null,
    checked: false,
    submittedSurvey: null,
  });
  const [surveyDismissedTeacherId, setSurveyDismissedTeacherId] = useState<string | null>(null);
  const [isSurveyMandatory, setIsSurveyMandatory] = useState<boolean>(true);

  const shouldShowTeacherSurvey = Boolean(
    isPortalContentAllowed &&
      activeTeacher?.id &&
      !isAdmin &&
      !previewTeacher &&
      !isTeacherModalOpen &&
      !isMandatoryTokenIdentityRequired &&
      !isLoginModalOpen &&
      !isEraporAuthModalOpen &&
      !isRaporSelectorModalOpen &&
      !isEditLinkFromAppModalOpen &&
      !isUploadModalOpen &&
      !isEditDocModalOpen &&
      surveyState.teacherId === activeTeacher.id &&
      surveyState.checked &&
      !surveyState.submittedSurvey &&
      (isSurveyMandatory || surveyDismissedTeacherId !== activeTeacher.id)
  );

  // Teacher Important Info Board Popup State (Cloud Firestore synced, mobile + desktop)
  const [infoBoardConfig, setInfoBoardConfig] = useState<TeacherInfoBoardConfig>(() =>
    getCachedTeacherInfoBoardConfig()
  );
  const [dismissedInfoBoardRevision, setDismissedInfoBoardRevision] = useState<string | null>(
    null
  );
  const [isInfoBoardManuallyOpened, setIsInfoBoardManuallyOpened] = useState<boolean>(false);

  const currentInfoBoardRevision = infoBoardConfig.updatedAt || 'default';
  const shouldAutoShowInfoBoard = Boolean(
    isPortalContentAllowed &&
      infoBoardConfig.enabled &&
      !isAdmin &&
      !previewTeacher &&
      currentTab === 'dashboard' &&
      !isTeacherModalOpen &&
      !isMandatoryTokenIdentityRequired &&
      !isLoginModalOpen &&
      !shouldShowTeacherSurvey &&
      !isEraporAuthModalOpen &&
      !isRaporSelectorModalOpen &&
      !isEditLinkFromAppModalOpen &&
      !isUploadModalOpen &&
      !isEditDocModalOpen &&
      !isAppQrisModalOpen &&
      dismissedInfoBoardRevision !== currentInfoBoardRevision &&
      shouldShowInfoBoardThisVisit(infoBoardConfig)
  );
  const shouldShowInfoBoardModal = isInfoBoardManuallyOpened || shouldAutoShowInfoBoard;

  const handleAcknowledgeInfoBoard = () => {
    markInfoBoardSeen(infoBoardConfig);
    setDismissedInfoBoardRevision(currentInfoBoardRevision);
    setIsInfoBoardManuallyOpened(false);
  };

  // Android & Mobile Browser History Stack Handler & URL Synchronization
  const lastBackPressTimeRef = useRef<number>(0);
  const [showExitPrompt, setShowExitPrompt] = useState<boolean>(false);

  // Sync initial URL path and setup PopState navigation listener
  useEffect(() => {
    // 1. Initial Check on mount:
    const initialTab = getTabFromCurrentPath();
    const canonicalPath = TAB_TO_PATH[initialTab] || '/';
    
    // Set initial baseline history state with current canonical path
    window.history.replaceState({ app: 'sdit-arsip', tab: initialTab, modal: null }, '', canonicalPath);

    // If initial tab is protected and user is already authenticated with Admin-only routes, check role
    if (tabRequiresAdminOnly(initialTab) && isAdminLoggedIn()) {
      // ok
    } else if (initialTab === 'rapor_sts' && isAdminLoggedIn()) {
      // ok
    } else if (initialTab === 'rapor_sts' && getActiveTeacherSession() && !isAdminLoggedIn()) {
      const eraporSession = getActiveEraporSession();
      if (!eraporSession || eraporSession.teacherId !== getActiveTeacherSession()?.id) {
        setIsEraporAuthModalOpen(true);
      }
    }

    function tabRequiresAdminOnly(t: NavTab): boolean {
      return t === 'admin' || t === 'student_db' || t === 'academic_settings';
    }

    const handlePopState = (event: PopStateEvent) => {
      // 0. Prioritas utama: jika ada modal berlapis (misal: input nilai siswa, generator analisis) yang terbuka
      if (handleModalPopState()) {
        return;
      }

      // 1. Jika ada modal yang sedang aktif terbuka, tutup modal tersebut (kecuali survei wajib)
      if (shouldShowTeacherSurvey && activeTeacher?.id) {
        if (!isSurveyMandatory) {
          setSurveyDismissedTeacherId(activeTeacher.id);
        }
        syncUrlWithTab(currentTab, true);
        return;
      }

      if (shouldShowInfoBoardModal) {
        if (isInfoBoardManuallyOpened || !infoBoardConfig.requireAcknowledgeCheckbox) {
          markInfoBoardSeen(infoBoardConfig);
          setDismissedInfoBoardRevision(infoBoardConfig.updatedAt || 'default');
          setIsInfoBoardManuallyOpened(false);
        }
        syncUrlWithTab(currentTab, true);
        return;
      }

      if (
        isLoginModalOpen ||
        isUploadModalOpen ||
        isEditDocModalOpen ||
        isEraporAuthModalOpen ||
        isRaporSelectorModalOpen ||
        isEditLinkFromAppModalOpen ||
        isProfileModalOpen
      ) {
        setIsLoginModalOpen(false);
        setIsUploadModalOpen(false);
        setIsEditDocModalOpen(false);
        setIsEraporAuthModalOpen(false);
        setIsRaporSelectorModalOpen(false);
        setIsEditLinkFromAppModalOpen(false);
        setIsProfileModalOpen(false);
        setDocToEditModal(null);
        setPendingDocToEdit(null);
        syncUrlWithTab(currentTab, true);
        return;
      }

      if (isTeacherModalOpen && !isMandatoryTokenIdentityRequired) {
        setIsTeacherModalOpen(false);
        setPendingTabForTeacher(null);
        setTeacherSuccessCallback(null);
        syncUrlWithTab(currentTab, true);
        return;
      }

      if (isMandatoryTokenIdentityRequired) {
        syncUrlWithTab(currentTab, true);
        return;
      }

      // 2. Dapatkan target tab dari state history atau URL browser
      const eventTab = event.state?.tab as NavTab | undefined;
      const targetTab = eventTab || getTabFromCurrentPath();

      if (targetTab !== currentTab) {
        setCurrentTab(targetTab);
        if (targetTab !== 'admin') {
          setEditingDocId(null);
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      // 3. Jika sedang di tab sub-halaman (Administrasi, Soal, Rapor, Admin, dll), kembali ke Dashboard
      if (currentTab !== 'dashboard') {
        setCurrentTab('dashboard');
        setEditingDocId(null);
        syncUrlWithTab('dashboard');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      // 4. Jika sudah berada di Dashboard, lakukan proteksi keluar aplikasi (Tekan 2x untuk keluar)
      const now = Date.now();
      if (now - lastBackPressTimeRef.current < 2000) {
        // Pengguna menekan back dua kali berturut-turut dalam 2 detik -> izinkan keluar
        return;
      } else {
        lastBackPressTimeRef.current = now;
        setShowExitPrompt(true);
        setTimeout(() => {
          setShowExitPrompt(false);
        }, 2000);
        // Tahan pengguna tetap di dalam web
        syncUrlWithTab('dashboard');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [isTeacherModalOpen, isMandatoryTokenIdentityRequired, isLoginModalOpen, isUploadModalOpen, isEditDocModalOpen, isEraporAuthModalOpen, isRaporSelectorModalOpen, isEditLinkFromAppModalOpen, shouldShowTeacherSurvey, isSurveyMandatory, shouldShowInfoBoardModal, isInfoBoardManuallyOpened, infoBoardConfig, activeTeacher?.id, currentTab]);

  // Mount setup: Auth, Branding, and Cloud Supabase Config Auto-Sync (zero document/Drive leakage!)
  useEffect(() => {
    setIsAdmin(isAdminLoggedIn());
    const initialTeacher = getActiveTeacherSession();
    setActiveTeacher(initialTeacher);

    void syncSupabaseConfigFromCloud();
    void syncRaporAgamaSupabaseConfigFromCloud();

    const unsubscribeAuth = subscribeToAuth((loggedIn) => {
      setIsAdmin(loggedIn);
    });

    const unsubscribeBranding = subscribeToBranding((cloudBranding) => {
      setBranding(cloudBranding);
    });

    return () => {
      unsubscribeAuth();
      unsubscribeBranding();
    };
  }, []);

  // Load personal teacher profile & photo (cache-first + 1x Firestore read per session, hemat kuota)
  useEffect(() => {
    if (!activeTeacher?.id) {
      setTeacherProfile(null);
      return;
    }

    let cancelled = false;
    const cached = getCachedTeacherProfile(activeTeacher.id);
    if (cached) {
      setTeacherProfile(cached);
    }

    void getTeacherProfile(activeTeacher.id).then((profile) => {
      if (!cancelled && profile) {
        setTeacherProfile(profile);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [activeTeacher?.id]);

  // Mandatory Teacher Password Verification Gate (covers existing saved sessions & reset passwords)
  useEffect(() => {
    let active = true;

    if (isAdmin) {
      setPortalPasswordGateState('verified');
      setPortalPasswordMessage('');
      return;
    }

    if (!activeTeacher?.id) {
      setPortalPasswordGateState('needs_verify');
      setPortalPasswordMessage('');
      return;
    }

    if (justAuthenticatedTeacherIdRef.current === activeTeacher.id) {
      justAuthenticatedTeacherIdRef.current = null;
      setPortalPasswordGateState('verified');
      setPortalPasswordMessage('');
      void silentSyncActiveTeacherSession()
        .then((res) => {
          if (active && res.teacher) setActiveTeacher(res.teacher);
        })
        .catch(() => {});
      return;
    }

    setPortalPasswordGateState('checking');
    setPortalPasswordMessage('');

    const runVerification = async () => {
      await syncSupabaseConfigFromCloud();
      const result = await verifyTeacherPortalSession(activeTeacher.id);
      if (!active) return;

      if (result.state === 'blocked' || result.state === 'not_found') {
        logoutTeacher();
        clearPortalSessionToken();
        clearEraporSession();
        setIsEraporAuthModalOpen(false);
        setActiveTeacher(null);
        setPortalPasswordGateState('needs_verify');
        setAuthNotification({
          message:
            result.message ||
            'Sesi guru Anda tidak aktif atau telah dicabut oleh Administrator.',
          type: 'info',
        });
        setTimeout(() => setAuthNotification(null), 6000);
        return;
      }

      setPortalPasswordGateState(result.state);
      setPortalPasswordMessage(result.message || '');

      if (result.state === 'verified') {
        silentSyncActiveTeacherSession()
          .then((res) => {
            if (active && res.teacher) {
              setActiveTeacher(res.teacher);
            }
          })
          .catch(() => {});
      }
    };

    void runVerification();

    return () => {
      active = false;
    };
  }, [activeTeacher?.id, isAdmin, passwordRetryNonce]);

  // Protected Cloud Data Subscriptions (ONLY active after Teacher password or Admin is authenticated)
  useEffect(() => {
    if (!isPortalContentAllowed) {
      setDocuments([]);
      setTemplates([]);
      setExamConfig(DEFAULT_EXAM_CONFIG);
      setExamSubmissions([]);
      setExamTrackings([]);
      setStudents([]);
      setPendingAnalysisCount(0);
      setIsCloudSynced(false);
      return;
    }

    setDocuments(getLocalDocuments());
    setTemplates(getStoredTemplates());
    setExamConfig(getStoredExamConfig());
    setExamSubmissions(getStoredExamSubmissions());
    setExamTrackings(getLocalExamTrackings());
    setStudents(getStoredStudentsLocal());

    void fetchGradeRangeConfig();

    const unsubscribeDocs = subscribeToDocuments((cloudDocs) => {
      setDocuments(cloudDocs);
      setIsCloudSynced(true);
    });

    const unsubscribeTemplates = subscribeToTemplates((cloudTemplates) => {
      setTemplates(cloudTemplates);
    });

    const unsubscribeExamConfig = subscribeToExamConfig((cloudConfig) => {
      setExamConfig(cloudConfig);
    });

    const unsubscribeExamSubs = subscribeToExamSubmissions((cloudSubs) => {
      setExamSubmissions(cloudSubs);
    });

    const unsubscribeTrackings = subscribeToExamTrackings((cloudTrackings) => {
      setExamTrackings(cloudTrackings);
    });

    const unsubscribeStudents = subscribeToStudents(
      (list) => setStudents(list),
      () => {}
    );

    const unsubscribeAnalysisSubmissions = subscribeToAnalysisSubmissions((items) => {
      const pending = items.filter((s) => s.status === 'menunggu').length;
      setPendingAnalysisCount(pending);
    });

    return () => {
      unsubscribeDocs();
      unsubscribeTemplates();
      unsubscribeExamConfig();
      unsubscribeExamSubs();
      unsubscribeTrackings();
      unsubscribeStudents();
      unsubscribeAnalysisSubmissions();
    };
  }, [isPortalContentAllowed]);

  // INSTANT ZERO-DELAY SESSION REVOCATION LISTENER:
  // Ketika Admin mencabut sesi / mereset password / memblokir guru, browser guru langsung terkunci
  useEffect(() => {
    if (!activeTeacher?.id || isAdmin) return;

    const unsubscribe = subscribeToCurrentTeacherSession(
      activeTeacher.id,
      (reason) => {
        clearPortalSessionToken();
        clearEraporSession();
        setIsEraporAuthModalOpen(false);
        setActiveTeacher(null);
        setPortalPasswordGateState('needs_verify');
        setCurrentTab('dashboard');
        setAuthNotification({
          message: reason || 'Sesi akses Anda telah dicabut oleh Administrator.',
          type: 'info',
        });
        setTimeout(() => setAuthNotification(null), 6000);
      },
      (updatedTeacher) => {
        setActiveTeacher(updatedTeacher);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [activeTeacher?.id, isAdmin]);

  // CROSS-DEVICE TEACHER SURVEY CHECK:
  // Otomatis cek status survei guru dari Firestore berdasarkan ID guru yang login
  // agar muncul saat pertama login/buka web di HP atau Laptop, dan tidak muncul 2x jika sudah mengisi.
  useEffect(() => {
    if (!activeTeacher?.id || isAdmin || previewTeacher) {
      setSurveyState({
        teacherId: null,
        checked: false,
        submittedSurvey: null,
      });
      return;
    }

    const teacherId = activeTeacher.id;
    const unsubscribe = subscribeToTeacherSurveyStatus(
      activeTeacher,
      ({ checked, survey }) => {
        setSurveyState({
          teacherId,
          checked,
          submittedSurvey: survey,
        });
      }
    );

    return () => {
      unsubscribe();
    };
  }, [activeTeacher?.id, activeTeacher?.name, activeTeacher?.normalizedName, isAdmin, previewTeacher]);

  // Listen to global survey configuration (mandatory toggle, title, questions)
  useEffect(() => {
    const unsubscribe = subscribeToSurveyConfig((cfg) => {
      setIsSurveyMandatory(cfg.isMandatory !== false);
    });
    return () => unsubscribe();
  }, []);

  // Listen to global teacher info board configuration from Firestore
  useEffect(() => {
    const unsubscribe = subscribeToTeacherInfoBoardConfig((cfg) => {
      setInfoBoardConfig(cfg);
    });
    return () => unsubscribe();
  }, []);

  // TOKEN GUEST IDENTITY ENFORCEMENT:
  // Hanya memunculkan popup wajib login (nama/panggilan whitelist) untuk perangkat
  // yang terdeteksi memegang Token Lisensi aktif namun belum login akun (Tamu).
  useEffect(() => {
    let active = true;

    const evaluateTokenIdentity = async () => {
      const localToken = getUserActivatedToken();
      if (!localToken) {
        if (active) setGuestTokenAuthRequired(false);
        return;
      }

      if (isAdmin) {
        if (active) setGuestTokenAuthRequired(false);
        void syncCurrentAccountToActivatedToken({
          accountName: 'Administrator',
          accountId: 'ADMIN',
          accountRole: 'Admin Portal',
        });
        return;
      }

      if (activeTeacher) {
        if (active) setGuestTokenAuthRequired(false);
        void syncCurrentAccountToActivatedToken({
          accountName: activeTeacher.name,
          accountId: activeTeacher.id,
          accountRole: activeTeacher.roleTitle || 'Guru SDIT AL FIKRI',
        });
        return;
      }

      const status = await verifyActivatedTokenStatus();
      if (!active) return;
      setGuestTokenAuthRequired(Boolean(status.hasValidToken));
    };

    void evaluateTokenIdentity();

    const handleTokenChange = () => {
      void evaluateTokenIdentity();
    };
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'sdit_activated_access_token') {
        void evaluateTokenIdentity();
      }
    };

    window.addEventListener(TOKEN_STATE_CHANGED_EVENT, handleTokenChange);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      active = false;
      window.removeEventListener(TOKEN_STATE_CHANGED_EVENT, handleTokenChange);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [activeTeacher?.id, activeTeacher?.name, activeTeacher?.roleTitle, isAdmin]);

  // Sync counts
  const documentCounts = useMemo(() => {
    const administrasi = documents.filter((d) => d.type === 'administrasi').length;
    const soal = documents.filter((d) => d.type === 'soal').length;
    const sertifikat = documents.filter((d) => d.type === 'sertifikat').length;
    const rapor = documents.filter((d) => d.type === 'rapor').length;
    return {
      total: documents.length,
      administrasi,
      soal,
      sertifikat,
      rapor,
    };
  }, [documents]);

  const pendingSubmissionsCount = useMemo(() => {
    const uncollected = examTrackings.filter((t) => !t.isCollected).length;
    return uncollected;
  }, [examTrackings]);

  const availableYears = useMemo(() => {
    const yearsSet = new Set<string>();
    documents.forEach((d) => {
      if (d.schoolYear) yearsSet.add(d.schoolYear);
    });
    examSubmissions.forEach((s) => {
      if (s.schoolYear) yearsSet.add(s.schoolYear);
    });
    examTrackings.forEach((t) => {
      if (t.schoolYear) yearsSet.add(t.schoolYear);
    });
    ['2025/2026', '2024/2025', '2023/2024'].forEach((y) => yearsSet.add(y));
    return ['Semua Tahun', ...Array.from(yearsSet).sort((a, b) => b.localeCompare(a))];
  }, [documents, examSubmissions, examTrackings]);

  const folderSoalTemplate = useMemo(() => {
    return templates.find((t) => t.category === 'folder_soal');
  }, [templates]);

  // Protected navigation handler:
  // - 'dashboard' and 'tracking_soal' (read-only) are public.
  // - 'admin', 'student_db', and 'academic_settings' require Admin Login.
  // - 'administrasi', 'soal', 'sertifikat', 'rapor' require Teacher Session (or Admin).
  const handleSelectTab = async (tab: NavTab, skipUnsavedGuard = false) => {
    if (
      !skipUnsavedGuard &&
      currentTab === 'rapor_agama' &&
      tab !== 'rapor_agama' &&
      raporAgamaDirtyCount > 0
    ) {
      setPendingTabAfterAgamaGuard(tab);
      return;
    }

    if (isSurveyMandatory && !isAdmin && !previewTeacher && activeTeacher?.id && !surveyState.submittedSurvey) {
      setSurveyDismissedTeacherId(null);
    }

    if (tab === 'admin' || tab === 'student_db' || tab === 'academic_settings') {
      if (!isAdmin) {
        setPendingDocToEdit(null);
        setIsLoginModalOpen(true);
        return;
      }
    } else if (tab === 'rapor_sts' && !isAdmin) {
      // e-Rapor memiliki login lapis kedua khusus guru.
      // Login guru utama tetap menjadi identitas, sedangkan PIN ini hanya
      // membuka modul e-Rapor.
      const session = getActiveTeacherSession();
      if (!session) {
        openTeacherAuthForTab(tab);
        return;
      }

      const verification = await verifyActiveTeacherSessionRealtime();
      if (!verification.isValid) {
        clearEraporSession();
        setActiveTeacher(null);
        setAuthNotification({
          message: verification.message || 'Sesi akses Anda telah dicabut oleh Administrator.',
          type: 'info',
        });
        setTimeout(() => setAuthNotification(null), 5000);
        openTeacherAuthForTab(tab);
        return;
      }

      const eraporSession = getActiveEraporSession();
      if (!eraporSession || eraporSession.teacherId !== session.id) {
        setIsEraporAuthModalOpen(true);
        return;
      }
    } else if (tab !== 'dashboard' && tab !== 'tracking_soal' && !isAdmin) {
      // Just-In-Time validation: Periksa apakah sesi guru saat ini masih valid.
      const session = getActiveTeacherSession();
      if (!session) {
        openTeacherAuthForTab(tab);
        return;
      }

      // Verifikasi realtime apakah sesi ini sudah dicabut atau diblokir admin.
      const verification = await verifyActiveTeacherSessionRealtime();
      if (!verification.isValid) {
        clearEraporSession();
        setActiveTeacher(null);
        setAuthNotification({
          message: verification.message || 'Sesi akses Anda telah dicabut oleh Administrator.',
          type: 'info',
        });
        setTimeout(() => setAuthNotification(null), 5000);
        openTeacherAuthForTab(tab);
        return;
      }
    }

    if (tab !== currentTab) {
      syncUrlWithTab(tab);
    }
    setCurrentTab(tab);
    if (tab !== 'admin') {
      setEditingDocId(null);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openTeacherAuthForTab = (tab: NavTab) => {
    const tabNames: Record<string, string> = {
      administrasi: 'Arsip Administrasi Guru',
      soal: 'Bank Soal & Ujian',
      tracking_soal: 'Tracking Pengumpulan Soal',
      sertifikat: 'Arsip Sertifikat & Piagam',
      rapor: 'Arsip Rapor Siswa',
      rapor_sts: 'e-Rapor Tengah Semester',
      rapor_agama: 'Rapor Pencapaian Keagamaan',
    };
    setPendingTabForTeacher(tab);
    setTeacherTargetName(tabNames[tab] || 'Folder Arsip Guru');
    setTeacherSuccessCallback(null);
    setIsTeacherModalOpen(true);
  };

  // Direct Teacher Auth Request Handler (for template links like Template Rapor, Folder Kosong, etc.)
  const handleRequestTeacherAuth = async (targetName: string, onSuccessCallback?: () => void) => {
    if (!isAdmin) {
      const session = getActiveTeacherSession();
      if (session) {
        const verification = await verifyActiveTeacherSessionRealtime();
        if (verification.isValid) {
          if (onSuccessCallback) onSuccessCallback();
          return;
        }
        setActiveTeacher(null);
        setAuthNotification({
          message: verification.message || 'Sesi akses Anda telah dicabut oleh Administrator.',
          type: 'info',
        });
        setTimeout(() => setAuthNotification(null), 5000);
      }
    }

    setPendingTabForTeacher(null);
    setTeacherTargetName(targetName);
    setTeacherSuccessCallback(() => onSuccessCallback || null);
    setIsTeacherModalOpen(true);
  };

  // Protected edit handler (when user clicks Edit on any document card in-place)
  const handleEditFromList = (doc: DocumentItem) => {
    if (!isAdmin) {
      setPendingDocToEdit(doc);
      setIsLoginModalOpen(true);
    } else {
      setDocToEditModal(doc);
      setIsEditDocModalOpen(true);
    }
  };

  // Admin Preview Teacher handler
  // Preview uses the selected teacher identity for academic-access resolution,
  // but deliberately does NOT write to the normal teacher/e-Rapor session storage.
  const handlePreviewTeacher = (teacher: TeacherUser) => {
    if (teacher.status !== 'active') {
      setAuthNotification({
        message: `${teacher.name} sedang diblokir dan tidak dapat dipreview.`,
        type: 'info',
      });
      setTimeout(() => setAuthNotification(null), 3500);
      return;
    }

    setPreviewTeacher(teacher);
    syncUrlWithTab('rapor_sts');
    setCurrentTab('rapor_sts');
    setAuthNotification({
      message: `Preview e-Rapor dibuka sebagai ${teacher.name}.`,
      type: 'success',
    });
    setTimeout(() => setAuthNotification(null), 3500);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleExitPreviewTeacher = () => {
    setPreviewTeacher(null);
    setAuthNotification({
      message: 'Mode Preview Teacher ditutup. Anda kembali ke mode Admin.',
      type: 'info',
    });
    setTimeout(() => setAuthNotification(null), 3500);
  };

  // Teacher login success handler
  const handleTeacherLoginSuccess = (teacher: TeacherUser) => {
    justAuthenticatedTeacherIdRef.current = teacher.id;
    setPortalPasswordGateState('verified');
    setPortalPasswordMessage('');
    setSurveyDismissedTeacherId(null);
    setGuestTokenAuthRequired(false);
    setActiveTeacher(teacher);
    setIsTeacherModalOpen(false);
    void syncCurrentAccountToActivatedToken({
      accountName: teacher.name,
      accountId: teacher.id,
      accountRole: teacher.roleTitle || 'Guru SDIT AL FIKRI',
    });
    if (pendingTabForTeacher) {
      syncUrlWithTab(pendingTabForTeacher);
      setCurrentTab(pendingTabForTeacher);
      setPendingTabForTeacher(null);
    }
    if (teacherSuccessCallback) {
      teacherSuccessCallback();
      setTeacherSuccessCallback(null);
    }
    setAuthNotification({
      message: `Selamat datang, ${teacher.name}! Akses berhasil dibuka.`,
      type: 'success',
    });
    setTimeout(() => {
      setAuthNotification(null);
    }, 4000);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEraporAuthSuccess = () => {
    setIsEraporAuthModalOpen(false);
    syncUrlWithTab('rapor_sts');
    setCurrentTab('rapor_sts');
    setAuthNotification({
      message: 'Akses e-Rapor berhasil dibuka.',
      type: 'success',
    });
    setTimeout(() => setAuthNotification(null), 4000);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Teacher logout handler
  const handleTeacherLogout = () => {
    justAuthenticatedTeacherIdRef.current = null;
    setPortalPasswordGateState('needs_verify');
    setPortalPasswordMessage('');
    setSurveyDismissedTeacherId(null);
    setPreviewTeacher(null);
    logoutTeacher();
    clearPortalSessionToken();
    clearEraporSession();
    setIsEraporAuthModalOpen(false);
    setActiveTeacher(null);
    syncUrlWithTab('dashboard');
    setCurrentTab('dashboard');
    setAuthNotification({
      message: 'Sesi guru berhasil ditutup.',
      type: 'info',
    });
    setTimeout(() => {
      setAuthNotification(null);
    }, 4000);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Login success handler
  const handleLoginSuccess = () => {
    setPreviewTeacher(null);
    setGuestTokenAuthRequired(false);
    setIsAdmin(true);
    setIsLoginModalOpen(false);
    void syncCurrentAccountToActivatedToken({
      accountName: 'Administrator',
      accountId: 'ADMIN',
      accountRole: 'Admin Portal',
    });
    if (pendingDocToEdit) {
      // Buka popup edit berkas langsung di halaman saat ini tanpa mengalihkan ke menu pengaturan
      setDocToEditModal(pendingDocToEdit);
      setIsEditDocModalOpen(true);
      setPendingDocToEdit(null);
      setAuthNotification({
        message: 'Login Admin berhasil. Membuka formulir edit berkas...',
        type: 'success',
      });
    } else {
      syncUrlWithTab('admin');
      setCurrentTab('admin');
      setAuthNotification({
        message: 'Login Admin berhasil. Selamat datang di Panel Pengaturan & Kelola Data.',
        type: 'success',
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    setTimeout(() => {
      setAuthNotification(null);
    }, 4000);
  };

  // Logout handler
  const handleLogout = async () => {
    setPreviewTeacher(null);
    await logoutAdmin();
    clearEraporSession();
    setIsEraporAuthModalOpen(false);
    setIsAdmin(false);
    setEditingDocId(null);
    setPendingDocToEdit(null);
    syncUrlWithTab('dashboard');
    setCurrentTab('dashboard');
    setAuthNotification({
      message: 'Berhasil keluar dari mode Admin. Menu pengaturan telah dikunci untuk publik.',
      type: 'info',
    });
    setTimeout(() => {
      setAuthNotification(null);
    }, 4000);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Document Handlers (only executed via AdminView)
  const handleAddDocument = async (doc: Omit<DocumentItem, 'id' | 'createdAt' | 'updatedAt'>) => {
    await addDocument(doc);
  };

  const handleUpdateDocument = async (
    id: string,
    updates: Partial<Omit<DocumentItem, 'id' | 'createdAt'>>
  ) => {
    await updateDocument(id, updates);
  };

  const handleSaveDocModal = async (
    id: string,
    updates: Partial<Omit<DocumentItem, 'id' | 'createdAt'>>
  ) => {
    await handleUpdateDocument(id, updates);
    setAuthNotification({
      message: `Berkas "${updates.title || 'Dokumen'}" berhasil diperbarui.`,
      type: 'success',
    });
    setTimeout(() => setAuthNotification(null), 3500);
  };

  const handleDeleteDocModal = async (id: string) => {
    await handleDeleteDocument(id);
    setAuthNotification({
      message: 'Berkas berhasil dihapus dari arsip.',
      type: 'info',
    });
    setTimeout(() => setAuthNotification(null), 3500);
  };

  const handleDeleteDocument = async (id: string) => {
    await deleteDocument(id);
    if (editingDocId === id) setEditingDocId(null);
  };

  const handleDeleteMultipleDocuments = async (ids: string[]) => {
    await deleteMultipleDocuments(ids);
    if (editingDocId && ids.includes(editingDocId)) setEditingDocId(null);
  };

  const handleClearAllDocuments = async () => {
    await clearAllDocuments();
    setEditingDocId(null);
  };

  const handleResetDefaults = async () => {
    await resetToDefaultDocuments();
    setEditingDocId(null);
  };

  const handleUpdateTemplate = async (
    templateId: string,
    updates: Partial<SchoolTemplateItem>
  ) => {
    const updated = await updateStoredTemplate(templateId, updates);
    setTemplates(updated);
    setAuthNotification({
      message: 'Tautan template / folder berhasil diperbarui dan disinkronkan ke Cloud.',
      type: 'success',
    });
    setTimeout(() => {
      setAuthNotification(null);
    }, 4000);
  };

  // Exam Tracking Handlers
  const handleToggleTrackingCollected = async (id: string, isCollected: boolean) => {
    await toggleExamTrackingCollected(id, isCollected);
    setAuthNotification({
      message: isCollected
        ? 'Naskah soal ditandai: Sudah Dikumpulkan.'
        : 'Status naskah soal diubah: Belum Dikumpulkan.',
      type: 'success',
    });
    setTimeout(() => {
      setAuthNotification(null);
    }, 3000);
  };

  const handleToggleTrackingPrinted = async (id: string, isPrinted: boolean) => {
    await toggleExamTrackingPrinted(id, isPrinted);
    setAuthNotification({
      message: isPrinted
        ? 'Naskah soal ditandai: Sudah Selesai Diprint.'
        : 'Status naskah soal diubah: Belum Diprint.',
      type: 'success',
    });
    setTimeout(() => {
      setAuthNotification(null);
    }, 3000);
  };

  const handleAddExamTracking = async (
    data: Omit<ExamTrackingItem, 'id' | 'createdAt' | 'updatedAt'>
  ) => {
    await addExamTracking(data);
    setAuthNotification({
      message: `Monitoring naskah soal ${data.subject} (${data.classLevel}) berhasil ditambahkan.`,
      type: 'success',
    });
    setTimeout(() => {
      setAuthNotification(null);
    }, 3500);
  };

  const handleUpdateExamTracking = async (
    id: string,
    updates: Partial<ExamTrackingItem>
  ) => {
    await updateExamTracking(id, updates);
    setAuthNotification({
      message: 'Data monitoring naskah soal berhasil diperbarui.',
      type: 'success',
    });
    setTimeout(() => {
      setAuthNotification(null);
    }, 3500);
  };

  const handleDeleteExamTracking = async (id: string) => {
    await deleteExamTracking(id);
    setAuthNotification({
      message: 'Data monitoring naskah soal berhasil dihapus.',
      type: 'info',
    });
    setTimeout(() => {
      setAuthNotification(null);
    }, 3500);
  };

  const handleResetExamTrackings = async () => {
    const res = await resetToDefaultExamTrackings();
    setExamTrackings(res);
    setAuthNotification({
      message: 'Daftar monitoring soal berhasil direset ke standar SDIT AL FIKRI.',
      type: 'success',
    });
    setTimeout(() => {
      setAuthNotification(null);
    }, 3500);
  };

  // Exam Upload Handlers
  const handleUpdateExamConfig = async (updates: Partial<ExamUploadConfig>) => {
    const updated = await updateStoredExamConfig(updates);
    setExamConfig(updated);
    setAuthNotification({
      message: 'Pengaturan folder upload soal ujian berhasil diperbarui.',
      type: 'success',
    });
    setTimeout(() => {
      setAuthNotification(null);
    }, 4000);
  };

  const handleSubmitExam = async (
    submission: Omit<ExamSubmissionItem, 'id' | 'submittedAt' | 'status'>
  ) => {
    const created = await addExamSubmission(submission);
    setAuthNotification({
      message: `Terima kasih! Naskah soal ${created.subject} (${created.classLevel}) berhasil disetorkan.`,
      type: 'success',
    });
    setTimeout(() => {
      setAuthNotification(null);
    }, 4000);
  };

  const handleUpdateExamSubmission = async (
    id: string,
    updates: Partial<ExamSubmissionItem>
  ) => {
    await updateExamSubmission(id, updates);
    setAuthNotification({
      message: 'Status setoran naskah soal berhasil diperbarui.',
      type: 'success',
    });
    setTimeout(() => {
      setAuthNotification(null);
    }, 4000);
  };

  const handleDeleteExamSubmission = async (id: string) => {
    await deleteExamSubmission(id);
    setAuthNotification({
      message: 'Data setoran soal berhasil dihapus.',
      type: 'info',
    });
    setTimeout(() => {
      setAuthNotification(null);
    }, 4000);
  };

  const handleArchiveExamSubmission = async (
    submission: ExamSubmissionItem
  ): Promise<DocumentItem> => {
    const createdDoc = await archiveExamSubmissionToBankSoal(submission);
    setAuthNotification({
      message: `Soal ${submission.subject} (${submission.classLevel}) berhasil diarsipkan ke Bank Soal resmi.`,
      type: 'success',
    });
    setTimeout(() => {
      setAuthNotification(null);
    }, 4000);
    return createdDoc;
  };

  if (!isPortalContentAllowed) {
    const showPasswordModal = Boolean(
      activeTeacher &&
        !isAdmin &&
        !isLoginModalOpen &&
        portalPasswordGateState !== 'checking' &&
        portalPasswordGateState !== 'verified'
    );

    const passwordModalMode: 'needs_create' | 'needs_verify' | 'schema_missing' | 'network_error' =
      portalPasswordGateState === 'needs_create' ||
      portalPasswordGateState === 'schema_missing' ||
      portalPasswordGateState === 'network_error'
        ? portalPasswordGateState
        : 'needs_verify';

    return (
      <>
        <PortalGateScreen
          branding={branding}
          onTeacherLogin={() => {
            setPendingTabForTeacher(null);
            setTeacherTargetName('Portal Arsip SDIT AL FIKRI');
            setTeacherSuccessCallback(null);
            setIsTeacherModalOpen(true);
          }}
          onAdminLogin={() => setIsLoginModalOpen(true)}
          notificationMessage={authNotification?.message}
        />

        {activeTeacher && !isAdmin && portalPasswordGateState === 'checking' && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-xs">
            <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-2xl">
              <LazyViewLoader label="Memeriksa keamanan akun guru..." />
            </div>
          </div>
        )}

        {showPasswordModal && activeTeacher && (
          <ForceTeacherPasswordModal
            isOpen={true}
            teacher={activeTeacher}
            mode={passwordModalMode}
            statusMessage={portalPasswordMessage}
            onVerified={(updatedTeacher) => {
              justAuthenticatedTeacherIdRef.current = updatedTeacher.id;
              setActiveTeacher(updatedTeacher);
              setPortalPasswordGateState('verified');
              setPortalPasswordMessage('');
              setAuthNotification({
                message: `Selamat datang kembali, ${updatedTeacher.name}! Portal berhasil dibuka.`,
                type: 'success',
              });
              setTimeout(() => setAuthNotification(null), 4000);
            }}
            onLogoutTeacher={handleTeacherLogout}
            onRetryCheck={() => setPasswordRetryNonce((n) => n + 1)}
            onRequestAdminLogin={() => setIsLoginModalOpen(true)}
          />
        )}

        {isTeacherModalOpen && (
          <TeacherAuthModal
            isOpen={true}
            isRequired={false}
            mode="default"
            onClose={() => {
              setIsTeacherModalOpen(false);
              setPendingTabForTeacher(null);
              setTeacherSuccessCallback(null);
            }}
            onSuccess={handleTeacherLoginSuccess}
            targetFeatureName={teacherTargetName}
            onRequestAdminLogin={() => {
              setIsTeacherModalOpen(false);
              setIsLoginModalOpen(true);
            }}
          />
        )}

        {isLoginModalOpen && (
          <LoginModal
            isOpen={true}
            onClose={() => {
              setIsLoginModalOpen(false);
              setPendingDocToEdit(null);
            }}
            onSuccess={handleLoginSuccess}
            onBackToTeacherLogin={() => {
              setIsLoginModalOpen(false);
              if (!activeTeacher) {
                setPendingTabForTeacher(null);
                setTeacherTargetName('Portal Arsip SDIT AL FIKRI');
                setTeacherSuccessCallback(null);
                setIsTeacherModalOpen(true);
              }
            }}
          />
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-800 flex flex-col antialiased selection:bg-emerald-500/20 selection:text-emerald-900">
      {/* Top Navbar for Desktop & Bottom Nav for Mobile */}
      <Navbar
        currentTab={currentTab}
        onSelectTab={handleSelectTab}
        onOpenRaporSelector={() => setIsRaporSelectorModalOpen(true)}
        isAdmin={isAdmin}
        onLogout={handleLogout}
        onRequestLogin={() => setIsLoginModalOpen(true)}
        onRequestTeacherLogin={() => {
          setPendingTabForTeacher(null);
          setTeacherTargetName('Portal Arsip Guru');
          setTeacherSuccessCallback(null);
          setIsTeacherModalOpen(true);
        }}
        activeTeacher={activeTeacherWithProfile}
        onLogoutTeacher={handleTeacherLogout}
        pendingSubmissionsCount={pendingSubmissionsCount}
        pendingAnalysisCount={pendingAnalysisCount}
        studentCount={students.length}
        branding={branding}
        onOpenQris={() => setIsAppQrisModalOpen(true)}
        documentCounts={documentCounts}
        globalSearch={globalSearch}
        onGlobalSearchChange={setGlobalSearch}
        onOpenProfileModal={(tab) => {
          setProfileModalTab(tab);
          setIsProfileModalOpen(true);
        }}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#F8FAFC]">
        {/* Global Notification Banner */}
        {authNotification && (
          <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-50 max-w-sm p-4 bg-white border border-amber-300 text-slate-800 rounded-2xl shadow-xl flex items-start gap-3 animate-slide-in print:hidden">
            <span className="w-2 h-2 rounded-full bg-amber-500 mt-1.5 flex-shrink-0 animate-pulse"></span>
            <div className="flex-1">
              <p className="text-xs font-semibold leading-relaxed text-slate-800">
                {authNotification.message}
              </p>
            </div>
            <button
              onClick={() => setAuthNotification(null)}
              className="text-slate-400 hover:text-slate-700 p-0.5 rounded-lg cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* ADMIN PREVIEW TEACHER BANNER */}
        {isAdmin && previewTeacher && (
          <div className="sticky top-0 z-40 px-3 sm:px-5 pt-3 print:hidden">
            <div className="max-w-7xl mx-auto rounded-2xl border border-violet-200 bg-white/95 backdrop-blur-xl shadow-md">
              <div className="px-3.5 py-3 sm:px-4 flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-violet-100 border border-violet-200 text-violet-700 flex items-center justify-center shrink-0">
                  👁
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-violet-700">Admin Preview</span>
                    <span className="text-[10px] text-slate-400">•</span>
                    <span className="text-xs font-bold text-slate-800 truncate">{previewTeacher.name}</span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                    Melihat e-Rapor menggunakan akses akademik guru ini · ID {previewTeacher.id}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExitPreviewTeacher}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-violet-50 hover:bg-violet-100 border border-violet-200 text-[10px] font-bold text-violet-700 transition-colors cursor-pointer"
                >
                  Keluar Preview
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Content Views */}
        <main className="flex-1 pb-24 sm:pb-28 md:pb-8 print:pb-0">
          <Suspense fallback={<LazyViewLoader label="Memuat halaman..." />}>
            {currentTab === 'dashboard' && (
              <DashboardView
                documents={documents}
                templates={templates}
                examConfig={examConfig}
                examSubmissions={examSubmissions}
                isAdmin={isAdmin}
                activeTeacher={activeTeacherWithProfile}
                onLogout={handleLogout}
                onRequestLogin={() => setIsLoginModalOpen(true)}
                onLogoutTeacher={handleTeacherLogout}
                onRequestTeacherAuth={handleRequestTeacherAuth}
                onNavigate={handleSelectTab}
                onEditDocument={handleEditFromList}
                onUpdateTemplate={handleUpdateTemplate}
                onUpdateExamConfig={handleUpdateExamConfig}
                onOpenUploadModal={() => setIsUploadModalOpen(true)}
                onOpenRaporSts={() => handleSelectTab('rapor_sts')}
                onOpenRaporAgama={() => handleSelectTab('rapor_agama')}
                branding={branding}
                globalSearch={globalSearch}
                onGlobalSearchChange={setGlobalSearch}
                onOpenToolsInfo={() => setIsInfoBoardManuallyOpened(true)}
                showToolsInfoButton={infoBoardConfig.enabled}
                onUpdateBranding={async (newBranding) => {
                  setBranding(newBranding);
                  await updateStoredBranding(newBranding);
                }}
              />
            )}

            {currentTab === 'rapor_sts' && (
              isAdmin && !previewTeacher ? (
                <EraporAdminDashboard
                  onBack={() => handleSelectTab('dashboard')}
                  onPreviewTeacher={handlePreviewTeacher}
                  onNavigate={handleSelectTab}
                  showNotification={(msg, type) => {
                    setAuthNotification({ message: msg, type: type || 'success' });
                    setTimeout(() => setAuthNotification(null), 3500);
                  }}
                />
              ) : (
                <RaporWorkspace
                  onBack={() => handleSelectTab('dashboard')}
                  isAdmin={isAdmin}
                  previewTeacher={previewTeacher}
                  onLogoutTeacher={handleTeacherLogout}
                />
              )
            )}

            {currentTab === 'rapor_agama' && (
              isAdmin || activeTeacher ? (
                <RaporAgamaWorkspace
                  onBack={() => handleSelectTab('dashboard')}
                  isAdmin={isAdmin}
                  activeTeacher={activeTeacher}
                  previewTeacher={previewTeacher}
                  onOpenAdminSettings={() => handleSelectTab('academic_settings')}
                  onDirtyChange={setRaporAgamaDirtyCount}
                />
              ) : (
                <div className="max-w-md mx-auto my-20 p-8 bg-white border border-slate-200 rounded-3xl text-center shadow-lg">
                  <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 mx-auto flex items-center justify-center mb-4">
                    🔒
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 mb-2">Akses Guru Diperlukan</h2>
                  <p className="text-xs text-slate-600 mb-6 leading-relaxed">
                    Silakan masuk menggunakan akun Guru / Ustadz Pembimbing atau Admin untuk membuka Rapor Pencapaian Keagamaan.
                  </p>
                  <button
                    onClick={() => openTeacherAuthForTab('rapor_agama')}
                    className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-2xl shadow-sm transition-colors cursor-pointer"
                  >
                    Masuk Sebagai Guru / Pembimbing
                  </button>
                </div>
              )
            )}

            {currentTab === 'administrasi' && (
              <AdministrasiView
                documents={documents}
                onEditDocument={handleEditFromList}
              />
            )}

            {currentTab === 'soal' && (
              <SoalView
                documents={documents}
                onEditDocument={handleEditFromList}
                onNavigateToUpload={() => handleSelectTab('tracking_soal')}
                onNavigateToTracking={() => handleSelectTab('tracking_soal')}
              />
            )}

            {currentTab === 'tracking_soal' && (
              <TrackingSoalView
                isAdmin={isAdmin}
                schoolYears={DEFAULT_SCHOOL_YEAR_OPTIONS}
                onRequestLogin={() => setIsLoginModalOpen(true)}
              />
            )}

            {currentTab === 'sertifikat' && (
              <SertifikatView
                documents={documents}
                onEditDocument={handleEditFromList}
              />
            )}

            {currentTab === 'rapor' && (
              <RaporView
                documents={documents}
                onEditDocument={handleEditFromList}
              />
            )}

            {currentTab === 'student_db' && (
              isAdmin ? (
                <div className="p-4 sm:p-6 md:p-8 max-w-7xl mx-auto w-full">
                  <StudentDatabaseView
                    classes={[
                      { id: '1A', name: '1A' },
                      { id: '1B', name: '1B' },
                      { id: '2A', name: '2A' },
                      { id: '2B', name: '2B' },
                      { id: '2C', name: '2C' },
                      { id: '3A', name: '3A' },
                      { id: '3B', name: '3B' },
                      { id: '3C', name: '3C' },
                      { id: '4A', name: '4A' },
                      { id: '4B', name: '4B' },
                      { id: '5A', name: '5A' },
                      { id: '5B', name: '5B' },
                      { id: '6A', name: '6A' },
                      { id: '6B', name: '6B' },
                    ]}
                  />
                </div>
              ) : (
                <div className="max-w-md mx-auto my-20 p-8 bg-white border border-slate-200 rounded-3xl text-center shadow-lg">
                  <div className="w-14 h-14 rounded-2xl bg-teal-50 border border-teal-200 text-teal-600 mx-auto flex items-center justify-center mb-4 text-xl">
                    🔒
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 mb-2">Khusus Mode Admin</h2>
                  <p className="text-xs text-slate-500 mb-6 leading-relaxed">
                    Halaman Data Siswa ini cuma bisa dibuka pakai akun Admin SDIT AL FIKRI ya.
                  </p>
                  <button
                    onClick={() => setIsLoginModalOpen(true)}
                    className="px-6 py-3 bg-[#176B45] hover:bg-[#125335] text-white text-xs font-bold rounded-2xl shadow-sm transition-all cursor-pointer"
                  >
                    Masuk sebagai Admin
                  </button>
                </div>
              )
            )}

            {currentTab === 'academic_settings' && (
              isAdmin ? (
                <AcademicSettingsView
                  showNotification={(msg, type) => {
                    setAuthNotification({ message: msg, type: type || 'success' });
                    setTimeout(() => setAuthNotification(null), 3500);
                  }}
                />
              ) : (
                <div className="max-w-md mx-auto my-20 p-8 bg-white border border-slate-200 rounded-3xl text-center shadow-lg">
                  <div className="w-14 h-14 rounded-2xl bg-sky-50 border border-sky-200 text-sky-600 mx-auto flex items-center justify-center mb-4 text-xl">
                    🔒
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 mb-2">Khusus Mode Admin</h2>
                  <p className="text-xs text-slate-500 mb-6 leading-relaxed">
                    Pengaturan Akademik hanya bisa diubah oleh Admin SDIT AL FIKRI.
                  </p>
                  <button
                    onClick={() => setIsLoginModalOpen(true)}
                    className="px-6 py-3 bg-[#176B45] hover:bg-[#125335] text-white text-xs font-bold rounded-2xl shadow-sm transition-all cursor-pointer"
                  >
                    Masuk sebagai Admin
                  </button>
                </div>
              )
            )}

            {currentTab === 'admin' && (
              isAdmin ? (
                <AdminView
                  documents={documents}
                  templates={templates}
                  examConfig={examConfig}
                  examSubmissions={examSubmissions}
                  onAddDocument={handleAddDocument}
                  onUpdateDocument={handleUpdateDocument}
                  onDeleteDocument={handleDeleteDocument}
                  onDeleteMultipleDocuments={handleDeleteMultipleDocuments}
                  onClearAllDocuments={handleClearAllDocuments}
                  onResetDefaults={handleResetDefaults}
                  onLogout={handleLogout}
                  editingDocId={editingDocId}
                  onClearEditing={() => setEditingDocId(null)}
                  onUpdateTemplate={handleUpdateTemplate}
                  onUpdateExamConfig={handleUpdateExamConfig}
                  onUpdateExamSubmission={handleUpdateExamSubmission}
                  onDeleteExamSubmission={handleDeleteExamSubmission}
                  onArchiveExamSubmission={handleArchiveExamSubmission}
                  branding={branding}
                  onBrandingUpdated={(newBranding) => setBranding(newBranding)}
                  onPreviewTeacher={handlePreviewTeacher}
                  showNotification={(msg, type) => {
                    setAuthNotification({ message: msg, type: type || 'success' });
                    setTimeout(() => setAuthNotification(null), 3500);
                  }}
                />
              ) : (
                <div className="max-w-md mx-auto my-20 p-8 bg-white border border-slate-200 rounded-3xl text-center shadow-lg">
                  <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 mx-auto flex items-center justify-center mb-4 text-xl">
                    🔒
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 mb-2">Khusus Mode Admin</h2>
                  <p className="text-xs text-slate-500 mb-6 leading-relaxed">
                    Menu Pengaturan &amp; Kelola Data hanya bisa dibuka oleh Admin SDIT AL FIKRI.
                  </p>
                  <button
                    onClick={() => setIsLoginModalOpen(true)}
                    className="px-6 py-3 bg-[#176B45] hover:bg-[#125335] text-white text-xs font-bold rounded-2xl shadow-sm transition-all cursor-pointer"
                  >
                    Masuk sebagai Admin
                  </button>
                </div>
              )
            )}
          </Suspense>
        </main>

        {/* Subtle App Footer with Separate Admin Access (Opsi B) */}
        <footer className="mt-auto border-t border-slate-200/70 bg-white/75 px-4 sm:px-8 pt-4 pb-24 md:pb-5 print:hidden">
          <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
            <span className="font-medium">
              Arsip Digital SDIT AL FIKRI
            </span>
            {isAdmin ? (
              <button
                type="button"
                onClick={() => void handleSelectTab('admin')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-emerald-700 hover:bg-emerald-50 font-semibold transition-colors cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Panel Pengaturan Admin</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsLoginModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 font-medium transition-colors cursor-pointer"
              >
                <Lock className="w-3 h-3" />
                <span>Akses Admin</span>
              </button>
            )}
          </div>
        </footer>
      </div>

      {/* Teacher Exam Upload Modal Form */}
      {isUploadModalOpen && (
        <Suspense fallback={null}>
          <UploadSoalModal
            isOpen={true}
            config={examConfig}
            availableYears={availableYears}
            defaultTeacherName={activeTeacherWithProfile?.name || ''}
            defaultTeacherPhone={activeTeacherWithProfile?.phone || ''}
            onClose={() => setIsUploadModalOpen(false)}
            onSubmit={handleSubmitExam}
          />
        </Suspense>
      )}

      {/* Teacher Profile & Photo Modal */}
      {isProfileModalOpen && activeTeacherWithProfile && (
        <Suspense fallback={null}>
          <TeacherProfileModal
            isOpen={true}
            initialTab={profileModalTab}
            teacher={activeTeacherWithProfile}
            onClose={() => setIsProfileModalOpen(false)}
            onProfileSaved={(updated) => {
              setTeacherProfile({
                id: updated.id,
                nickname: updated.nickname,
                roleTitle: updated.roleTitle,
                phone: updated.phone,
                email: updated.email,
                subjectsNote: updated.subjectsNote,
                bio: updated.bio,
                photoUrl: updated.photoUrl,
                updatedAt: updated.profileUpdatedAt || new Date().toISOString(),
              });
              setAuthNotification({
                message: 'Sip! Profil & foto kamu berhasil diperbarui.',
                type: 'success',
              });
              setTimeout(() => setAuthNotification(null), 3500);
            }}
            onOpenEraporAuth={() => setIsEraporAuthModalOpen(true)}
          />
        </Suspense>
      )}

      {/* e-Rapor Authentication Modal */}
      {isEraporAuthModalOpen && (
        <Suspense fallback={null}>
          <EraporAuthModal
            isOpen={true}
            teacher={activeTeacherWithProfile}
            onClose={() => setIsEraporAuthModalOpen(false)}
            onSuccess={handleEraporAuthSuccess}
          />
        </Suspense>
      )}

      {/* Rapor Type Selection Popup (from Navbar) */}
      {isRaporSelectorModalOpen && (
        <Suspense fallback={null}>
          <RaporTypeSelectionModal
            isOpen={true}
            onClose={() => setIsRaporSelectorModalOpen(false)}
            isAdmin={isAdmin}
            examConfig={examConfig}
            onSelectRaporSts={() => {
              void handleSelectTab('rapor_sts');
            }}
            onSelectRaporAgama={() => {
              void handleSelectTab('rapor_agama');
            }}
            onOpenEditLinkModal={() => setIsEditLinkFromAppModalOpen(true)}
          />
        </Suspense>
      )}

      {/* Edit Link Rapor Semester Akhir Modal (from Navbar Popup Admin Gear) */}
      {isEditLinkFromAppModalOpen && (
        <Suspense fallback={null}>
          <EditCustomWebLinkModal
            isOpen={true}
            config={examConfig}
            onClose={() => setIsEditLinkFromAppModalOpen(false)}
            onSave={handleUpdateExamConfig}
          />
        </Suspense>
      )}

      {/* Teacher Authentication Modal (Whitelist by Name / Nickname) */}
      {(isTeacherModalOpen || isMandatoryTokenIdentityRequired) && (
        <TeacherAuthModal
          isOpen={true}
          isRequired={isMandatoryTokenIdentityRequired}
          mode={isMandatoryTokenIdentityRequired ? 'token_identity' : 'default'}
          onClose={() => {
            if (isMandatoryTokenIdentityRequired) return;
            setIsTeacherModalOpen(false);
            setPendingTabForTeacher(null);
            setTeacherSuccessCallback(null);
          }}
          onSuccess={handleTeacherLoginSuccess}
          targetFeatureName={teacherTargetName}
          onRequestAdminLogin={
            isMandatoryTokenIdentityRequired
              ? () => setIsLoginModalOpen(true)
              : undefined
          }
        />
      )}

      {/* In-Place Quick Edit Document Modal for all views */}
      {isEditDocModalOpen && (
        <Suspense fallback={null}>
          <EditDocumentModal
            isOpen={true}
            document={docToEditModal}
            availableYears={availableYears}
            onClose={() => {
              setIsEditDocModalOpen(false);
              setDocToEditModal(null);
            }}
            onSave={handleSaveDocModal}
            onDelete={handleDeleteDocModal}
          />
        </Suspense>
      )}

      {/* Login Authentication Modal */}
      {isLoginModalOpen && (
        <LoginModal
          isOpen={true}
          onClose={() => {
            setIsLoginModalOpen(false);
            setPendingDocToEdit(null);
          }}
          onSuccess={handleLoginSuccess}
        />
      )}

      {/* Global Mobile QRIS & Profile Modal */}
      {isAppQrisModalOpen && (
        <Suspense fallback={null}>
          <PersonalQrisModal
            isOpen={true}
            onClose={() => setIsAppQrisModalOpen(false)}
            branding={branding}
            onBrandingUpdated={async (newBranding) => {
              setBranding(newBranding);
              await updateStoredBranding(newBranding);
            }}
            isAdmin={isAdmin}
          />
        </Suspense>
      )}

      {/* Teacher Satisfaction Survey Modal (Auto-Prompt per Teacher Identity across Devices) */}
      {shouldShowTeacherSurvey && activeTeacher && (
        <Suspense fallback={null}>
          <TeacherSurveyModal
            isOpen={true}
            teacher={activeTeacher}
            onClose={() => {
              if (!isSurveyMandatory) {
                setSurveyDismissedTeacherId(activeTeacher.id);
              }
            }}
            onSwitchAccount={() => {
              handleTeacherLogout();
              setTeacherTargetName('Ganti Akun Guru');
              setIsTeacherModalOpen(true);
            }}
            onSubmitted={(savedSurvey) => {
              setSurveyState({
                teacherId: activeTeacher.id,
                checked: true,
                submittedSurvey: savedSurvey,
              });
              setAuthNotification({
                message: 'Sip, mantap! Terima kasih sudah mengisi survei SULINGJEK, semua menu sudah terbuka.',
                type: 'success',
              });
              setTimeout(() => setAuthNotification(null), 4000);
            }}
          />
        </Suspense>
      )}

      {/* Teacher Important Info Board Modal (Reminder that Web = Helper Tool Only) */}
      {shouldShowInfoBoardModal && (
        <Suspense fallback={null}>
          <TeacherToolsInfoModal
            isOpen={true}
            config={infoBoardConfig}
            onAcknowledge={handleAcknowledgeInfoBoard}
          />
        </Suspense>
      )}

      {/* Rapor Agama Unsaved Tab Navigation Guard */}
      {pendingTabAfterAgamaGuard && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setPendingTabAfterAgamaGuard(null);
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl p-5 sm:p-6 space-y-4"
          >
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-slate-900">
                Ada Nilai Rapor Agama Belum Disimpan
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Anda masih memiliki <strong className="tabular-nums">{raporAgamaDirtyCount} perubahan nilai</strong> yang belum disimpan. Jika berpindah menu sekarang, perubahan tersebut akan hilang.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPendingTabAfterAgamaGuard(null)}
                className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                Kembali &amp; Simpan
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingTabAfterAgamaGuard;
                  setPendingTabAfterAgamaGuard(null);
                  setRaporAgamaDirtyCount(0);
                  void handleSelectTab(target, true);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
              >
                Keluar Tanpa Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Android Double-Back to Exit Floating Notification */}
      {showExitPrompt && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-slate-900/95 border border-[#2F374E] text-white text-xs font-semibold shadow-2xl backdrop-blur-md animate-fade-in flex items-center gap-2 pointer-events-none print:hidden">
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
          <span>Tekan sekali lagi untuk keluar dari web</span>
        </div>
      )}
    </div>
  );
}

