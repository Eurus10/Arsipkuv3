import { supabase, isSupabaseConfigured } from '../supabase';
import {
  AcademicSubject,
  detectCategoryFromName,
  fetchAcademicLevels,
  fetchAcademicSubjects,
  SubjectCategory,
} from '../academicSubjectStorage';
import {
  fetchAcademicPeriods,
  fetchActiveAcademicClasses,
  fetchTeacherAssignments,
} from '../teacherAssignmentStorage';
import { getEraporHomeroomForClass, getEraporHomeroomMap } from './eraporHomeroomBridge';
import { MASTER_CLASSES } from '../../data/masterExamData';
import { getActiveTeacherSession } from '../teacherStorage';
import { DEFAULT_RAPOR_SUBJECTS } from '../../types/raporSts';
import {
  getCanonicalSubjectKey,
  isSameCanonicalSubject,
  normalizeSubjectString,
} from './analysisSubjectAliasing';
import { getTeacherAcademicAccess } from '../teacherAcademicAccessService';

export interface AnalysisAcademicSubject {
  id: string;
  name: string;
  code: string;
  category: SubjectCategory;
  teacher?: string;
  order: number;
  isFromAcademicSettings?: boolean;
}

export interface AssignedEraporSubjectScope {
  id: string;
  name: string;
  code: string;
  category: SubjectCategory;
  classIds: string[];
  accessType: 'subject_teacher' | 'homeroom_teacher';
  order: number;
}

export interface TeacherEraporAnalysisScope {
  hasAssignments: boolean;
  isHomeroom: boolean;
  homeroomClassIds: string[];
  assignedSubjects: AssignedEraporSubjectScope[];
}

const STORAGE_CACHE_KEY = 'sdit_analysis_academic_subjects_cache_v3';
const CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 jam

interface CachedData {
  timestamp: number;
  isFromErapor: boolean;
  classes: Record<string, AnalysisAcademicSubject[]>;
  catalog: AnalysisAcademicSubject[];
}

// In-memory cache for instant UI rendering without hitting localStorage repeatedly
let memoryCache: CachedData | null = null;

/**
 * Fallback resmi e-Rapor (berbasis DEFAULT_RAPOR_SUBJECTS di modul e-Rapor)
 * hanya dipakai jika Supabase offline atau tabel academic_subjects belum terisi.
 */
function getEraporFallbackSubjectsForGrade(grade: number, classId: string): AnalysisAcademicSubject[] {
  const homeroom = getEraporHomeroomForClass(classId) || '';
  const masterCls = MASTER_CLASSES.find((c) => c.id.toLowerCase() === classId.toLowerCase());

  return DEFAULT_RAPOR_SUBJECTS
    .filter((s) => {
      // IPAS umumnya mulai di Kelas 3 pada Kurikulum Merdeka
      if (s.id === 'ipas' && grade < 3) return false;
      return true;
    })
    .map((s, idx) => {
      let resolvedTeacher = '';
      if (masterCls?.subjects) {
        const matchedMaster = masterCls.subjects.find((ms) => isSameCanonicalSubject(ms.name, s.name));
        if (matchedMaster?.teacher) {
          resolvedTeacher = matchedMaster.teacher;
        }
      }
      if (!resolvedTeacher && (s.category || 'umum') === 'umum') {
        resolvedTeacher = homeroom || masterCls?.waliKelas || '';
      }

      return {
        id: s.id,
        name: s.name,
        code: s.code,
        category: (s.category || detectCategoryFromName(s.name)) as SubjectCategory,
        teacher: resolvedTeacher,
        order: s.order ?? idx + 1,
        isFromAcademicSettings: false,
      };
    });
}

function getEraporFallbackCatalog(): AnalysisAcademicSubject[] {
  return DEFAULT_RAPOR_SUBJECTS.map((s, idx) => ({
    id: s.id,
    name: s.name,
    code: s.code,
    category: (s.category || detectCategoryFromName(s.name)) as SubjectCategory,
    order: s.order ?? idx + 1,
    isFromAcademicSettings: false,
  }));
}

/**
 * Deduplikasi daftar mapel berdasarkan canonical key / normalized name
 */
