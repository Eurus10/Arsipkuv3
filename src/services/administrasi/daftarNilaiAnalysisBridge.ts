import type { AnalysisSession, AnalysisSubject } from '../../types/analysisTypes';
import type { AnalysisSubmissionItem } from '../../types/analysisSubmissionTypes';
import type { Student } from '../studentStorage';
import {
  getAllClassSessions,
  getAllExamSessionsMap,
} from '../analysis/analysisSessionService';
import {
  findBestSubjectInSession,
  isSameCanonicalSubject,
} from '../analysis/analysisSubjectAliasing';
import { evaluateStudentResult } from '../analysis/analysisCalculationService';
import {
  fetchSubmissionPayloadById,
  fetchSubmissionsFromSupabase,
  getLocalAnalysisSubmissions,
} from '../analysisSubmissionService';
import { normalizeClassId } from './daftarNilaiStorageService';

export type AnalysisPullExamTarget = 'STS' | 'SAS';

export interface AnalysisPullResult {
  found: boolean;
  source: 'local' | 'cloud' | null;
  sourceLabel: string;
  examTypeFound?: string;
  schoolYearFound?: string;
  updatedAt?: string;
  matchedCount: number;
  totalStudents: number;
  scoresByStudentId: Record<string, number>;
  unmatchedStudentNames: string[];
}

function normalizeYearCompact(value?: string): string {
  return String(value || '')
    .replace(/[/-]/g, '')
    .replace(/\s+/g, '')
    .trim();
}

