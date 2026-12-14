import {
  AnalysisSession,
  AnalysisSubject,
  ExamType,
  AnalysisQuestionConfig,
} from '../../types/analysisTypes';
import { Student } from '../studentStorage';
import { calculateMaxScore, evaluateStudentResult } from './analysisCalculationService';
import { getEraporHomeroomForClass } from './eraporHomeroomBridge';
import {
  isSameCanonicalSubject,
  preserveAndMergeSubjectScores,
} from './analysisSubjectAliasing';

const ACTIVE_SESSION_STORAGE_KEY = 'sdit_analysis_active_session';
const SAVED_SESSIONS_STORAGE_KEY = 'sdit_analysis_saved_sessions_list';
const CLASS_SESSIONS_MAP_KEY = 'sdit_analysis_class_sessions_map';
const EXAM_SESSIONS_MAP_KEY = 'sdit_analysis_exam_sessions_map';

let memoryClassSessionsMap: Record<string, AnalysisSession> | null = null;
let memoryExamSessionsMap: Record<string, AnalysisSession> | null = null;
let memoryActiveSession: AnalysisSession | null = null;

export function invalidateSessionsCache(): void {
  memoryClassSessionsMap = null;
  memoryExamSessionsMap = null;
  memoryActiveSession = null;
}

