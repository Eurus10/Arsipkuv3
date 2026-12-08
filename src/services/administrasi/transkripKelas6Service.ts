import XLSX from 'xlsx-js-style';
import {
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import type { Student } from '../studentStorage';
import type { GradeSubmissionItem } from '../gradeSubmissionService';
import {
  DEFAULT_DAFTAR_NILAI_SUBJECTS,
  calculateStudentAverageScore,
  getAllDaftarNilaiDrafts,
  normalizeClassId,
  normalizeSubjectKey,
  type StudentScoreData,
} from './daftarNilaiStorageService';

export type SemesterSlotKey = 's1' | 's2' | 's3' | 's4';
export type SimulationMode = 'clamped' | 'pure' | 'what_if';
export type RoundingMode = 'integer' | 'decimal_1' | 'decimal_2';

export interface SubjectBoundsRule {
  minScore: number;
  maxScore: number;
}

export interface SemesterLabels {
  s1: string;
  s2: string;
  s3: string;
  s4: string;
}

export interface SemesterWeights {
  s1: number;
  s2: number;
  s3: number;
  s4: number;
}

export interface StudentSubjectSemesters {
  s1?: number | '';
  s2?: number | '';
  s3?: number | '';
  s4?: number | '';
}

export interface TranscriptSimulationDoc {
  id: string;
  classId: string;
  schoolYear: string;
  subjects: string[];
  semesterLabels: SemesterLabels;
  semesterWeights: SemesterWeights;
  globalMinScore: number;
  globalMaxScore: number;
  usePerSubjectBounds: boolean;
  subjectBounds: Record<string, SubjectBoundsRule>;
  simulationMode: SimulationMode;
  roundingMode: RoundingMode;
  scores: Record<string, Record<string, StudentSubjectSemesters>>;
  updatedBy?: string;
  updatedAt: string;
}

export type AdjustmentState =
  | 'none'
  | 'raised_to_min'
  | 'capped_to_max'
  | 'within_range';

export type WhatIfStatus = 'safe' | 'achievable' | 'hard' | 'completed' | null;

export interface SubjectProjectionResult {
  filledCount: number;
  rawAverage: number | null;
  projectedScore: number | null;
  adjustmentState: AdjustmentState;
  delta: number | null;
  requiredS4: number | null;
  whatIfStatus: WhatIfStatus;
}

export const DEFAULT_TRANSCRIPT_SUBJECTS: string[] = [
  ...DEFAULT_DAFTAR_NILAI_SUBJECTS.slice(0, 9),
];

export const DEFAULT_SEMESTER_LABELS: SemesterLabels = {
  s1: 'Kls 5 Smt 1',
  s2: 'Kls 5 Smt 2',
  s3: 'Kls 6 Smt 1',
  s4: 'Kls 6 Smt 2',
};

export const DEFAULT_SEMESTER_WEIGHTS: SemesterWeights = {
  s1: 1,
  s2: 1,
  s3: 1,
  s4: 1,
};

export const SEMESTER_SLOT_KEYS: SemesterSlotKey[] = ['s1', 's2', 's3', 's4'];

const FIRESTORE_COLLECTION = 'grade6_transcript_simulations';
const LOCAL_STORAGE_KEY = 'sdit_grade6_transcript_simulations_v1';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;
async function testConnectionOnce(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

function cleanObjectForFirestore(obj: unknown): unknown {
  if (obj === null || obj === undefined) return null;
  if (Array.isArray(obj)) return obj.map(cleanObjectForFirestore);
  if (typeof obj === 'object') {
    const cleaned: Record<string, unknown> = {};
    const record = obj as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      const val = record[key];
      if (val !== undefined) {
        cleaned[key] = cleanObjectForFirestore(val);
      }
    }
    return cleaned;
  }
  return obj;
}

export function buildTranscriptSimId(classId: string): string {
  const clean = normalizeClassId(classId || 'SEMUA6')
    .replace(/[^a-zA-Z0-9_]+/g, '_')
    .toLowerCase();
  return `sim_kls6_${clean || 'semua6'}`;
}

export function createDefaultSimulationDoc(
  classId: string,
  schoolYear = '2026/2027'
): TranscriptSimulationDoc {
  return {
    id: buildTranscriptSimId(classId),
    classId: classId || 'Semua Kelas 6',
    schoolYear,
    subjects: [...DEFAULT_TRANSCRIPT_SUBJECTS],
    semesterLabels: { ...DEFAULT_SEMESTER_LABELS },
    semesterWeights: { ...DEFAULT_SEMESTER_WEIGHTS },
    globalMinScore: 75,
    globalMaxScore: 95,
    usePerSubjectBounds: false,
    subjectBounds: {},
    simulationMode: 'clamped',
    roundingMode: 'integer',
    scores: {},
    updatedAt: new Date().toISOString(),
  };
}

export function getLocalTranscriptSimulations(): Record<string, TranscriptSimulationDoc> {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLocalTranscriptSimulation(sim: TranscriptSimulationDoc): void {
  try {
    const all = getLocalTranscriptSimulations();
    all[sim.id] = sim;
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(all));
  } catch (err) {
    console.warn('Failed to save transcript simulation locally:', err);
  }
}

export async function loadTranscriptSimulation(
  classId: string,
  schoolYear = '2026/2027'
): Promise<TranscriptSimulationDoc> {
  void testConnectionOnce();
  const simId = buildTranscriptSimId(classId);
  const localMap = getLocalTranscriptSimulations();
  const localDoc = localMap[simId];

  try {
    const docRef = doc(db, FIRESTORE_COLLECTION, simId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data() as Partial<TranscriptSimulationDoc>;
      const merged: TranscriptSimulationDoc = {
        ...createDefaultSimulationDoc(classId, schoolYear),
        ...data,
        id: simId,
        simulationMode: data.simulationMode === 'pure' ? 'pure' : 'clamped',
        semesterLabels: {
          ...DEFAULT_SEMESTER_LABELS,
          ...(data.semesterLabels || {}),
        },
        semesterWeights: {
          ...DEFAULT_SEMESTER_WEIGHTS,
          ...(data.semesterWeights || {}),
        },
        subjectBounds: data.subjectBounds || {},
        scores: data.scores || {},
      };
      // Prefer local if strictly newer (in case offline edits happened)
      if (
        localDoc &&
        localDoc.updatedAt &&
        merged.updatedAt &&
        new Date(localDoc.updatedAt).getTime() > new Date(merged.updatedAt).getTime()
      ) {
        return localDoc;
      }
      saveLocalTranscriptSimulation(merged);
      return merged;
    }
  } catch (error) {
    console.warn('Fallback to local transcript simulation:', error);
    if (localDoc) return localDoc;
    // Only throw if auth/rules issue needs surfacing during explicit action; read gracefully falls back to local
  }

  return localDoc || createDefaultSimulationDoc(classId, schoolYear);
}

export async function saveTranscriptSimulation(
  sim: TranscriptSimulationDoc
): Promise<TranscriptSimulationDoc> {
  void testConnectionOnce();
  const safeMin = Math.min(100, Math.max(0, Number(sim.globalMinScore) || 0));
  const safeMax = Math.min(100, Math.max(safeMin, Number(sim.globalMaxScore) || 100));

  const payload: TranscriptSimulationDoc = {
    ...sim,
    id: buildTranscriptSimId(sim.classId),
    classId: (sim.classId || 'Semua Kelas 6').slice(0, 40),
    schoolYear: (sim.schoolYear || '2026/2027').slice(0, 30),
    subjects: (sim.subjects.length > 0 ? sim.subjects : DEFAULT_TRANSCRIPT_SUBJECTS).slice(0, 20),
    globalMinScore: safeMin,
    globalMaxScore: safeMax,
    updatedBy: (sim.updatedBy || 'Guru Kelas 6').slice(0, 120),
    updatedAt: new Date().toISOString(),
  };

  saveLocalTranscriptSimulation(payload);

  const path = `${FIRESTORE_COLLECTION}/${payload.id}`;
  try {
    await setDoc(doc(db, FIRESTORE_COLLECTION, payload.id), cleanObjectForFirestore(payload), {
      merge: true,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }

  return payload;
}

export function sanitizeTranscriptScore(val: string | number | '' | undefined): number | '' {
  if (val === undefined || val === null || val === '') return '';
  const str = String(val).trim().replace(',', '.');
  if (str === '') return '';
  const num = Number(str);
  if (!Number.isFinite(num)) return '';
  const clamped = Math.min(100, Math.max(0, num));
  return Math.round(clamped * 100) / 100;
}

export function applyRounding(value: number, mode: RoundingMode): number {
  if (mode === 'integer') return Math.round(value);
  if (mode === 'decimal_1') return Math.round(value * 10) / 10;
  return Math.round(value * 100) / 100;
}

export function formatScoreDisplay(val: number | null | '', rounding: RoundingMode): string {
  if (val === null || val === '' || !Number.isFinite(val)) return '—';
  if (rounding === 'integer') return String(Math.round(val));
  if (rounding === 'decimal_1') return val.toFixed(1).replace('.', ',');
  return val.toFixed(2).replace('.', ',');
}

export function getEffectiveBounds(
  sim: TranscriptSimulationDoc,
  subjectName: string
): SubjectBoundsRule {
  if (sim.usePerSubjectBounds && sim.subjectBounds[subjectName]) {
    const custom = sim.subjectBounds[subjectName];
    const minScore = Math.min(100, Math.max(0, Number(custom.minScore) || 0));
    const maxScore = Math.min(100, Math.max(minScore, Number(custom.maxScore) || 100));
    return { minScore, maxScore };
  }
  const minScore = Math.min(100, Math.max(0, Number(sim.globalMinScore) || 0));
  const maxScore = Math.min(100, Math.max(minScore, Number(sim.globalMaxScore) || 100));
  return { minScore, maxScore };
}

export function computeSubjectProjection(
  semValues: StudentSubjectSemesters | undefined,
  bounds: SubjectBoundsRule,
  weights: SemesterWeights,
  mode: SimulationMode,
  rounding: RoundingMode
): SubjectProjectionResult {
  const entries: { key: SemesterSlotKey; val: number; weight: number }[] = [];
  for (const key of SEMESTER_SLOT_KEYS) {
    const raw = semValues?.[key];
    if (raw !== undefined && raw !== '') {
      const num = Number(raw);
      if (Number.isFinite(num)) {
        const w = Math.max(0.1, Number(weights[key]) || 1);
        entries.push({ key, val: num, weight: w });
      }
    }
  }

  if (entries.length === 0) {
    return {
      filledCount: 0,
      rawAverage: null,
      projectedScore: null,
      adjustmentState: 'none',
      delta: null,
      requiredS4: null,
      whatIfStatus: null,
    };
  }

  const totalWeight = entries.reduce((acc, item) => acc + item.weight, 0);
  const weightedSum = entries.reduce((acc, item) => acc + item.val * item.weight, 0);
  const rawAverage = Math.round((weightedSum / totalWeight) * 100) / 100;

  // Required S4 calculation when Kls 5 Smt 1, Kls 5 Smt 2, and Kls 6 Smt 1 are all filled and Kls 6 Smt 2 is empty
  const s1Filled = semValues?.s1 !== undefined && semValues?.s1 !== '' && Number.isFinite(Number(semValues.s1));
  const s2Filled = semValues?.s2 !== undefined && semValues?.s2 !== '' && Number.isFinite(Number(semValues.s2));
  const s3Filled = semValues?.s3 !== undefined && semValues?.s3 !== '' && Number.isFinite(Number(semValues.s3));
  const s4Raw = semValues?.s4;
  const s4Filled = s4Raw !== undefined && s4Raw !== '' && Number.isFinite(Number(s4Raw));
  let requiredS4: number | null = null;
  let whatIfStatus: WhatIfStatus = null;

  if (s4Filled) {
    whatIfStatus = 'completed';
  } else if (s1Filled && s2Filled && s3Filled) {
    const w4 = Math.max(0.1, Number(weights.s4) || 1);
    const prevEntries = entries.filter((e) => e.key !== 's4');
    const prevWeightSum = prevEntries.reduce((acc, e) => acc + e.weight, 0);
    const prevWeightedSum = prevEntries.reduce((acc, e) => acc + e.val * e.weight, 0);
    const rawNeed =
      (bounds.minScore * (prevWeightSum + w4) - prevWeightedSum) / w4;
    const roundedNeed = Math.ceil(rawNeed * 10) / 10;
    requiredS4 = Math.max(0, roundedNeed);
    if (rawNeed <= bounds.minScore) {
      whatIfStatus = 'safe';
    } else if (rawNeed <= 100) {
      whatIfStatus = 'achievable';
    } else {
      whatIfStatus = 'hard';
    }
  }

  if (mode === 'pure') {
    const projected = applyRounding(rawAverage, rounding);
    return {
      filledCount: entries.length,
      rawAverage,
      projectedScore: projected,
      adjustmentState: 'none',
      delta: Math.round((projected - rawAverage) * 100) / 100,
      requiredS4,
      whatIfStatus,
    };
  }

  // Clamped mode (default)
  const clamped = Math.min(bounds.maxScore, Math.max(bounds.minScore, rawAverage));
  const projected = applyRounding(clamped, rounding);
  let adjustmentState: AdjustmentState = 'within_range';
  if (rawAverage < bounds.minScore) {
    adjustmentState = 'raised_to_min';
  } else if (rawAverage > bounds.maxScore) {
    adjustmentState = 'capped_to_max';
  }

  return {
    filledCount: entries.length,
    rawAverage,
    projectedScore: projected,
    adjustmentState,
    delta: Math.round((projected - rawAverage) * 100) / 100,
    requiredS4,
    whatIfStatus,
  };
}

function normalizeStudentNameForMatch(name: string): string {
  return (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractScoresFromAppSources(params: {
  students: Student[];
  subjects: string[];
  targetSlot: SemesterSlotKey;
  semesterFilter: 'Ganjil' | 'Genap' | 'Semua';
  schoolYearFilter?: string;
  gradeSubmissions: GradeSubmissionItem[];
  existingScores: Record<string, Record<string, StudentSubjectSemesters>>;
  overwriteExisting: boolean;
}): {
  nextScores: Record<string, Record<string, StudentSubjectSemesters>>;
  updatedCells: number;
  matchedSubjects: string[];
} {
  const {
    students,
    subjects,
    targetSlot,
    semesterFilter,
    schoolYearFilter,
    gradeSubmissions,
    existingScores,
    overwriteExisting,
  } = params;

  const nextScores: Record<string, Record<string, StudentSubjectSemesters>> = {
    ...existingScores,
  };

  const studentById = new Map<string, Student>();
  const studentByName = new Map<string, Student>();
  students.forEach((st) => {
    studentById.set(st.id, st);
    studentByName.set(normalizeStudentNameForMatch(st.name), st);
  });

  const localDrafts = getAllDaftarNilaiDrafts();
  let updatedCells = 0;
  const matchedSubjectSet = new Set<string>();

  const applyScoreMap = (
    subjectName: string,
    rawScoreMap: Record<string, StudentScoreData>,
    numChapters: number,
    numHarian: number,
    snapshotNames?: Map<string, string>
  ) => {
    const matchedSubj =
      subjects.find((s) => normalizeSubjectKey(s) === normalizeSubjectKey(subjectName)) ||
      subjectName;
    if (!subjects.includes(matchedSubj)) return;

    const subjectScores = { ...(nextScores[matchedSubj] || {}) };

    Object.entries(rawScoreMap).forEach(([rawStudentId, scoreData]) => {
      let targetStudent = studentById.get(rawStudentId);
      if (!targetStudent && snapshotNames) {
        const snapName = snapshotNames.get(rawStudentId);
        if (snapName) {
          targetStudent = studentByName.get(normalizeStudentNameForMatch(snapName));
        }
      }
      if (!targetStudent) return;

      const avg = calculateStudentAverageScore(scoreData, numChapters, numHarian);
      if (avg === '' || !Number.isFinite(Number(avg))) return;

      const prevEntry = subjectScores[targetStudent.id] || {};
      const currentVal = prevEntry[targetSlot];
      if (!overwriteExisting && currentVal !== undefined && currentVal !== '') {
        return;
      }

      subjectScores[targetStudent.id] = {
        ...prevEntry,
        [targetSlot]: Number(avg),
      };
      updatedCells++;
      matchedSubjectSet.add(matchedSubj);
    });

    nextScores[matchedSubj] = subjectScores;
  };

  const classIdSet = new Set(students.map((s) => normalizeClassId(s.classId)));

  // 1. Check Firestore grade submissions (newest first)
  gradeSubmissions.forEach((sub) => {
    if (
      semesterFilter !== 'Semua' &&
      sub.semester.toLowerCase() !== semesterFilter.toLowerCase()
    ) {
      return;
    }
    if (
      schoolYearFilter &&
      schoolYearFilter.trim() !== '' &&
      sub.schoolYear.trim() !== schoolYearFilter.trim()
    ) {
      return;
    }
    const subCls = normalizeClassId(sub.classId);
    if (subCls && !classIdSet.has(subCls) && sub.classId !== 'Semua Kelas') {
      return;
    }

    const snapshotMap = new Map<string, string>();
    (sub.studentSnapshots || []).forEach((snap) => {
      snapshotMap.set(snap.id, snap.name);
    });

    (sub.subjects || []).forEach((subjSnap) => {
      applyScoreMap(
        subjSnap.subjectName,
        subjSnap.scores || {},
        subjSnap.numChapters || 4,
        subjSnap.numHarian || 0,
        snapshotMap
      );
    });
  });

  // 2. Check local Daftar Nilai drafts
  localDrafts.forEach((draft) => {
    if (
      semesterFilter !== 'Semua' &&
      draft.semester.toLowerCase() !== semesterFilter.toLowerCase()
    ) {
      return;
    }
    if (
      schoolYearFilter &&
      schoolYearFilter.trim() !== '' &&
      draft.schoolYear.trim() !== schoolYearFilter.trim()
    ) {
      return;
    }
    const draftCls = normalizeClassId(draft.classId);
    if (draftCls && !classIdSet.has(draftCls)) {
      return;
    }
    applyScoreMap(
      draft.subjectName,
      draft.scores || {},
      draft.numChapters || 4,
      draft.numHarian || 0
    );
  });

  return {
    nextScores,
    updatedCells,
    matchedSubjects: Array.from(matchedSubjectSet),
  };
}

export interface ParsedPasteLine {
  lineNumber: number;
  studentId: string | null;
  studentName: string;
  matchType: 'exact' | 'fuzzy' | 'order' | 'unmatched';
  values: Partial<Record<SemesterSlotKey, number | ''>>;
}

export function parseSpreadsheetPaste(params: {
  rawText: string;
  students: Student[];
  targetMode: 'all_4' | SemesterSlotKey;
  hasNameColumn: boolean;
}): ParsedPasteLine[] {
  const { rawText, students, targetMode, hasNameColumn } = params;
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) return [];

  const normalizedMap = new Map<string, Student>();
  students.forEach((st) => {
    normalizedMap.set(normalizeStudentNameForMatch(st.name), st);
  });

  return lines.map((line, idx) => {
    const cols = line.includes('\t')
      ? line.split('\t')
      : line.includes(';')
      ? line.split(';')
      : line.split(',');

    const cleanedCols = cols.map((c) => c.trim());

    let matchedStudent: Student | undefined;
    let matchType: ParsedPasteLine['matchType'] = 'unmatched';
    let numericCols: string[] = [];

    if (hasNameColumn) {
      // Detect if col 0 is row number (1, 2, 3...) and col 1 is name
      let nameColIdx = 0;
      if (
        cleanedCols.length >= 3 &&
        /^\d+\.?$/.test(cleanedCols[0]) &&
        Number.isNaN(Number(cleanedCols[1].replace(',', '.')))
      ) {
        nameColIdx = 1;
      }
      const rawName = cleanedCols[nameColIdx] || '';
      const norm = normalizeStudentNameForMatch(rawName);
      matchedStudent = normalizedMap.get(norm);
      if (matchedStudent) {
        matchType = 'exact';
      } else if (norm.length >= 3) {
        matchedStudent = students.find((st) => {
          const stNorm = normalizeStudentNameForMatch(st.name);
          return stNorm.includes(norm) || norm.includes(stNorm);
        });
        if (matchedStudent) matchType = 'fuzzy';
      }
      numericCols = cleanedCols.slice(nameColIdx + 1);
    } else {
      matchedStudent = students[idx];
      matchType = matchedStudent ? 'order' : 'unmatched';
      numericCols = cleanedCols;
    }

    const values: Partial<Record<SemesterSlotKey, number | ''>> = {};
    if (targetMode === 'all_4') {
      SEMESTER_SLOT_KEYS.forEach((slotKey, i) => {
        if (i < numericCols.length) {
          const parsed = sanitizeTranscriptScore(numericCols[i]);
          if (parsed !== '') values[slotKey] = parsed;
        }
      });
    } else {
      const parsed = sanitizeTranscriptScore(numericCols[0]);
      if (parsed !== '') values[targetMode] = parsed;
    }

    return {
      lineNumber: idx + 1,
      studentId: matchedStudent?.id || null,
      studentName: matchedStudent?.name || (hasNameColumn ? cleanedCols[0] || '-' : `Baris ${idx + 1}`),
      matchType,
      values,
    };
  });
}

export function exportTranscriptSimulationToExcel(params: {
  sim: TranscriptSimulationDoc;
  students: Student[];
  activeSubject: string;
}): void {
  const { sim, students, activeSubject } = params;
  const wb = XLSX.utils.book_new();

  // Sheet 1: Rekap Transkrip Semua Mapel
  const header1 = [
    'No',
    'NISN',
    'Nama Siswa',
    'Kelas',
    ...sim.subjects,
    'Rata-rata Transkrip',
  ];

  const rows1: (string | number)[][] = [
    [`SIMULASI REKAP TRANSKRIP & PROYEKSI IJAZAH KELAS 6 — ${sim.classId.toUpperCase()}`],
    [
      `Mode: ${
        sim.simulationMode === 'clamped'
          ? 'Proyeksi Acuan Min-Maks'
          : sim.simulationMode === 'what_if'
          ? 'Simulasi Target Smt 4'
          : 'Rata-rata Murni 4 Semester'
      } | Acuan Default: Min ${sim.globalMinScore} - Maks ${sim.globalMaxScore} | TP ${sim.schoolYear}`,
    ],
    [],
    header1,
  ];

  students.forEach((st, idx) => {
    const subjValues: (string | number)[] = [];
    const numericProj: number[] = [];

    sim.subjects.forEach((subj) => {
      const bounds = getEffectiveBounds(sim, subj);
      const res = computeSubjectProjection(
        sim.scores[subj]?.[st.id],
        bounds,
        sim.semesterWeights,
        sim.simulationMode,
        sim.roundingMode
      );
      if (res.projectedScore !== null) {
        subjValues.push(res.projectedScore);
        numericProj.push(res.projectedScore);
      } else {
        subjValues.push('');
      }
    });

    const studentAvg =
      numericProj.length > 0
        ? applyRounding(
            numericProj.reduce((a, b) => a + b, 0) / numericProj.length,
            sim.roundingMode === 'integer' ? 'decimal_2' : sim.roundingMode
          )
        : '';

    rows1.push([idx + 1, st.nisn || '-', st.name, st.classId, ...subjValues, studentAvg]);
  });

  const ws1 = XLSX.utils.aoa_to_sheet(rows1);
  ws1['!cols'] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 30 },
    { wch: 8 },
    ...sim.subjects.map(() => ({ wch: 16 })),
    { wch: 18 },
  ];

  // Style header row (row index 3)
  for (let c = 0; c < header1.length; c++) {
    const addr = XLSX.utils.encode_cell({ r: 3, c });
    if (ws1[addr]) {
      ws1[addr].s = {
        font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 10 },
        fill: { fgColor: { rgb: '047857' } },
        alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
        border: {
          top: { style: 'thin', color: { rgb: 'CBD5E1' } },
          bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
          left: { style: 'thin', color: { rgb: 'CBD5E1' } },
          right: { style: 'thin', color: { rgb: 'CBD5E1' } },
        },
      };
    }
  }

  XLSX.utils.book_append_sheet(wb, ws1, 'Rekap Semua Mapel');

  // Sheet 2: Detail 4 Semester Active Subject
  const activeBounds = getEffectiveBounds(sim, activeSubject);
  const header2 = [
    'No',
    'Nama Siswa',
    'Kelas',
    sim.semesterLabels.s1,
    sim.semesterLabels.s2,
    sim.semesterLabels.s3,
    sim.semesterLabels.s4,
    'Rata-rata Murni',
    'Proyeksi Ijazah',
    'Selisih',
    'Keterangan',
  ];

  const rows2: (string | number)[][] = [
    [`DETAIL 4 SEMESTER: ${activeSubject.toUpperCase()} (${sim.classId})`],
    [`Acuan Min: ${activeBounds.minScore} | Acuan Maks: ${activeBounds.maxScore}`],
    [],
    header2,
  ];

  students.forEach((st, idx) => {
    const sem = sim.scores[activeSubject]?.[st.id];
    const proj = computeSubjectProjection(
      sem,
      activeBounds,
      sim.semesterWeights,
      sim.simulationMode,
      sim.roundingMode
    );
    const note =
      proj.adjustmentState === 'raised_to_min'
        ? `Naik ke Batas Min (${activeBounds.minScore})`
        : proj.adjustmentState === 'capped_to_max'
        ? `Ditahan di Batas Maks (${activeBounds.maxScore})`
        : proj.rawAverage !== null
        ? 'Sesuai Rentang Acuan'
        : 'Belum Lengkap';

    rows2.push([
      idx + 1,
      st.name,
      st.classId,
      sem?.s1 !== undefined && sem.s1 !== '' ? Number(sem.s1) : '',
      sem?.s2 !== undefined && sem.s2 !== '' ? Number(sem.s2) : '',
      sem?.s3 !== undefined && sem.s3 !== '' ? Number(sem.s3) : '',
      sem?.s4 !== undefined && sem.s4 !== '' ? Number(sem.s4) : '',
      proj.rawAverage !== null ? proj.rawAverage : '',
      proj.projectedScore !== null ? proj.projectedScore : '',
      proj.delta !== null ? proj.delta : '',
      note,
    ]);
  });

  const ws2 = XLSX.utils.aoa_to_sheet(rows2);
  ws2['!cols'] = [
    { wch: 5 },
    { wch: 30 },
    { wch: 8 },
    { wch: 13 },
    { wch: 13 },
    { wch: 13 },
    { wch: 13 },
    { wch: 15 },
    { wch: 15 },
    { wch: 10 },
    { wch: 26 },
  ];

  for (let c = 0; c < header2.length; c++) {
    const addr = XLSX.utils.encode_cell({ r: 3, c });
    if (ws2[addr]) {
      ws2[addr].s = {
        font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 10 },
        fill: { fgColor: { rgb: '0F172A' } },
        alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
      };
    }
  }

  XLSX.utils.book_append_sheet(wb, ws2, 'Detail 4 Semester');

  const safeClass = (sim.classId || 'Kelas6').replace(/[^a-zA-Z0-9_-]+/g, '_');
  XLSX.writeFile(wb, `Simulasi_Transkrip_Ijazah_${safeClass}.xlsx`);
}
