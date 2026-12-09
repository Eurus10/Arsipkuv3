import * as XLSX from 'xlsx';
import {
  RaporStsClassData,
  RaporSubject,
  StudentScoreDetail,
  StudentSubjectRecord,
} from '../types/raporSts';
import {
  AnalysisSubmissionItem,
} from '../types/analysisSubmissionTypes';
import { Student, cleanNisn } from './studentStorage';
import {
  calculateFinalScore,
} from './raporStsService';
import { getLocalAnalysisSubmissions } from './analysisSubmissionService';
import { detectCategoryFromName } from './academicSubjectStorage';
import { getStoredMasterClasses } from './storage';
import { normalizeTeacherName } from './teacherStorage';
import { getEraporHomeroomForClass } from './analysis/eraporHomeroomBridge';
import { MASTER_CLASSES } from '../data/masterExamData';

/**
 * Result structure of the Analysis to e-Rapor synchronization
 */
export interface AnalysisSyncSubjectDetail {
  subjectName: string;
  raporSubjectName: string;
  studentCount: number;
  averageScore: number;
  passedCount: number;
  remedialCount: number;
}

export interface AnalysisSyncResult {
  updatedClassData: RaporStsClassData;
  syncedSubjects: AnalysisSyncSubjectDetail[];
  syncedSubjectIds: string[];
  totalStudentsUpdated: number;
  skippedSubjects: string[];
}

/**
 * Normalizes subject names to find the closest matching subject in e-Rapor
 */