export function normalizeExamTypeKey(examType?: string): string {
  return (examType || 'STS1').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function normalizeSchoolYearKey(schoolYear?: string): string {
  return (schoolYear || '2026/2027').toLowerCase().replace(/\s+/g, '').trim();
}

export function buildClassExamSessionKey(
  classId: string,
  examType?: string,
  schoolYear?: string
): string {
  const c = (classId || '').toLowerCase().trim();
  const e = normalizeExamTypeKey(examType);
  const y = normalizeSchoolYearKey(schoolYear);
  return `${c}__${e}__${y}`;
}

/**
 * Buat ID Sesi yang unik
 */
export function generateSessionId(classId: string, examType: string): string {
  const timestamp = Date.now();
  const randomSuffix = Math.random().toString(36).substring(2, 7).toUpperCase();
  const safeClass = (classId || 'CLASS').replace(/[^a-zA-Z0-9]/g, '');
  const safeExam = (examType || 'EXAM').replace(/[^a-zA-Z0-9]/g, '');
  return `SESI_${safeClass}_${safeExam}_${timestamp}_${randomSuffix}`;
}

/**
 * Ambil semua sesi berbasis kombinasi (kelas + jenis ujian + tahun pelajaran).
 * Otomatis menyertakan/memigrasikan sesi lama dari CLASS_SESSIONS_MAP_KEY agar data guru tidak hilang.
 */
export function getAllExamSessionsMap(forceReload = false): Record<string, AnalysisSession> {
  if (memoryExamSessionsMap && !forceReload) {
    return memoryExamSessionsMap;
  }
  try {
    const rawExam = localStorage.getItem(EXAM_SESSIONS_MAP_KEY);
    const parsedExam: Record<string, AnalysisSession> = rawExam ? JSON.parse(rawExam) : {};
    const combined: Record<string, AnalysisSession> =
      typeof parsedExam === 'object' && parsedExam !== null ? { ...parsedExam } : {};

    // Gabungkan sesi lama dari CLASS_SESSIONS_MAP_KEY jika belum ada di store multi-ujian
    const legacyMap = getAllClassSessions(forceReload);
    let addedFromLegacy = false;
    Object.values(legacyMap).forEach((sess) => {
      if (!sess || !sess.classId) return;
      const compKey = buildClassExamSessionKey(sess.classId, sess.examType, sess.schoolYear);
      if (!combined[compKey]) {
        combined[compKey] = sess;
        addedFromLegacy = true;
      }
    });

    memoryExamSessionsMap = combined;
    if (addedFromLegacy) {
      localStorage.setItem(EXAM_SESSIONS_MAP_KEY, JSON.stringify(combined));
    }
    return memoryExamSessionsMap;
  } catch (err) {
    console.error('Failed to parse exam sessions map:', err);
    memoryExamSessionsMap = {};
    return {};
  }
}

/**
 * Ambil map sesi kelas (keyed by classId.toLowerCase()) khusus untuk Jenis Ujian & Tahun tertentu
 */
export function getClassSessionsForExam(
  examType: string,
  schoolYear?: string,
  forceReload = false
): Record<string, AnalysisSession> {
  const allExam = getAllExamSessionsMap(forceReload);
  const targetExam = normalizeExamTypeKey(examType);
  const targetYear = schoolYear ? normalizeSchoolYearKey(schoolYear) : null;

  const result: Record<string, AnalysisSession> = {};
  Object.values(allExam).forEach((sess) => {
    if (!sess || !sess.classId) return;
    const sameExam = normalizeExamTypeKey(sess.examType) === targetExam;
    const sameYear = !targetYear || normalizeSchoolYearKey(sess.schoolYear) === targetYear;
    if (sameExam && sameYear) {
      result[sess.classId.toLowerCase().trim()] = sess;
    }
  });
  return result;
}

/**
 * Ambil semua sesi kelas yang tersimpan (dengan memory caching untuk performa tinggi)
 */
export function getAllClassSessions(forceReload = false): Record<string, AnalysisSession> {
  if (memoryClassSessionsMap && !forceReload) {
    return memoryClassSessionsMap;
  }
  try {
    const raw = localStorage.getItem(CLASS_SESSIONS_MAP_KEY);
    if (!raw) {
      memoryClassSessionsMap = {};
      return {};
    }
    const map = JSON.parse(raw);
    memoryClassSessionsMap = typeof map === 'object' && map !== null ? map : {};
    return memoryClassSessionsMap;
  } catch (err) {
    console.error('Failed to parse all class sessions:', err);
    memoryClassSessionsMap = {};
    return {};
  }
}

/**
 * Ambil sesi spesifik untuk kelas tertentu
 */
export function getSessionForClass(classId: string): AnalysisSession | null {
  if (!classId) return null;
  const key = classId.toLowerCase().trim();
  const all = getAllClassSessions();
  if (all[key]) {
    return all[key];
  }
  const active = getActiveSession();
  if (active && active.classId.toLowerCase().trim() === key) {
    return active;
  }
  return null;
}

/**
 * Simpan sesi untuk kelas tertentu (sekaligus sinkron ke store multi-ujian agar tidak tertimpa)
 */
export function saveSessionForClass(
  session: AnalysisSession,
  options?: { skipActiveSessionSync?: boolean }
): void {
  try {
    if (!session || !session.classId) return;
    session.updatedAt = new Date().toISOString();
    const all = getAllClassSessions();
    const key = session.classId.toLowerCase().trim();
    const existingClassSess = all[key];
    // Jangan timpa slot ringkas Wali Kelas jika kelas tersebut sudah punya sesi Wali Kelas
    // sementara penyimpanan kali ini murni berasal dari Guru Bidang (data Guru Bidang tetap aman di EXAM_SESSIONS_MAP_KEY).
    const isGuruBidangWrite =
      Boolean(options?.skipActiveSessionSync) || session.createdInMode === 'GURU_BIDANG';
    const preserveWalasSlot =
      isGuruBidangWrite &&
      existingClassSess &&
      existingClassSess.createdInMode !== 'GURU_BIDANG' &&
      existingClassSess.sessionId !== session.sessionId;

    if (!preserveWalasSlot) {
      all[key] = session;
      memoryClassSessionsMap = all;
      localStorage.setItem(CLASS_SESSIONS_MAP_KEY, JSON.stringify(all));
    }

    // Sinkronkan ke store multi-ujian berbasis (classId + examType + schoolYear)
    const examMap = getAllExamSessionsMap();
    const compKey = buildClassExamSessionKey(session.classId, session.examType, session.schoolYear);
    examMap[compKey] = session;
    memoryExamSessionsMap = examMap;
    localStorage.setItem(EXAM_SESSIONS_MAP_KEY, JSON.stringify(examMap));

    // Jangan ubah ACTIVE_SESSION_STORAGE_KEY jika penulisan berasal dari Guru Bidang
    if (!isGuruBidangWrite) {
      const active = getActiveSession();
      if (!active || active.classId.toLowerCase().trim() === key || active.sessionId === session.sessionId) {
        memoryActiveSession = session;
        localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, JSON.stringify(session));
      }
    }
  } catch (err) {
    console.error('Failed to save session for class:', err);
  }
}

