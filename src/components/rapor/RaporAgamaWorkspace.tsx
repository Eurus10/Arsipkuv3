import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  AlertCircle,
  ArrowLeft,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Edit2,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  HelpCircle,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { QuickHelpModal } from '../common/QuickHelpModal';
import {
  DEFAULT_RAPOR_AGAMA_ITEMS,
  DEFAULT_RAPOR_AGAMA_MENTORS,
  DEFAULT_RAPOR_AGAMA_SETTINGS,
  RAPOR_AGAMA_CATEGORY_META,
  RaporAgamaCategory,
  RaporAgamaClassPermission,
  RaporAgamaItem,
  RaporAgamaItemScope,
  RaporAgamaMentorAssignment,
  RaporAgamaPredicate,
  RaporAgamaSettings,
  getRaporAgamaKeterangan,
} from '../../types/raporAgama';
import {
  ALL_RAPOR_AGAMA_CATEGORIES,
  ClassScoresMap,
  addCustomRaporAgamaItem,
  archiveRaporAgamaItem,
  clearRaporAgamaMetaCache,
  clearRaporAgamaSyncErrors,
  deleteCustomRaporAgamaItem,
  doesTeacherMatchSignature,
  fetchRaporAgamaClassScores,
  fetchRaporAgamaItems,
  fetchRaporAgamaMentors,
  fetchRaporAgamaSettings,
  filterItemsForClass,
  getLastRaporAgamaSyncError,
  resolveRaporAgamaPermissions,
  saveRaporAgamaScoresBatch,
  updateRaporAgamaItem,
} from '../../services/raporAgamaService';
import {
  isRaporAgamaSupabaseConfigured,
  syncRaporAgamaSupabaseConfigFromCloud,
} from '../../services/supabaseRaporAgama';
import {
  Student,
  getStoredStudentsLocal,
  subscribeToStudents,
} from '../../services/studentStorage';
import {
  DEFAULT_RAPOR_SCHOOL_YEARS,
  fetchGlobalRaporConfig,
  getGradeLevel,
  getStoredRaporSchoolYears,
} from '../../services/raporStsService';
import { getStoredMasterClasses } from '../../services/storage';
import { getTeacherAcademicAccess } from '../../services/teacherAcademicAccessService';
import { registerModal } from '../../utils/modalNavigation';
import type { TeacherUser } from '../../types';

interface RaporAgamaWorkspaceProps {
  onBack: () => void;
  isAdmin?: boolean;
  activeTeacher?: TeacherUser | null;
  previewTeacher?: TeacherUser | null;
  onOpenAdminSettings?: () => void;
  onDirtyChange?: (dirtyCount: number) => void;
}

type InputMode = 'per_student' | 'per_item' | 'recap';
type CategoryFilter = 'all' | RaporAgamaCategory;
type RecapFilter = 'all' | 'incomplete' | 'complete';

const PREDICATE_OPTIONS: Array<{ value: RaporAgamaPredicate; label: string }> = [
  { value: 'A', label: 'A' },
  { value: 'B', label: 'B' },
  { value: 'C', label: 'C' },
  { value: '', label: '-' },
];

const DEFAULT_CLASS_LIST = [
  '1A',
  '1B',
  '2A',
  '2B',
  '2C',
  '3A',
  '3B',
  '3C',
  '4A',
  '4B',
  '5A',
  '5B',
  '6A',
  '6B',
];

function extractWalasFromRoleTitle(roleTitle?: string): string | null {
  if (!roleTitle) return null;
  const match = roleTitle.match(/wali\s*kelas\s*(\d+\s*[a-z])/i);
  if (!match) return null;
  return match[1].replace(/\s+/g, '').toUpperCase();
}

function getCompactPredicateBtnClass(
  value: RaporAgamaPredicate,
  isSelected: boolean,
  disabled: boolean
): string {
  const base =
    'w-9 h-9 sm:w-7 sm:h-7 rounded-lg sm:rounded-md text-xs sm:text-[11px] font-bold border transition-colors tabular-nums flex items-center justify-center shrink-0';
  if (disabled) {
    return `${base} ${
      isSelected
        ? value === 'A'
          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
          : value === 'B'
          ? 'bg-sky-50 border-sky-200 text-sky-800'
          : value === 'C'
          ? 'bg-amber-50 border-amber-200 text-amber-800'
          : 'bg-slate-100 border-slate-200 text-slate-600'
        : 'bg-slate-50 border-slate-200/70 text-slate-300'
    } cursor-not-allowed`;
  }

  if (isSelected) {
    if (value === 'A') return `${base} bg-emerald-600 border-emerald-700 text-white cursor-pointer`;
    if (value === 'B') return `${base} bg-sky-600 border-sky-700 text-white cursor-pointer`;
    if (value === 'C') return `${base} bg-amber-500 border-amber-600 text-white cursor-pointer`;
    return `${base} bg-slate-700 border-slate-800 text-white cursor-pointer`;
  }

  return `${base} bg-white hover:bg-slate-100 border-slate-200 text-slate-600 hover:text-slate-900 cursor-pointer`;
}

