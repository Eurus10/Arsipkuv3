import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  getDocFromServer,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { sendTeacherNotification } from './teacherNotificationService';
import {
  normalizeClassId,
  normalizeSubjectKey,
  normalizeTeacherIdentity,
  type StudentScoreData,
} from './administrasi/daftarNilaiStorageService';

export type GradeSubmissionStatus = 'menunggu' | 'telah_diprint' | 'disetujui' | 'revisi';

export interface GradeSubmissionSubjectSnapshot {
  subjectName: string;
  numChapters: number;
  numHarian?: number;
  kktp: number;
  averageScore: number;
  passedCount: number;
  failedCount: number;
  completeStudents: number;
  scores: Record<string, StudentScoreData>;
  teacherName?: string;
}

export interface GradeSubmissionStudentSnapshot {
  id: string;
  name: string;
  classId: string;
}

export interface GradeSubmissionItem {
  id: string;
  classId: string;
  className: string;
  semester: string;
  schoolYear: string;
  teacherName: string;
  teacherId?: string;
  teacherKey: string;
  teacherRoleTitle: string;
  headmasterName: string;
  kktp: number;
  targetSubjects: string[];
  totalStudents: number;
  passedStudents: number;
  failedStudents: number;
  overallAverage: number;
  teacherNote?: string;
  status: GradeSubmissionStatus;
  submittedAt: string;
  updatedAt: string;
  printedAt?: string;
  subjects: GradeSubmissionSubjectSnapshot[];
  studentSnapshots: GradeSubmissionStudentSnapshot[];
}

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

const LOCAL_STORAGE_KEY = 'sdit_grade_submissions_v1';
const FIRESTORE_COLLECTION = 'grade_submissions';

type GradeSubscriber = (items: GradeSubmissionItem[]) => void;
const gradeSubscribers = new Set<GradeSubscriber>();

function notifyGradeSubscribers(items: GradeSubmissionItem[]): void {
  gradeSubscribers.forEach((cb) => {
    try {
      cb(items);
    } catch (e) {
      console.warn('Error in grade submission subscriber callback:', e);
    }
  });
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

export function getLocalGradeSubmissions(): GradeSubmissionItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalGradeSubmissions(items: GradeSubmissionItem[]): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(items));
  } catch (err) {
    console.warn('Failed to save local grade submissions:', err);
  }
}

export function buildGradeSubmissionId(params: {
  schoolYear: string;
  semester: string;
  classId: string;
  teacherKey: string;
}): string {
  const cleanTp = (params.schoolYear || '2026-2027')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .toLowerCase();
  const cleanSem = (params.semester || 'Ganjil')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .toLowerCase();
  const cleanClass = (normalizeClassId(params.classId) || 'umum').toLowerCase();
  const cleanTeacher = (params.teacherKey || 'umum')
    .replace(/[^a-zA-Z0-9_]+/g, '_')
    .toLowerCase()
    .slice(0, 40);

  return `grade_${cleanTp}_${cleanSem}_${cleanClass}_${cleanTeacher}`;
}