/**
 * Buat Sesi Analisis baru
 */
export function createNewSession(params: {
  schoolName?: string;
  classId: string;
  className: string;
  examType: ExamType;
  schoolYear: string;
  teacherName: string;
  analysisDate?: string;
  kktp?: number;
  students: Student[];
  createdInMode?: 'WALI_KELAS' | 'GURU_BIDANG';
  skipActiveSessionSync?: boolean;
}): AnalysisSession {
  const now = new Date();
  const dateStr =
    params.analysisDate ||
    now.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

  const session: AnalysisSession = {
    formatType: 'ANALYSIS_PROJECT',
    formatVersion: 1,
    filePurpose: 'SESSION',
    createdInMode: params.createdInMode,
    sessionId: generateSessionId(params.classId, params.examType),
    schoolName: params.schoolName,
    classId: params.classId,
    className: params.className,
    examType: params.examType,
    schoolYear: params.schoolYear || '2026/2027',
    teacherName: params.teacherName || '',
    analysisDate: dateStr,
    kktp: params.kktp && params.kktp > 0 ? params.kktp : 70,
    subjects: [],
    studentSnapshot: params.students.map((s) => ({
      id: s.id,
      name: s.name,
      classId: s.classId,
    })),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    appVersion: '2.0-sdit',
  };

  if (!params.skipActiveSessionSync && params.createdInMode !== 'GURU_BIDANG') {
    saveActiveSession(session);
  }
  saveSessionForClass(session, {
    skipActiveSessionSync: params.skipActiveSessionSync || params.createdInMode === 'GURU_BIDANG',
  });
  return session;
}

/**
 * Simpan sesi yang sedang aktif ke LocalStorage
 */
export function saveActiveSession(session: AnalysisSession): void {
  try {
    session.updatedAt = new Date().toISOString();
    memoryActiveSession = session;
    const serialized = JSON.stringify(session);
    localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, serialized);

    // Simpan juga ke map multi-class
    const all = getAllClassSessions();
    if (session.classId) {
      all[session.classId.toLowerCase().trim()] = session;
      memoryClassSessionsMap = all;
      localStorage.setItem(CLASS_SESSIONS_MAP_KEY, JSON.stringify(all));
    }

    // Simpan juga ke daftar riwayat sesi tersimpan
    const savedListRaw = localStorage.getItem(SAVED_SESSIONS_STORAGE_KEY);
    const savedList: Array<{
      sessionId: string;
      className: string;
      examType: string;
      schoolYear: string;
      subjectCount: number;
      updatedAt: string;
    }> = savedListRaw ? JSON.parse(savedListRaw) : [];

    const existingIdx = savedList.findIndex((item) => item.sessionId === session.sessionId);
    const summaryItem = {
      sessionId: session.sessionId,
      className: session.className,
      examType: session.examType,
      schoolYear: session.schoolYear,
      subjectCount: session.subjects.length,
      updatedAt: session.updatedAt,
    };

    if (existingIdx >= 0) {
      savedList[existingIdx] = summaryItem;
    } else {
      savedList.unshift(summaryItem);
    }

    // Batasi riwayat 15 sesi terakhir
    localStorage.setItem(SAVED_SESSIONS_STORAGE_KEY, JSON.stringify(savedList.slice(0, 15)));
  } catch (err) {
    console.error('Failed to save active session to localStorage:', err);
  }
}

/**
 * Ambil sesi aktif yang tersimpan di LocalStorage (dengan memory caching)
 */
