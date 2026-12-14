import XLSX from 'xlsx-js-style';
import type { Student } from '../studentStorage';
import type { TeacherUser } from '../../types';
import { DEFAULT_CLASS_TEACHERS } from '../../types/raporSts';

export interface StudentScoreData {
  harian?: Record<number, number | ''>;
  formatif?: Record<number, number | ''>;
  sts?: number | '';
  sas?: number | '';
}

export interface DaftarNilaiDraft {
  id: string;
  schoolYear: string;
  semester: string;
  classId: string;
  subjectName: string;
  numChapters: number;
  numHarian?: number;
  kktp?: number;
  headmasterName: string;
  teacherName: string;
  scores: Record<string, StudentScoreData>;
  updatedAt: string;
}

export interface TargetSubjectPlan {
  id: string;
  schoolYear: string;
  semester: string;
  classId: string;
  teacherKey: string;
  targetSubjects: string[];
  kktp: number;
  updatedAt: string;
}

export interface SubjectProgressSummary {
  subjectName: string;
  draftId: string;
  hasDraft: boolean;
  numChapters: number;
  numHarian: number;
  kktp: number;
  totalStudents: number;
  filledStudents: number;
  completeStudents: number;
  filledCells: number;
  totalCells: number;
  isComplete: boolean;
  missingStudentsCount: number;
  missingCellsCount: number;
  classAverage: number | '';
  passedCount: number;
  failedCount: number;
  scores: Record<string, StudentScoreData>;
  sourceLabel?: string;
}

export type StudentSubjectPassStatus = 'lulus' | 'belum_lulus' | 'belum_lengkap';

export interface StudentMultiSubjectRecapRow {
  student: Student;
  no: number;
  subjectResults: Record<
    string,
    {
      average: number | '';
      status: StudentSubjectPassStatus;
      isComplete: boolean;
    }
  >;
  overallAverage: number | '';
  passedSubjectCount: number;
  failedSubjectCount: number;
  incompleteSubjectCount: number;
  failedSubjectNames: string[];
  overallStatus: StudentSubjectPassStatus;
}

export interface ClassMultiSubjectRecap {
  targetSubjects: string[];
  kktp: number;
  subjectSummaries: SubjectProgressSummary[];
  rows: StudentMultiSubjectRecapRow[];
  totalPassedStudents: number;
  totalFailedStudents: number;
  totalIncompleteStudents: number;
  classOverallAverage: number | '';
  allTargetsComplete: boolean;
  completedTargetsCount: number;
}

export type ImportTargetField =
  | 'ignore'
  | 'sts'
  | 'sas'
  | 'harian_0'
  | 'harian_1'
  | 'harian_2'
  | 'harian_3'
  | 'harian_4'
  | 'harian_5'
  | 'harian_6'
  | 'harian_7'
  | 'bab_0'
  | 'bab_1'
  | 'bab_2'
  | 'bab_3'
  | 'bab_4'
  | 'bab_5'
  | 'bab_6'
  | 'bab_7';

export type ImportMergeMode = 'fill_empty' | 'overwrite';

export interface ImportedColumnDef {
  colIndex: number;
  headerLabel: string;
  parentLabel?: string;
  targetField: ImportTargetField;
  sampleValues: (string | number)[];
}

export interface ImportedRowCellValue {
  raw: unknown;
  parsed: number | '';
  warning?: string;
}

export interface MatchedImportRow {
  rowIndex: number;
  excelNo: string;
  excelName: string;
  matchedStudentId: string | null;
  matchStatus: 'exact' | 'fuzzy' | 'unmatched';
  confidence: number;
  cellsByCol: Record<number, ImportedRowCellValue>;
}

export interface ImportedExcelParseResult {
  fileName: string;
  sheetName: string;
  detectedSubjectName?: string;
  detectedClassId?: string;
  detectedSemester?: string;
  detectedSchoolYear?: string;
  columns: ImportedColumnDef[];
  rows: MatchedImportRow[];
  suggestedNumChapters: number;
  suggestedNumHarian: number;
}

export const DEFAULT_DAFTAR_NILAI_SUBJECTS: string[] = [
  'Pendidikan Agama Islam dan Budi Pekerti',
  'Pendidikan Pancasila',
  'Bahasa Indonesia',
  'Matematika',
  'Ilmu Pengetahuan Alam dan Sosial (IPAS)',
  'Seni Rupa / Seni Budaya',
  'Pendidikan Jasmani, Olahraga, dan Kesehatan',
  'Bahasa Inggris',
  'Bahasa Arab',
  "Tahfidz Al-Qur'an",
  "Baca Tulis Al-Qur'an (BTQ)",
];

export const DAFTAR_NILAI_DRAFTS_STORAGE_KEY = 'sdit_daftar_nilai_drafts_v1';
export const DAFTAR_NILAI_LAST_CONTEXT_KEY = 'sdit_daftar_nilai_last_context_v1';
export const DAFTAR_NILAI_TARGET_PLANS_KEY = 'sdit_daftar_nilai_target_plans_v1';
export const DEFAULT_KKTP = 75;

export const normalizeClassId = (cls: string): string => {
  return (cls || '')
    .trim()
    .toUpperCase()
    .replace(/^KELAS\s+/i, '')
    .replace(/[^A-Z0-9]/g, '');
};