function deduplicateSubjects(list: AnalysisAcademicSubject[]): AnalysisAcademicSubject[] {
  const seen = new Set<string>();
  const result: AnalysisAcademicSubject[] = [];

  for (const subj of list) {
    const name = (subj.name || '').trim();
    if (!name) continue;
    const dedupKey = getCanonicalSubjectKey(name) || normalizeSubjectString(name);
    if (!dedupKey || seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    result.push({
      ...subj,
      name,
      code: (subj.code || name.slice(0, 4).toUpperCase()).trim(),
    });
  }

  return result;
}

/**
 * Ekstrak angka tingkat kelas dari classId (misal "1A" -> 1, "4B" -> 4)
 */
export function extractGradeFromClassId(classId: string): number {
  if (!classId) return 1;
  const match = classId.match(/\d+/);
  if (match) {
    const num = parseInt(match[0], 10);
    if (num >= 1 && num <= 6) return num;
  }
  return 1;
}

function readLocalCache(): CachedData | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STORAGE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedData;
    if (parsed && typeof parsed.timestamp === 'number' && parsed.classes) {
      return parsed;
    }
  } catch (err) {
    console.warn('[analysisAcademicBridge] Gagal membaca cache lokal:', err);
  }
  return null;
}

function writeLocalCache(data: Omit<CachedData, 'timestamp'>): CachedData {
  const payload: CachedData = {
    timestamp: Date.now(),
    isFromErapor: data.isFromErapor,
    classes: data.classes,
    catalog: data.catalog,
  };
  memoryCache = payload;

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(payload));
    }
  } catch (err) {
    console.warn('[analysisAcademicBridge] Gagal menulis cache lokal:', err);
  }
  return payload;
}

/**
 * Invalidate cache secara manual (misal saat admin mengedit mapel/penugasan di Pengaturan Akademik)
 */
export function invalidateAcademicSubjectsCache(): void {
  memoryCache = null;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_CACHE_KEY);
    }
  } catch {
    // Ignore
  }
}

/**
 * Mengambil daftar mata pelajaran untuk kelas tertentu secara sinkron (0ms latency, Instant UI).
 */
export function getAcademicSubjectsForClassSync(classId: string): AnalysisAcademicSubject[] {
  if (!classId) return [];
  const key = classId.toLowerCase().trim();

  if (memoryCache?.classes?.[key] && memoryCache.classes[key].length > 0) {
    return memoryCache.classes[key];
  }

  const localCache = readLocalCache();
  if (localCache?.classes?.[key] && localCache.classes[key].length > 0) {
    memoryCache = localCache;
    return localCache.classes[key];
  }

  const grade = extractGradeFromClassId(classId);
  const fallbackList = getEraporFallbackSubjectsForGrade(grade, classId);

  if (!memoryCache) {
    memoryCache = {
      timestamp: 0,
      isFromErapor: false,
      classes: {},
      catalog: getEraporFallbackCatalog(),
    };
  }
  memoryCache.classes[key] = fallbackList;

  return fallbackList;
}

/**
 * Mengambil katalog mapel unik resmi e-Rapor secara sinkron.
 */
export function getEraporSubjectCatalogSync(): {
  subjects: AnalysisAcademicSubject[];
  isFromErapor: boolean;
} {
  if (memoryCache?.catalog && memoryCache.catalog.length > 0) {
    return {
      subjects: memoryCache.catalog,
      isFromErapor: Boolean(memoryCache.isFromErapor),
    };
  }

  const localCache = readLocalCache();
  if (localCache?.catalog && localCache.catalog.length > 0) {
    memoryCache = localCache;
    return {
      subjects: localCache.catalog,
      isFromErapor: Boolean(localCache.isFromErapor),
    };
  }

  return {
    subjects: getEraporFallbackCatalog(),
    isFromErapor: false,
  };
}

/**
 * Sinkronisasi data mata pelajaran dan penugasan guru langsung dari
 * Pengaturan Akademik e-Rapor (Supabase) ke Generator Analisis.
 */