export function matchRaporSubject(
  inputSubjectName: string,
  raporSubjects: RaporSubject[]
): RaporSubject | null {
  if (!inputSubjectName || !raporSubjects || raporSubjects.length === 0) return null;

  const normalize = (str: string) =>
    (str || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .replace(/q/g, 'k') // Arabic transliteration: Q and K are equivalent (Aqidah == Akidah, Fiqih == Fikih)
      .trim();

  const cleanInput = normalize(inputSubjectName);

  // 1. Direct match by normalized name or code
  for (const subj of raporSubjects) {
    if (normalize(subj.name) === cleanInput || (subj.code && normalize(subj.code) === cleanInput)) {
      return subj;
    }
  }

  // 2. Specialized semantic check for Qurdist / Al-Qur'an Hadits family
  const isQurdistFamily = (str: string) => {
    const s = normalize(str);
    return (
      s.includes('kurdis') ||
      s.includes('kurdist') ||
      s.includes('qurdis') ||
      s.includes('qurdist') ||
      (s.includes('kuran') && (s.includes('hadis') || s.includes('hadit')))
    );
  };

  if (isQurdistFamily(inputSubjectName)) {
    for (const subj of raporSubjects) {
      if (
        isQurdistFamily(subj.name) ||
        isQurdistFamily(subj.code || '') ||
        isQurdistFamily(subj.id)
      ) {
        return subj;
      }
    }
  }

  // 3. Strict Alias Dictionary
  const aliases: Record<string, string[]> = {
    pai: ['pendidikanagamaislam', 'paibp', 'pai', 'agamaislam', 'agama', 'pendidikanagama'],
    pancasila: ['pendidikanpancasila', 'pancasila', 'ppkn', 'pkn', 'pendpancasila'],
    bahasa_indonesia: ['bahasaindonesia', 'bindonesia', 'bindo', 'bind', 'indonesia'],
    matematika: ['matematika', 'mtk', 'math', 'matematik'],
    ipas: ['ilmupengetahuanalamdansosial', 'ipas', 'ipa', 'ips', 'sains'],
    seni_budaya: ['senibudaya', 'senirupa', 'sbdp', 'senimusik', 'senitari', 'kesenian', 'seni'],
    pjok: ['pendidikanjasmaniolahragadaankesehatan', 'pjok', 'penjas', 'olahraga', 'penjaskes'],
    bahasa_inggris: ['bahasainggris', 'binggris', 'english', 'inggris'],
    bahasa_arab: ['bahasaarab', 'barab', 'arab', 'mulokarab'],
    bahasa_sunda: ['bahasasunda', 'bsunda', 'sunda', 'muloksunda'],
    akidah_akhlak: ['akidahakhlak', 'akidah', 'aqidahakhlaq', 'aqidahakhlak', 'akidahakhlak', 'aqidah'],
    fiqih: ['fiqih', 'fikih', 'feqih'],
    quran_hadits: [
      'alquranhadits',
      'alquranhadist',
      'alquranhadis',
      'quranhadits',
      'quranhadist',
      'quranhadis',
      'qurdis',
      'qurdist',
      'kurdis',
      'kurdist',
      'alquran',
      'quran',
      'alhadits',
      'hadits',
      'hadist',
      'hadis',
      'tahfidzquranhadits',
      'alqurandishadits',
    ],
    ski: ['sejarahkebudayaanislam', 'ski', 'sejarahislam'],
    tahfidz: ['tahfidz', 'tahfiz', 'tahfidzulquran'],
    informatika: ['informatika', 'tik', 'informatik'],
  };

  // Find which alias group inputSubjectName belongs to:
  let inputGroup: string | null = null;
  for (const [groupKey, list] of Object.entries(aliases)) {
    const normList = list.map(normalize);
    if (cleanInput === normalize(groupKey) || normList.includes(cleanInput)) {
      inputGroup = groupKey;
      break;
    }
  }

  if (inputGroup) {
    const targetAliases = aliases[inputGroup].map(normalize);
    const cleanGroupKey = normalize(inputGroup);
    for (const subj of raporSubjects) {
      const sNorm = normalize(subj.name);
      const sCode = normalize(subj.code || '');
      const sId = normalize(subj.id);

      if (
        sNorm === cleanGroupKey ||
        targetAliases.includes(sNorm) ||
        targetAliases.includes(sCode) ||
        sId.includes(cleanGroupKey) ||
        targetAliases.some((a) => sId === a || sNorm === a)
      ) {
        return subj;
      }
    }
  }

  // 4. Fallback: Word boundary matching
  const inputWords = (inputSubjectName || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  for (const subj of raporSubjects) {
    const subjWords = (subj.name || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter((w) => w.length >= 3);
    const common = inputWords.filter((w) => subjWords.includes(w));
    if (common.length >= 2 || (inputWords.length === 1 && common.length === 1)) {
      return subj;
    }
  }

  return null;
}

export function normalizeClassCode(id: string): string {
  return (id || '')
    .toUpperCase()
    .replace(/^KELAS\s*/i, '')
    .replace(/\s+/g, '')
    .trim();
}

export interface AvailableSubmissionsFilterOptions {
  semester?: '1' | '2';
  allowedSubjectNames?: string[];
}

export function normalizeExamToken(examType?: string): string {
  return (examType || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .trim();
}

/**
 * Memastikan hanya setoran STS yang sesuai semester aktif e-Rapor STS yang diizinkan:
 * - Semester Ganjil ('1'): hanya STS1 / STS Ganjil (menolak SAS 1, STS2, SAT, US)
 * - Semester Genap ('2'): hanya STS2 / STS Genap (menolak STS1, SAS 1, SAT, US)
 */
export function isExamTypeAllowedForStsSemester(
  examType: string | undefined,
  semester: '1' | '2'
): boolean {
  const token = normalizeExamToken(examType);
  if (!token) return false;

  if (semester === '1') {
    return (
      token === 'STS1' ||
      token === 'STSGANJIL' ||
      token === 'STSSEMESTER1' ||
      token === 'STSSEM1' ||
      token === 'STS'
    );
  }

  return (
    token === 'STS2' ||
    token === 'STSGENAP' ||
    token === 'STSSEMESTER2' ||
    token === 'STSSEM2'
  );
}

function subjectNameMatchesAllowedList(
  subjectName: string,
  allowedSubjectNames: string[]
): boolean {
  if (!subjectName || allowedSubjectNames.length === 0) return false;
  const syntheticTargets: RaporSubject[] = allowedSubjectNames.map((name, idx) => ({
    id: `allowed_${idx}`,
    name,
    code: '',
    category: 'umum',
    order: idx + 1,
    tpList: [],
  }));
  return Boolean(matchRaporSubject(subjectName, syntheticTargets));
}

/**
 * Deduplikasi hasil ekstraksi mapel dengan mempertahankan entri pertama (setoran terbaru),
 * serta menyaring hanya mapel yang diampu bila mode Guru Mapel.
 */
export function filterAndDeduplicateParsedSubjects(
  parsedSubjects: ParsedSubjectData[],
  allowedSubjectNames?: string[]
): ParsedSubjectData[] {
  const seenSubjects: RaporSubject[] = [];
  const filtered: ParsedSubjectData[] = [];

  for (const item of parsedSubjects) {
    if (!item || !item.subjectName || !item.scores || item.scores.length === 0) {
      continue;
    }

    if (
      allowedSubjectNames &&
      allowedSubjectNames.length > 0 &&
      !subjectNameMatchesAllowedList(item.subjectName, allowedSubjectNames)
    ) {
      continue;
    }

    if (matchRaporSubject(item.subjectName, seenSubjects)) {
      continue; // Sudah terisi oleh setoran yang lebih baru
    }

    seenSubjects.push({
      id: `seen_${seenSubjects.length}`,
      name: item.subjectName,
      code: '',
      category: 'umum',
      order: seenSubjects.length + 1,
      tpList: [],
    });
    filtered.push(item);
  }

  return filtered;
}

/**
 * Filter available analysis submissions for a specific class, schoolYear, semester, and optional teacher subject scope.
 * Sorted newest-first so latest revisions always take precedence.
 */
export function getAvailableSubmissionsForClass(
  classId: string,
  schoolYear?: string,
  options?: AvailableSubmissionsFilterOptions
): AnalysisSubmissionItem[] {
  const all = getLocalAnalysisSubmissions();
  const targetNorm = normalizeClassCode(classId);

  const filtered = all.filter((sub) => {
    const rawClass = sub.classId || '';
    const classTokens = rawClass.split(',').map((c) => normalizeClassCode(c));
    const classMatches =
      classTokens.some((t) => t === targetNorm) ||
      normalizeClassCode(rawClass) === targetNorm;

    if (!classMatches) return false;

    if (schoolYear && sub.schoolYear) {
      const normSubYear = sub.schoolYear.replace(/\s+/g, '').toLowerCase();
      const normTargetYear = schoolYear.replace(/\s+/g, '').toLowerCase();
      const yearMatches =
        normSubYear === normTargetYear ||
        normSubYear.includes(normTargetYear) ||
        normTargetYear.includes(normSubYear);
      if (!yearMatches) return false;
    }

    if (options?.semester && !isExamTypeAllowedForStsSemester(sub.examType, options.semester)) {
      return false;
    }

    if (options?.allowedSubjectNames && options.allowedSubjectNames.length > 0) {
      if ((sub.submissionType || 'session') === 'session') {
        const statusKeys = Object.keys(sub.subjectStatuses || {});
        if (statusKeys.length > 0) {
          const hasAnyAllowedSubject = statusKeys.some((k) =>
            subjectNameMatchesAllowedList(k, options.allowedSubjectNames!)
          );
          if (!hasAnyAllowedSubject) return false;
        }
      } else if (!subjectNameMatchesAllowedList(sub.subjectName, options.allowedSubjectNames)) {
        return false;
      }
    }

    return true;
  });

  return filtered.sort(
    (a, b) =>
      new Date(b.updatedAt || b.submittedAt).getTime() -
      new Date(a.updatedAt || a.submittedAt).getTime()
  );
}

/**
 * Extract map of student scores from a single AnalysisSubmissionItem
 */
export interface ParsedStudentScore {
  studentName: string;
  nisn?: string;
  score: number; // 0-100
}

export interface ParsedSubjectData {
  subjectName: string;
  kktp: number;
  scores: ParsedStudentScore[];
}

export function extractSubjectsFromSubmission(
  submission: AnalysisSubmissionItem,
  targetClassId?: string
): ParsedSubjectData[] {
  const results: ParsedSubjectData[] = [];
  const payload = submission.payload;

  if (!payload) {
    return results;
  }

  const targetNorm = targetClassId ? normalizeClassCode(targetClassId) : '';

  // Helper to extract student scores from an AnalysisSubject
  const parseFromAnalysisSubject = (
    subj: any,
    fallbackSubjName: string,
    studentListRef?: any[]
  ): ParsedSubjectData | null => {
    if (!subj) return null;
    const studentScores: ParsedStudentScore[] = [];
    const resultsMap = subj.studentResults || {};

    // 1. If studentResults map exists (Standard App Format)
    if (typeof resultsMap === 'object' && Object.keys(resultsMap).length > 0) {
      Object.values(resultsMap).forEach((res: any) => {
        if (!res) return;
        const sName = res.studentName || '';
        const grade = res.finalGrade !== undefined && res.finalGrade !== null
          ? Number(res.finalGrade)
          : res.totalScore !== undefined && res.totalScore !== null
          ? Number(res.totalScore)
          : null;

        if (grade !== null && !isNaN(grade)) {
          // Find matching student in studentListRef if available for NISN
          let nisn = res.nisn;
          if (!nisn && Array.isArray(studentListRef)) {
            const foundSt = studentListRef.find(
              (s: any) =>
                s.id === res.studentId ||
                s.name?.trim().toLowerCase() === sName.trim().toLowerCase()
            );
            if (foundSt) nisn = foundSt.nisn;
          }

          studentScores.push({
            studentName: sName,
            nisn,
            score: Math.min(100, Math.max(0, Math.round(grade))),
          });
        }
      });
    }

    // 2. Fallback: studentAnswers map + studentListRef
    if (studentScores.length === 0 && Array.isArray(studentListRef) && subj.studentAnswers) {
      studentListRef.forEach((st: any) => {
        const ans = subj.studentAnswers[st.id];
        if (ans && ans.finalGrade !== undefined && ans.finalGrade !== null) {
          studentScores.push({
            studentName: st.name,
            nisn: st.nisn,
            score: Math.min(100, Math.max(0, Math.round(Number(ans.finalGrade)))),
          });
        }
      });
    }

    if (studentScores.length > 0) {
      return {
        subjectName: subj.subjectName || subj.name || fallbackSubjName,
        kktp: Number(subj.kktp || submission.kktp || 70),
        scores: studentScores,
      };
    }
    return null;
  };

  // Skenario 1: Guru Bidang - Single Class (SubjectTeacherWorkspace)
  if (payload.activeSubjectInSession || payload.mode === 'single_class') {
    const subj = payload.activeSubjectInSession;
    const students = payload.activeClassStudents || payload.students || [];
    const parsed = parseFromAnalysisSubject(subj, submission.subjectName, students);
    if (parsed) {
      results.push(parsed);
      return results;
    }
  }

  // Skenario 2: Guru Bidang - Multi Class (SubjectTeacherWorkspace)
  if (payload.classSessionsMap || payload.mode === 'multi_class') {
    const map = payload.classSessionsMap || {};
    const allStudents = payload.allStudents || payload.students || [];

    Object.entries(map).forEach(([cId, session]: [string, any]) => {
      const sessNorm = normalizeClassCode(cId);
      if (targetNorm && sessNorm !== targetNorm && !cId.includes(targetNorm)) {
        return; // skip classes not matching target
      }

      if (session && Array.isArray(session.subjects)) {
        session.subjects.forEach((subj: any) => {
          const parsed = parseFromAnalysisSubject(
            subj,
            submission.subjectName,
            allStudents
          );
          if (parsed) results.push(parsed);
        });
      }
    });

    if (results.length > 0) return results;
  }

  // Skenario 3: Sesi Paket Lengkap Kelas (SessionDashboard)
  if (payload.session && Array.isArray(payload.session.subjects)) {
    const session = payload.session;
    const students = payload.students || session.studentSnapshot || [];

    // Verifikasi otoritas: cek apakah pengirim setoran adalah wali kelas resmi kelas ini
    const classId = session.classId || submission.classId || '';
    const officialHomeroom =
      getEraporHomeroomForClass(classId) ||
      MASTER_CLASSES.find((c) => c.id.toUpperCase() === classId.toUpperCase())?.waliKelas ||
      '';

    const submitterNorm = normalizeTeacherName(submission.teacherName || '');
    const homeroomNorm = normalizeTeacherName(officialHomeroom);
    const isOfficialWalas = !officialHomeroom || !submitterNorm || submitterNorm === homeroomNorm;

    session.subjects.forEach((subj: any) => {
      // JIKA BUKAN WALI KELAS RESMI:
      // Hanya ekstrak mapel yang memang diajarkan oleh guru tersebut (misal Qurdist).
      // Mapel lain (Matematika, IPAS, dll) dilewati agar tidak merusak/menimpa nilai guru lain!
      if (!isOfficialWalas) {
        const subTeacherNorm = normalizeTeacherName(subj.teacherName || '');
        const subNameNorm = (subj.subjectName || subj.name || '').toLowerCase();
        const roleNorm = (submission.teacherRoleTitle || '').toLowerCase();

        const isAuthorizedSubject =
          (subTeacherNorm && (subTeacherNorm === submitterNorm || subTeacherNorm.includes(submitterNorm) || submitterNorm.includes(subTeacherNorm))) ||
          subNameNorm.includes('qur') ||
          subNameNorm.includes('hadis') ||
          subNameNorm.includes('hadit') ||
          (roleNorm && subNameNorm.includes(roleNorm));

        if (!isAuthorizedSubject) {
          return; // Lewatkan mapel di luar wewenang guru ini
        }
      }

      const parsed = parseFromAnalysisSubject(subj, subj.subjectName || submission.subjectName, students);
      if (parsed) {
        results.push(parsed);
      }
    });

    if (results.length > 0) return results;
  }

  // Skenario 4: Generic / Flat Scores Array Fallback
  if (Array.isArray(payload.scores)) {
    const studentScores: ParsedStudentScore[] = [];
    payload.scores.forEach((sc: any) => {
      if (sc && (sc.studentName || sc.name) && (sc.score !== undefined || sc.finalGrade !== undefined)) {
        const grade = Number(sc.score !== undefined ? sc.score : sc.finalGrade);
        if (!isNaN(grade)) {
          studentScores.push({
            studentName: sc.studentName || sc.name,
            nisn: sc.nisn,
            score: Math.min(100, Math.max(0, Math.round(grade))),
          });
        }
      }
    });

    if (studentScores.length > 0) {
      results.push({
        subjectName: submission.subjectName,
        kktp: Number(submission.kktp || 70),
        scores: studentScores,
      });
      return results;
    }
  }

  // Skenario 5: Direct studentResults on payload root
  if (payload.studentResults && typeof payload.studentResults === 'object') {
    const parsed = parseFromAnalysisSubject(
      { studentResults: payload.studentResults },
      submission.subjectName,
      payload.students
    );
    if (parsed) {
      results.push(parsed);
      return results;
    }
  }

  return results;
}

/**
 * Apply parsed subject scores to RaporStsClassData
 */
export function applySubjectScoresToClassData(
  classData: RaporStsClassData,
  parsedSubjects: ParsedSubjectData[],
  allStudents: Student[]
): AnalysisSyncResult {
  // Deep clone classData to prevent direct mutation
  const updatedData: RaporStsClassData = JSON.parse(JSON.stringify(classData));
  const syncedSubjects: AnalysisSyncSubjectDetail[] = [];
  const skippedSubjects: string[] = [];
  const updatedStudentIds = new Set<string>();

  const targetNorm = normalizeClassCode(updatedData.config.classLevel);
  let students = allStudents.filter((st) => {
    const sClass = normalizeClassCode(st.classId);
    return sClass === targetNorm || targetNorm.includes(sClass) || sClass.includes(targetNorm);
  });

  if (students.length === 0) {
    students = allStudents;
  }

  const normalizeName = (n: string) =>
    (n || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .trim();

  const syncedSubjectIdsSet = new Set<string>();

  parsedSubjects.forEach((parsedSubj) => {
    let matchedRaporSubj = matchRaporSubject(parsedSubj.subjectName, updatedData.subjects);

    // Jika belum ada di e-Rapor kelas ini, lakukan Auto-Register cerdas
    // dari master_classes atau buat entri mapel baru tanpa dummy TP (Opsi 1: STS-only)
    if (!matchedRaporSubj) {
      const masterClasses = getStoredMasterClasses();
      const targetMasterClass = masterClasses.find(
        (c) => normalizeClassCode(c.name) === targetNorm || normalizeClassCode(c.id) === targetNorm
      );
      const matchedMasterSubj = targetMasterClass?.subjects?.find(
        (ms) =>
          matchRaporSubject(parsedSubj.subjectName, [
            { id: ms.id, name: ms.name, code: '', category: 'umum', order: ms.order || 0, tpList: [] },
          ])
      );

      const subId = matchedMasterSubj?.id || `subj_${normalizeName(parsedSubj.subjectName)}`;
      const subName = matchedMasterSubj?.name || parsedSubj.subjectName.toUpperCase();
      const subCategory = detectCategoryFromName(subName);
      const subCode = subName.replace(/[^a-zA-Z]/g, '').slice(0, 4).toUpperCase() || 'MAPEL';
      const subOrder = matchedMasterSubj?.order || updatedData.subjects.length + 1;

      const newSubject: RaporSubject = {
        id: subId,
        name: subName,
        code: subCode,
        category: subCategory,
        order: subOrder,
        isCustom: true,
        tpList: [],
      };

      updatedData.subjects.push(newSubject);
      matchedRaporSubj = newSubject;
    }

    if (!matchedRaporSubj) {
      skippedSubjects.push(parsedSubj.subjectName);
      return;
    }

    if (!updatedData.subjectRecords[matchedRaporSubj.id]) {
      updatedData.subjectRecords[matchedRaporSubj.id] = {
        subjectId: matchedRaporSubj.id,
        scores: {},
      };
    }

    const subjectRecord: StudentSubjectRecord = updatedData.subjectRecords[matchedRaporSubj.id];
    const subjectKktp = parsedSubj.kktp || updatedData.config.passingGrade || 70;

    let scoreSum = 0;
    let validScoresCount = 0;
    let passedCount = 0;
    let remedialCount = 0;

    parsedSubj.scores.forEach((sc) => {
      const scNameNorm = normalizeName(sc.studentName);

      // Find matching student by NISN first, then by normalized Name
      const matchedStudent =
        students.find((st) => st.nisn && sc.nisn && cleanNisn(st.nisn) === cleanNisn(sc.nisn)) ||
        students.find((st) => {
          const stNameNorm = normalizeName(st.name);
          return (
            stNameNorm === scNameNorm ||
            (stNameNorm.length >= 3 &&
              scNameNorm.length >= 3 &&
              (stNameNorm.includes(scNameNorm) || scNameNorm.includes(stNameNorm)))
          );
        });

      if (!matchedStudent) return;

      const studentId = matchedStudent.id;
      const stsScore = Math.min(100, Math.max(0, Math.round(sc.score)));
      const isPassed = stsScore >= subjectKktp;

      scoreSum += stsScore;
      validScoresCount++;
      if (isPassed) {
        passedCount++;
      } else {
        remedialCount++;
      }

      const existingDetail = subjectRecord.scores[studentId];

      // PERLINDUNGAN NILAI SISWA:
      // Jika nilai setoran 0 atau kosong, namun siswa sebelumnya sudah memiliki nilai STS valid (> 0),
      // pertahankan nilai STS lama agar tidak ter-reset atau hilang menjadi 0.
      let effectiveStsScore = stsScore;
      if (effectiveStsScore === 0 && (existingDetail?.stsScore || 0) > 0) {
        effectiveStsScore = existingDetail?.stsScore ?? 0;
      }

      // Opsi 1 (STS murni tanpa input TP): pertahankan tpScores/tpAchieved lama apa adanya tanpa membuat nilai TP palsu
      const tpScores: Record<string, number | null> = existingDetail?.tpScores
        ? { ...existingDetail.tpScores }
        : {};
      const tpAchieved: Record<string, boolean> = existingDetail?.tpAchieved
        ? { ...existingDetail.tpAchieved }
        : {};

      const finalScore = calculateFinalScore(effectiveStsScore);

      subjectRecord.scores[studentId] = {
        studentId,
        studentName: matchedStudent.name,
        nisn: matchedStudent.nisn || existingDetail?.nisn || '',
        nis: matchedStudent.nim || existingDetail?.nis || '',
        tpScores,
        tpAchieved,
        stsScore: effectiveStsScore,
        finalScore,
        autoDescription: existingDetail?.autoDescription || '',
        customDescription: existingDetail?.customDescription,
        teacherNote: existingDetail?.teacherNote || '',
      };

      updatedStudentIds.add(studentId);
    });

    if (validScoresCount > 0) {
      syncedSubjectIdsSet.add(matchedRaporSubj.id);
      syncedSubjects.push({
        subjectName: parsedSubj.subjectName,
        raporSubjectName: matchedRaporSubj.name,
        studentCount: validScoresCount,
        averageScore: Math.round((scoreSum / validScoresCount) * 10) / 10,
        passedCount,
        remedialCount,
      });
    }
  });

  updatedData.lastModified = new Date().toISOString();

  return {
    updatedClassData: updatedData,
    syncedSubjects,
    syncedSubjectIds: Array.from(syncedSubjectIdsSet),
    totalStudentsUpdated: updatedStudentIds.size,
    skippedSubjects,
  };
}

/**
 * Parse an Excel file (.xlsx) exported from Analisis Soal
 * Validates exam type & school year against active e-Rapor STS semester when available.
 */
export async function parseScoresFromAnalysisExcelFile(
  file: File,
  classData: RaporStsClassData,
  allStudents: Student[],
  options?: {
    expectedSemester?: '1' | '2';
    allowedSubjectNames?: string[];
  }
): Promise<AnalysisSyncResult> {
  const expectedSemester: '1' | '2' =
    options?.expectedSemester || (classData.config.semester === '2' ? '2' : '1');
  const expectedExamLabel = expectedSemester === '2' ? 'STS2 (Genap)' : 'STS1 (Ganjil)';
  const targetSchoolYear = (classData.config.schoolYear || '').replace(/\s+/g, '').toLowerCase();

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const parsedSubjects: ParsedSubjectData[] = [];

  // 1. Check for hidden metadata sheet (_ANALYSIS_META)
  if (workbook.SheetNames.includes('_ANALYSIS_META')) {
    let metaObj: any = null;
    try {
      const metaSheet = workbook.Sheets['_ANALYSIS_META'];
      const rawJson = metaSheet['A1'] ? String(metaSheet['A1'].v) : '';
      if (rawJson) {
        metaObj = JSON.parse(rawJson);
      }
    } catch (e) {
      console.warn('Could not parse _ANALYSIS_META, falling back to sheet parser:', e);
    }

    if (metaObj?.session) {
      const metaExamType = String(metaObj.session.examType || '').trim();
      const metaYear = String(metaObj.session.schoolYear || '').trim();
      const normMetaYear = metaYear.replace(/\s+/g, '').toLowerCase();

      if (metaExamType && !isExamTypeAllowedForStsSemester(metaExamType, expectedSemester)) {
        throw new Error(
          `File Excel ini berasal dari ujian "${metaExamType}"${metaYear ? ` (${metaYear})` : ''}, sedangkan e-Rapor STS saat ini aktif pada ${expectedExamLabel}. Penarikan dibatalkan agar nilai tidak bercampur.`
        );
      }

      if (
        targetSchoolYear &&
        normMetaYear &&
        normMetaYear !== targetSchoolYear &&
        !normMetaYear.includes(targetSchoolYear) &&
        !targetSchoolYear.includes(normMetaYear)
      ) {
        throw new Error(
          `Tahun pelajaran di file Excel (${metaYear}) berbeda dengan periode aktif e-Rapor (${classData.config.schoolYear}).`
        );
      }

      if (Array.isArray(metaObj.session.subjects)) {
        const fakeSub: AnalysisSubmissionItem = {
          id: 'meta-import',
          submissionType: 'session',
          subjectName: metaObj.session.className || 'Analisis Excel',
          classId: metaObj.session.classId || classData.config.classLevel,
          className: metaObj.session.className || classData.config.classLevel,
          examType: metaExamType || (expectedSemester === '2' ? 'STS2' : 'STS1'),
          schoolYear: metaYear || classData.config.schoolYear,
          teacherName: metaObj.session.teacherName || '',
          kktp: metaObj.session.kktp || 70,
          totalStudents: metaObj.students?.length || 0,
          completedStudents: metaObj.students?.length || 0,
          status: 'disetujui',
          submittedAt: new Date().toISOString(),
          payload: metaObj,
        };
        const extracted = filterAndDeduplicateParsedSubjects(
          extractSubjectsFromSubmission(fakeSub),
          options?.allowedSubjectNames
        );
        if (extracted.length > 0) {
          return applySubjectScoresToClassData(classData, extracted, allStudents);
        }
      }
    }
  }

  // 2. Parse individual subject sheets
  let detectedMismatchedExam: string | null = null;

  workbook.SheetNames.forEach((sheetName) => {
    if (
      sheetName === 'REKAP NILAI' ||
      sheetName === '_ANALYSIS_META' ||
      sheetName.startsWith('_')
    ) {
      return;
    }

    const sheet = workbook.Sheets[sheetName];
    if (!sheet) return;

    // Convert sheet to row array
    const rows = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1 });
    if (!rows || rows.length < 11) return;

    // Read Subject Name, Exam Hint, and KKTP from header rows (Row 1-8)
    let subjectName = sheetName;
    let kktp = 70;

    for (let r = 0; r < Math.min(8, rows.length); r++) {
      const row = rows[r] || [];
      const rowStr = row.map((c) => String(c || '')).join(' ');
      const upperRow = rowStr.toUpperCase();

      if (upperRow.includes('STS2') || upperRow.includes('STS 2') || upperRow.includes('SEMESTER GENAP (STS2)')) {
        if (!isExamTypeAllowedForStsSemester('STS2', expectedSemester)) {
          detectedMismatchedExam = 'STS2 (Genap)';
        }
      } else if (upperRow.includes('STS1') || upperRow.includes('STS 1') || upperRow.includes('SEMESTER GANJIL (STS1)')) {
        if (!isExamTypeAllowedForStsSemester('STS1', expectedSemester)) {
          detectedMismatchedExam = 'STS1 (Ganjil)';
        }
      } else if (upperRow.includes('SAS 1') || upperRow.includes('SAS1') || upperRow.includes('SUMATIF AKHIR SEMESTER')) {
        detectedMismatchedExam = 'SAS 1';
      } else if (upperRow.includes('(SAT)') || upperRow.includes('SUMATIF AKHIR TAHUN')) {
        detectedMismatchedExam = 'SAT';
      }

      if (rowStr.toLowerCase().includes('mata pelajaran')) {
        const parts = rowStr.split(':');
        if (parts[1]) subjectName = parts[1].trim();
      }
      if (rowStr.toLowerCase().includes('kktp') || rowStr.toLowerCase().includes('kkm')) {
        const match = rowStr.match(/\d+/);
        if (match) kktp = parseInt(match[0], 10);
      }
    }

    // Find student rows starting from row 10 or 11
    const studentScores: ParsedStudentScore[] = [];

    for (let r = 9; r < rows.length; r++) {
      const row = rows[r];
      if (!row || !Array.isArray(row)) continue;

      const nameCell = row[1]; // Column B is usually Student Name
      if (!nameCell || typeof nameCell !== 'string' || nameCell.trim().length < 2) continue;

      const cleanName = nameCell.trim();
      if (
        cleanName.toLowerCase().includes('jumlah') ||
        cleanName.toLowerCase().includes('rata-rata') ||
        cleanName.toLowerCase().includes('tertinggi') ||
        cleanName.toLowerCase().includes('terendah') ||
        cleanName.toLowerCase().includes('keterangan')
      ) {
        continue;
      }

      // Column BO is index 66 in 0-indexed Excel (or search for Nilai Akhir in row)
      let scoreVal: number | null = null;

      // Try column 66 (BO)
      if (row[66] !== undefined && typeof row[66] === 'number') {
        scoreVal = row[66];
      } else {
        // Find last numeric value in the row before L/TL columns
        for (let c = row.length - 1; c >= 2; c--) {
          const val = row[c];
          if (typeof val === 'number' && !isNaN(val) && val >= 0 && val <= 100) {
            scoreVal = val;
            break;
          }
        }
      }

      if (scoreVal !== null) {
        studentScores.push({
          studentName: cleanName,
          score: scoreVal,
        });
      }
    }

    if (studentScores.length > 0) {
      parsedSubjects.push({
        subjectName,
        kktp,
        scores: studentScores,
      });
    }
  });

  if (detectedMismatchedExam) {
    throw new Error(
      `File Excel ini terdeteksi sebagai analisis "${detectedMismatchedExam}", sedangkan e-Rapor STS aktif pada ${expectedExamLabel}. Penarikan dibatalkan agar nilai tidak bercampur.`
    );
  }

  const finalParsed = filterAndDeduplicateParsedSubjects(
    parsedSubjects,
    options?.allowedSubjectNames
  );
  return applySubjectScoresToClassData(classData, finalParsed, allStudents);
}