export const normalizeSubjectKey = (subject: string): string => {
  return (subject || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
};

export const buildDaftarNilaiDraftId = (params: {
  schoolYear: string;
  semester: string;
  classId: string;
  subjectName: string;
}): string => {
  const tp = (params.schoolYear || '2026-2027').trim().replace(/[^a-zA-Z0-9]/g, '-');
  const sem = (params.semester || 'Ganjil').trim().toLowerCase();
  const cls = normalizeClassId(params.classId) || 'UMUM';
  const subj = normalizeSubjectKey(params.subjectName) || 'mapel';
  return `${tp}__${sem}__${cls}__${subj}`;
};

export const sanitizeScoreInput = (val: string): number | '' => {
  const trimmed = val.trim().replace(',', '.');
  if (trimmed === '') return '';
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return '';
  const clamped = Math.min(100, Math.max(0, num));
  return Math.round(clamped * 10) / 10;
};

export const calculateStudentAverageScore = (
  scoreData: StudentScoreData | undefined,
  numChapters: number,
  numHarian = 0
): number | '' => {
  if (!scoreData) return '';
  const values: number[] = [];

  for (let i = 0; i < numHarian; i++) {
    const val = scoreData.harian?.[i];
    if (val !== undefined && val !== '') {
      const num = Number(val);
      if (Number.isFinite(num)) values.push(num);
    }
  }

  for (let i = 0; i < numChapters; i++) {
    const val = scoreData.formatif?.[i];
    if (val !== undefined && val !== '') {
      const num = Number(val);
      if (Number.isFinite(num)) values.push(num);
    }
  }

  if (scoreData.sts !== undefined && scoreData.sts !== '') {
    const num = Number(scoreData.sts);
    if (Number.isFinite(num)) values.push(num);
  }

  if (scoreData.sas !== undefined && scoreData.sas !== '') {
    const num = Number(scoreData.sas);
    if (Number.isFinite(num)) values.push(num);
  }

  if (values.length === 0) return '';
  return Math.round(values.reduce((acc, v) => acc + v, 0) / values.length);
};

export const countStudentFilledFields = (
  scoreData: StudentScoreData | undefined,
  numChapters: number,
  numHarian = 0
): { filled: number; total: number; isComplete: boolean } => {
  const total = numHarian + numChapters + 2;
  if (!scoreData) return { filled: 0, total, isComplete: false };

  let filled = 0;
  for (let i = 0; i < numHarian; i++) {
    const val = scoreData.harian?.[i];
    if (val !== undefined && val !== '') filled++;
  }
  for (let i = 0; i < numChapters; i++) {
    const val = scoreData.formatif?.[i];
    if (val !== undefined && val !== '') filled++;
  }
  if (scoreData.sts !== undefined && scoreData.sts !== '') filled++;
  if (scoreData.sas !== undefined && scoreData.sas !== '') filled++;

  return { filled, total, isComplete: filled === total };
};

export const countDraftStats = (
  scores: Record<string, StudentScoreData>,
  numChapters: number,
  targetStudents?: Student[],
  numHarian = 0
): { filledStudents: number; completeStudents: number; filledCells: number; totalCells: number } => {
  const keys = targetStudents ? targetStudents.map((s) => s.id) : Object.keys(scores);
  let filledStudents = 0;
  let completeStudents = 0;
  let filledCells = 0;
  const totalCells = keys.length * (numHarian + numChapters + 2);

  keys.forEach((id) => {
    const st = countStudentFilledFields(scores[id], numChapters, numHarian);
    if (st.filled > 0) filledStudents++;
    if (st.isComplete) completeStudents++;
    filledCells += st.filled;
  });

  return { filledStudents, completeStudents, filledCells, totalCells };
};

export const hasAnyScoreInMap = (scores: Record<string, StudentScoreData>): boolean => {
  return Object.values(scores).some((sc) => {
    if (!sc) return false;
    if (sc.sts !== undefined && sc.sts !== '') return true;
    if (sc.sas !== undefined && sc.sas !== '') return true;
    if (sc.harian && Object.values(sc.harian).some((v) => v !== undefined && v !== '')) {
      return true;
    }
    if (sc.formatif && Object.values(sc.formatif).some((v) => v !== undefined && v !== '')) {
      return true;
    }
    return false;
  });
};

export const getAllDaftarNilaiDrafts = (): DaftarNilaiDraft[] => {
  try {
    const raw = localStorage.getItem(DAFTAR_NILAI_DRAFTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is DaftarNilaiDraft => Boolean(item && typeof item.id === 'string'))
      .sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
  } catch {
    return [];
  }
};

export const getDaftarNilaiDraft = (id: string): DaftarNilaiDraft | null => {
  const all = getAllDaftarNilaiDrafts();
  return all.find((d) => d.id === id) || null;
};

export const saveDaftarNilaiDraft = (draft: DaftarNilaiDraft): DaftarNilaiDraft[] => {
  const all = getAllDaftarNilaiDrafts().filter((d) => d.id !== draft.id);
  const next = [{ ...draft, updatedAt: new Date().toISOString() }, ...all];
  try {
    localStorage.setItem(DAFTAR_NILAI_DRAFTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors gracefully
  }
  return next;
};

export const deleteDaftarNilaiDraft = (id: string): DaftarNilaiDraft[] => {
  const next = getAllDaftarNilaiDrafts().filter((d) => d.id !== id);
  try {
    localStorage.setItem(DAFTAR_NILAI_DRAFTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
};

export interface DaftarNilaiLastContext {
  schoolYear: string;
  semester: string;
  classId: string;
  subjectName: string;
}

export const getLastDaftarNilaiContext = (): DaftarNilaiLastContext | null => {
  try {
    const raw = localStorage.getItem(DAFTAR_NILAI_LAST_CONTEXT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      schoolYear: String(parsed.schoolYear || '2026-2027'),
      semester: String(parsed.semester || 'Ganjil'),
      classId: String(parsed.classId || '2C'),
      subjectName: String(parsed.subjectName || 'Pendidikan Pancasila'),
    };
  } catch {
    return null;
  }
};

export const saveLastDaftarNilaiContext = (ctx: DaftarNilaiLastContext): void => {
  try {
    localStorage.setItem(DAFTAR_NILAI_LAST_CONTEXT_KEY, JSON.stringify(ctx));
  } catch {
    // Ignore storage errors
  }
};

/* ============================================================================
 * TEACHER ROLE & PER-(CLASS + TEACHER) TARGET SUBJECTS CHECKLIST
 * ========================================================================== */

export const normalizeTeacherIdentity = (nameOrId: string): string => {
  return (nameOrId || '')
    .toLowerCase()
    .replace(/,.*$/g, '')
    .replace(/\b(ust\.?|ustadz|ustadzah|bu|pak|ibu|bapak|h\.?|hj\.?)\b/gi, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
};

export const resolveTeacherScopeKey = (activeTeacher: TeacherUser | null, fallbackName?: string): string => {
  if (activeTeacher?.id) return `id_${activeTeacher.id}`;
  if (activeTeacher?.name) return `name_${normalizeTeacherIdentity(activeTeacher.name)}`;
  if (fallbackName && fallbackName.trim() && fallbackName.trim().toUpperCase() !== 'GURU KELAS') {
    return `name_${normalizeTeacherIdentity(fallbackName)}`;
  }
  return 'umum';
};

export const isHomeroomTeacherForClass = (
  activeTeacher: TeacherUser | null,
  classId: string
): boolean => {
  const normClass = normalizeClassId(classId);
  if (!normClass || normClass === 'SEMUAKELAS') return false;
  if (!activeTeacher) return true; // Public/unauthenticated fallback acts as class editor

  const roleUpper = (activeTeacher.roleTitle || '').toUpperCase();
  const hasExplicitOtherWalas =
    /WALI\s*KELAS/.test(roleUpper) && !roleUpper.includes(normClass);
  if (roleUpper.includes(normClass)) return true;

  const defaultHomeroom = DEFAULT_CLASS_TEACHERS[normClass]?.name;
  if (defaultHomeroom) {
    const aNorm = normalizeTeacherIdentity(activeTeacher.name);
    const dNorm = normalizeTeacherIdentity(defaultHomeroom);
    if (aNorm && dNorm && (aNorm === dNorm || aNorm.includes(dNorm) || dNorm.includes(aNorm))) {
      return true;
    }
  }

  if (hasExplicitOtherWalas) return false;
  return false;
};

export const buildTargetPlanId = (params: {
  schoolYear: string;
  semester: string;
  classId: string;
  teacherKey: string;
}): string => {
  const tp = (params.schoolYear || '2026-2027').trim().replace(/[^a-zA-Z0-9]/g, '-');
  const sem = (params.semester || 'Ganjil').trim().toLowerCase();
  const cls = normalizeClassId(params.classId) || 'UMUM';
  const tKey = (params.teacherKey || 'umum').replace(/[^a-zA-Z0-9_]/g, '_');
  return `${tp}__${sem}__${cls}__${tKey}`;
};

export const getAllTargetSubjectPlans = (): TargetSubjectPlan[] => {
  try {
    const raw = localStorage.getItem(DAFTAR_NILAI_TARGET_PLANS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const getTargetSubjectPlan = (params: {
  schoolYear: string;
  semester: string;
  classId: string;
  teacherKey: string;
}): TargetSubjectPlan | null => {
  const id = buildTargetPlanId(params);
  return getAllTargetSubjectPlans().find((p) => p.id === id) || null;
};

export const saveTargetSubjectPlan = (plan: TargetSubjectPlan): TargetSubjectPlan[] => {
  const all = getAllTargetSubjectPlans().filter((p) => p.id !== plan.id);
  const next = [{ ...plan, updatedAt: new Date().toISOString() }, ...all];
  try {
    localStorage.setItem(DAFTAR_NILAI_TARGET_PLANS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
};

export const getFilledSubjectsInClass = (params: {
  schoolYear: string;
  semester: string;
  classId: string;
}): string[] => {
  const tp = (params.schoolYear || '2026-2027').trim().replace(/[^a-zA-Z0-9]/g, '-');
  const sem = (params.semester || 'Ganjil').trim().toLowerCase();
  const cls = normalizeClassId(params.classId) || 'UMUM';
  const prefix = `${tp}__${sem}__${cls}__`;

  const subjects: string[] = [];
  const seen = new Set<string>();
  getAllDaftarNilaiDrafts().forEach((draft) => {
    if (draft.id.startsWith(prefix) && hasAnyScoreInMap(draft.scores || {})) {
      const key = normalizeSubjectKey(draft.subjectName);
      if (!seen.has(key)) {
        seen.add(key);
        subjects.push(draft.subjectName);
      }
    }
  });
  return subjects;
};

export const evaluatePassStatus = (
  avg: number | '',
  kktp: number
): StudentSubjectPassStatus => {
  if (avg === '') return 'belum_lengkap';
  return Number(avg) >= kktp ? 'lulus' : 'belum_lulus';
};

export const buildClassMultiSubjectRecap = (params: {
  schoolYear: string;
  semester: string;
  classId: string;
  targetSubjects: string[];
  kktp: number;
  students: Student[];
  liveOverride?: {
    subjectName: string;
    numChapters: number;
    numHarian?: number;
    scores: Record<string, StudentScoreData>;
  };
  externalDraftsMap?: Record<
    string,
    {
      numChapters: number;
      numHarian?: number;
      scores: Record<string, StudentScoreData>;
      teacherName?: string;
    }
  >;
}): ClassMultiSubjectRecap => {
  const allDrafts = getAllDaftarNilaiDrafts();
  const draftsByKey = new Map<string, DaftarNilaiDraft>();
  allDrafts.forEach((d) => draftsByKey.set(d.id, d));

  const targetSubjects = Array.from(
    new Set(params.targetSubjects.map((s) => s.trim()).filter(Boolean))
  );

  const subjectSummaries: SubjectProgressSummary[] = targetSubjects.map((subj) => {
    const draftId = buildDaftarNilaiDraftId({
      schoolYear: params.schoolYear,
      semester: params.semester,
      classId: params.classId,
      subjectName: subj,
    });
    const draft = draftsByKey.get(draftId);
    const subjKey = normalizeSubjectKey(subj);
    const isLive =
      params.liveOverride &&
      normalizeSubjectKey(params.liveOverride.subjectName) === subjKey;
    const ext = params.externalDraftsMap?.[subjKey];

    let effectiveScores: Record<string, StudentScoreData> = {};
    let numChapters = 4;
    let numHarian = 0;
    let sourceLabel: string | undefined;

    if (isLive && params.liveOverride) {
      effectiveScores = params.liveOverride.scores;
      numChapters = params.liveOverride.numChapters;
      numHarian = params.liveOverride.numHarian ?? 0;
    } else if (draft && hasAnyScoreInMap(draft.scores || {})) {
      effectiveScores = draft.scores;
      numChapters = draft.numChapters || 4;
      numHarian = draft.numHarian ?? 0;
    } else if (ext && hasAnyScoreInMap(ext.scores || {})) {
      effectiveScores = ext.scores;
      numChapters = ext.numChapters || 4;
      numHarian = ext.numHarian ?? 0;
      sourceLabel = ext.teacherName ? `Sinkron: ${ext.teacherName}` : 'Sinkron Guru Mapel';
    } else if (draft) {
      effectiveScores = draft.scores || {};
      numChapters = draft.numChapters || 4;
      numHarian = draft.numHarian ?? 0;
    }

    const stats = countDraftStats(effectiveScores, numChapters, params.students, numHarian);
    const avgs: number[] = [];
    let passedCount = 0;
    let failedCount = 0;

    params.students.forEach((st) => {
      const avg = calculateStudentAverageScore(effectiveScores[st.id], numChapters, numHarian);
      if (avg !== '') {
        avgs.push(Number(avg));
        if (Number(avg) >= params.kktp) passedCount++;
        else failedCount++;
      }
    });

    const isComplete =
      params.students.length > 0 && stats.completeStudents === params.students.length;

    return {
      subjectName: subj,
      draftId,
      hasDraft: Boolean(draft || ext || (isLive && hasAnyScoreInMap(effectiveScores))),
      numChapters,
      numHarian,
      kktp: params.kktp,
      totalStudents: params.students.length,
      filledStudents: stats.filledStudents,
      completeStudents: stats.completeStudents,
      filledCells: stats.filledCells,
      totalCells: stats.totalCells,
      isComplete,
      missingStudentsCount: Math.max(0, params.students.length - stats.completeStudents),
      missingCellsCount: Math.max(0, stats.totalCells - stats.filledCells),
      classAverage:
        avgs.length > 0 ? Math.round((avgs.reduce((a, b) => a + b, 0) / avgs.length) * 10) / 10 : '',
      passedCount,
      failedCount,
      scores: effectiveScores,
      sourceLabel,
    };
  });

  const rows: StudentMultiSubjectRecapRow[] = params.students.map((st, idx) => {
    const subjectResults: StudentMultiSubjectRecapRow['subjectResults'] = {};
    const validAvgs: number[] = [];
    let passedSubjectCount = 0;
    let failedSubjectCount = 0;
    let incompleteSubjectCount = 0;
    const failedSubjectNames: string[] = [];

    subjectSummaries.forEach((sum) => {
      const sc = sum.scores[st.id];
      const fieldInfo = countStudentFilledFields(sc, sum.numChapters, sum.numHarian);
      const avg = calculateStudentAverageScore(sc, sum.numChapters, sum.numHarian);
      const status = evaluatePassStatus(avg, params.kktp);

      subjectResults[sum.subjectName] = {
        average: avg,
        status,
        isComplete: fieldInfo.isComplete,
      };

      if (avg !== '') {
        validAvgs.push(Number(avg));
        if (status === 'lulus') passedSubjectCount++;
        else if (status === 'belum_lulus') {
          failedSubjectCount++;
          failedSubjectNames.push(`${sum.subjectName} (${avg})`);
        }
      } else {
        incompleteSubjectCount++;
      }
    });

    let overallStatus: StudentSubjectPassStatus = 'belum_lengkap';
    if (targetSubjects.length > 0) {
      if (failedSubjectCount > 0) {
        overallStatus = 'belum_lulus';
      } else if (incompleteSubjectCount === 0 && passedSubjectCount === targetSubjects.length) {
        overallStatus = 'lulus';
      }
    }

    return {
      student: st,
      no: idx + 1,
      subjectResults,
      overallAverage:
        validAvgs.length > 0
          ? Math.round((validAvgs.reduce((a, b) => a + b, 0) / validAvgs.length) * 10) / 10
          : '',
      passedSubjectCount,
      failedSubjectCount,
      incompleteSubjectCount,
      failedSubjectNames,
      overallStatus,
    };
  });

  let totalPassedStudents = 0;
  let totalFailedStudents = 0;
  let totalIncompleteStudents = 0;
  const studentOverallAvgs: number[] = [];

  rows.forEach((r) => {
    if (r.overallAverage !== '') studentOverallAvgs.push(Number(r.overallAverage));
    if (r.overallStatus === 'lulus') totalPassedStudents++;
    else if (r.overallStatus === 'belum_lulus') totalFailedStudents++;
    else totalIncompleteStudents++;
  });

  const completedTargetsCount = subjectSummaries.filter((s) => s.isComplete).length;

  return {
    targetSubjects,
    kktp: params.kktp,
    subjectSummaries,
    rows,
    totalPassedStudents,
    totalFailedStudents,
    totalIncompleteStudents,
    classOverallAverage:
      studentOverallAvgs.length > 0
        ? Math.round(
            (studentOverallAvgs.reduce((a, b) => a + b, 0) / studentOverallAvgs.length) * 10
          ) / 10
        : '',
    allTargetsComplete:
      targetSubjects.length > 0 && completedTargetsCount === targetSubjects.length,
    completedTargetsCount,
  };
};

/* ============================================================================
 * EXCEL IMPORT PARSING & STUDENT NAME MATCHING
 * ========================================================================== */

const normalizePersonName = (name: string): string => {
  return (name || '')
    .toLowerCase()
    .replace(/['"`’‘.,\-()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const computeLevenshtein = (a: string, b: string): number => {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[n];
};

const computeNameSimilarity = (rawA: string, rawB: string): number => {
  const a = normalizePersonName(rawA);
  const b = normalizePersonName(rawB);
  if (!a || !b) return 0;
  if (a === b) return 1;

  const dist = computeLevenshtein(a, b);
  const charSim = 1 - dist / Math.max(a.length, b.length);

  const tokensA = a.split(' ').filter((t) => t.length > 1);
  const tokensB = b.split(' ').filter((t) => t.length > 1);
  let tokenOverlap = 0;
  if (tokensA.length > 0 && tokensB.length > 0) {
    const matchedTokens = tokensA.filter((ta) =>
      tokensB.some((tb) => tb === ta || (ta.length >= 3 && tb.startsWith(ta)) || (tb.length >= 3 && ta.startsWith(tb)))
    ).length;
    tokenOverlap = (2 * matchedTokens) / (tokensA.length + tokensB.length);
  }

  const containsBoost = a.includes(b) || b.includes(a) ? 0.88 : 0;
  return Math.max(charSim, tokenOverlap * 0.95, containsBoost);
};

const parseCellNumericValue = (raw: unknown): ImportedRowCellValue => {
  if (raw === null || raw === undefined) {
    return { raw, parsed: '' };
  }
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      return { raw, parsed: '', warning: 'Nilai bukan angka valid' };
    }
    if (raw < 0 || raw > 100) {
      const clamped = Math.min(100, Math.max(0, Math.round(raw * 10) / 10));
      return { raw, parsed: clamped, warning: `Di luar rentang 0-100 (${raw})` };
    }
    return { raw, parsed: Math.round(raw * 10) / 10 };
  }

  const str = String(raw).trim();
  if (!str || str === '-' || str === '--') {
    return { raw, parsed: '' };
  }

  const normalized = str.replace(',', '.');
  const num = Number(normalized);
  if (!Number.isFinite(num)) {
    return { raw, parsed: '', warning: `Bukan angka ("${str}")` };
  }
  if (num < 0 || num > 100) {
    const clamped = Math.min(100, Math.max(0, Math.round(num * 10) / 10));
    return { raw, parsed: clamped, warning: `Di luar rentang 0-100 (${str})` };
  }
  return { raw, parsed: Math.round(num * 10) / 10 };
};

const inferTargetFieldFromHeader = (
  headerLabel: string,
  parentLabel: string,
  usedBabIndices: Set<number>,
  usedHarianIndices: Set<number>
): ImportTargetField => {
  const cleanLabel = (headerLabel || '').trim().toUpperCase();
  const cleanParent = (parentLabel || '').trim().toUpperCase();
  const combined = `${cleanParent} ${cleanLabel}`.trim();

  if (
    !cleanLabel ||
    /\b(NO|NOMOR|URUT|NAMA|NIS|NISN|JK|L\/P|GENDER|KELAS|KET|KETERANGAN|PREDIKAT)\b/.test(cleanLabel) ||
    /RATA[\s-]*RATA|RERATA|AVERAGE|\bAVG\b|JUMLAH|TOTAL|NILAI AKHIR|RAPOR/.test(combined)
  ) {
    return 'ignore';
  }

  if (/\b(STS|PTS|UTS)\b|TENGAH\s*SEMESTER|SUMATIF\s*TENGAH/.test(combined)) {
    return 'sts';
  }

  if (/\b(SAS|PAS|UAS)\b|AKHIR\s*SEMESTER|SUMATIF\s*AKHIR/.test(combined)) {
    return 'sas';
  }

  const harianMatch =
    cleanLabel.match(/^(?:HARIAN|NH|H|TUGAS)\s*[-_.:#]?\s*(\d{1,2})$/i) ||
    combined.match(/(?:NILAI\s*HARIAN|HARIAN)\s*[-_.:#]?\s*(\d{1,2})/i);
  if (harianMatch) {
    const idx = Number(harianMatch[1]) - 1;
    if (idx >= 0 && idx <= 7) {
      usedHarianIndices.add(idx);
      return `harian_${idx}` as ImportTargetField;
    }
  }

  if (/^\d{1,2}$/.test(cleanLabel) && /HARIAN/.test(cleanParent) && !/FORMATIF|BAB/.test(cleanParent)) {
    const idx = Number(cleanLabel) - 1;
    if (idx >= 0 && idx <= 7) {
      usedHarianIndices.add(idx);
      return `harian_${idx}` as ImportTargetField;
    }
  }

  const babMatch =
    cleanLabel.match(/(?:BAB|FORMATIF|UH|PH|TP|KD|TEMA|LM)\s*[-_.:#]?\s*(\d{1,2})/i) ||
    combined.match(/(?:BAB|FORMATIF|UH|PH|TP)\s*[-_.:#]?\s*(\d{1,2})/i);
  if (babMatch) {
    const idx = Number(babMatch[1]) - 1;
    if (idx >= 0 && idx <= 7) {
      usedBabIndices.add(idx);
      return `bab_${idx}` as ImportTargetField;
    }
  }

  // Subheader only contains a number under FORMATIF / NILAI FORMATIF
  if (/^\d{1,2}$/.test(cleanLabel) && /FORMATIF|BAB|TP/.test(cleanParent)) {
    const idx = Number(cleanLabel) - 1;
    if (idx >= 0 && idx <= 7) {
      usedBabIndices.add(idx);
      return `bab_${idx}` as ImportTargetField;
    }
  }

  // Fallback for generic "HARIAN" without index
  if (/HARIAN/.test(combined) && !/FORMATIF|BAB/.test(combined)) {
    for (let i = 0; i < 8; i++) {
      if (!usedHarianIndices.has(i)) {
        usedHarianIndices.add(i);
        return `harian_${i}` as ImportTargetField;
      }
    }
  }

  // Fallback for generic "BAB" / "FORMATIF" without index
  if (/FORMATIF|BAB|UH|PH/.test(combined)) {
    for (let i = 0; i < 8; i++) {
      if (!usedBabIndices.has(i)) {
        usedBabIndices.add(i);
        return `bab_${i}` as ImportTargetField;
      }
    }
  }

  return 'ignore';
};

export const getImportTargetFieldLabel = (field: ImportTargetField): string => {
  if (field === 'ignore') return 'Abaikan';
  if (field === 'sts') return 'STS (Sumatif Tengah)';
  if (field === 'sas') return 'SAS (Sumatif Akhir)';
  if (field.startsWith('harian_')) {
    const idx = Number(field.replace('harian_', ''));
    return `Harian ${idx + 1}`;
  }
  const idx = Number(field.replace('bab_', ''));
  return `BAB ${idx + 1}`;
};

export const getAllImportTargetOptions = (): { value: ImportTargetField; label: string }[] => [
  { value: 'ignore', label: 'Abaikan Kolom' },
  { value: 'harian_0', label: 'Harian 1 (Nilai Harian)' },
  { value: 'harian_1', label: 'Harian 2 (Nilai Harian)' },
  { value: 'harian_2', label: 'Harian 3 (Nilai Harian)' },
  { value: 'harian_3', label: 'Harian 4 (Nilai Harian)' },
  { value: 'harian_4', label: 'Harian 5 (Nilai Harian)' },
  { value: 'harian_5', label: 'Harian 6 (Nilai Harian)' },
  { value: 'harian_6', label: 'Harian 7 (Nilai Harian)' },
  { value: 'harian_7', label: 'Harian 8 (Nilai Harian)' },
  { value: 'bab_0', label: 'BAB 1 (Formatif)' },
  { value: 'bab_1', label: 'BAB 2 (Formatif)' },
  { value: 'bab_2', label: 'BAB 3 (Formatif)' },
  { value: 'bab_3', label: 'BAB 4 (Formatif)' },
  { value: 'bab_4', label: 'BAB 5 (Formatif)' },
  { value: 'bab_5', label: 'BAB 6 (Formatif)' },
  { value: 'bab_6', label: 'BAB 7 (Formatif)' },
  { value: 'bab_7', label: 'BAB 8 (Formatif)' },
  { value: 'sts', label: 'STS (Sumatif Tengah Semester)' },
  { value: 'sas', label: 'SAS (Sumatif Akhir Semester)' },
];

export const rematchImportRowsWithStudents = (
  rows: MatchedImportRow[],
  targetStudents: Student[]
): MatchedImportRow[] => {
  interface CandidateMatch {
    rowIdx: number;
    studentId: string;
    confidence: number;
    status: 'exact' | 'fuzzy';
  }

  const allCandidates: CandidateMatch[] = [];
  rows.forEach((row, rowIdx) => {
    targetStudents.forEach((student) => {
      const sim = computeNameSimilarity(row.excelName, student.name);
      if (sim >= 0.999) {
        allCandidates.push({ rowIdx, studentId: student.id, confidence: 1, status: 'exact' });
      } else if (sim >= 0.72) {
        allCandidates.push({ rowIdx, studentId: student.id, confidence: sim, status: 'fuzzy' });
      }
    });
  });

  allCandidates.sort((a, b) => b.confidence - a.confidence);
  const assignedRows = new Map<number, CandidateMatch>();
  const claimedStudents = new Set<string>();

  allCandidates.forEach((cand) => {
    if (!assignedRows.has(cand.rowIdx) && !claimedStudents.has(cand.studentId)) {
      assignedRows.set(cand.rowIdx, cand);
      claimedStudents.add(cand.studentId);
    }
  });

  return rows.map((row, rowIdx) => {
    const match = assignedRows.get(rowIdx);
    return {
      ...row,
      matchedStudentId: match ? match.studentId : null,
      matchStatus: match ? match.status : 'unmatched',
      confidence: match ? match.confidence : 0,
    };
  });
};

export const parseDaftarNilaiExcelFile = async (
  file: File,
  targetStudents: Student[]
): Promise<ImportedExcelParseResult> => {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  if (!workbook.SheetNames.length) {
    throw new Error('File Excel tidak memiliki worksheet.');
  }

  // Pick the best sheet matching "Daftar Nilai" or first sheet
  const preferredSheetName =
    workbook.SheetNames.find((name) => /nilai|legger|leger/i.test(name)) || workbook.SheetNames[0];
  const ws = workbook.Sheets[preferredSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });

  if (!matrix.length) {
    throw new Error('Worksheet Excel kosong.');
  }

  // Resolve merged cell values across top header rows so grouped headers propagate cleanly
  const merges: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }> =
    Array.isArray(ws['!merges']) ? ws['!merges'] : [];
  const headerGrid: string[][] = matrix.slice(0, 20).map((row) =>
    (Array.isArray(row) ? row : []).map((cell) => String(cell ?? '').trim())
  );
  const maxCols = Math.max(...matrix.map((r) => (Array.isArray(r) ? r.length : 0)), 1);

  merges.forEach((m) => {
    if (m.s.r < headerGrid.length) {
      const originVal = headerGrid[m.s.r]?.[m.s.c] ?? '';
      if (!originVal) return;
      for (let r = m.s.r; r <= Math.min(m.e.r, headerGrid.length - 1); r++) {
        if (!headerGrid[r]) headerGrid[r] = [];
        for (let c = m.s.c; c <= Math.min(m.e.c, maxCols - 1); c++) {
          if (!headerGrid[r][c]) {
            headerGrid[r][c] = originVal;
          }
        }
      }
    }
  });

  // Extract KOP metadata from top rows
  let detectedSubjectName: string | undefined;
  let detectedClassId: string | undefined;
  let detectedSemester: string | undefined;
  let detectedSchoolYear: string | undefined;

  for (let r = 0; r < Math.min(12, matrix.length); r++) {
    const row = Array.isArray(matrix[r]) ? matrix[r] : [];
    for (let c = 0; c < row.length; c++) {
      const text = String(row[c] ?? '').trim();
      if (!text) continue;

      const mapelMatch = text.match(/MATA\s*PELAJARAN\s*[:=]\s*(.+)/i);
      if (mapelMatch && mapelMatch[1].trim()) {
        detectedSubjectName = mapelMatch[1].trim();
      } else if (/^MATA\s*PELAJARAN\s*[:=]?$/i.test(text) && row[c + 1]) {
        detectedSubjectName = String(row[c + 1]).trim();
      }

      const kelasSemMatch = text.match(/KELAS\s*\/\s*SEMESTER\s*[:=]\s*(.+)/i);
      if (kelasSemMatch) {
        const parts = kelasSemMatch[1].split('/').map((p) => p.trim());
        if (parts[0]) detectedClassId = normalizeClassId(parts[0]) || parts[0];
        if (parts[1]) {
          detectedSemester = /genap|2/i.test(parts[1]) ? 'Genap' : 'Ganjil';
        }
      } else {
        const kelasMatch = text.match(/^KELAS\s*[:=]\s*(.+)/i);
        if (kelasMatch && kelasMatch[1].trim()) {
          detectedClassId = normalizeClassId(kelasMatch[1]) || kelasMatch[1].trim();
        }
        const semMatch = text.match(/^SEMESTER\s*[:=]\s*(.+)/i);
        if (semMatch && semMatch[1].trim()) {
          detectedSemester = /genap|2/i.test(semMatch[1]) ? 'Genap' : 'Ganjil';
        }
      }

      const tpMatch = text.match(/TAHUN\s*PELAJARAN\s*[:=]\s*(.+)/i);
      if (tpMatch && tpMatch[1].trim()) {
        detectedSchoolYear = tpMatch[1].trim();
      }
    }
  }

  // Locate header row containing NAMA
  let headerPrimaryRow = -1;
  let nameColIndex = -1;
  let noColIndex = -1;

  for (let r = 0; r < Math.min(20, matrix.length); r++) {
    const row = headerGrid[r] || [];
    for (let c = 0; c < row.length; c++) {
      const cellUpper = row[c].toUpperCase();
      if (
        cellUpper === 'NAMA' ||
        cellUpper.includes('NAMA PESERTA DIDIK') ||
        cellUpper.includes('NAMA SISWA') ||
        cellUpper.includes('NAMA LENGKAP')
      ) {
        headerPrimaryRow = r;
        nameColIndex = c;
        break;
      }
    }
    if (headerPrimaryRow !== -1) break;
  }

  if (headerPrimaryRow === -1 || nameColIndex === -1) {
    throw new Error(
      'Kolom "NAMA PESERTA DIDIK" atau "NAMA SISWA" tidak ditemukan. Pastikan header tabel ada di bagian atas file.'
    );
  }

  // Find NO column on the same header row
  const primaryRowCells = headerGrid[headerPrimaryRow] || [];
  for (let c = 0; c < primaryRowCells.length; c++) {
    const cellUpper = primaryRowCells[c].toUpperCase();
    if (cellUpper === 'NO' || cellUpper === 'NO.' || cellUpper === 'NOMOR' || cellUpper === 'URUT') {
      noColIndex = c;
      break;
    }
  }

  // Determine if the row right below headerPrimaryRow is a secondary sub-header row (e.g. BAB 1..STS..SAS)
  let headerSubRow = -1;
  if (headerPrimaryRow + 1 < headerGrid.length) {
    const nextRaw = Array.isArray(matrix[headerPrimaryRow + 1]) ? matrix[headerPrimaryRow + 1] : [];
    const subTexts = nextRaw.map((v) => String(v ?? '').trim().toUpperCase());
    const looksLikeSubheader = subTexts.some((t) =>
      /^(BAB\s*\d+|STS|SAS|PTS|PAS|UTS|UAS|UH\s*\d+|PH\s*\d+|TP\s*\d+|FORMATIF\s*\d+|\d+)$/.test(t)
    );
    // Also ensure name column is empty or merged duplicate in row + 1 (not an actual student name)
    const nextNameRaw = String(nextRaw[nameColIndex] ?? '').trim();
    const isMergedName =
      nextNameRaw === '' || nextNameRaw.toUpperCase() === primaryRowCells[nameColIndex]?.toUpperCase();
    if (looksLikeSubheader && isMergedName) {
      headerSubRow = headerPrimaryRow + 1;
    }
  }

  const dataStartRow = (headerSubRow !== -1 ? headerSubRow : headerPrimaryRow) + 1;

  // Build column definitions excluding NO and NAMA
  const usedBabIndices = new Set<number>();
  const usedHarianIndices = new Set<number>();
  const rawCandidateCols: ImportedColumnDef[] = [];

  for (let c = 0; c < maxCols; c++) {
    if (c === nameColIndex || c === noColIndex) continue;

    const topLabel = headerGrid[headerPrimaryRow]?.[c] || '';
    const subLabel = headerSubRow !== -1 ? String((matrix[headerSubRow] as unknown[])?.[c] ?? '').trim() : '';
    const effectiveLabel = subLabel || topLabel;
    const parentLabel = subLabel && topLabel && subLabel !== topLabel ? topLabel : '';

    // Gather up to 5 sample values from data rows to avoid adding completely blank trailing columns
    const sampleValues: (string | number)[] = [];
    for (let r = dataStartRow; r < Math.min(matrix.length, dataStartRow + 10); r++) {
      const row = Array.isArray(matrix[r]) ? matrix[r] : [];
      const val = row[c];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        sampleValues.push(typeof val === 'number' ? val : String(val).trim());
      }
    }

    if (!effectiveLabel && !parentLabel && sampleValues.length === 0) continue;

    const targetField = inferTargetFieldFromHeader(
      effectiveLabel || `Kolom ${c + 1}`,
      parentLabel,
      usedBabIndices,
      usedHarianIndices
    );
    rawCandidateCols.push({
      colIndex: c,
      headerLabel: effectiveLabel || parentLabel || `Kolom ${c + 1}`,
      parentLabel: parentLabel || undefined,
      targetField,
      sampleValues: sampleValues.slice(0, 3),
    });
  }

  // Extract raw student rows until signature block or prolonged empty gap
  interface ExtractedRawRow {
    rowIndex: number;
    excelNo: string;
    excelName: string;
    cellsByCol: Record<number, ImportedRowCellValue>;
  }

  const extractedRows: ExtractedRawRow[] = [];
  let consecutiveEmpty = 0;

  for (let r = dataStartRow; r < matrix.length; r++) {
    const row = Array.isArray(matrix[r]) ? matrix[r] : [];
    const nameVal = String(row[nameColIndex] ?? '').trim();
    const rowJoinUpper = row.map((cell) => String(cell ?? '').trim().toUpperCase()).join(' ');

    if (
      /MENGETAHUI|KEPALA SEKOLAH|TIGARAKSA|GURU KELAS|WALI KELAS/.test(rowJoinUpper) &&
      extractedRows.length > 0
    ) {
      break;
    }

    if (!nameVal) {
      consecutiveEmpty++;
      if (consecutiveEmpty >= 5 && extractedRows.length > 0) break;
      continue;
    }

    // Skip accidental repeated header or total rows
    if (/^(NAMA|NAMA PESERTA DIDIK|JUMLAH|RATA-RATA|NILAI RAPOR)$/i.test(nameVal)) continue;

    consecutiveEmpty = 0;
    const excelNo = noColIndex !== -1 ? String(row[noColIndex] ?? '').trim() : String(extractedRows.length + 1);
    const cellsByCol: Record<number, ImportedRowCellValue> = {};

    rawCandidateCols.forEach((col) => {
      cellsByCol[col.colIndex] = parseCellNumericValue(row[col.colIndex]);
    });

    extractedRows.push({
      rowIndex: r + 1,
      excelNo: excelNo || String(extractedRows.length + 1),
      excelName: nameVal,
      cellsByCol,
    });
  }

  if (extractedRows.length === 0) {
    throw new Error('Tidak ada baris nama siswa yang terbaca pada file Excel ini.');
  }

  const rawRowsForMatching: MatchedImportRow[] = extractedRows.map((row) => ({
    rowIndex: row.rowIndex,
    excelNo: row.excelNo,
    excelName: row.excelName,
    matchedStudentId: null,
    matchStatus: 'unmatched',
    confidence: 0,
    cellsByCol: row.cellsByCol,
  }));

  const matchedRows = rematchImportRowsWithStudents(rawRowsForMatching, targetStudents);

  let highestBabIdx = 3; // Default minimum 4 chapters
  let highestHarianIdx = -1;
  rawCandidateCols.forEach((col) => {
    if (col.targetField.startsWith('bab_')) {
      const idx = Number(col.targetField.replace('bab_', ''));
      if (idx > highestBabIdx) highestBabIdx = idx;
    } else if (col.targetField.startsWith('harian_')) {
      const idx = Number(col.targetField.replace('harian_', ''));
      if (idx > highestHarianIdx) highestHarianIdx = idx;
    }
  });

  return {
    fileName: file.name,
    sheetName: preferredSheetName,
    detectedSubjectName,
    detectedClassId,
    detectedSemester,
    detectedSchoolYear,
    columns: rawCandidateCols,
    rows: matchedRows,
    suggestedNumChapters: Math.min(8, Math.max(2, highestBabIdx + 1)),
    suggestedNumHarian: highestHarianIdx >= 0 ? Math.min(8, highestHarianIdx + 1) : 0,
  };
};