export function getActiveSession(forceReload = false): AnalysisSession | null {
  if (memoryActiveSession && !forceReload) {
    return memoryActiveSession;
  }
  try {
    const raw = localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
    if (!raw) {
      memoryActiveSession = null;
      return null;
    }
    const session = JSON.parse(raw) as AnalysisSession;
    if (session && session.formatType === 'ANALYSIS_PROJECT') {
      memoryActiveSession = session;
      return session;
    }
    memoryActiveSession = null;
    return null;
  } catch (err) {
    console.error('Failed to parse active session from localStorage:', err);
    memoryActiveSession = null;
    return null;
  }
}

/**
 * Hapus sesi aktif dari LocalStorage
 */
export function clearActiveSession(): void {
  try {
    memoryActiveSession = null;
    localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
  } catch (err) {
    console.error('Failed to clear active session:', err);
  }
}

/**
 * Hapus seluruh sesi kelas tertentu dari LocalStorage dan cache
 */
export function deleteClassSession(classId: string, sessionId?: string): void {
  try {
    if (!classId) return;
    const key = classId.toLowerCase().trim();
    const all = getAllClassSessions(true);

    if (all[key]) {
      delete all[key];
      memoryClassSessionsMap = all;
      localStorage.setItem(CLASS_SESSIONS_MAP_KEY, JSON.stringify(all));
    }

    // Bersihkan dari daftar riwayat tersimpan (SAVED_SESSIONS_STORAGE_KEY)
    const savedListRaw = localStorage.getItem(SAVED_SESSIONS_STORAGE_KEY);
    if (savedListRaw) {
      try {
        const savedList: Array<{
          sessionId?: string;
          className?: string;
        }> = JSON.parse(savedListRaw);
        const filtered = savedList.filter((item) => {
          if (sessionId && item.sessionId === sessionId) return false;
          if (item.className && item.className.toLowerCase().trim() === key) return false;
          return true;
        });
        localStorage.setItem(SAVED_SESSIONS_STORAGE_KEY, JSON.stringify(filtered));
      } catch (e) {
        console.error('Failed to update saved sessions list after delete:', e);
      }
    }

    // Bersihkan juga dari store multi-ujian (EXAM_SESSIONS_MAP_KEY)
    const examMap = getAllExamSessionsMap(true);
    let examChanged = false;
    Object.keys(examMap).forEach((compKey) => {
      const s = examMap[compKey];
      if (!s) return;
      const matchById = sessionId && s.sessionId === sessionId;
      const matchByClassNoId = !sessionId && s.classId.toLowerCase().trim() === key;
      if (matchById || matchByClassNoId) {
        delete examMap[compKey];
        examChanged = true;
      }
    });
    if (examChanged) {
      memoryExamSessionsMap = examMap;
      localStorage.setItem(EXAM_SESSIONS_MAP_KEY, JSON.stringify(examMap));
    }

    // Jika sesi yang dihapus adalah sesi aktif saat ini, bersihkan activeSession
    const active = getActiveSession();
    if (
      active &&
      (active.classId.toLowerCase().trim() === key || (sessionId && active.sessionId === sessionId))
    ) {
      clearActiveSession();
    }

    invalidateSessionsCache();
  } catch (err) {
    console.error('Failed to delete class session:', err);
  }
}

/**
 * Hapus sesi Guru Bidang untuk beberapa kelas sekaligus.
 * Hanya menghapus subject yang sedang dipilih (dan jenis ujian/tahun terkait jika diberikan),
 * tidak menghapus seluruh sesi kelas maupun ujian lain.
 */