export async function syncAcademicSubjectsFromCloud(
  force = false
): Promise<Record<string, AnalysisAcademicSubject[]>> {
  if (!force) {
    if (memoryCache && memoryCache.timestamp > 0 && Date.now() - memoryCache.timestamp < CACHE_TTL_MS) {
      return memoryCache.classes;
    }
    const local = readLocalCache();
    if (local && Date.now() - local.timestamp < CACHE_TTL_MS) {
      memoryCache = local;
      return local.classes;
    }
  }

  if (!isSupabaseConfigured()) {
    const defaultMap: Record<string, AnalysisAcademicSubject[]> = {};
    MASTER_CLASSES.forEach((cls) => {
      const grade = cls.level || extractGradeFromClassId(cls.id);
      defaultMap[cls.id.toLowerCase()] = getEraporFallbackSubjectsForGrade(grade, cls.id);
    });
    writeLocalCache({
      isFromErapor: false,
      classes: defaultMap,
      catalog: getEraporFallbackCatalog(),
    });
    return defaultMap;
  }

  try {
    const [levels, periods, schoolClasses, allAssignments, teachersRes] = await Promise.all([
      fetchAcademicLevels().catch(() => []),
      fetchAcademicPeriods().catch(() => []),
      fetchActiveAcademicClasses().catch(() => []),
      fetchTeacherAssignments({ activeOnly: true }).catch(() => []),
      Promise.resolve(
        supabase
          .from('teachers')
          .select('id, name')
          .eq('status', 'active')
      ).catch(() => ({ data: [] })),
    ]);

    const activePeriod = periods.find((p) => p.is_active) || periods[0] || null;
    const assignmentsRes = activePeriod
      ? allAssignments.filter((a) => a.academic_period_id === activePeriod.id)
      : allAssignments;

    const teachersList = (teachersRes?.data || []) as Array<{ id: string; name: string }>;
    const teacherNameMap: Record<string, string> = {};
    teachersList.forEach((t) => {
      if (t.id && t.name) {
        teacherNameMap[t.id] = t.name.trim();
      }
    });

    // Map school_classes.id (UUID/string) -> normalized class key (misal "2c", "1a")
    const schoolClassIdToKey: Record<string, string> = {};
    schoolClasses.forEach((sc) => {
      const cleanName = (sc.name || '').replace(/^kelas\s+/i, '').trim().toLowerCase();
      if (sc.id && cleanName) {
        schoolClassIdToKey[sc.id] = cleanName;
      }
    });

    // Fetch semua mapel per level aktif secara paralel
    const sortedLevels = [...levels].sort((a, b) => a.grade - b.grade);
    const levelSubjectsPairs = await Promise.all(
      sortedLevels.map(async (lvl) => {
        try {
          const subs = await fetchAcademicSubjects(lvl.id);
          return { level: lvl, subjects: subs };
        } catch (e) {
          console.warn(`[analysisAcademicBridge] Gagal fetch mapel level ${lvl.id}:`, e);
          return { level: lvl, subjects: [] as AcademicSubject[] };
        }
      })
    );

    const subjectsByLevelId = new Map<string, AcademicSubject[]>();
    const allCloudCatalogCandidates: AnalysisAcademicSubject[] = [];
    let hasAnyCloudSubjects = false;

    levelSubjectsPairs.forEach(({ level, subjects }) => {
      const activeSorted = subjects
        .filter((s) => s.active)
        .sort((a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name));

      subjectsByLevelId.set(level.id, activeSorted);

      if (activeSorted.length > 0) {
        hasAnyCloudSubjects = true;
        activeSorted.forEach((s, idx) => {
          allCloudCatalogCandidates.push({
            id: s.id,
            name: s.name.trim(),
            code: s.code?.trim() || s.name.slice(0, 4).toUpperCase(),
            category: (s.category || detectCategoryFromName(s.name)) as SubjectCategory,
            order: s.display_order ?? idx + 1,
            isFromAcademicSettings: true,
          });
        });
      }
    });

    const homeroomMap = getEraporHomeroomMap();
    const resultMap: Record<string, AnalysisAcademicSubject[]> = {};

    for (const masterCls of MASTER_CLASSES) {
      const classKey = masterCls.id.toLowerCase().trim();
      const grade = masterCls.level || extractGradeFromClassId(masterCls.id);
      const homeroomName = getEraporHomeroomForClass(masterCls.id, homeroomMap) || masterCls.waliKelas || '';

      const matchedLevel = sortedLevels.find((lvl) => lvl.grade === grade);
      const subjectRows = matchedLevel ? subjectsByLevelId.get(matchedLevel.id) || [] : [];

      if (subjectRows.length > 0) {
        const classAssignments = assignmentsRes.filter((asg) => {
          if (!asg.active) return false;
          const mappedKey = schoolClassIdToKey[asg.class_id] || '';
          return (
            asg.class_id === masterCls.id ||
            asg.class_id.toLowerCase() === classKey ||
            mappedKey === classKey
          );
        });

        const homeroomAssignment = classAssignments.find(
          (asg) => asg.assignment_type === 'homeroom_teacher'
        );
        const resolvedHomeroom =
          (homeroomAssignment?.teacher_id && teacherNameMap[homeroomAssignment.teacher_id]) ||
          homeroomName;

        const mappedList: AnalysisAcademicSubject[] = subjectRows.map((s, idx) => {
          const subjectAssignment = classAssignments.find(
            (asg) => asg.assignment_type === 'subject_teacher' && asg.subject_id === s.id
          );

          let assignedTeacher = '';
          if (subjectAssignment?.teacher_id && teacherNameMap[subjectAssignment.teacher_id]) {
            assignedTeacher = teacherNameMap[subjectAssignment.teacher_id];
          } else if (masterCls.subjects) {
            const existingSubj = masterCls.subjects.find((ms) =>
              isSameCanonicalSubject(ms.name, s.name)
            );
            if (existingSubj?.teacher) {
              assignedTeacher = existingSubj.teacher;
            }
          }

          if (!assignedTeacher && (s.category || detectCategoryFromName(s.name)) === 'umum') {
            assignedTeacher = resolvedHomeroom;
          }

          return {
            id: s.id,
            name: s.name.trim(),
            code: s.code?.trim() || s.name.slice(0, 4).toUpperCase(),
            category: (s.category || detectCategoryFromName(s.name)) as SubjectCategory,
            teacher: assignedTeacher,
            order: s.display_order ?? idx + 1,
            isFromAcademicSettings: true,
          };
        });

        resultMap[classKey] = deduplicateSubjects(mappedList);
      } else {
        resultMap[classKey] = getEraporFallbackSubjectsForGrade(grade, masterCls.id);
      }
    }

    const catalog = hasAnyCloudSubjects
      ? deduplicateSubjects(allCloudCatalogCandidates)
      : getEraporFallbackCatalog();

    writeLocalCache({
      isFromErapor: hasAnyCloudSubjects,
      classes: resultMap,
      catalog,
    });
    return resultMap;
  } catch (err) {
    console.error('[analysisAcademicBridge] Error syncing from cloud:', err);
    const fallbackMap: Record<string, AnalysisAcademicSubject[]> = {};
    MASTER_CLASSES.forEach((cls) => {
      const grade = cls.level || extractGradeFromClassId(cls.id);
      fallbackMap[cls.id.toLowerCase()] = getEraporFallbackSubjectsForGrade(grade, cls.id);
    });
    return fallbackMap;
  }
}