export const RaporAgamaWorkspace: React.FC<RaporAgamaWorkspaceProps> = ({
  onBack,
  isAdmin = false,
  activeTeacher = null,
  previewTeacher = null,
  onOpenAdminSettings,
  onDirtyChange,
}) => {
  const effectiveTeacher = previewTeacher || activeTeacher || null;
  const effectiveIsAdmin = isAdmin && !previewTeacher;

  // Core metadata & config state
  const [students, setStudents] = useState<Student[]>(() => getStoredStudentsLocal());
  const [settings, setSettings] = useState<RaporAgamaSettings>(DEFAULT_RAPOR_AGAMA_SETTINGS);
  const [mentors, setMentors] = useState<RaporAgamaMentorAssignment[]>(
    DEFAULT_RAPOR_AGAMA_MENTORS
  );
  const [allItems, setAllItems] = useState<RaporAgamaItem[]>(DEFAULT_RAPOR_AGAMA_ITEMS);
  const [walasClassNames, setWalasClassNames] = useState<string[]>([]);
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [supabaseConnected, setSupabaseConnected] = useState<boolean>(() =>
    isRaporAgamaSupabaseConfigured()
  );
  const [syncErrorMessage, setSyncErrorMessage] = useState<string | null>(null);

  // Selected class & period (empty initially to avoid hardcoded 2C double-fetch)
  const [selectedClass, setSelectedClass] = useState<string>('');
  const [schoolYear, setSchoolYear] = useState<string>(
    DEFAULT_RAPOR_AGAMA_SETTINGS.activeSchoolYear
  );
  const [semester, setSemester] = useState<'Ganjil' | 'Genap'>(
    DEFAULT_RAPOR_AGAMA_SETTINGS.activeSemester
  );

  // Scores state & pending dirty tracking
  const [scoresMap, setScoresMap] = useState<ClassScoresMap>({});
  const [pendingUpdates, setPendingUpdates] = useState<Record<string, RaporAgamaPredicate>>({});
  const [isLoadingScores, setIsLoadingScores] = useState<boolean>(false);
  const [isSavingScores, setIsSavingScores] = useState<boolean>(false);
  const [isCopyingGanjil, setIsCopyingGanjil] = useState<boolean>(false);
  const [isExportingExcel, setIsExportingExcel] = useState<boolean>(false);
  const [exportMenuOpen, setExportMenuOpen] = useState<boolean>(false);

  // Workspace view state
  const [inputMode, setInputMode] = useState<InputMode>('per_student');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [perItemCategory, setPerItemCategory] = useState<RaporAgamaCategory>('tahfidz');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [itemSearch, setItemSearch] = useState<string>('');
  const [recapSearch, setRecapSearch] = useState<string>('');
  const [recapFilter, setRecapFilter] = useState<RecapFilter>('all');
  const [onlyEditableCats, setOnlyEditableCats] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [collapsedCats, setCollapsedCats] = useState<Record<RaporAgamaCategory, boolean>>({
    tahfidz: false,
    doa: false,
    amaliyah: false,
    surah_pilihan: false,
    hadits: false,
  });

  // Feedback banner
  const [notice, setNotice] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  // Modals
  const [itemModalOpen, setItemModalOpen] = useState<boolean>(false);
  const [modalTargetCategory, setModalTargetCategory] =
    useState<RaporAgamaCategory>('doa');
  const [editingItem, setEditingItem] = useState<RaporAgamaItem | null>(null);
  const [itemTitleLatin, setItemTitleLatin] = useState<string>('');
  const [itemTitleArabic, setItemTitleArabic] = useState<string>('');
  const [itemScopeType, setItemScopeType] = useState<RaporAgamaItemScope>('grade');
  const [isSavingItem, setIsSavingItem] = useState<boolean>(false);
  const [deleteItemTarget, setDeleteItemTarget] = useState<RaporAgamaItem | null>(null);
  const [isDeletingItem, setIsDeletingItem] = useState<boolean>(false);
  const [showHiddenItemsModal, setShowHiddenItemsModal] = useState<boolean>(false);
  const [restoringItemId, setRestoringItemId] = useState<string | null>(null);
  const [bulkConfirmState, setBulkConfirmState] = useState<
    | null
    | { scope: 'student_category'; category: RaporAgamaCategory; label: string }
    | { scope: 'item_all_students'; itemId: string; label: string }
  >(null);
  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(false);
  const [pendingNavAction, setPendingNavAction] = useState<
    | null
    | { type: 'back' }
    | { type: 'class'; value: string }
    | { type: 'schoolYear'; value: string }
    | { type: 'semester'; value: 'Ganjil' | 'Genap' }
  >(null);

  const showNotice = useCallback(
    (type: 'success' | 'error' | 'info', message: string) => {
      setNotice({ type, message });
      window.setTimeout(() => {
        setNotice((prev) => (prev?.message === message ? null : prev));
      }, 4500);
    },
    []
  );

  // Subscribe to students list
  useEffect(() => {
    const unsubscribe = subscribeToStudents((list) => {
      setStudents(list);
    });
    return () => unsubscribe();
  }, []);

  // Build master list of classes available in SDIT AL FIKRI
  const allClasses = useMemo(() => {
    const set = new Set<string>(DEFAULT_CLASS_LIST);
    try {
      getStoredMasterClasses().forEach((mc) => {
        if (mc.name) set.add(mc.name.trim().toUpperCase());
      });
    } catch {
      // ignore
    }
    students.forEach((s) => {
      if (s.classId) set.add(s.classId.trim().toUpperCase());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [students]);

  const schoolYearOptions = useMemo(() => {
    const base = new Set<string>([
      settings.activeSchoolYear || '2026/2027',
      ...getStoredRaporSchoolYears(),
      ...DEFAULT_RAPOR_SCHOOL_YEARS,
      '2026/2027',
    ]);
    return Array.from(base).sort((a, b) => b.localeCompare(a));
  }, [settings.activeSchoolYear]);

  // Initial load: hydrate Supabase Rapor Agama config from Firestore first, then fetch metadata
  useEffect(() => {
    let active = true;

    const loadInitial = async () => {
      setIsInitializing(true);
      try {
        clearRaporAgamaSyncErrors();
        await syncRaporAgamaSupabaseConfigFromCloud().catch(() => false);
        if (active) {
          setSupabaseConnected(isRaporAgamaSupabaseConfigured());
        }

        const [loadedSettings, loadedMentors, loadedItems, globalConfig] = await Promise.all([
          fetchRaporAgamaSettings(),
          fetchRaporAgamaMentors(),
          fetchRaporAgamaItems(),
          fetchGlobalRaporConfig().catch(() => null),
        ]);

        if (!active) return;

        setSyncErrorMessage(getLastRaporAgamaSyncError());
        setSettings(loadedSettings);
        setSchoolYear(loadedSettings.activeSchoolYear || '2026/2027');
        setSemester(loadedSettings.activeSemester === 'Genap' ? 'Genap' : 'Ganjil');
        setMentors(loadedMentors);
        setAllItems(loadedItems);

        const walasSet = new Set<string>();

        if (effectiveTeacher && !effectiveIsAdmin) {
          if (effectiveTeacher.id) {
            try {
              const access = await getTeacherAcademicAccess(effectiveTeacher.id);
              const homeroomClassIds = new Set(
                access.homeroomAssignments.map((a) => a.classId)
              );
              access.classes.forEach((cls) => {
                if (homeroomClassIds.has(cls.id) && cls.name) {
                  walasSet.add(cls.name.trim().toUpperCase());
                }
              });
            } catch {
              // Teacher may not have classroom subject assignments
            }
          }

          if (globalConfig?.classTeachers) {
            Object.entries(globalConfig.classTeachers).forEach(([clsName, rawProfile]) => {
              const profile = rawProfile as { name?: string } | undefined;
              if (
                profile?.name &&
                doesTeacherMatchSignature(effectiveTeacher, {
                  signatureName: profile.name,
                })
              ) {
                walasSet.add(clsName.trim().toUpperCase());
              }
            });
          }

          try {
            getStoredMasterClasses().forEach((mc) => {
              if (
                mc.waliKelas &&
                doesTeacherMatchSignature(effectiveTeacher, {
                  signatureName: mc.waliKelas,
                })
              ) {
                walasSet.add(mc.name.trim().toUpperCase());
              }
            });
          } catch {
            // ignore
          }

          const fromRoleTitle = extractWalasFromRoleTitle(effectiveTeacher.roleTitle);
          if (fromRoleTitle) {
            walasSet.add(fromRoleTitle);
          }
        }

        if (active) {
          setWalasClassNames(Array.from(walasSet));
        }
      } finally {
        if (active) setIsInitializing(false);
      }
    };

    void loadInitial();

    return () => {
      active = false;
    };
  }, [effectiveTeacher?.id, effectiveTeacher?.name, effectiveTeacher?.roleTitle, effectiveIsAdmin]);

  // Resolve permissions across all classes
  const permissionsByClass = useMemo<Record<string, RaporAgamaClassPermission>>(() => {
    return resolveRaporAgamaPermissions({
      allClasses,
      isAdmin: effectiveIsAdmin,
      teacher: effectiveTeacher,
      mentors,
      walasClassNames,
    });
  }, [allClasses, effectiveIsAdmin, effectiveTeacher, mentors, walasClassNames]);

  const accessibleClasses = useMemo(() => {
    return allClasses.filter((cls) => permissionsByClass[cls]?.roleMode !== 'none');
  }, [allClasses, permissionsByClass]);

  useEffect(() => {
    if (isInitializing || accessibleClasses.length === 0) return;
    if (!selectedClass || !accessibleClasses.includes(selectedClass)) {
      setSelectedClass(accessibleClasses[0]);
    }
  }, [isInitializing, accessibleClasses, selectedClass]);

  const activePermission: RaporAgamaClassPermission = useMemo(() => {
    return (
      permissionsByClass[selectedClass] || {
        className: selectedClass,
        gradeLevel: getGradeLevel(selectedClass),
        roleMode: 'none',
        editableCategories: [],
        canManageCustomItems: false,
        mentorSignatureName: 'USTADZ PEMBIMBING',
      }
    );
  }, [permissionsByClass, selectedClass]);

  // For Walas, collapse read-only categories & default Per Materi dropdown to 'doa'
  useEffect(() => {
    if (activePermission.roleMode === 'walas') {
      setCollapsedCats({
        tahfidz: true,
        doa: false,
        amaliyah: true,
        surah_pilihan: true,
        hadits: false,
      });
      setPerItemCategory((prev) =>
        activePermission.editableCategories.includes(prev) ? prev : 'doa'
      );
    } else {
      setCollapsedCats({
        tahfidz: false,
        doa: false,
        amaliyah: false,
        surah_pilihan: false,
        hadits: false,
      });
    }
  }, [activePermission.roleMode, selectedClass]);

  // Students in selected class
  const classStudents = useMemo(() => {
    const norm = selectedClass.trim().toUpperCase();
    return students
      .filter((s) => (s.classId || '').trim().toUpperCase() === norm)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [students, selectedClass]);

  useEffect(() => {
    if (classStudents.length === 0) {
      setSelectedStudentId('');
      return;
    }
    if (!classStudents.some((s) => s.id === selectedStudentId)) {
      setSelectedStudentId(classStudents[0].id);
    }
  }, [classStudents, selectedStudentId]);

  const currentStudentIdx = useMemo(
    () => classStudents.findIndex((s) => s.id === selectedStudentId),
    [classStudents, selectedStudentId]
  );

  // Items visible for selected class
  const classItems = useMemo(() => {
    return filterItemsForClass(allItems, selectedClass, false);
  }, [allItems, selectedClass]);

  // Hidden/archived items for selected class that current user has permission to restore
  const hiddenItemsForClass = useMemo(() => {
    if (!activePermission.canManageCustomItems) return [];
    const allowed = new Set(activePermission.editableCategories);
    return filterItemsForClass(allItems, selectedClass, true).filter(
      (item) => !item.active && allowed.has(item.category)
    );
  }, [
    allItems,
    selectedClass,
    activePermission.canManageCustomItems,
    activePermission.editableCategories,
  ]);

  const perItemCategoryItems = useMemo(() => {
    return classItems.filter((item) => item.category === perItemCategory);
  }, [classItems, perItemCategory]);

  useEffect(() => {
    if (perItemCategoryItems.length === 0) {
      setSelectedItemId('');
      return;
    }
    if (!perItemCategoryItems.some((item) => item.id === selectedItemId)) {
      setSelectedItemId(perItemCategoryItems[0].id);
    }
  }, [perItemCategoryItems, selectedItemId]);

  const currentItemIdx = useMemo(
    () => perItemCategoryItems.findIndex((item) => item.id === selectedItemId),
    [perItemCategoryItems, selectedItemId]
  );

  const itemsLookup = useMemo(() => {
    const map: Record<string, RaporAgamaItem> = {};
    allItems.forEach((item) => {
      map[item.id] = item;
    });
    return map;
  }, [allItems]);

  // Fetch scores only AFTER initialization finishes (eliminates double fetch on mount)
  const loadScores = useCallback(
    async (opts?: { forceRefreshMeta?: boolean }) => {
      if (isInitializing || !selectedClass) return;
      setIsLoadingScores(true);
      try {
        if (opts?.forceRefreshMeta) {
          clearRaporAgamaMetaCache();
          clearRaporAgamaSyncErrors();
          await syncRaporAgamaSupabaseConfigFromCloud().catch(() => false);
          setSupabaseConnected(isRaporAgamaSupabaseConfigured());
          const [loadedSettings, loadedMentors, loadedItems] = await Promise.all([
            fetchRaporAgamaSettings({ forceRefresh: true }),
            fetchRaporAgamaMentors({ forceRefresh: true }),
            fetchRaporAgamaItems({ forceRefresh: true }),
          ]);
          setSettings(loadedSettings);
          setMentors(loadedMentors);
          setAllItems(loadedItems);
        }

        const map = await fetchRaporAgamaClassScores({
          schoolYear,
          semester,
          className: selectedClass,
          forceRefresh: Boolean(opts?.forceRefreshMeta),
        });
        setScoresMap(map);
        setPendingUpdates({});
        setSyncErrorMessage(getLastRaporAgamaSyncError());
      } catch (err: any) {
        const msg = err?.message || 'Gagal memuat nilai Rapor Agama.';
        setSyncErrorMessage(msg);
        showNotice('error', msg);
      } finally {
        setIsLoadingScores(false);
      }
    },
    [isInitializing, selectedClass, schoolYear, semester, showNotice]
  );

  useEffect(() => {
    if (isInitializing || !selectedClass) return;
    void loadScores();
  }, [isInitializing, selectedClass, schoolYear, semester, loadScores]);

  const dirtyCount = Object.keys(pendingUpdates).length;

  // Notify parent app (Navbar guard) & guard browser tab close/reload when unsaved
  useEffect(() => {
    onDirtyChange?.(dirtyCount);
  }, [dirtyCount, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange?.(0);
    };
  }, [onDirtyChange]);

  useEffect(() => {
    if (dirtyCount === 0) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [dirtyCount]);

  const getEffectivePredicate = useCallback(
    (studentId: string, itemId: string): RaporAgamaPredicate => {
      const key = `${studentId}::${itemId}`;
      if (Object.prototype.hasOwnProperty.call(pendingUpdates, key)) {
        return pendingUpdates[key];
      }
      return scoresMap[studentId]?.[itemId] || '';
    },
    [pendingUpdates, scoresMap]
  );

  const mergedScoresMap = useMemo<ClassScoresMap>(() => {
    if (dirtyCount === 0) return scoresMap;
    const clone: ClassScoresMap = {};
    Object.entries(scoresMap).forEach(([sid, itemsObj]) => {
      clone[sid] = { ...itemsObj };
    });
    Object.entries(pendingUpdates).forEach(([compoundKey, pred]) => {
      const sepIdx = compoundKey.indexOf('::');
      if (sepIdx === -1) return;
      const sid = compoundKey.slice(0, sepIdx);
      const iid = compoundKey.slice(sepIdx + 2);
      if (!clone[sid]) clone[sid] = {};
      clone[sid][iid] = pred;
    });
    return clone;
  }, [scoresMap, pendingUpdates, dirtyCount]);

  const handleSetPredicate = (
    studentId: string,
    itemId: string,
    predicate: RaporAgamaPredicate
  ) => {
    const item = itemsLookup[itemId];
    if (!item || !activePermission.editableCategories.includes(item.category)) {
      return;
    }

    const savedVal = scoresMap[studentId]?.[itemId] || '';
    const key = `${studentId}::${itemId}`;

    setPendingUpdates((prev) => {
      const next = { ...prev };
      if (predicate === savedVal) {
        delete next[key];
      } else {
        next[key] = predicate;
      }
      return next;
    });
  };

  const applyBulkSetCategoryForStudent = (
    cat: RaporAgamaCategory,
    predicate: RaporAgamaPredicate,
    onlyEmpty: boolean
  ) => {
    if (!selectedStudentId || !activePermission.editableCategories.includes(cat)) return;
    const itemsInCat = classItems.filter((i) => i.category === cat);
    let changedCount = 0;
    setPendingUpdates((prev) => {
      const next = { ...prev };
      itemsInCat.forEach((item) => {
        const key = `${selectedStudentId}::${item.id}`;
        const savedVal = scoresMap[selectedStudentId]?.[item.id] || '';
        const currentEffective = Object.prototype.hasOwnProperty.call(prev, key)
          ? prev[key]
          : savedVal;
        if (onlyEmpty && currentEffective !== '') return;
        if (predicate === savedVal) {
          delete next[key];
        } else {
          next[key] = predicate;
          changedCount++;
        }
      });
      return next;
    });
    if (changedCount === 0 && onlyEmpty) {
      showNotice('info', 'Semua materi pada bagian ini sudah terisi.');
    }
  };

  const applyBulkSetForSelectedItem = (
    predicate: RaporAgamaPredicate,
    onlyEmpty: boolean
  ) => {
    if (
      !selectedItemId ||
      !activePermission.editableCategories.includes(perItemCategory)
    ) {
      return;
    }
    let changedCount = 0;
    setPendingUpdates((prev) => {
      const next = { ...prev };
      classStudents.forEach((student) => {
        const key = `${student.id}::${selectedItemId}`;
        const savedVal = scoresMap[student.id]?.[selectedItemId] || '';
        const currentEffective = Object.prototype.hasOwnProperty.call(prev, key)
          ? prev[key]
          : savedVal;
        if (onlyEmpty && currentEffective !== '') return;
        if (predicate === savedVal) {
          delete next[key];
        } else {
          next[key] = predicate;
          changedCount++;
        }
      });
      return next;
    });
    if (changedCount === 0 && onlyEmpty) {
      showNotice('info', 'Semua siswa pada materi ini sudah terisi.');
    }
  };

  const handleBulkSetCategoryForStudent = (
    cat: RaporAgamaCategory,
    predicate: RaporAgamaPredicate
  ) => {
    if (!selectedStudentId || !activePermission.editableCategories.includes(cat)) return;
    if (predicate === 'A') {
      const itemsInCat = classItems.filter((i) => i.category === cat);
      const hasExisting = itemsInCat.some(
        (i) => getEffectivePredicate(selectedStudentId, i.id) !== ''
      );
      if (hasExisting) {
        setBulkConfirmState({
          scope: 'student_category',
          category: cat,
          label: RAPOR_AGAMA_CATEGORY_META[cat].label,
        });
        return;
      }
    }
    applyBulkSetCategoryForStudent(cat, predicate, false);
  };

  const handleBulkSetForSelectedItem = (predicate: RaporAgamaPredicate) => {
    if (
      !selectedItemId ||
      !activePermission.editableCategories.includes(perItemCategory)
    ) {
      return;
    }
    if (predicate === 'A') {
      const hasExisting = classStudents.some(
        (stu) => getEffectivePredicate(stu.id, selectedItemId) !== ''
      );
      if (hasExisting) {
        setBulkConfirmState({
          scope: 'item_all_students',
          itemId: selectedItemId,
          label: selectedItem?.titleLatin || 'materi ini',
        });
        return;
      }
    }
    applyBulkSetForSelectedItem(predicate, false);
  };

  const handleSaveScores = async (): Promise<boolean> => {
    if (dirtyCount === 0) return true;

    const records: Array<{
      studentId: string;
      itemId: string;
      predicate: RaporAgamaPredicate;
    }> = [];

    Object.entries(pendingUpdates).forEach(([compoundKey, predicate]) => {
      const sepIdx = compoundKey.indexOf('::');
      if (sepIdx === -1) return;
      records.push({
        studentId: compoundKey.slice(0, sepIdx),
        itemId: compoundKey.slice(sepIdx + 2),
        predicate,
      });
    });

    setIsSavingScores(true);
    try {
      const actorName = effectiveIsAdmin
        ? 'Administrator'
        : effectiveTeacher?.name || 'Guru';

      const updatedMap = await saveRaporAgamaScoresBatch({
        schoolYear,
        semester,
        className: selectedClass,
        records,
        itemsLookup,
        permission: activePermission,
        actorName,
        baseScoresMap: scoresMap,
      });
      setScoresMap(updatedMap);
      setPendingUpdates({});
      showNotice(
        'success',
        `${records.length} nilai berhasil disimpan${
          supabaseConnected ? ' ke server sekolah.' : ' di perangkat ini.'
        }`
      );
      return true;
    } catch (err: any) {
      showNotice('error', err?.message || 'Gagal menyimpan perubahan nilai. Silakan coba lagi.');
      return false;
    } finally {
      setIsSavingScores(false);
    }
  };

  const handleSaveAndAdvance = async () => {
    if (dirtyCount > 0) {
      const ok = await handleSaveScores();
      if (!ok) return;
    }
    if (inputMode === 'per_student' && currentStudentIdx >= 0 && currentStudentIdx < classStudents.length - 1) {
      setSelectedStudentId(classStudents[currentStudentIdx + 1].id);
    } else if (
      inputMode === 'per_item' &&
      currentItemIdx >= 0 &&
      currentItemIdx < perItemCategoryItems.length - 1
    ) {
      setSelectedItemId(perItemCategoryItems[currentItemIdx + 1].id);
    }
  };

  const handleExportExcel = async (singleStudentOnly: boolean) => {
    if (classStudents.length === 0) return;
    setExportMenuOpen(false);
    setIsExportingExcel(true);
    try {
      const { exportRaporAgamaClassToExcel } = await import(
        '../../services/raporAgamaExportService'
      );
      await exportRaporAgamaClassToExcel({
        className: selectedClass,
        students: classStudents,
        initialStudentId: selectedStudentId,
        items: classItems,
        scoresMap: mergedScoresMap,
        settings,
        mentorSignatureName: activePermission.mentorSignatureName,
        schoolYear,
        semester,
        singleStudentOnly,
      });
      showNotice(
        'success',
        singleStudentOnly
          ? `Excel Rapor Agama 1 siswa (${selectedStudent?.name || '-'}) berhasil diunduh.`
          : `File Excel Rapor Agama kelas ${selectedClass} (semua siswa) berhasil diunduh.`
      );
    } catch (err: any) {
      showNotice('error', err?.message || 'Gagal membuat file Excel Rapor Agama.');
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleCopyFromGanjil = async () => {
    if (semester !== 'Genap') return;
    setIsCopyingGanjil(true);
    try {
      const ganjilScores = await fetchRaporAgamaClassScores({
        schoolYear,
        semester: 'Ganjil',
        className: selectedClass,
      });

      const allowedSet = new Set(activePermission.editableCategories);
      let stagedCount = 0;

      setPendingUpdates((prev) => {
        const next = { ...prev };
        classStudents.forEach((student) => {
          const prevStudentScores = ganjilScores[student.id];
          if (!prevStudentScores) return;

          classItems.forEach((item) => {
            if (!allowedSet.has(item.category)) return;
            const prevPred = prevStudentScores[item.id];
            if (!prevPred) return;
            const currentSaved = scoresMap[student.id]?.[item.id] || '';
            const key = `${student.id}::${item.id}`;
            if (prevPred !== currentSaved) {
              next[key] = prevPred;
              stagedCount++;
            }
          });
        });
        return next;
      });

      if (stagedCount === 0) {
        showNotice(
          'info',
          'Tidak ada nilai baru dari Semester Ganjil yang perlu disalin.'
        );
      } else {
        showNotice(
          'success',
          `${stagedCount} predikat dari Semester Ganjil disiapkan. Klik Simpan untuk menerapkan.`
        );
      }
    } catch (err: any) {
      showNotice('error', err?.message || 'Gagal menyalin nilai Semester Ganjil.');
    } finally {
      setIsCopyingGanjil(false);
    }
  };

  // Modal popstate registration
  useEffect(() => {
    if (!itemModalOpen) return;
    return registerModal('rapor-agama-item-modal', () => setItemModalOpen(false));
  }, [itemModalOpen]);

  useEffect(() => {
    if (!pendingNavAction) return;
    return registerModal('rapor-agama-unsaved-guard', () => setPendingNavAction(null));
  }, [pendingNavAction]);

  useEffect(() => {
    if (!deleteItemTarget) return;
    return registerModal('rapor-agama-delete-item', () => setDeleteItemTarget(null));
  }, [deleteItemTarget]);

  useEffect(() => {
    if (!bulkConfirmState) return;
    return registerModal('rapor-agama-bulk-confirm', () => setBulkConfirmState(null));
  }, [bulkConfirmState]);

  useEffect(() => {
    if (!showHiddenItemsModal) return;
    return registerModal('rapor-agama-hidden-items', () => setShowHiddenItemsModal(false));
  }, [showHiddenItemsModal]);

  const executeNavAction = useCallback(
    (
      action:
        | { type: 'back' }
        | { type: 'class'; value: string }
        | { type: 'schoolYear'; value: string }
        | { type: 'semester'; value: 'Ganjil' | 'Genap' }
    ) => {
      if (action.type === 'back') {
        onBack();
      } else if (action.type === 'class') {
        setSelectedClass(action.value);
      } else if (action.type === 'schoolYear') {
        setSchoolYear(action.value);
      } else if (action.type === 'semester') {
        setSemester(action.value);
      }
    },
    [onBack]
  );

  const requestNavAction = useCallback(
    (
      action:
        | { type: 'back' }
        | { type: 'class'; value: string }
        | { type: 'schoolYear'; value: string }
        | { type: 'semester'; value: 'Ganjil' | 'Genap' }
    ) => {
      if (dirtyCount > 0) {
        setPendingNavAction(action);
        return;
      }
      executeNavAction(action);
    },
    [dirtyCount, executeNavAction]
  );

  const handleSaveAndContinueNav = async () => {
    if (!pendingNavAction) return;
    const saved = await handleSaveScores();
    if (saved) {
      const nextAction = pendingNavAction;
      setPendingNavAction(null);
      executeNavAction(nextAction);
    }
  };

  const handleDiscardAndContinueNav = () => {
    if (!pendingNavAction) return;
    const nextAction = pendingNavAction;
    setPendingUpdates({});
    setPendingNavAction(null);
    executeNavAction(nextAction);
  };

  // Custom item CRUD handlers
  const openAddItemModal = (cat: RaporAgamaCategory) => {
    if (
      !activePermission.canManageCustomItems ||
      !activePermission.editableCategories.includes(cat)
    ) {
      return;
    }
    setModalTargetCategory(cat);
    setEditingItem(null);
    setItemTitleLatin('');
    setItemTitleArabic('');
    setItemScopeType('grade');
    setItemModalOpen(true);
  };

  const openEditItemModal = (item: RaporAgamaItem) => {
    if (
      !activePermission.canManageCustomItems ||
      !activePermission.editableCategories.includes(item.category) ||
      item.isDefault
    ) {
      return;
    }
    setModalTargetCategory(item.category);
    setEditingItem(item);
    setItemTitleLatin(item.titleLatin);
    setItemTitleArabic(item.titleArabic || '');
    setItemScopeType(item.scopeType);
    setItemModalOpen(true);
  };

  const handleSubmitItemModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLatin = itemTitleLatin.trim();
    if (!cleanLatin) return;

    const grade = getGradeLevel(selectedClass);
    const scopeValue =
      itemScopeType === 'grade'
        ? grade
        : itemScopeType === 'class'
        ? selectedClass
        : '';

    setIsSavingItem(true);
    try {
      if (editingItem) {
        const updatedList = await updateRaporAgamaItem(
          editingItem.id,
          {
            titleLatin: cleanLatin,
            titleArabic: itemTitleArabic.trim(),
            scopeType: itemScopeType,
            scopeValue,
          },
          allItems
        );
        setAllItems(updatedList);
        showNotice('success', `Materi "${cleanLatin}" berhasil diperbarui.`);
      } else {
        const created = await addCustomRaporAgamaItem({
          category: modalTargetCategory,
          titleLatin: cleanLatin,
          titleArabic: itemTitleArabic.trim(),
          scopeType: itemScopeType,
          scopeValue,
          createdByName: effectiveIsAdmin
            ? 'Administrator'
            : effectiveTeacher?.name || 'Guru',
          currentItems: allItems,
        });
        setAllItems((prev) => [...prev, created]);
        showNotice(
          'success',
          `${RAPOR_AGAMA_CATEGORY_META[modalTargetCategory].shortLabel} "${cleanLatin}" ditambahkan.`
        );
      }
      setItemModalOpen(false);
    } catch (err: any) {
      showNotice('error', err?.message || 'Gagal menyimpan materi.');
    } finally {
      setIsSavingItem(false);
    }
  };

  const requestDeleteCustomItem = (item: RaporAgamaItem) => {
    if (
      !activePermission.canManageCustomItems ||
      !activePermission.editableCategories.includes(item.category) ||
      item.isDefault
    ) {
      return;
    }
    setDeleteItemTarget(item);
  };

  const handleConfirmArchiveItem = async () => {
    if (!deleteItemTarget) return;
    setIsDeletingItem(true);
    try {
      const updated = await archiveRaporAgamaItem(deleteItemTarget.id, allItems);
      setAllItems(updated);
      showNotice(
        'info',
        `Materi "${deleteItemTarget.titleLatin}" disembunyikan. Nilai siswa yang sudah ada tetap aman.`
      );
      setDeleteItemTarget(null);
    } catch (err: any) {
      showNotice('error', err?.message || 'Gagal menyembunyikan materi.');
    } finally {
      setIsDeletingItem(false);
    }
  };

  const handleConfirmDeleteItemPermanent = async () => {
    if (!deleteItemTarget) return;
    setIsDeletingItem(true);
    try {
      const updated = await deleteCustomRaporAgamaItem(deleteItemTarget.id, allItems);
      setAllItems(updated);
      setPendingUpdates((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((k) => {
          if (k.endsWith(`::${deleteItemTarget.id}`)) {
            delete next[k];
          }
        });
        return next;
      });
      showNotice('info', `Materi "${deleteItemTarget.titleLatin}" dihapus permanen.`);
      setDeleteItemTarget(null);
    } catch (err: any) {
      showNotice('error', err?.message || 'Gagal menghapus materi.');
    } finally {
      setIsDeletingItem(false);
    }
  };

  const handleRestoreHiddenItem = async (item: RaporAgamaItem) => {
    setRestoringItemId(item.id);
    try {
      const updated = await updateRaporAgamaItem(item.id, { active: true }, allItems);
      setAllItems(updated);
      showNotice('success', `Materi "${item.titleLatin}" berhasil ditampilkan kembali.`);
    } catch (err: any) {
      showNotice('error', err?.message || 'Gagal mengembalikan materi.');
    } finally {
      setRestoringItemId(null);
    }
  };

  const getCategoryStatsForStudent = useCallback(
    (cat: RaporAgamaCategory, stuId: string) => {
      const itemsInCat = classItems.filter((i) => i.category === cat);
      if (!stuId) return { filled: 0, total: itemsInCat.length };
      const filled = itemsInCat.filter(
        (item) => getEffectivePredicate(stuId, item.id) !== ''
      ).length;
      return { filled, total: itemsInCat.length };
    },
    [classItems, getEffectivePredicate]
  );

  const editableItemsForClass = useMemo(() => {
    const allowed = new Set(activePermission.editableCategories);
    return classItems.filter((i) => allowed.has(i.category));
  }, [classItems, activePermission.editableCategories]);

  const studentCompletionMap = useMemo(() => {
    const map: Record<string, { filled: number; total: number; isComplete: boolean }> = {};
    const total = editableItemsForClass.length;
    classStudents.forEach((stu) => {
      let filled = 0;
      editableItemsForClass.forEach((item) => {
        if (getEffectivePredicate(stu.id, item.id) !== '') filled++;
      });
      map[stu.id] = {
        filled,
        total,
        isComplete: total > 0 && filled >= total,
      };
    });
    return map;
  }, [classStudents, editableItemsForClass, getEffectivePredicate]);

  const itemCompletionMap = useMemo(() => {
    const map: Record<string, { filled: number; total: number; isComplete: boolean }> = {};
    const total = classStudents.length;
    perItemCategoryItems.forEach((item) => {
      let filled = 0;
      classStudents.forEach((stu) => {
        if (getEffectivePredicate(stu.id, item.id) !== '') filled++;
      });
      map[item.id] = {
        filled,
        total,
        isComplete: total > 0 && filled >= total,
      };
    });
    return map;
  }, [classStudents, perItemCategoryItems, getEffectivePredicate]);

  const recapRows = useMemo(() => {
    const q = recapSearch.trim().toLowerCase();
    return classStudents
      .map((stu, idx) => {
        const byCat = ALL_RAPOR_AGAMA_CATEGORIES.reduce(
          (acc, cat) => {
            acc[cat] = getCategoryStatsForStudent(cat, stu.id);
            return acc;
          },
          {} as Record<RaporAgamaCategory, { filled: number; total: number }>
        );
        const editableStats = studentCompletionMap[stu.id] || {
          filled: 0,
          total: editableItemsForClass.length,
          isComplete: false,
        };
        return { idx, student: stu, byCat, editableStats };
      })
      .filter((row) => {
        if (q && !row.student.name.toLowerCase().includes(q)) return false;
        if (recapFilter === 'complete') return row.editableStats.isComplete;
        if (recapFilter === 'incomplete') return !row.editableStats.isComplete;
        return true;
      });
  }, [
    classStudents,
    recapSearch,
    recapFilter,
    getCategoryStatsForStudent,
    studentCompletionMap,
    editableItemsForClass.length,
  ]);

  const classCompleteCount = useMemo(() => {
    return classStudents.filter((stu) => studentCompletionMap[stu.id]?.isComplete).length;
  }, [classStudents, studentCompletionMap]);

  const selectedStudent = useMemo(
    () => classStudents.find((s) => s.id === selectedStudentId) || null,
    [classStudents, selectedStudentId]
  );

  const selectedItem = useMemo(
    () => perItemCategoryItems.find((i) => i.id === selectedItemId) || null,
    [perItemCategoryItems, selectedItemId]
  );

  const visibleCategories: RaporAgamaCategory[] = useMemo(() => {
    const base =
      categoryFilter === 'all' ? ALL_RAPOR_AGAMA_CATEGORIES : [categoryFilter];
    if (activePermission.roleMode === 'walas' && onlyEditableCats && categoryFilter === 'all') {
      return base.filter((c) => activePermission.editableCategories.includes(c));
    }
    return base;
  }, [categoryFilter, activePermission.roleMode, activePermission.editableCategories, onlyEditableCats]);

  const canAdvanceNext =
    (inputMode === 'per_student' &&
      currentStudentIdx >= 0 &&
      currentStudentIdx < classStudents.length - 1) ||
    (inputMode === 'per_item' &&
      currentItemIdx >= 0 &&
      currentItemIdx < perItemCategoryItems.length - 1);

  if (isInitializing) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 flex flex-col items-center justify-center text-center">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mb-3" />
        <p className="text-sm font-semibold text-slate-700">
          Menyiapkan Halaman Rapor Keagamaan...
        </p>
        <p className="text-xs text-slate-500 mt-1">
          Memeriksa daftar pembimbing, kelas, dan nama siswa
        </p>
      </div>
    );
  }

  if (accessibleClasses.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-center">
          <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto mb-4">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="font-heading text-lg font-bold text-slate-900">
            Akses Rapor Keagamaan Belum Ditetapkan
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">
            Akun{' '}
            <span className="font-semibold text-slate-800">
              {effectiveTeacher?.name || 'Anda'}
            </span>{' '}
            belum terdaftar sebagai <strong>Ustadz Pembimbing</strong> maupun{' '}
            <strong>Wali Kelas</strong> pada jenjang kelas mana pun.
          </p>
          <p className="text-xs text-slate-500 mt-2 leading-relaxed">
            Silakan hubungi Admin Sekolah untuk mengatur penugasan pembimbing di Pengaturan
            Akademik → Rapor Agama.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali ke Dashboard</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        className={`max-w-7xl mx-auto px-3 sm:px-6 py-4 space-y-3 print:hidden ${
          dirtyCount > 0 ? 'pb-36 md:pb-24' : 'pb-20 md:pb-6'
        }`}
      >
        {/* Compact Top Header */}
        <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => requestNavAction({ type: 'back' })}
              className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              title="Kembali ke Beranda"
              aria-label="Kembali ke Beranda"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-heading text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                  Rapor Pencapaian Keagamaan
                </h1>
                <span className="text-xs text-slate-300">·</span>
                <span className="text-xs font-semibold text-emerald-700">
                  {activePermission.roleMode === 'admin'
                    ? 'Mode Admin'
                    : activePermission.roleMode === 'mentor'
                    ? 'Ustadz Pembimbing (Penuh)'
                    : "Wali Kelas (Do'a & Hadits)"}
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate">
                Pembimbing: <strong className="text-slate-700">{activePermission.mentorSignatureName}</strong>
                <span className="mx-1.5 text-slate-300">·</span>
                <span>{classStudents.length} siswa</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {effectiveIsAdmin && onOpenAdminSettings && (
              <button
                type="button"
                onClick={onOpenAdminSettings}
                className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Settings className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Pengaturan</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsHelpOpen(true)}
              className="h-9 px-3 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              title="Panduan singkat cara isi Rapor Keagamaan"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Cara Pakai</span>
            </button>

            <button
              type="button"
              onClick={() => void loadScores({ forceRefreshMeta: true })}
              disabled={isLoadingScores}
              className="h-9 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              title="Muat ulang data terbaru dari server"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingScores ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Muat Ulang</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setExportMenuOpen((v) => !v)}
                disabled={classStudents.length === 0 || isExportingExcel}
                className="h-9 px-3.5 rounded-xl bg-white hover:bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              >
                {isExportingExcel ? (
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
                ) : (
                  <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                )}
                <span>{isExportingExcel ? 'Membuat Excel...' : 'Unduh Excel'}</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-70" />
              </button>

              {exportMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setExportMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-1.5 w-64 bg-white border border-slate-200 rounded-xl shadow-xl z-40 p-1.5 space-y-1">
                    <button
                      type="button"
                      onClick={() => void handleExportExcel(true)}
                      className="w-full px-3 py-2.5 rounded-lg hover:bg-emerald-50 text-left transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-bold text-slate-900">
                        Unduh 1 Siswa Ini (Ringan)
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                        Cepat di HP · {selectedStudent?.name || 'Siswa aktif'}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportExcel(false)}
                      className="w-full px-3 py-2.5 rounded-lg hover:bg-emerald-50 text-left transition-colors cursor-pointer border-t border-slate-100"
                    >
                      <p className="text-xs font-bold text-slate-900">
                        Unduh 1 Kelas Penuh (.xlsx)
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {classStudents.length} siswa · disarankan dari laptop/PC
                      </p>
                    </button>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleSaveScores()}
              disabled={dirtyCount === 0 || isSavingScores}
              className={`h-9 px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap tabular-nums ${
                dirtyCount > 0
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs cursor-pointer'
                  : 'bg-slate-100 border border-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            >
              {isSavingScores ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{dirtyCount > 0 ? `Simpan (${dirtyCount})` : 'Tersimpan'}</span>
            </button>
          </div>
        </div>

        {/* Alur Kerja 4 Langkah Jelas (Untuk Guru Gaptek) */}
        <div className="bg-white border border-slate-200 rounded-2xl px-3.5 py-2.5 grid grid-cols-2 lg:grid-cols-4 gap-2">
          {[
            { num: '1', label: 'Pilih Kelas & Tahun', active: Boolean(selectedClass), done: Boolean(selectedClass) },
            { num: '2', label: inputMode === 'per_student' ? 'Pilih Nama Siswa' : 'Pilih Materi', active: Boolean(selectedStudentId || selectedItemId), done: Boolean(selectedStudentId || selectedItemId) },
            { num: '3', label: 'Ketuk Nilai A / B / C', active: dirtyCount > 0, done: false },
            { num: '4', label: 'Simpan & Unduh Excel', active: dirtyCount > 0, done: dirtyCount === 0 },
          ].map((step) => (
            <div
              key={step.num}
              className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 border text-xs ${
                step.num === '4' && dirtyCount > 0
                  ? 'border-amber-300 bg-amber-50 text-amber-950 font-bold'
                  : step.done
                  ? 'border-emerald-200/80 bg-emerald-50/50 text-emerald-900 font-semibold'
                  : 'border-slate-200/80 bg-slate-50/70 text-slate-700 font-medium'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums ${
                  step.num === '4' && dirtyCount > 0
                    ? 'bg-amber-500 text-white'
                    : step.done
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {step.num}
              </span>
              <span className="truncate">{step.label}</span>
            </div>
          ))}
        </div>

        {/* Inline Feedback Notice */}
        {notice && (
          <div
            className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
              notice.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : notice.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-sky-50 border-sky-200 text-sky-900'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="truncate">{notice.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-current opacity-60 hover:opacity-100 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Server Storage / Sync Warning Notice (Bahasa sederhana untuk guru) */}
        {!supabaseConnected ? (
          <div className="px-4 py-2.5 rounded-xl border border-amber-200 bg-amber-50/70 text-amber-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="text-xs leading-relaxed">
              {effectiveIsAdmin ? (
                <>
                  <strong>Server Rapor Agama belum dihubungkan.</strong> Nilai sementara tersimpan di perangkat ini.
                </>
              ) : (
                <>
                  <strong>Data sementara di perangkat ini.</strong> Jangan lupa klik <strong>Unduh Excel (.xlsx)</strong> setelah selesai.
                </>
              )}
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => void loadScores({ forceRefreshMeta: true })}
                disabled={isLoadingScores}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                Coba Hubungkan
              </button>
              {effectiveIsAdmin && onOpenAdminSettings && (
                <button
                  type="button"
                  onClick={onOpenAdminSettings}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  Hubungkan Server
                </button>
              )}
            </div>
          </div>
        ) : syncErrorMessage ? (
          <div className="px-4 py-2.5 rounded-xl border border-rose-200 bg-rose-50/80 text-rose-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-start gap-2 text-xs leading-relaxed">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <strong>Gangguan Koneksi Server Rapor Agama:</strong> {syncErrorMessage}. Data di layar saat ini memakai salinan terakhir di perangkat.
              </div>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
              <button
                type="button"
                onClick={() => void loadScores({ forceRefreshMeta: true })}
                disabled={isLoadingScores}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-rose-100 border border-rose-300 text-rose-900 text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                Muat Ulang Server
              </button>
              {effectiveIsAdmin && onOpenAdminSettings && (
                <button
                  type="button"
                  onClick={onOpenAdminSettings}
                  className="px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  Cek Pengaturan
                </button>
              )}
            </div>
          </div>
        ) : null}

        {/* Split Dropdown-First 2-Column Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT PANEL: Dropdown Selectors + 5 Jenis Penilaian Navigator */}
          <div className="lg:col-span-4 lg:sticky lg:top-4 bg-white border border-slate-200 rounded-2xl p-4 space-y-3.5">
            {/* Kelas + Tahun/Semester Row */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Kelas
                </label>
                <select
                  value={selectedClass}
                  onChange={(e) => requestNavAction({ type: 'class', value: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-500 text-xs font-bold text-slate-900 outline-none cursor-pointer"
                >
                  {accessibleClasses.map((cls) => {
                    const perm = permissionsByClass[cls];
                    const roleTag =
                      perm?.roleMode === 'mentor'
                        ? 'Pembimbing'
                        : perm?.roleMode === 'walas'
                        ? 'Walas'
                        : 'Admin';
                    return (
                      <option key={cls} value={cls}>
                        Kelas {cls} ({roleTag})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Tahun Ajaran
                </label>
                <select
                  value={schoolYear}
                  onChange={(e) => requestNavAction({ type: 'schoolYear', value: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-500 text-xs font-bold text-slate-900 outline-none cursor-pointer"
                >
                  {schoolYearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Semester */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Semester
              </label>
              <div className="grid grid-cols-2 gap-1 p-0.5 h-9 rounded-xl bg-slate-100 border border-slate-200">
                {(['Ganjil', 'Genap'] as const).map((sem) => (
                  <button
                    key={sem}
                    type="button"
                    onClick={() => {
                      if (semester !== sem) {
                        requestNavAction({ type: 'semester', value: sem });
                      }
                    }}
                    className={`rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                      semester === sem
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sem === 'Ganjil' ? 'Semester Ganjil' : 'Semester Genap'}
                  </button>
                ))}
              </div>
            </div>

            {/* Mode Tampilan: Siswa | Materi | Rekap */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Mode Tampilan
                </label>
                <span className="text-[11px] font-semibold text-emerald-700 tabular-nums">
                  {classCompleteCount}/{classStudents.length} tuntas
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 p-0.5 h-9 rounded-xl bg-slate-100 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setInputMode('per_student')}
                  className={`rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    inputMode === 'per_student'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Users className="w-3 h-3 shrink-0" />
                  <span>Siswa</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('per_item')}
                  className={`rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    inputMode === 'per_item'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BookOpen className="w-3 h-3 shrink-0" />
                  <span>Materi</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('recap')}
                  className={`rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    inputMode === 'recap'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BarChart3 className="w-3 h-3 shrink-0" />
                  <span>Rekap</span>
                </button>
              </div>
            </div>

            {/* DROPDOWN PICKER: Pilih Siswa (Per Siswa) OR Pilih Kategori + Materi (Per Materi) */}
            {inputMode === 'per_student' ? (
              <div className="pt-2 border-t border-slate-200/80 space-y-2.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      Pilih Nama Siswa ({classStudents.length})
                    </label>
                    {selectedStudent && (
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {currentStudentIdx + 1} / {classStudents.length}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={currentStudentIdx <= 0}
                      onClick={() =>
                        setSelectedStudentId(classStudents[currentStudentIdx - 1]?.id || '')
                      }
                      className="w-9 h-10 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center shrink-0 cursor-pointer"
                      aria-label="Siswa sebelumnya"
                    >
                      <ChevronLeft className="w-4 h-4 text-slate-700" />
                    </button>

                    <select
                      value={selectedStudentId}
                      onChange={(e) => setSelectedStudentId(e.target.value)}
                      disabled={classStudents.length === 0}
                      className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-emerald-50/70 border border-emerald-300 focus:bg-white focus:border-emerald-600 text-xs font-bold text-slate-900 outline-none cursor-pointer"
                    >
                      {classStudents.length === 0 ? (
                        <option value="">Belum ada siswa</option>
                      ) : (
                        classStudents.map((stu, idx) => {
                          const st = studentCompletionMap[stu.id];
                          const statusTag = st?.isComplete
                            ? ' ✓'
                            : st && st.total > 0
                            ? ` (${st.filled}/${st.total})`
                            : '';
                          return (
                            <option key={stu.id} value={stu.id}>
                              {idx + 1}. {stu.name}
                              {statusTag}
                            </option>
                          );
                        })
                      )}
                    </select>

                    <button
                      type="button"
                      disabled={
                        currentStudentIdx === -1 ||
                        currentStudentIdx >= classStudents.length - 1
                      }
                      onClick={() =>
                        setSelectedStudentId(classStudents[currentStudentIdx + 1]?.id || '')
                      }
                      className="w-9 h-10 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center shrink-0 cursor-pointer"
                      aria-label="Siswa berikutnya"
                    >
                      <ChevronRight className="w-4 h-4 text-slate-700" />
                    </button>
                  </div>
                  {selectedStudent && (
                    <p className="text-[11px] text-slate-500 mt-1 truncate">
                      NIM/NISN: <span className="font-semibold">{selectedStudent.nim || selectedStudent.nisn || '-'}</span>
                    </p>
                  )}
                </div>

                {/* Quick 5-Jenis Navigator / Filter in Left Sidebar */}
                <div className="pt-2 border-t border-slate-200/80 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      5 Jenis Penilaian
                    </span>
                    <div className="flex items-center gap-2">
                      {activePermission.roleMode === 'walas' && (
                        <button
                          type="button"
                          onClick={() => {
                            setOnlyEditableCats((v) => !v);
                            setCategoryFilter('all');
                          }}
                          className={`text-[11px] font-bold cursor-pointer ${
                            onlyEditableCats
                              ? 'text-emerald-700 underline'
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          {onlyEditableCats ? 'Hanya Saya ✓' : 'Hanya Saya'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setCategoryFilter('all')}
                        className={`text-[11px] font-bold cursor-pointer ${
                          categoryFilter === 'all'
                            ? 'text-emerald-700 underline'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        Semua
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    {ALL_RAPOR_AGAMA_CATEGORIES.map((cat, idx) => {
                      const meta = RAPOR_AGAMA_CATEGORY_META[cat];
                      const editable = activePermission.editableCategories.includes(cat);
                      const stats = getCategoryStatsForStudent(cat, selectedStudentId);
                      const isActive = categoryFilter === cat;

                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategoryFilter(cat)}
                          className={`w-full px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-slate-900 border-slate-900 text-white'
                              : 'bg-slate-50/70 hover:bg-slate-100 border-slate-200 text-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`text-[11px] font-bold tabular-nums w-4 shrink-0 ${
                                isActive ? 'text-emerald-300' : 'text-slate-400'
                              }`}
                            >
                              {idx + 1}.
                            </span>
                            {!editable && (
                              <Lock className="w-3 h-3 text-amber-500 shrink-0" />
                            )}
                            <span className="text-xs font-bold truncate">
                              {meta.shortLabel}
                            </span>
                          </div>
                          <span
                            className={`text-[11px] font-bold tabular-nums shrink-0 ${
                              isActive
                                ? 'text-slate-200'
                                : stats.filled === stats.total && stats.total > 0
                                ? 'text-emerald-700'
                                : 'text-slate-500'
                            }`}
                          >
                            {stats.filled}/{stats.total}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : inputMode === 'recap' ? (
              <div className="pt-2 border-t border-slate-200/80 space-y-2">
                <p className="text-xs font-bold text-slate-800">
                  Ringkasan Kelas {selectedClass}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 text-center">
                    <p className="text-base font-bold text-emerald-800 tabular-nums">
                      {classCompleteCount}
                    </p>
                    <p className="text-[11px] font-semibold text-emerald-700">
                      Siswa Tuntas
                    </p>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-center">
                    <p className="text-base font-bold text-amber-800 tabular-nums">
                      {Math.max(0, classStudents.length - classCompleteCount)}
                    </p>
                    <p className="text-[11px] font-semibold text-amber-700">
                      Belum Lengkap
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Target pengisian Anda saat ini:{' '}
                  <strong className="text-slate-800 tabular-nums">
                    {editableItemsForClass.length} materi
                  </strong>{' '}
                  per siswa. Ketuk nama siswa di tabel kanan untuk langsung melanjutkan pengisian.
                </p>
              </div>
            ) : (
              /* Per Materi Mode Dropdown Pickers */
              <div className="pt-2 border-t border-slate-200/80 space-y-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Pilih Jenis Penilaian
                  </label>
                  <select
                    value={perItemCategory}
                    onChange={(e) =>
                      setPerItemCategory(e.target.value as RaporAgamaCategory)
                    }
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-500 text-xs font-bold text-slate-900 outline-none cursor-pointer"
                  >
                    {ALL_RAPOR_AGAMA_CATEGORIES.map((cat) => {
                      const editable = activePermission.editableCategories.includes(cat);
                      return (
                        <option key={cat} value={cat}>
                          {RAPOR_AGAMA_CATEGORY_META[cat].label}
                          {!editable ? ' (Hanya Baca)' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Pilih Materi ({perItemCategoryItems.length})
                    </label>
                    {activePermission.canManageCustomItems &&
                      activePermission.editableCategories.includes(perItemCategory) && (
                        <button
                          type="button"
                          onClick={() => openAddItemModal(perItemCategory)}
                          className="text-[11px] font-bold text-emerald-700 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Tambah</span>
                        </button>
                      )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={currentItemIdx <= 0}
                      onClick={() =>
                        setSelectedItemId(
                          perItemCategoryItems[currentItemIdx - 1]?.id || ''
                        )
                      }
                      className="w-9 h-10 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center shrink-0 cursor-pointer"
                      aria-label="Materi sebelumnya"
                    >
                      <ChevronLeft className="w-4 h-4 text-slate-700" />
                    </button>

                    <select
                      value={selectedItemId}
                      onChange={(e) => setSelectedItemId(e.target.value)}
                      className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-emerald-50/70 border border-emerald-300 focus:bg-white focus:border-emerald-600 text-xs font-bold text-slate-900 outline-none cursor-pointer"
                    >
                      {perItemCategoryItems.map((item, idx) => {
                        const st = itemCompletionMap[item.id];
                        const statusTag = st?.isComplete
                          ? ' ✓'
                          : st && st.total > 0
                          ? ` (${st.filled}/${st.total})`
                          : '';
                        return (
                          <option key={item.id} value={item.id}>
                            {idx + 1}. {item.titleLatin}
                            {statusTag}
                          </option>
                        );
                      })}
                    </select>

                    <button
                      type="button"
                      disabled={
                        currentItemIdx === -1 ||
                        currentItemIdx >= perItemCategoryItems.length - 1
                      }
                      onClick={() =>
                        setSelectedItemId(
                          perItemCategoryItems[currentItemIdx + 1]?.id || ''
                        )
                      }
                      className="w-9 h-10 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center shrink-0 cursor-pointer"
                      aria-label="Materi berikutnya"
                    >
                      <ChevronRight className="w-4 h-4 text-slate-700" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Utility Action: Salin Nilai Ganjil + Materi Tersembunyi + Role Note */}
            <div className="pt-2 border-t border-slate-200/80 space-y-2">
              {semester === 'Genap' && (
                <button
                  type="button"
                  onClick={() => void handleCopyFromGanjil()}
                  disabled={isCopyingGanjil}
                  className="w-full h-9 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isCopyingGanjil ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>Salin Nilai Semester Ganjil</span>
                </button>
              )}

              {hiddenItemsForClass.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowHiddenItemsModal(true)}
                  className="w-full h-9 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Materi Disembunyikan ({hiddenItemsForClass.length})</span>
                </button>
              )}

              {activePermission.roleMode === 'walas' && (
                <p className="text-[11px] text-slate-500 leading-relaxed flex items-start gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Wali Kelas dapat mengisi <strong>Do&apos;a</strong> &amp;{' '}
                    <strong>Hadits</strong>. Bagian lain diisi{' '}
                    <strong>{activePermission.mentorSignatureName}</strong>.
                  </span>
                </p>
              )}
            </div>
          </div>

          {/* RIGHT PANEL: 5 Jenis Penilaian (Compact Multi-Column Grid — Fits Cleanly Without Long Page Scroll) */}
          <div className="lg:col-span-8 space-y-3">
            {classStudents.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
                <GraduationCap className="w-8 h-8 text-slate-400 mx-auto mb-3" />
                <h3 className="font-heading text-base font-bold text-slate-900">
                  Belum Ada Data Siswa di Kelas {selectedClass}
                </h3>
                <p className="text-xs text-slate-500 mt-1.5 max-w-md mx-auto leading-relaxed">
                  Pastikan data siswa kelas {selectedClass} sudah dimasukkan oleh Admin di menu
                  Data Siswa.
                </p>
              </div>
            ) : inputMode === 'per_student' ? (
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                {/* Right Panel Sticky Header: Category Pills + Search */}
                <div className="p-3 border-b border-slate-200/80 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                    <button
                      type="button"
                      onClick={() => setCategoryFilter('all')}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        categoryFilter === 'all'
                          ? 'bg-emerald-700 text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Semua 5 Jenis
                    </button>
                    {ALL_RAPOR_AGAMA_CATEGORIES.map((cat) => {
                      const meta = RAPOR_AGAMA_CATEGORY_META[cat];
                      const active = categoryFilter === cat;
                      const editable = activePermission.editableCategories.includes(cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategoryFilter(cat)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-slate-900 text-white'
                              : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {!editable && <Lock className="w-3 h-3 opacity-60" />}
                          <span>{meta.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="relative sm:w-48 shrink-0">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={itemSearch}
                      onChange={(e) => setItemSearch(e.target.value)}
                      placeholder="Filter materi..."
                      className="w-full h-9 sm:h-8 pl-8 pr-2.5 rounded-lg bg-white border border-slate-200 focus:border-emerald-500 text-base sm:text-xs text-slate-800 outline-none"
                    />
                  </div>
                </div>

                {/* Active Single-Category Filter Reminder Banner */}
                {categoryFilter !== 'all' && (
                  <div className="px-4 py-2 bg-sky-50 border-b border-sky-200 flex items-center justify-between gap-2 text-xs text-sky-900">
                    <span className="font-medium truncate">
                      Sedang menampilkan bagian <strong>{RAPOR_AGAMA_CATEGORY_META[categoryFilter].label}</strong> saja.
                    </span>
                    <button
                      type="button"
                      onClick={() => setCategoryFilter('all')}
                      className="px-2.5 py-1 rounded-lg bg-white hover:bg-sky-100 border border-sky-200 text-sky-800 font-bold text-[11px] shrink-0 cursor-pointer whitespace-nowrap"
                    >
                      Tampilkan Semua 5 Bagian
                    </button>
                  </div>
                )}

                {/* Contained Assessment Sections (5 Categories in Compact 2-Column Grids) */}
                {isLoadingScores ? (
                  <div className="p-12 text-center">
                    <Loader2 className="w-6 h-6 animate-spin text-emerald-600 mx-auto mb-2" />
                    <p className="text-xs text-slate-500">
                      Memuat predikat kelas {selectedClass}...
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 lg:max-h-[calc(100vh-205px)] lg:overflow-y-auto">
                    {visibleCategories.map((cat) => {
                      const meta = RAPOR_AGAMA_CATEGORY_META[cat];
                      const editable = activePermission.editableCategories.includes(cat);
                      const canManageHere =
                        activePermission.canManageCustomItems && editable;
                      const isCollapsed =
                        categoryFilter === 'all' ? Boolean(collapsedCats[cat]) : false;

                      const itemsInCat = classItems
                        .filter((item) => item.category === cat)
                        .filter((item) => {
                          const q = itemSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            item.titleLatin.toLowerCase().includes(q) ||
                            (item.titleArabic || '').includes(q)
                          );
                        });

                      const stats = getCategoryStatsForStudent(cat, selectedStudentId);

                      return (
                        <div key={cat} className="bg-white">
                          {/* Category Section Bar */}
                          <div className="px-4 py-2.5 bg-slate-50/80 flex items-center justify-between gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                if (categoryFilter === 'all') {
                                  setCollapsedCats((prev) => ({
                                    ...prev,
                                    [cat]: !prev[cat],
                                  }));
                                }
                              }}
                              className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
                            >
                              {categoryFilter === 'all' &&
                                (isCollapsed ? (
                                  <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                                ) : (
                                  <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                                ))}
                              <span className="font-heading text-xs sm:text-sm font-bold text-slate-900">
                                {meta.label}
                              </span>
                              <span className="text-[11px] font-bold tabular-nums text-emerald-700">
                                ({stats.filled}/{stats.total})
                              </span>
                              {!editable && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                                  <Lock className="w-3 h-3" />
                                  Hanya Baca
                                </span>
                              )}
                            </button>

                            <div className="flex items-center gap-1.5 flex-wrap">
                              {canManageHere && (
                                <button
                                  type="button"
                                  onClick={() => openAddItemModal(cat)}
                                  className="h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>
                                    Tambah{' '}
                                    {cat === 'doa'
                                      ? "Do'a"
                                      : cat === 'hadits'
                                      ? 'Hadits'
                                      : 'Materi'}
                                  </span>
                                </button>
                              )}

                              {editable && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleBulkSetCategoryForStudent(cat, 'A')
                                    }
                                    className="h-7 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>Set A Semua</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleBulkSetCategoryForStudent(cat, '')
                                    }
                                    className="h-7 px-2.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                  >
                                    Reset
                                  </button>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Compact 2-Column Item Grid */}
                          {!isCollapsed && (
                            <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-1.5">
                              {itemsInCat.length === 0 ? (
                                <p className="col-span-full text-xs text-slate-400 py-3 text-center">
                                  Tidak ada materi yang cocok.
                                </p>
                              ) : (
                                itemsInCat.map((item, idx) => {
                                  const currentPred = selectedStudentId
                                    ? getEffectivePredicate(selectedStudentId, item.id)
                                    : '';
                                  const isCustom = !item.isDefault;

                                  return (
                                    <div
                                      key={item.id}
                                      className="px-2.5 py-2 rounded-xl border border-slate-200/80 hover:border-slate-300 bg-white flex items-center justify-between gap-2 min-w-0"
                                    >
                                      <div className="min-w-0 flex-1 flex items-center gap-1.5">
                                        <span className="text-[11px] font-semibold text-slate-400 tabular-nums w-5 shrink-0">
                                          {idx + 1}.
                                        </span>
                                        <div className="min-w-0 flex-1">
                                          <div className="flex items-center gap-1.5 min-w-0">
                                            <span
                                              className="text-xs font-semibold text-slate-900 truncate"
                                              title={item.titleLatin}
                                            >
                                              {item.titleLatin}
                                            </span>
                                            {item.titleArabic && (
                                              <span
                                                dir="rtl"
                                                style={{ fontFamily: "'Amiri', serif" }}
                                                className="text-sm text-slate-700 shrink-0 leading-none"
                                              >
                                                {item.titleArabic}
                                              </span>
                                            )}
                                          </div>
                                          {isCustom && canManageHere && (
                                            <div className="flex items-center gap-2 mt-0.5">
                                              <span className="text-[10px] font-medium text-emerald-700">
                                                Tambahan
                                              </span>
                                              <button
                                                type="button"
                                                onClick={() => openEditItemModal(item)}
                                                className="text-slate-400 hover:text-slate-800 cursor-pointer"
                                                title="Edit"
                                              >
                                                <Edit2 className="w-3 h-3" />
                                              </button>
                                                <button
                                                  type="button"
                                                  onClick={() => requestDeleteCustomItem(item)}
                                                  className="text-slate-400 hover:text-rose-700 cursor-pointer"
                                                  title="Sembunyikan atau hapus materi"
                                                >
                                                  <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                          )}
                                        </div>
                                      </div>

                                      {/* 1-Tap Compact Predikat Buttons */}
                                      <div className="flex items-center gap-1 shrink-0">
                                        {PREDICATE_OPTIONS.map((opt) => (
                                          <button
                                            key={opt.label}
                                            type="button"
                                            disabled={!editable}
                                            onClick={() =>
                                              selectedStudentId &&
                                              handleSetPredicate(
                                                selectedStudentId,
                                                item.id,
                                                opt.value
                                              )
                                            }
                                            className={getCompactPredicateBtnClass(
                                              opt.value,
                                              currentPred === opt.value,
                                              !editable
                                            )}
                                            title={`${opt.label} (${getRaporAgamaKeterangan(
                                              opt.value
                                            )})`}
                                          >
                                            {opt.label}
                                          </button>
                                        ))}
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : inputMode === 'per_item' ? (
              /* PER MATERI MODE: 2-Column Student Sheet */
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200/80 bg-slate-50/70 flex items-center justify-between gap-2 flex-wrap">
                  <div className="min-w-0">
                    <h2 className="font-heading text-sm font-bold text-slate-900 truncate">
                      {selectedItem?.titleLatin || 'Pilih Materi'}
                      {selectedItem?.titleArabic && (
                        <span
                          dir="rtl"
                          style={{ fontFamily: "'Amiri', serif" }}
                          className="ml-2 text-base text-slate-700 font-normal"
                        >
                          {selectedItem.titleArabic}
                        </span>
                      )}
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      {RAPOR_AGAMA_CATEGORY_META[perItemCategory].label} · Kelas {selectedClass}
                    </p>
                  </div>

                  {activePermission.editableCategories.includes(perItemCategory) && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleBulkSetForSelectedItem('A')}
                        className="h-8 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Set A Semua</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBulkSetForSelectedItem('')}
                        className="h-8 px-2.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>
                  )}
                </div>

                {!selectedItem ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    <FileText className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                    Pilih materi dari dropdown di sebelah kiri.
                  </div>
                ) : (
                  <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-1.5 lg:max-h-[calc(100vh-205px)] lg:overflow-y-auto">
                    {classStudents.map((stu, idx) => {
                      const editable =
                        activePermission.editableCategories.includes(perItemCategory);
                      const currentPred = getEffectivePredicate(stu.id, selectedItem.id);
                      return (
                        <div
                          key={stu.id}
                          className="px-2.5 py-2 rounded-xl border border-slate-200/80 hover:border-slate-300 bg-white flex items-center justify-between gap-2 min-w-0"
                        >
                          <div className="min-w-0 flex items-center gap-1.5">
                            <span className="text-[11px] font-semibold text-slate-400 tabular-nums w-5 shrink-0">
                              {idx + 1}.
                            </span>
                            <span className="text-xs font-semibold text-slate-900 truncate">
                              {stu.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {PREDICATE_OPTIONS.map((opt) => (
                              <button
                                key={opt.label}
                                type="button"
                                disabled={!editable}
                                onClick={() =>
                                  handleSetPredicate(stu.id, selectedItem.id, opt.value)
                                }
                                className={getCompactPredicateBtnClass(
                                  opt.value,
                                  currentPred === opt.value,
                                  !editable
                                )}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              /* CEK KELENGKAPAN KELAS VIEW */
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="p-3.5 border-b border-slate-200/80 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <h2 className="font-heading text-sm font-bold text-slate-900">
                      Cek Kelengkapan Kelas {selectedClass}
                    </h2>
                    <p className="text-[11px] text-slate-500 tabular-nums leading-relaxed">
                      {activePermission.roleMode === 'walas'
                        ? `${classCompleteCount} dari ${classStudents.length} siswa tuntas bagian Wali Kelas (Do'a & Hadits: ${editableItemsForClass.length} materi). Tahfidz, Amaliyah & Surah Pilihan diisi ${activePermission.mentorSignatureName}.`
                        : `${classCompleteCount} dari ${classStudents.length} siswa tuntas seluruh materi (${editableItemsForClass.length} materi pada 5 jenis penilaian).`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 sm:w-44">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={recapSearch}
                        onChange={(e) => setRecapSearch(e.target.value)}
                        placeholder="Cari siswa..."
                        className="w-full h-9 sm:h-8 pl-8 pr-2.5 rounded-lg bg-white border border-slate-200 focus:border-emerald-500 text-base sm:text-xs text-slate-800 outline-none"
                      />
                    </div>
                    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 shrink-0">
                      {[
                        { id: 'all', label: 'Semua' },
                        { id: 'incomplete', label: 'Belum' },
                        { id: 'complete', label: 'Tuntas' },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setRecapFilter(tab.id as RecapFilter)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                            recapFilter === tab.id
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {recapRows.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Tidak ada siswa yang sesuai dengan filter.
                  </div>
                ) : (
                  <>
                    {/* Desktop Compact Matrix */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 text-[11px] font-bold">
                            <th className="py-2.5 px-3 text-center w-10">No</th>
                            <th className="py-2.5 px-3 text-left">Nama Siswa</th>
                            {ALL_RAPOR_AGAMA_CATEGORIES.map((cat) => (
                              <th key={cat} className="py-2.5 px-2 text-center whitespace-nowrap">
                                {RAPOR_AGAMA_CATEGORY_META[cat].shortLabel}
                              </th>
                            ))}
                            <th className="py-2.5 px-3 text-center whitespace-nowrap">Status</th>
                            <th className="py-2.5 px-3 text-center w-20">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {recapRows.map((row) => (
                            <tr key={row.student.id} className="hover:bg-slate-50/80">
                              <td className="py-2 px-3 text-center text-slate-500 tabular-nums">
                                {row.idx + 1}
                              </td>
                              <td className="py-2 px-3 font-semibold text-slate-900 truncate max-w-[200px]">
                                {row.student.name}
                              </td>
                              {ALL_RAPOR_AGAMA_CATEGORIES.map((cat) => {
                                const st = row.byCat[cat];
                                const isDone = st.total > 0 && st.filled >= st.total;
                                return (
                                  <td
                                    key={cat}
                                    className={`py-2 px-2 text-center tabular-nums font-semibold ${
                                      isDone
                                        ? 'text-emerald-700'
                                        : st.filled > 0
                                        ? 'text-amber-700'
                                        : 'text-slate-400'
                                    }`}
                                  >
                                    {st.filled}/{st.total}
                                  </td>
                                );
                              })}
                              <td className="py-2 px-3 text-center">
                                <span
                                  className={`inline-block text-[11px] font-bold px-2 py-0.5 rounded-md tabular-nums ${
                                    row.editableStats.isComplete
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                                  }`}
                                >
                                  {row.editableStats.isComplete
                                    ? 'Tuntas'
                                    : `${row.editableStats.filled}/${row.editableStats.total}`}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedStudentId(row.student.id);
                                    setInputMode('per_student');
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-bold cursor-pointer"
                                >
                                  Isi
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile Student Progress Cards */}
                    <div className="md:hidden divide-y divide-slate-200">
                      {recapRows.map((row) => (
                        <div key={row.student.id} className="p-3.5 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 truncate">
                                {row.idx + 1}. {row.student.name}
                              </p>
                              <p className="text-[11px] font-semibold mt-0.5 tabular-nums text-slate-500">
                                Bagian Anda:{' '}
                                <span
                                  className={
                                    row.editableStats.isComplete
                                      ? 'text-emerald-700'
                                      : 'text-amber-700'
                                  }
                                >
                                  {row.editableStats.filled}/{row.editableStats.total}
                                  {row.editableStats.isComplete ? ' (Tuntas)' : ''}
                                </span>
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedStudentId(row.student.id);
                                setInputMode('per_student');
                              }}
                              className="h-8 px-3 rounded-lg bg-emerald-600 text-white text-xs font-bold shrink-0 cursor-pointer"
                            >
                              {row.editableStats.isComplete ? 'Lihat' : 'Isi'}
                            </button>
                          </div>

                          <div className="grid grid-cols-5 gap-1">
                            {ALL_RAPOR_AGAMA_CATEGORIES.map((cat) => {
                              const st = row.byCat[cat];
                              const isDone = st.total > 0 && st.filled >= st.total;
                              return (
                                <div
                                  key={cat}
                                  className="rounded-lg border border-slate-200 bg-slate-50 px-1 py-1 text-center"
                                >
                                  <p className="text-[10px] font-semibold text-slate-500 truncate">
                                    {RAPOR_AGAMA_CATEGORY_META[cat].shortLabel.split(' ')[0]}
                                  </p>
                                  <p
                                    className={`text-[11px] font-bold tabular-nums ${
                                      isDone
                                        ? 'text-emerald-700'
                                        : st.filled > 0
                                        ? 'text-amber-700'
                                        : 'text-slate-400'
                                    }`}
                                  >
                                    {st.filled}/{st.total}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Custom Do'a / Hadits / Materi Modal */}
        {itemModalOpen && (
          <div
            className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setItemModalOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h3 className="font-heading text-base font-bold text-slate-900">
                  {editingItem
                    ? `Edit ${RAPOR_AGAMA_CATEGORY_META[modalTargetCategory].shortLabel}`
                    : `Tambah ${
                        modalTargetCategory === 'doa'
                          ? "Do'a Baru"
                          : modalTargetCategory === 'hadits'
                          ? 'Hadits Baru'
                          : RAPOR_AGAMA_CATEGORY_META[modalTargetCategory].shortLabel
                      }`}
                </h3>
                <button
                  type="button"
                  onClick={() => setItemModalOpen(false)}
                  className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitItemModal} className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Judul / Nama Materi (Latin) *
                  </label>
                  <input
                    type="text"
                    value={itemTitleLatin}
                    onChange={(e) => setItemTitleLatin(e.target.value)}
                    placeholder={
                      modalTargetCategory === 'doa'
                        ? "Contoh: Do'a Berbuka Puasa"
                        : modalTargetCategory === 'hadits'
                        ? 'Contoh: Hadits Keutamaan Belajar Al-Quran'
                        : 'Nama materi...'
                    }
                    required
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-500 text-xs font-medium text-slate-900 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Teks Arab (Opsional)
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={itemTitleArabic}
                    onChange={(e) => setItemTitleArabic(e.target.value)}
                    placeholder="اختياري..."
                    style={{ fontFamily: "'Amiri', serif" }}
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-500 text-base text-slate-900 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Berlaku Untuk
                  </label>
                  <div className="space-y-2">
                    <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer text-xs">
                      <input
                        type="radio"
                        name="itemScope"
                        checked={itemScopeType === 'grade'}
                        onChange={() => setItemScopeType('grade')}
                        className="text-emerald-600"
                      />
                      <span>
                        <strong>Jenjang Kelas {getGradeLevel(selectedClass)}</strong> (semua
                        rombel kelas {getGradeLevel(selectedClass)})
                      </span>
                    </label>

                    <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer text-xs">
                      <input
                        type="radio"
                        name="itemScope"
                        checked={itemScopeType === 'class'}
                        onChange={() => setItemScopeType('class')}
                        className="text-emerald-600"
                      />
                      <span>
                        <strong>Khusus Kelas {selectedClass}</strong> saja
                      </span>
                    </label>

                    {(activePermission.roleMode === 'admin' ||
                      activePermission.roleMode === 'mentor') && (
                      <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer text-xs">
                        <input
                          type="radio"
                          name="itemScope"
                          checked={itemScopeType === 'global'}
                          onChange={() => setItemScopeType('global')}
                          className="text-emerald-600"
                        />
                        <span>
                          <strong>Semua Jenjang (Kelas 1–6)</strong>
                        </span>
                      </label>
                    )}
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setItemModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingItem || !itemTitleLatin.trim()}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isSavingItem && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{editingItem ? 'Simpan Perubahan' : 'Tambahkan'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Sticky Bottom Unsaved Reminder Bar */}
        {dirtyCount > 0 && (
          <div className="fixed bottom-20 md:bottom-4 inset-x-3 sm:left-1/2 sm:-translate-x-1/2 sm:inset-x-auto sm:w-full sm:max-w-2xl z-40 pb-[env(safe-area-inset-bottom)]">
            <div className="bg-slate-900 text-white border border-emerald-500/40 rounded-2xl px-3.5 sm:px-4 py-2.5 shadow-2xl flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5">
              <div className="min-w-0 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                <p className="text-xs font-semibold truncate tabular-nums">
                  <strong>{dirtyCount} nilai</strong> belum disimpan
                </p>
              </div>
              <div className="flex items-center gap-2 ml-auto shrink-0">
                <button
                  type="button"
                  onClick={() => void handleSaveScores()}
                  disabled={isSavingScores}
                  className="h-9 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isSavingScores ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>Simpan</span>
                </button>
                {canAdvanceNext && (
                  <button
                    type="button"
                    onClick={() => void handleSaveAndAdvance()}
                    disabled={isSavingScores}
                    className="h-9 px-3.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white font-bold text-xs inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <span>Simpan &amp; Lanjut</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Safe Set A Confirmation Modal */}
        {bulkConfirmState && (
          <div
            className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setBulkConfirmState(null);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl p-5 sm:p-6 space-y-4"
            >
              <div className="space-y-1.5">
                <h3 className="font-heading text-base font-bold text-slate-900">
                  Pilih Cara Isi Nilai A Massal
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Pada <strong>{bulkConfirmState.label}</strong> sudah ada nilai yang terisi. Agar nilai B/C tidak tertimpa tanpa sengaja, silakan pilih:
                </p>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    if (bulkConfirmState.scope === 'student_category') {
                      applyBulkSetCategoryForStudent(bulkConfirmState.category, 'A', true);
                    } else {
                      applyBulkSetForSelectedItem('A', true);
                    }
                    setBulkConfirmState(null);
                  }}
                  className="w-full min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  Isi A Khusus yang Masih Kosong (Disarankan)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (bulkConfirmState.scope === 'student_category') {
                      applyBulkSetCategoryForStudent(bulkConfirmState.category, 'A', false);
                    } else {
                      applyBulkSetForSelectedItem('A', false);
                    }
                    setBulkConfirmState(null);
                  }}
                  className="w-full min-h-[40px] px-4 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold cursor-pointer"
                >
                  Timpa Semua Menjadi A
                </button>
                <button
                  type="button"
                  onClick={() => setBulkConfirmState(null)}
                  className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Batal
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Safe Archive / Permanent Delete Custom Item Modal */}
        {deleteItemTarget && (
          <div
            className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !isDeletingItem) {
                setDeleteItemTarget(null);
              }
            }}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-heading text-base font-bold text-slate-900">
                    Kelola Materi &ldquo;{deleteItemTarget.titleLatin}&rdquo;
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    <strong>Hapus permanen</strong> akan ikut menghapus seluruh nilai siswa pada materi ini di semua kelas &amp; semester. Jika hanya ingin tidak dipakai lagi, pilih <strong>Sembunyikan</strong> agar nilai lama tetap aman.
                  </p>
                </div>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={isDeletingItem}
                  onClick={() => void handleConfirmArchiveItem()}
                  className="w-full min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isDeletingItem ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Archive className="w-3.5 h-3.5" />
                  )}
                  <span>Sembunyikan Saja (Aman)</span>
                </button>
                <button
                  type="button"
                  disabled={isDeletingItem}
                  onClick={() => void handleConfirmDeleteItemPermanent()}
                  className="w-full min-h-[40px] px-4 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  Hapus Permanen Beserta Nilainya
                </button>
                <button
                  type="button"
                  disabled={isDeletingItem}
                  onClick={() => setDeleteItemTarget(null)}
                  className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Batal
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Pulihkan Materi yang Disembunyikan */}
        {showHiddenItemsModal && (
          <div
            className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !restoringItemId) {
                setShowHiddenItemsModal(false);
              }
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
            >
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="font-heading text-base font-bold text-slate-900">
                    Materi yang Disembunyikan ({hiddenItemsForClass.length})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Materi di bawah tidak tampil di daftar penilaian kelas {selectedClass}, namun nilai lamanya tetap aman.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowHiddenItemsModal(false)}
                  className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 overflow-y-auto space-y-2">
                {hiddenItemsForClass.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-6">
                    Semua materi untuk kelas {selectedClass} saat ini sedang aktif.
                  </p>
                ) : (
                  hiddenItemsForClass.map((item) => {
                    const isRestoring = restoringItemId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-emerald-700 mb-0.5">
                            {RAPOR_AGAMA_CATEGORY_META[item.category].shortLabel}
                          </span>
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {item.titleLatin}
                          </p>
                          {item.titleArabic && (
                            <p
                              dir="rtl"
                              style={{ fontFamily: "'Amiri', serif" }}
                              className="text-sm text-slate-700 mt-0.5"
                            >
                              {item.titleArabic}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(restoringItemId)}
                          onClick={() => void handleRestoreHiddenItem(item)}
                          className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
                        >
                          {isRestoring ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RotateCcw className="w-3.5 h-3.5" />
                          )}
                          <span>Tampilkan Lagi</span>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowHiddenItemsModal(false)}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Unsaved Changes Navigation Guard Modal */}
        {pendingNavAction && (
          <div
            className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !isSavingScores) {
                setPendingNavAction(null);
              }
            }}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-heading text-base font-bold text-slate-900">
                    Ada Nilai yang Belum Disimpan
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Anda memiliki <strong className="tabular-nums">{dirtyCount} nilai baru</strong> di Kelas {selectedClass} yang belum disimpan. Simpan dulu sebelum berpindah?
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleSaveAndContinueNav()}
                  disabled={isSavingScores}
                  className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isSavingScores ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>Simpan &amp; Lanjutkan</span>
                </button>
                <button
                  type="button"
                  onClick={handleDiscardAndContinueNav}
                  disabled={isSavingScores}
                  className="h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Keluar Tanpa Simpan
                </button>
              </div>
              <button
                type="button"
                onClick={() => setPendingNavAction(null)}
                disabled={isSavingScores}
                className="w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Batal
              </button>
            </div>
          </div>
        )}

        {/* Quick Help Modal (Cara Pakai 1-Klik) */}
        <QuickHelpModal
          isOpen={isHelpOpen}
          onClose={() => setIsHelpOpen(false)}
          title="Cara Pakai Rapor Keagamaan"
          subtitle="Panduan singkat 4 langkah untuk Bapak/Ibu Guru & Pembimbing"
          steps={[
            {
              title: 'Pilih Kelas, Tahun Ajaran & Semester',
              description:
                'Pastikan Kelas, Tahun Ajaran, dan Semester di panel sebelah kiri sudah sesuai dengan kelas yang ingin dinilai.',
            },
            {
              title: 'Pilih Cara Pengisian (Siswa atau Materi)',
              description:
                'Pilih "Siswa" jika ingin mengisi nilai 1 anak sampai selesai, atau pilih "Materi" jika ingin mengisi 1 doa/surah untuk seluruh kelas.',
            },
            {
              title: 'Ketuk Predikat A, B, atau C',
              description:
                'Ketuk langsung huruf A (Sangat Baik), B (Baik), atau C (Cukup). Wali Kelas mengisi bagian Doa & Hadits, sedangkan bagian lain diisi Ustadz Pembimbing.',
            },
            {
              title: 'Klik Simpan & Unduh Excel (.xlsx)',
              description:
                'Setelah selesai mengisi, wajib klik tombol "Simpan" di kanan atas atau di bilah bawah, lalu klik "Unduh Excel (.xlsx)" jika ingin mencetak rapor.',
            },
          ]}
          tipText="Jika lupa belum menekan Simpan saat pindah kelas atau keluar, aplikasi akan menanyakan terlebih dahulu agar nilai tidak hilang."
        />
      </div>
    </>
  );
};

export default RaporAgamaWorkspace;