export function deleteSubjectSessionFromClasses(
  subjectId: string,
  subjectName: string,
  classIds: string[],
  examType?: string,
  schoolYear?: string
): void {
  try {
    const targetClassIds = new Set(
      classIds.map((id) => id.toLowerCase().trim())
    );
    const targetExamKey = examType ? normalizeExamTypeKey(examType) : null;
    const targetYearKey = schoolYear ? normalizeSchoolYearKey(schoolYear) : null;

    const removeMatchingSubject = (session: AnalysisSession): AnalysisSession | null => {
      if (!session?.subjects) return null;
      const filteredSubjects = session.subjects.filter(
        (subject) =>
          subject.subjectId !== subjectId &&
          subject.subjectName.toLowerCase().trim() !== subjectName.toLowerCase().trim() &&
          !isSameCanonicalSubject(subject.subjectName, subjectName)
      );
      if (filteredSubjects.length === session.subjects.length) {
        return null;
      }
      return {
        ...session,
        subjects: filteredSubjects,
        updatedAt: new Date().toISOString(),
      };
    };

    // 1. Update EXAM_SESSIONS_MAP_KEY
    const examMap = getAllExamSessionsMap(true);
    let examUpdated = false;
    Object.keys(examMap).forEach((compKey) => {
      const sess = examMap[compKey];
      if (!sess) return;
      if (!targetClassIds.has(sess.classId.toLowerCase().trim())) return;
      if (targetExamKey && normalizeExamTypeKey(sess.examType) !== targetExamKey) return;
      if (targetYearKey && normalizeSchoolYearKey(sess.schoolYear) !== targetYearKey) return;

      const updated = removeMatchingSubject(sess);
      if (updated) {
        examMap[compKey] = updated;
        examUpdated = true;
      }
    });
    if (examUpdated) {
      memoryExamSessionsMap = examMap;
      localStorage.setItem(EXAM_SESSIONS_MAP_KEY, JSON.stringify(examMap));
    }

    // 2. Update CLASS_SESSIONS_MAP_KEY untuk kelas yang cocok (dan jenis ujian yang cocok)
    const allSessions = getAllClassSessions(true);
    let legacyUpdated = false;
    targetClassIds.forEach((classId) => {
      const session = allSessions[classId];
      if (!session) return;
      if (targetExamKey && normalizeExamTypeKey(session.examType) !== targetExamKey) return;
      if (targetYearKey && normalizeSchoolYearKey(session.schoolYear) !== targetYearKey) return;

      const updated = removeMatchingSubject(session);
      if (updated) {
        allSessions[classId] = updated;
        legacyUpdated = true;
      }
    });
    if (legacyUpdated) {
      memoryClassSessionsMap = allSessions;
      localStorage.setItem(CLASS_SESSIONS_MAP_KEY, JSON.stringify(allSessions));
    }

    // Sinkronkan active session hanya jika kelas & mapel yang dihapus cocok (jangan hapus paksa sesi Wali Kelas aktif)
    const active = getActiveSession();
    if (
      active &&
      targetClassIds.has(active.classId.toLowerCase().trim()) &&
      (!targetExamKey || normalizeExamTypeKey(active.examType) === targetExamKey) &&
      (!targetYearKey || normalizeSchoolYearKey(active.schoolYear) === targetYearKey)
    ) {
      const updatedActive = removeMatchingSubject(active);
      if (updatedActive) {
        if (updatedActive.subjects.length === 0 && active.createdInMode === 'GURU_BIDANG') {
          clearActiveSession();
        } else if (active.createdInMode !== 'GURU_BIDANG') {
          memoryActiveSession = updatedActive;
          localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, JSON.stringify(updatedActive));
        }
      }
    }
    invalidateSessionsCache();
  } catch (err) {
    console.error('Failed to delete subject sessions:', err);
  }
}

/**
 * Tambah Mata Pelajaran ke dalam Sesi
 */