/**
 * Mengambil daftar mata pelajaran untuk kelas tertentu dengan background cloud sync
 */
export async function getAcademicSubjectsForClass(
  classId: string,
  options?: { forceRefresh?: boolean }
): Promise<AnalysisAcademicSubject[]> {
  if (!classId) return [];
  const key = classId.toLowerCase().trim();

  if (
    !options?.forceRefresh &&
    memoryCache &&
    memoryCache.timestamp > 0 &&
    Date.now() - memoryCache.timestamp < CACHE_TTL_MS &&
    memoryCache.classes[key]?.length
  ) {
    return memoryCache.classes[key];
  }

  const all = await syncAcademicSubjectsFromCloud(options?.forceRefresh || false);
  if (all?.[key]?.length) {
    return all[key];
  }

  const grade = extractGradeFromClassId(classId);
  return getEraporFallbackSubjectsForGrade(grade, classId);
}

/**
 * Sinkronisasi katalog mapel resmi e-Rapor unik dari cloud.
 */
export async function syncEraporSubjectCatalog(force = false): Promise<{
  subjects: AnalysisAcademicSubject[];
  isFromErapor: boolean;
}> {
  await syncAcademicSubjectsFromCloud(force);
  return getEraporSubjectCatalogSync();
}

/**
 * Mengambil seluruh daftar nama mata pelajaran resmi e-Rapor unik (tanpa hardcoded ekstra).
 */
export function getAllCanonicalSubjectNames(): string[] {
  return getEraporSubjectCatalogSync().subjects.map((s) => s.name);
}