export async function sendGradeSubmission(
  data: Omit<GradeSubmissionItem, 'id' | 'submittedAt' | 'updatedAt' | 'status'>
): Promise<GradeSubmissionItem> {
  void testConnectionOnce();
  const currentLocal = getLocalGradeSubmissions();
  const now = new Date().toISOString();

  const submissionId = buildGradeSubmissionId({
    schoolYear: data.schoolYear,
    semester: data.semester,
    classId: data.classId,
    teacherKey: data.teacherKey,
  });

  const existing = currentLocal.find((s) => s.id === submissionId);

  const targetSubmission: GradeSubmissionItem = {
    ...data,
    id: submissionId,
    status: existing?.status === 'telah_diprint' ? 'telah_diprint' : 'menunggu',
    submittedAt: existing?.submittedAt || now,
    updatedAt: now,
  };

  // Update local cache optimistically
  const updatedLocal = currentLocal.filter((s) => s.id !== submissionId);
  updatedLocal.unshift(targetSubmission);
  saveLocalGradeSubmissions(updatedLocal);
  notifyGradeSubscribers(updatedLocal);

  try {
    const docRef = doc(db, FIRESTORE_COLLECTION, submissionId);
    await setDoc(docRef, cleanObjectForFirestore(targetSubmission), { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_COLLECTION}/${submissionId}`);
  }

  return targetSubmission;
}

export function subscribeToGradeSubmissions(
  callback: (items: GradeSubmissionItem[]) => void
): () => void {
  void testConnectionOnce();
  gradeSubscribers.add(callback);
  callback(getLocalGradeSubmissions());

  try {
    const colRef = collection(db, FIRESTORE_COLLECTION);
    const q = query(colRef, orderBy('updatedAt', 'desc'));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const firestoreItems: GradeSubmissionItem[] = [];
        snapshot.forEach((docSnap) => {
          const item = docSnap.data() as GradeSubmissionItem;
          firestoreItems.push({
            ...item,
            id: docSnap.id,
          });
        });

        const localItems = getLocalGradeSubmissions();
        const mergedMap = new Map<string, GradeSubmissionItem>();
        localItems.forEach((item) => mergedMap.set(item.id, item));
        firestoreItems.forEach((item) => mergedMap.set(item.id, item));

        const mergedList = Array.from(mergedMap.values()).sort(
          (a, b) =>
            new Date(b.updatedAt || b.submittedAt).getTime() -
            new Date(a.updatedAt || a.submittedAt).getTime()
        );

        saveLocalGradeSubmissions(mergedList);
        notifyGradeSubscribers(mergedList);
      },
      (error) => {
        console.warn('Firestore grade submission listener warning:', error);
        callback(getLocalGradeSubmissions());
      }
    );

    return () => {
      gradeSubscribers.delete(callback);
      unsubscribe();
    };
  } catch (err) {
    console.warn('Failed to setup grade submissions listener:', err);
    return () => {
      gradeSubscribers.delete(callback);
    };
  }
}

export async function updateGradeSubmissionStatus(
  id: string,
  status: GradeSubmissionStatus,
  adminNote?: string
): Promise<void> {
  const previousLocal = getLocalGradeSubmissions();
  const currentLocal = previousLocal.map((item) => ({ ...item }));
  const target = currentLocal.find((s) => s.id === id);
  const now = new Date().toISOString();

  const updateData: Record<string, unknown> = {
    status,
    updatedAt: now,
    ...(status === 'telah_diprint' ? { printedAt: now } : {}),
    ...(status === 'menunggu' ? { printedAt: null } : {}),
  };
  if (adminNote !== undefined) {
    updateData.adminNote = adminNote;
  }

  if (target) {
    target.status = status;
    target.updatedAt = now;
    if (status === 'telah_diprint') {
      target.printedAt = now;
    } else if (status === 'menunggu') {
      delete target.printedAt;
    }
    saveLocalGradeSubmissions(currentLocal);
    notifyGradeSubscribers(currentLocal);
  }

  try {
    const docRef = doc(db, FIRESTORE_COLLECTION, id);
    await setDoc(docRef, cleanObjectForFirestore(updateData), { merge: true });
  } catch (err) {
    saveLocalGradeSubmissions(previousLocal);
    notifyGradeSubscribers(previousLocal);
    handleFirestoreError(err, OperationType.UPDATE, `${FIRESTORE_COLLECTION}/${id}`);
  }

  if (target && (status === 'telah_diprint' || status === 'revisi' || status === 'disetujui')) {
    try {
      const subjectLabel =
        target.targetSubjects.length === 1
          ? target.targetSubjects[0]
          : `${target.targetSubjects.length} Mapel`;
      await sendTeacherNotification({
        teacherName: target.teacherName || 'Guru Pengampu',
        teacherId: target.teacherId,
        type: status === 'telah_diprint' ? 'print' : status === 'revisi' ? 'revision' : 'approved',
        title:
          status === 'telah_diprint'
            ? `Daftar Nilai (${subjectLabel}) Sudah Dicetak TU`
            : status === 'revisi'
            ? `Revisi Daftar Nilai (${subjectLabel})`
            : `Daftar Nilai (${subjectLabel}) Disetujui`,
        message:
          status === 'telah_diprint'
            ? `Daftar Nilai ${target.className} (${subjectLabel}) telah selesai dicetak oleh Pak Zaki.`
            : status === 'revisi'
            ? `Pak Zaki meminta perbaikan Daftar Nilai ${target.className} (${subjectLabel}).${adminNote ? ` Catatan: "${adminNote}"` : ''}`
            : `Daftar Nilai ${target.className} (${subjectLabel}) telah disetujui.`,
        submissionId: target.id,
        className: target.className,
        subjectName: subjectLabel,
      });
    } catch {
      // Non-blocking notification
    }
  }
}

export async function deleteGradeSubmission(id: string): Promise<void> {
  const currentLocal = getLocalGradeSubmissions().filter((s) => s.id !== id);
  saveLocalGradeSubmissions(currentLocal);
  notifyGradeSubscribers(currentLocal);

  try {
    const docRef = doc(db, FIRESTORE_COLLECTION, id);
    await deleteDoc(docRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${FIRESTORE_COLLECTION}/${id}`);
  }
}

/**
 * Extracts subject score snapshots submitted by other teachers (e.g. Guru PAI / PJOK / Bahasa Inggris)
 * for the active class, semester, and school year so homeroom teachers can merge them into class recap.
 */
export function extractExternalSubjectDraftsForClass(params: {
  submissions: GradeSubmissionItem[];
  classId: string;
  semester: string;
  schoolYear: string;
  currentTeacherName?: string;
  currentTeacherKey?: string;
}): Record<
  string,
  {
    numChapters: number;
    scores: Record<string, StudentScoreData>;
    teacherName?: string;
  }
> {
  const targetClass = normalizeClassId(params.classId);
  const targetSem = (params.semester || '').trim().toLowerCase();
  const targetTp = (params.schoolYear || '').trim();
  const currentNormTeacher = normalizeTeacherIdentity(params.currentTeacherName || '');

  const result: Record<
    string,
    {
      numChapters: number;
      scores: Record<string, StudentScoreData>;
      teacherName?: string;
    }
  > = {};

  params.submissions.forEach((sub) => {
    if (normalizeClassId(sub.classId) !== targetClass) return;
    if ((sub.semester || '').trim().toLowerCase() !== targetSem) return;
    if ((sub.schoolYear || '').trim() !== targetTp) return;

    const isSameTeacher =
      (params.currentTeacherKey && sub.teacherKey === params.currentTeacherKey) ||
      (currentNormTeacher && normalizeTeacherIdentity(sub.teacherName) === currentNormTeacher);
    if (isSameTeacher) return;

    (sub.subjects || []).forEach((subj) => {
      const key = normalizeSubjectKey(subj.subjectName);
      if (!key) return;
      if (!result[key]) {
        result[key] = {
          numChapters: subj.numChapters || 4,
          scores: subj.scores || {},
          teacherName: subj.teacherName || sub.teacherName,
        };
      }
    });
  });

  return result;
}