export function addSubjectToSession(
  session: AnalysisSession,
  params: {
    subjectId: string;
    subjectName: string;
    teacherName?: string;
    config: AnalysisQuestionConfig;
    students: Student[];
    createdInMode?: 'WALI_KELAS' | 'GURU_BIDANG';
    skipActiveSessionSync?: boolean;
  }
): AnalysisSession {
  // Bersihkan nama sheet (max 31 karakter, no special characters)
  const safeSheetName = params.subjectName
    .replace(/[\\/*?:[\]]/g, '')
    .trim()
    .substring(0, 28);

  const maxScore = calculateMaxScore(params.config);

  // Cek apakah subjectId / subjectName / canonical alias sudah ada sebelumnya:
  // 1. Cek kecocokan subjectId persis
  let existingIndex = session.subjects.findIndex((s) => s.subjectId === params.subjectId);

  // 2. Cek kecocokan nama persis (case-insensitive & trimmed)
  if (existingIndex < 0) {
    existingIndex = session.subjects.findIndex(
      (s) => s.subjectName.toLowerCase().trim() === params.subjectName.toLowerCase().trim()
    );
  }

  // 3. Cek Smart Aliasing (Kanonikal Mapel yang sama, misal "PAI" vs "Pendidikan Agama Islam & BP")
  if (existingIndex < 0) {
    existingIndex = session.subjects.findIndex((s) =>
      isSameCanonicalSubject(s.subjectName, params.subjectName)
    );
  }

  // Cek apakah ada subject alias lain di sesi ini yang SUDAH memiliki penilaian siswa
  const aliasSubjectWithScores = session.subjects.find(
    (s) =>
      isSameCanonicalSubject(s.subjectName, params.subjectName) &&
      Object.keys(s.studentResults || {}).length > 0
  );

  const existingSubjectObj = existingIndex >= 0 ? session.subjects[existingIndex] : undefined;

  const newSubject: AnalysisSubject = {
    subjectId: params.subjectId,
    subjectName: params.subjectName,
    teacherName: params.teacherName || session.teacherName,
    sheetName: safeSheetName,
    status: 'in_progress',
    config: params.config,
    studentResults: {},
    maxScore,
    completedStudentsCount: 0,
    createdInMode: params.createdInMode || existingSubjectObj?.createdInMode,
    updatedAt: new Date().toISOString(),
  };

  const updatedSubjects = [...session.subjects];

  // Sumber hasil nilai yang akan diadopsi / dipertahankan
  let sourceStudentResults = existingSubjectObj ? existingSubjectObj.studentResults : {};
  if (
    (!sourceStudentResults || Object.keys(sourceStudentResults).length === 0) &&
    aliasSubjectWithScores &&
    aliasSubjectWithScores.studentResults
  ) {
    sourceStudentResults = aliasSubjectWithScores.studentResults;
  }

  if (sourceStudentResults && Object.keys(sourceStudentResults).length > 0) {
    // Pertahankan nilai siswa yang sudah ada dan evaluasi ulang dengan konfigurasi baru
    newSubject.studentResults = { ...sourceStudentResults };
    Object.keys(newSubject.studentResults).forEach((sId) => {
      const currentRes = newSubject.studentResults[sId];
      if (currentRes && currentRes.answers) {
        newSubject.studentResults[sId] = evaluateStudentResult(
          currentRes.studentId || sId,
          currentRes.studentName,
          currentRes.answers,
          params.config,
          session.kktp
        );
      }
    });
    newSubject.completedStudentsCount = Object.keys(newSubject.studentResults).length;
  }

  if (existingIndex >= 0) {
    updatedSubjects[existingIndex] = newSubject;
  } else {
    updatedSubjects.push(newSubject);
  }

  const updatedSession: AnalysisSession = {
    ...session,
    subjects: updatedSubjects,
    updatedAt: new Date().toISOString(),
  };

  const skipSync =
    Boolean(params.skipActiveSessionSync) || params.createdInMode === 'GURU_BIDANG';
  if (!skipSync) {
    saveActiveSession(updatedSession);
  }
  saveSessionForClass(updatedSession, { skipActiveSessionSync: skipSync });
  return updatedSession;
}

/**
 * Tambah banyak Mata Pelajaran sekaligus (misal dari Daftar Mapel e-Rapor)
 * tanpa menghapus atau menimpa mapel & nilai siswa yang sudah ada di sesi.
 */
export function addMultipleSubjectsToSession(
  session: AnalysisSession,
  items: Array<{
    subjectId: string;
    subjectName: string;
    teacherName?: string;
    config: AnalysisQuestionConfig;
  }>,
  createdInMode: 'WALI_KELAS' | 'GURU_BIDANG' = 'WALI_KELAS'
): AnalysisSession {
  if (!items || items.length === 0) return session;

  const updatedSubjects = [...session.subjects];
  const nowIso = new Date().toISOString();

  items.forEach((item) => {
    const cleanName = item.subjectName.trim();
    if (!cleanName) return;

    const alreadyExists = updatedSubjects.some(
      (s) =>
        s.subjectId === item.subjectId ||
        s.subjectName.toLowerCase().trim() === cleanName.toLowerCase() ||
        isSameCanonicalSubject(s.subjectName, cleanName)
    );
    if (alreadyExists) return;

    const safeSheetName = cleanName
      .replace(/[\\/*?:[\]]/g, '')
      .trim()
      .substring(0, 28);

    updatedSubjects.push({
      subjectId: item.subjectId,
      subjectName: cleanName,
      teacherName: item.teacherName || session.teacherName,
      sheetName: safeSheetName,
      status: 'in_progress',
      config: item.config,
      studentResults: {},
      maxScore: calculateMaxScore(item.config),
      completedStudentsCount: 0,
      createdInMode,
      updatedAt: nowIso,
    });
  });

  const updatedSession: AnalysisSession = {
    ...session,
    subjects: updatedSubjects,
    updatedAt: nowIso,
  };

  saveActiveSession(updatedSession);
  saveSessionForClass(updatedSession);
  return updatedSession;
}

/**
 * Hapus Mata Pelajaran dari Sesi
 */
export function removeSubjectFromSession(
  session: AnalysisSession,
  subjectId: string
): AnalysisSession {
  const updatedSubjects = session.subjects.filter((s) => s.subjectId !== subjectId);
  const updatedSession: AnalysisSession = {
    ...session,
    subjects: updatedSubjects,
    updatedAt: new Date().toISOString(),
  };
  saveActiveSession(updatedSession);
  saveSessionForClass(updatedSession);
  return updatedSession;
}

/**
 * Simpan hasil analisis nilai satu siswa untuk suatu mata pelajaran
 */
export function saveStudentSubjectResult(
  session: AnalysisSession,
  subjectId: string,
  result: {
    studentId: string;
    studentName: string;
    answers: import('../../types/analysisTypes').StudentAnswers;
  },
  options?: { skipActiveSessionSync?: boolean }
): AnalysisSession {
  let subjectIndex = session.subjects.findIndex((s) => s.subjectId === subjectId);
  if (subjectIndex < 0) {
    // Fallback: cari berdasarkan kecocokan nama persis atau alias kanonikal
    subjectIndex = session.subjects.findIndex((s) =>
      s.subjectName.toLowerCase().trim() === subjectId.toLowerCase().trim() ||
      isSameCanonicalSubject(s.subjectName, subjectId)
    );
  }
  if (subjectIndex < 0) return session;

  const targetSubject = session.subjects[subjectIndex];
  const evaluated = evaluateStudentResult(
    result.studentId,
    result.studentName,
    result.answers,
    targetSubject.config,
    session.kktp
  );

  const updatedStudentResults = {
    ...targetSubject.studentResults,
    [result.studentId]: evaluated,
  };

  const totalCompleted = Object.keys(updatedStudentResults).length;
  const isCompleted =
    session.studentSnapshot.length > 0 &&
    totalCompleted >= session.studentSnapshot.length;

  const updatedSubject: AnalysisSubject = {
    ...targetSubject,
    studentResults: updatedStudentResults,
    completedStudentsCount: totalCompleted,
    status: isCompleted ? 'completed' : 'in_progress',
    updatedAt: new Date().toISOString(),
  };

  const updatedSubjects = [...session.subjects];
  updatedSubjects[subjectIndex] = updatedSubject;

  const updatedSession: AnalysisSession = {
    ...session,
    subjects: updatedSubjects,
    updatedAt: new Date().toISOString(),
  };

  const skipSync = Boolean(options?.skipActiveSessionSync);
  if (!skipSync) {
    saveActiveSession(updatedSession);
  }
  saveSessionForClass(updatedSession, { skipActiveSessionSync: skipSync });
  return updatedSession;
}

/**
 * Ambil atau buat sesi untuk kelas tertentu
 */
export function getOrCreateSessionForClass(params: {
  classId: string;
  className: string;
  examType: ExamType;
  schoolYear: string;
  teacherName?: string;
  kktp?: number;
  students: Student[];
  createdInMode?: 'WALI_KELAS' | 'GURU_BIDANG';
}): AnalysisSession {
  const existing = getSessionForClass(params.classId);
  if (existing && existing.createdInMode !== 'GURU_BIDANG') {
    const classStudents = params.students.filter(
      (s) => s.classId.toLowerCase() === params.classId.toLowerCase()
    );
    if (classStudents.length > 0 && (!existing.studentSnapshot || existing.studentSnapshot.length === 0)) {
      existing.studentSnapshot = classStudents.map((s) => ({
        id: s.id,
        name: s.name,
        classId: s.classId,
      }));
      saveSessionForClass(existing);
    }
    return existing;
  }

  const classStudents = params.students.filter(
    (s) => s.classId.toLowerCase() === params.classId.toLowerCase()
  );
  return createNewSession({
    classId: params.classId,
    className: params.className,
    examType: params.examType,
    schoolYear: params.schoolYear,
    teacherName: params.teacherName || '',
    kktp: params.kktp || 70,
    students: classStudents,
    createdInMode: params.createdInMode || 'WALI_KELAS',
  });
}

/**
 * Terapkan / Simpan konfigurasi Mata Pelajaran ke banyak kelas sekaligus (Fitur Mode Guru Bidang)
 */
export function saveSubjectConfigToMultipleClasses(params: {
  schoolName?: string;
  subjectId: string;
  subjectName: string;
  teacherName?: string;
  config: AnalysisQuestionConfig;
  targetClassIds: string[];
  masterClasses: import('../../data/masterExamData').MasterClass[];
  students: Student[];
  examType: ExamType;
  schoolYear: string;
  kktp: number;
}): Record<string, AnalysisSession> {
  const examSessionsMap = getAllExamSessionsMap();
  // Keamanan Data Progres Guru (Non-Destruktif):
  // Setiap kombinasi (kelas + jenis ujian + tahun pelajaran) disimpan pada kunci tersendiri
  // sehingga membuat/mengganti jenis ujian tidak akan menimpa arsip ujian lain yang sudah diisi.

  params.targetClassIds.forEach((cId) => {
    const foundClass = params.masterClasses.find(
      (c) => c.id.toLowerCase() === cId.toLowerCase()
    );
    const className = foundClass ? foundClass.name : cId;
    const classStudents = params.students.filter(
      (s) =>
        s.classId.toLowerCase() === cId.toLowerCase() &&
        (!params.schoolName || !s.schoolName || s.schoolName.toLowerCase() === params.schoolName.toLowerCase())
    );

    const compKey = buildClassExamSessionKey(cId, params.examType, params.schoolYear);
    let session = examSessionsMap[compKey] ? { ...examSessionsMap[compKey] } : null;

    if (!session) {
      session = createNewSession({
        schoolName: params.schoolName,
        classId: cId,
        className,
        examType: params.examType,
        schoolYear: params.schoolYear,
        teacherName: getEraporHomeroomForClass(cId) || foundClass?.waliKelas || '',
        kktp: params.kktp,
        students: classStudents,
        createdInMode: 'GURU_BIDANG',
        skipActiveSessionSync: true,
      });
    } else {
      if (params.schoolName) {
        session.schoolName = params.schoolName;
      }
      session.kktp = params.kktp || session.kktp;
      session.examType = params.examType || session.examType;
      session.schoolYear = params.schoolYear || session.schoolYear;
      if (classStudents.length > 0) {
        session.studentSnapshot = classStudents.map((s) => ({
          id: s.id,
          name: s.name,
          classId: s.classId,
        }));
      }
    }

    session = addSubjectToSession(session, {
      subjectId: params.subjectId,
      subjectName: params.subjectName,
      teacherName: params.teacherName || session.teacherName,
      config: params.config,
      students: classStudents,
      createdInMode: 'GURU_BIDANG',
      skipActiveSessionSync: true,
    });

    examSessionsMap[compKey] = session;
    saveSessionForClass(session, { skipActiveSessionSync: true });
  });

  return getClassSessionsForExam(params.examType, params.schoolYear, true);
}