function normalizeStudentNameKey(name?: string): string {
  return String(name || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesAnalysisExamTarget(
  examType: string | undefined,
  examTarget: AnalysisPullExamTarget
): boolean {
  const upper = String(examType || '').toUpperCase().trim();
  if (!upper) return false;
  if (examTarget === 'STS') {
    return (
      upper.includes('STS') ||
      upper.includes('PTS') ||
      upper.includes('TENGAH SEMESTER')
    );
  }
  return (
    upper.includes('SAS') ||
    upper.includes('SAT') ||
    upper.includes('PAS') ||
    upper.includes('AKHIR SEMESTER') ||
    upper.includes('AKHIR TAHUN')
  );
}

function extractSubjectScoresForStudents(
  session: AnalysisSession,
  subject: AnalysisSubject,
  targetStudents: Student[]
): {
  scoresByStudentId: Record<string, number>;
  unmatchedStudentNames: string[];
} {
  const resultsMap = subject.studentResults || {};
  const byId = new Map<string, number>();
  const byName = new Map<string, number>();

  Object.entries(resultsMap).forEach(([rawKey, res]) => {
    if (!res) return;
    let grade: number | null = null;
    if (typeof res.finalGrade === 'number' && Number.isFinite(res.finalGrade)) {
      grade = Math.round(res.finalGrade);
    } else if (res.answers && subject.config) {
      const evaluated = evaluateStudentResult(
        res.studentId || rawKey,
        res.studentName || '',
        res.answers,
        subject.config,
        session.kktp || 70
      );
      if (Number.isFinite(evaluated.finalGrade)) {
        grade = Math.round(evaluated.finalGrade);
      }
    }

    if (grade === null) return;
    const clamped = Math.max(0, Math.min(100, grade));
    const stId = String(res.studentId || rawKey || '').trim();
    if (stId) byId.set(stId, clamped);
    const stName = normalizeStudentNameKey(res.studentName);
    if (stName) byName.set(stName, clamped);
  });

  const scoresByStudentId: Record<string, number> = {};
  const unmatchedStudentNames: string[] = [];

  targetStudents.forEach((student) => {
    const direct = byId.get(student.id);
    if (direct !== undefined) {
      scoresByStudentId[student.id] = direct;
      return;
    }
    const nameKey = normalizeStudentNameKey(student.name);
    const byMatchedName = nameKey ? byName.get(nameKey) : undefined;
    if (byMatchedName !== undefined) {
      scoresByStudentId[student.id] = byMatchedName;
      return;
    }
    unmatchedStudentNames.push(student.name);
  });

  return { scoresByStudentId, unmatchedStudentNames };
}

function findSessionInLocalStorage(params: {
  classId: string;
  subjectName: string;
  examTarget: AnalysisPullExamTarget;
  schoolYear: string;
}): { session: AnalysisSession; subject: AnalysisSubject } | null {
  const normClass = normalizeClassId(params.classId);
  const normYear = normalizeYearCompact(params.schoolYear);

  const examMap = getAllExamSessionsMap(true);
  const classMap = getAllClassSessions(true);
  const allCandidates = [...Object.values(examMap), ...Object.values(classMap)];

  const scoredCandidates: {
    session: AnalysisSession;
    subject: AnalysisSubject;
    yearExact: boolean;
    filledCount: number;
    updatedMs: number;
  }[] = [];

  for (const sess of allCandidates) {
    if (!sess || !sess.classId) continue;
    if (normalizeClassId(sess.classId) !== normClass) continue;
    if (!matchesAnalysisExamTarget(sess.examType, params.examTarget)) continue;

    const matchedSubject = findBestSubjectInSession(sess, params.subjectName);
    if (!matchedSubject) continue;

    const filledCount = Object.keys(matchedSubject.studentResults || {}).length;
    if (filledCount === 0) continue;

    const sessYear = normalizeYearCompact(sess.schoolYear);
    const yearExact = !normYear || !sessYear || sessYear === normYear;
    const updatedMs = new Date(sess.updatedAt || sess.createdAt || 0).getTime() || 0;

    scoredCandidates.push({
      session: sess,
      subject: matchedSubject,
      yearExact,
      filledCount,
      updatedMs,
    });
  }

  if (scoredCandidates.length === 0) return null;

  scoredCandidates.sort((a, b) => {
    if (a.yearExact !== b.yearExact) return a.yearExact ? -1 : 1;
    if (a.filledCount !== b.filledCount) return b.filledCount - a.filledCount;
    return b.updatedMs - a.updatedMs;
  });

  return {
    session: scoredCandidates[0].session,
    subject: scoredCandidates[0].subject,
  };
}

function submissionMatchesCandidate(
  sub: AnalysisSubmissionItem,
  classId: string,
  subjectName: string,
  examTarget: AnalysisPullExamTarget
): boolean {
  if (!matchesAnalysisExamTarget(sub.examType, examTarget)) return false;
  const normClass = normalizeClassId(classId);

  if (sub.submissionType === 'multi_class') {
    if (!isSameCanonicalSubject(sub.subjectName || '', subjectName)) return false;
    const rawClasses = (sub.className || sub.classId || '')
      .split(',')
      .map((c) => normalizeClassId(c));
    return rawClasses.includes(normClass);
  }

  if (normalizeClassId(sub.classId || '') !== normClass) return false;

  if (sub.submissionType === 'single_class') {
    return isSameCanonicalSubject(sub.subjectName || '', subjectName);
  }

  // Session type: check subjectStatuses keys if present
  const statusKeys = Object.keys(sub.subjectStatuses || {});
  if (statusKeys.length > 0) {
    return statusKeys.some((k) => isSameCanonicalSubject(k, subjectName));
  }
  return true;
}

function extractFromSubmissionPayload(
  sub: AnalysisSubmissionItem,
  payload: Record<string, any> | undefined,
  classId: string,
  subjectName: string
): { session: AnalysisSession; subject: AnalysisSubject } | null {
  if (!payload || typeof payload !== 'object') return null;
  const normClass = normalizeClassId(classId);

  if (payload.mode === 'single_class' || sub.submissionType === 'single_class') {
    const sess = payload.activeClassSession as AnalysisSession | undefined;
    const subj = payload.activeSubjectInSession as AnalysisSubject | undefined;
    if (sess && subj && isSameCanonicalSubject(subj.subjectName || '', subjectName)) {
      return { session: sess, subject: subj };
    }
  }

  if (payload.mode === 'multi_class' || sub.submissionType === 'multi_class') {
    const map = (payload.classSessionsMap || {}) as Record<string, AnalysisSession>;
    const matchedEntry = Object.entries(map).find(
      ([k, v]) =>
        normalizeClassId(v?.classId || k) === normClass
    );
    if (matchedEntry) {
      const sess = matchedEntry[1];
      const subj = findBestSubjectInSession(sess, subjectName);
      if (subj) return { session: sess, subject: subj };
    }
  }

  if (payload.session && Array.isArray(payload.session.subjects)) {
    const sess = payload.session as AnalysisSession;
    const subj = findBestSubjectInSession(sess, subjectName);
    if (subj) return { session: sess, subject: subj };
  }

  return null;
}

/**
 * Tarik nilai akhir (STS / SAS) dari menu Analisis Soal untuk 1 kelas & 1 mapel.
 * Strategi hemat kuota Supabase:
 * 1. Cek sesi lokal di perangkat terlebih dahulu (0 KB Supabase egress).
 * 2. Cek cache setoran lokal jika payload sudah pernah ditarik.
 * 3. Hanya jika belum ketemu, ambil metadata ringkas & tarik payload 1 dokumen yang cocok saja.
 */
export async function pullScoresFromAnalysis(params: {
  classId: string;
  subjectName: string;
  examTarget: AnalysisPullExamTarget;
  schoolYear: string;
  targetStudents: Student[];
}): Promise<AnalysisPullResult> {
  const { classId, subjectName, examTarget, schoolYear, targetStudents } = params;

  if (!classId || classId === 'Semua Kelas' || targetStudents.length === 0) {
    return {
      found: false,
      source: null,
      sourceLabel: '',
      matchedCount: 0,
      totalStudents: targetStudents.length,
      scoresByStudentId: {},
      unmatchedStudentNames: targetStudents.map((s) => s.name),
    };
  }

  // 1. Cek Sesi Analisis Lokal (0 KB Supabase)
  const localMatch = findSessionInLocalStorage({
    classId,
    subjectName,
    examTarget,
    schoolYear,
  });

  if (localMatch) {
    const extracted = extractSubjectScoresForStudents(
      localMatch.session,
      localMatch.subject,
      targetStudents
    );
    const matchedCount = Object.keys(extracted.scoresByStudentId).length;
    if (matchedCount > 0) {
      return {
        found: true,
        source: 'local',
        sourceLabel: `Analisis ${localMatch.session.examType || examTarget} · ${localMatch.subject.subjectName} · Kelas ${classId} (Perangkat Ini)`,
        examTypeFound: localMatch.session.examType,
        schoolYearFound: localMatch.session.schoolYear,
        updatedAt: localMatch.session.updatedAt,
        matchedCount,
        totalStudents: targetStudents.length,
        ...extracted,
      };
    }
  }

  // 2. Cek Cache Cloud Lokal + Metadata Ringkas Supabase (On-demand 1 payload)
  const normYear = normalizeYearCompact(schoolYear);
  const localCachedSubs = getLocalAnalysisSubmissions();
  let allSubs = localCachedSubs;

  const sortByRelevance = (items: AnalysisSubmissionItem[]) =>
    items
      .filter((sub) => submissionMatchesCandidate(sub, classId, subjectName, examTarget))
      .sort((a, b) => {
        const aYearExact =
          !normYear || !a.schoolYear || normalizeYearCompact(a.schoolYear) === normYear;
        const bYearExact =
          !normYear || !b.schoolYear || normalizeYearCompact(b.schoolYear) === normYear;
        if (aYearExact !== bYearExact) return aYearExact ? -1 : 1;
        return (
          new Date(b.updatedAt || b.submittedAt || 0).getTime() -
          new Date(a.updatedAt || a.submittedAt || 0).getTime()
        );
      });

  let candidates = sortByRelevance(allSubs);

  if (candidates.length === 0) {
    // Tarik metadata ringkas (tanpa kolom payload) untuk mengecek apakah ada kiriman baru di server
    allSubs = await fetchSubmissionsFromSupabase(false);
    candidates = sortByRelevance(allSubs);
  }

  for (const cand of candidates.slice(0, 3)) {
    let payload = cand.payload;
    if (!payload || Object.keys(payload).length === 0) {
      const loaded = await fetchSubmissionPayloadById(cand.id);
      if (loaded) payload = loaded;
    }
    const cloudMatch = extractFromSubmissionPayload(cand, payload, classId, subjectName);
    if (!cloudMatch) continue;

    const extracted = extractSubjectScoresForStudents(
      cloudMatch.session,
      cloudMatch.subject,
      targetStudents
    );
    const matchedCount = Object.keys(extracted.scoresByStudentId).length;
    if (matchedCount > 0) {
      return {
        found: true,
        source: 'cloud',
        sourceLabel: `Analisis ${cand.examType || examTarget} · ${cloudMatch.subject.subjectName} · Kelas ${classId} (${cand.teacherName || 'Arsip Server'})`,
        examTypeFound: cand.examType,
        schoolYearFound: cand.schoolYear,
        updatedAt: cand.updatedAt || cand.submittedAt,
        matchedCount,
        totalStudents: targetStudents.length,
        ...extracted,
      };
    }
  }

  return {
    found: false,
    source: null,
    sourceLabel: '',
    matchedCount: 0,
    totalStudents: targetStudents.length,
    scoresByStudentId: {},
    unmatchedStudentNames: targetStudents.map((s) => s.name),
  };
}