/**
 * Memetakan ID/nama kelas dari e-Rapor (`school_classes`) ke ID kelas MASTER_CLASSES (misal "2C").
 */
function resolveMasterClassId(rawClassId: string, rawClassName: string): string {
  const cleanName = (rawClassName || '').replace(/^kelas\s+/i, '').trim();
  const byName = MASTER_CLASSES.find(
    (c) => c.id.toLowerCase() === cleanName.toLowerCase() || c.name.toLowerCase() === cleanName.toLowerCase()
  );
  if (byName) return byName.id;

  const byId = MASTER_CLASSES.find((c) => c.id.toLowerCase() === (rawClassId || '').toLowerCase());
  if (byId) return byId.id;

  return cleanName || rawClassId;
}

/**
 * Mengambil cakupan mapel & rombel yang ditugaskan kepada guru yang sedang login di e-Rapor.
 * Jika bukan login guru / offline / belum ada assignment, mengembalikan hasAssignments: false.
 */
export async function getTeacherAssignedEraporScope(): Promise<TeacherEraporAnalysisScope> {
  const activeTeacher = getActiveTeacherSession();
  if (!activeTeacher?.id || !isSupabaseConfigured()) {
    return {
      hasAssignments: false,
      isHomeroom: false,
      homeroomClassIds: [],
      assignedSubjects: [],
    };
  }

  try {
    const access = await getTeacherAcademicAccess(activeTeacher.id);
    if (!access.hasAssignments || access.contexts.length === 0) {
      return {
        hasAssignments: false,
        isHomeroom: access.homeroomAssignments.length > 0,
        homeroomClassIds: [],
        assignedSubjects: [],
      };
    }

    const homeroomClassSet = new Set<string>();
    const subjectMap = new Map<string, AssignedEraporSubjectScope>();

    // Prioritaskan subject_teacher contexts terlebih dahulu agar aksesType akurat
    const sortedContexts = [...access.contexts].sort((a, b) => {
      if (a.accessType !== b.accessType) {
        return a.accessType === 'subject_teacher' ? -1 : 1;
      }
      return a.subjectDisplayOrder - b.subjectDisplayOrder || a.subjectName.localeCompare(b.subjectName);
    });

    for (const ctx of sortedContexts) {
      const masterClassId = resolveMasterClassId(ctx.classId, ctx.className);
      if (ctx.accessType === 'homeroom_teacher') {
        homeroomClassSet.add(masterClassId);
      }

      const canonicalKey =
        getCanonicalSubjectKey(ctx.subjectName) || normalizeSubjectString(ctx.subjectName);
      if (!canonicalKey) continue;

      const existing = subjectMap.get(canonicalKey);
      if (!existing) {
        subjectMap.set(canonicalKey, {
          id: ctx.subjectId,
          name: ctx.subjectName.trim(),
          code: (ctx.subjectCode || ctx.subjectName.slice(0, 4).toUpperCase()).trim(),
          category: detectCategoryFromName(ctx.subjectName),
          classIds: [masterClassId],
          accessType: ctx.accessType,
          order: ctx.subjectDisplayOrder,
        });
      } else {
        if (!existing.classIds.includes(masterClassId)) {
          existing.classIds.push(masterClassId);
        }
        if (ctx.accessType === 'subject_teacher') {
          existing.accessType = 'subject_teacher';
        }
      }
    }

    const assignedSubjects = Array.from(subjectMap.values())
      .map((s) => ({
        ...s,
        classIds: [...s.classIds].sort(),
      }))
      .sort((a, b) => {
        if (a.accessType !== b.accessType) {
          return a.accessType === 'subject_teacher' ? -1 : 1;
        }
        return a.order - b.order || a.name.localeCompare(b.name);
      });

    return {
      hasAssignments: assignedSubjects.length > 0,
      isHomeroom: homeroomClassSet.size > 0,
      homeroomClassIds: Array.from(homeroomClassSet).sort(),
      assignedSubjects,
    };
  } catch (err) {
    console.warn('[analysisAcademicBridge] Gagal membaca scope penugasan e-Rapor guru:', err);
    return {
      hasAssignments: false,
      isHomeroom: false,
      homeroomClassIds: [],
      assignedSubjects: [],
    };
  }
}
