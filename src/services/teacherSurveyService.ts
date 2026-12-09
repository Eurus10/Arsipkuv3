import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { TeacherUser } from '../types';
import { getDeviceFriendlyName } from './tokenAuthService';
import { normalizeTeacherName } from './teacherStorage';

export const TEACHER_SURVEYS_COLLECTION = 'teacher_surveys';
const LOCAL_SURVEY_CACHE_KEY = 'sdit_teacher_surveys_cache_v1';
const SETTINGS_COLLECTION = 'settings';
const SURVEY_QUESTIONS_DOC_ID = 'teacher_survey_questions';
const LOCAL_QUESTIONS_CACHE_KEY = 'sdit_teacher_survey_questions_v1';

export type SurveyQuestionId =
  | 'q1Rating'
  | 'q2Rating'
  | 'q3Rating'
  | 'q4Rating'
  | 'q5Answer';

export type SurveyQuestionType = 'rating' | 'text';

export interface SurveyQuestionDef {
  id: SurveyQuestionId;
  type: SurveyQuestionType;
  shortLabel: string;
  question: string;
  placeholder?: string;
}

const LEGACY_FORMAL_Q1 = 'Seberapa mudah tampilan dan menu aplikasi ini digunakan?';
const LEGACY_FORMAL_Q2 = 'Seberapa membantu aplikasi ini untuk tugas harian Anda?';
const LEGACY_FORMAL_Q3 = 'Bagaimana kecepatan dan kelancaran aplikasi saat digunakan?';
const LEGACY_3Q_SUBTITLE =
  'Survei Perlindungan PaJek — Bantu jaga semangat & kelancaran aplikasi lewat 3 penilaian singkat.';

export const DEFAULT_TEACHER_SURVEY_QUESTIONS: SurveyQuestionDef[] = [
  {
    id: 'q1Rating',
    type: 'rating',
    shortLabel: 'Tampilan & Menu',
    question: 'Gimana nih tampilannya, gampang dipahami & nggak bikin bingung kan?',
  },
  {
    id: 'q2Rating',
    type: 'rating',
    shortLabel: 'Manfaat Kerja',
    question: 'Seberapa kebantu kerjaan Bapak/Ibu sehari-hari sejak pakai aplikasi ini?',
  },
  {
    id: 'q3Rating',
    type: 'rating',
    shortLabel: 'Kecepatan & Lancar',
    question: 'Waktu dibuka di HP atau laptop, udah sat-set dan lancar jaya belum?',
  },
  {
    id: 'q4Rating',
    type: 'rating',
    shortLabel: 'Update & Respon PaJek',
    question: 'Seberapa puas sama respon & pembaruan fitur dari PaJek sejauh ini?',
  },
  {
    id: 'q5Answer',
    type: 'text',
    shortLabel: 'Usulan Fitur PaJek',
    question: 'Kira-kira fitur apa lagi nih yang perlu PaJek tambah biar kerja makin santai?',
    placeholder:
      'Tulis santai aja, misal: tambah rekap nilai X, mode gelap, atau "Sudah mantap!"',
  },
];

export const TEACHER_SURVEY_QUESTIONS: SurveyQuestionDef[] = DEFAULT_TEACHER_SURVEY_QUESTIONS;

export interface SurveyConfig {
  title: string;
  subtitle: string;
  isMandatory?: boolean;
  questions: SurveyQuestionDef[];
}

export const DEFAULT_SURVEY_CONFIG: SurveyConfig = {
  title: 'SULINGJEK',
  subtitle:
    'Survei Perlindungan PaJek — Jawab santai 5 pertanyaan singkat biar aplikasi makin nyaman dipakai!',
  isMandatory: true,
  questions: DEFAULT_TEACHER_SURVEY_QUESTIONS,
};

export interface TeacherSurveyItem {
  id: string;
  teacherId: string;
  teacherName: string;
  normalizedName?: string;
  roleTitle?: string;
  q1Rating: number;
  q2Rating: number;
  q3Rating: number;
  q4Rating?: number;
  q5Answer?: string;
  averageRating: number;
  note?: string;
  deviceType?: 'mobile' | 'tablet' | 'desktop';
  submittedAt: string;
  updatedAt?: string;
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

export function sanitizeSurveyId(teacherId: string): string {
  const cleaned = String(teacherId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 100);
  return cleaned || 'unknown_teacher';
}

function readLocalSurveyCache(): Record<string, TeacherSurveyItem> {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return {};
  }
  try {
    const raw = localStorage.getItem(LOCAL_SURVEY_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalSurveyCacheItem(item: TeacherSurveyItem): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return;
  }
  try {
    const cache = readLocalSurveyCache();
    cache[item.id] = item;
    localStorage.setItem(LOCAL_SURVEY_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage errors
  }
}

function removeLocalSurveyCacheItem(surveyId: string): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return;
  }
  try {
    const cache = readLocalSurveyCache();
    delete cache[surveyId];
    localStorage.setItem(LOCAL_SURVEY_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage errors
  }
}

function clampRating(val: number): number {
  const rounded = Math.round(Number(val));
  if (Number.isNaN(rounded) || rounded < 1) return 1;
  if (rounded > 5) return 5;
  return rounded;
}

/**
 * Cek apakah guru (lintas HP maupun Laptop) sudah pernah mengisi survei.
 * Menggunakan teacher.id sebagai ID dokumen utama di Firestore agar tidak duplikat.
 */
export async function checkTeacherSurveyExists(
  teacher: Pick<TeacherUser, 'id' | 'name' | 'normalizedName'>
): Promise<TeacherSurveyItem | null> {
  if (!teacher?.id) return null;
  const surveyId = sanitizeSurveyId(teacher.id);
  const path = `${TEACHER_SURVEYS_COLLECTION}/${surveyId}`;

  await testConnectionOnce();

  try {
    const docSnap = await getDoc(doc(db, TEACHER_SURVEYS_COLLECTION, surveyId));
    if (docSnap.exists()) {
      const data = docSnap.data() as TeacherSurveyItem;
      writeLocalSurveyCacheItem(data);
      return data;
    }

    // Secondary check by normalizedName in case teacher ID was regenerated
    const norm = teacher.normalizedName || normalizeTeacherName(teacher.name);
    if (norm) {
      const q = query(
        collection(db, TEACHER_SURVEYS_COLLECTION),
        where('normalizedName', '==', norm),
        limit(1)
      );
      const qSnap = await getDocs(q);
      if (!qSnap.empty) {
        const matched = qSnap.docs[0].data() as TeacherSurveyItem;
        writeLocalSurveyCacheItem(matched);
        return matched;
      }
    }

    return null;
  } catch (error) {
    // Fallback to local cache only if network fails gracefully after logging
    const cached = readLocalSurveyCache()[surveyId];
    if (cached) return cached;
    try {
      handleFirestoreError(error, OperationType.GET, path);
    } catch {
      return null;
    }
  }
}

/**
 * Listener real-time untuk status survei guru yang sedang login.
 * Memastikan jika guru sudah mengisi di HP, halaman Laptop langsung mengetahui
 * tanpa memunculkan popup survei lagi.
 */
export function subscribeToTeacherSurveyStatus(
  teacher: Pick<TeacherUser, 'id' | 'name' | 'normalizedName'>,
  callback: (state: { checked: boolean; survey: TeacherSurveyItem | null }) => void
): () => void {
  if (!teacher?.id) {
    callback({ checked: true, survey: null });
    return () => {};
  }

  const surveyId = sanitizeSurveyId(teacher.id);
  const path = `${TEACHER_SURVEYS_COLLECTION}/${surveyId}`;
  const docRef = doc(db, TEACHER_SURVEYS_COLLECTION, surveyId);
  let active = true;

  void testConnectionOnce();

  const unsubscribe = onSnapshot(
    docRef,
    async (docSnap) => {
      if (!active) return;

      if (docSnap.exists()) {
        const item = docSnap.data() as TeacherSurveyItem;
        writeLocalSurveyCacheItem(item);
        callback({ checked: true, survey: item });
        return;
      }

      // Check secondary match by normalizedName once if doc by ID does not exist
      const norm = teacher.normalizedName || normalizeTeacherName(teacher.name);
      if (norm) {
        try {
          const q = query(
            collection(db, TEACHER_SURVEYS_COLLECTION),
            where('normalizedName', '==', norm),
            limit(1)
          );
          const qSnap = await getDocs(q);
          if (!active) return;
          if (!qSnap.empty) {
            const matched = qSnap.docs[0].data() as TeacherSurveyItem;
            writeLocalSurveyCacheItem(matched);
            callback({ checked: true, survey: matched });
            return;
          }
        } catch {
          // Ignore secondary check error and rely on primary doc check
        }
      }

      if (active) {
        removeLocalSurveyCacheItem(surveyId);
        callback({ checked: true, survey: null });
      }
    },
    (error) => {
      console.warn('[TeacherSurvey] Gagal memantau status survei:', error);
      const cached = readLocalSurveyCache()[surveyId] || null;
      if (active) {
        callback({ checked: true, survey: cached });
      }
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        // Error sudah tercatat terstruktur untuk diagnostik
      }
    }
  );

  return () => {
    active = false;
    unsubscribe();
  };
}

/**
 * Mengirim jawaban survei guru ke Firestore (1 dokumen per teacherId).
 * Mencegah duplikasi lintas perangkat.
 */
export async function submitTeacherSurvey(params: {
  teacher: TeacherUser;
  q1Rating: number;
  q2Rating: number;
  q3Rating: number;
  q4Rating?: number;
  q5Answer?: string;
  note?: string;
}): Promise<TeacherSurveyItem> {
  const { teacher } = params;
  if (!teacher?.id || !teacher?.name) {
    throw new Error('Identitas guru tidak ditemukan. Silakan login guru terlebih dahulu.');
  }

  const surveyId = sanitizeSurveyId(teacher.id);
  const path = `${TEACHER_SURVEYS_COLLECTION}/${surveyId}`;

  await testConnectionOnce();

  // Pastikan tidak mengirim ulang jika sudah ada di server (misalnya baru saja dikirim dari HP)
  const existing = await checkTeacherSurveyExists(teacher);
  if (existing) {
    return existing;
  }

  const q1 = clampRating(params.q1Rating);
  const q2 = clampRating(params.q2Rating);
  const q3 = clampRating(params.q3Rating);
  const q4 = clampRating(params.q4Rating ?? params.q3Rating);
  const cleanQ5Answer = (params.q5Answer || '').trim().slice(0, 1000);
  const averageRating = Number(((q1 + q2 + q3 + q4) / 4).toFixed(2));
  const cleanNote = (params.note || '').trim().slice(0, 1000);
  const cleanTeacherName = teacher.name.trim().slice(0, 120);
  const cleanNormalized = (
    teacher.normalizedName || normalizeTeacherName(teacher.name)
  )
    .trim()
    .slice(0, 120);
  const cleanRoleTitle = (teacher.roleTitle || 'Guru SDIT AL FIKRI')
    .trim()
    .slice(0, 120);

  const { deviceType } = getDeviceFriendlyName();
  const safeDeviceType: 'mobile' | 'tablet' | 'desktop' =
    deviceType === 'mobile' || deviceType === 'tablet' ? deviceType : 'desktop';

  const nowIso = new Date().toISOString();

  const payload: TeacherSurveyItem = {
    id: surveyId,
    teacherId: surveyId,
    teacherName: cleanTeacherName,
    normalizedName: cleanNormalized,
    roleTitle: cleanRoleTitle,
    q1Rating: q1,
    q2Rating: q2,
    q3Rating: q3,
    q4Rating: q4,
    q5Answer: cleanQ5Answer,
    averageRating,
    note: cleanNote,
    deviceType: safeDeviceType,
    submittedAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    await setDoc(doc(db, TEACHER_SURVEYS_COLLECTION, surveyId), payload);
    writeLocalSurveyCacheItem(payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Listener real-time seluruh hasil survei untuk Admin Dashboard.
 */
export function subscribeToAllTeacherSurveys(
  callback: (surveys: TeacherSurveyItem[]) => void,
  onError?: (err: Error) => void
): () => void {
  void testConnectionOnce();

  const q = query(
    collection(db, TEACHER_SURVEYS_COLLECTION),
    orderBy('submittedAt', 'desc'),
    limit(200)
  );

  const unsubscribe = onSnapshot(
    q,
    (snapshot) => {
      const items: TeacherSurveyItem[] = [];
      snapshot.forEach((docSnap) => {
        const item = docSnap.data() as TeacherSurveyItem;
        items.push(item);
        writeLocalSurveyCacheItem(item);
      });
      callback(items);
    },
    (error) => {
      console.warn('[TeacherSurvey] Listener Admin error:', error);
      const cached = Object.values(readLocalSurveyCache()).sort((a, b) =>
        (b.submittedAt || '').localeCompare(a.submittedAt || '')
      );
      callback(cached);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
      try {
        handleFirestoreError(error, OperationType.LIST, TEACHER_SURVEYS_COLLECTION);
      } catch {
        // Error sudah tercatat terstruktur untuk diagnostik
      }
    }
  );

  return unsubscribe;
}

/**
 * Menghapus / mereset data survei guru tertentu (Khusus Admin).
 */
export async function deleteTeacherSurvey(surveyId: string): Promise<void> {
  const safeId = sanitizeSurveyId(surveyId);
  const path = `${TEACHER_SURVEYS_COLLECTION}/${safeId}`;
  try {
    await deleteDoc(doc(db, TEACHER_SURVEYS_COLLECTION, safeId));
    removeLocalSurveyCacheItem(safeId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function resetAllTeacherSurveys(): Promise<number> {
  await testConnectionOnce();
  try {
    const snapshot = await getDocs(collection(db, TEACHER_SURVEYS_COLLECTION));
    let deletedCount = 0;
    const docs = snapshot.docs;
    for (let i = 0; i < docs.length; i += 400) {
      const chunk = docs.slice(i, i + 400);
      const batch = writeBatch(db);
      chunk.forEach((docSnap) => {
        batch.delete(docSnap.ref);
        deletedCount++;
      });
      await batch.commit();
    }
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(LOCAL_SURVEY_CACHE_KEY);
      } catch {
        // Ignore storage errors
      }
    }
    return deletedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, TEACHER_SURVEYS_COLLECTION);
  }
}

function sanitizeQuestionsList(input?: Partial<SurveyQuestionDef>[]): SurveyQuestionDef[] {
  const legacyDefaultsMap: Record<string, string> = {
    q1Rating: LEGACY_FORMAL_Q1,
    q2Rating: LEGACY_FORMAL_Q2,
    q3Rating: LEGACY_FORMAL_Q3,
  };

  return DEFAULT_TEACHER_SURVEY_QUESTIONS.map((def, idx) => {
    const candidate = Array.isArray(input)
      ? input.find((item) => item?.id === def.id) || input[idx]
      : undefined;

    const rawQuestion = String(candidate?.question || '').trim().slice(0, 240);
    const isLegacyUntouched =
      !rawQuestion || rawQuestion === legacyDefaultsMap[def.id];

    const rawShortLabel = String(candidate?.shortLabel || '').trim().slice(0, 50);
    const useNewDefaultLabel = isLegacyUntouched || !rawShortLabel;

    return {
      id: def.id,
      type: def.type,
      shortLabel: useNewDefaultLabel ? def.shortLabel : rawShortLabel,
      question: isLegacyUntouched ? def.question : rawQuestion,
      ...(def.placeholder
        ? {
            placeholder:
              String(candidate?.placeholder || '').trim().slice(0, 160) ||
              def.placeholder,
          }
        : {}),
    };
  });
}

function sanitizeSurveyConfig(input?: Partial<SurveyConfig> | Partial<SurveyQuestionDef>[]): SurveyConfig {
  if (Array.isArray(input)) {
    return {
      title: DEFAULT_SURVEY_CONFIG.title,
      subtitle: DEFAULT_SURVEY_CONFIG.subtitle,
      isMandatory: true,
      questions: sanitizeQuestionsList(input),
    };
  }
  const title =
    String(input?.title || '').trim().slice(0, 60) || DEFAULT_SURVEY_CONFIG.title;
  const rawSubtitle = String(input?.subtitle || '').trim().slice(0, 200);
  const subtitle =
    !rawSubtitle || rawSubtitle === LEGACY_3Q_SUBTITLE
      ? DEFAULT_SURVEY_CONFIG.subtitle
      : rawSubtitle;
  const isMandatory =
    typeof input?.isMandatory === 'boolean' ? input.isMandatory : true;
  const questions = sanitizeQuestionsList(input?.questions);
  return { title, subtitle, isMandatory, questions };
}

export function getCachedSurveyConfig(): SurveyConfig {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return DEFAULT_SURVEY_CONFIG;
  }
  try {
    const raw = localStorage.getItem(LOCAL_QUESTIONS_CACHE_KEY);
    if (!raw) return DEFAULT_SURVEY_CONFIG;
    const parsed = JSON.parse(raw);
    return sanitizeSurveyConfig(parsed);
  } catch {
    return DEFAULT_SURVEY_CONFIG;
  }
}

export function getCachedSurveyQuestions(): SurveyQuestionDef[] {
  return getCachedSurveyConfig().questions;
}

function writeCachedSurveyConfig(config: SurveyConfig): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_QUESTIONS_CACHE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Listener real-time konfigurasi judul, subjudul & 3 pertanyaan survei (Sulingjek).
 */
export function subscribeToSurveyConfig(
  callback: (config: SurveyConfig) => void
): () => void {
  callback(getCachedSurveyConfig());
  void testConnectionOnce();

  const docRef = doc(db, SETTINGS_COLLECTION, SURVEY_QUESTIONS_DOC_ID);
  const path = `${SETTINGS_COLLECTION}/${SURVEY_QUESTIONS_DOC_ID}`;

  const unsubscribe = onSnapshot(
    docRef,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as Partial<SurveyConfig>;
        const normalized = sanitizeSurveyConfig(data);
        writeCachedSurveyConfig(normalized);
        callback(normalized);
      } else {
        callback(getCachedSurveyConfig());
      }
    },
    (error) => {
      console.warn('[TeacherSurvey] Gagal memantau pengaturan survei:', error);
      callback(getCachedSurveyConfig());
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        // Logged structurally
      }
    }
  );

  return unsubscribe;
}

export function subscribeToSurveyQuestions(
  callback: (questions: SurveyQuestionDef[]) => void
): () => void {
  return subscribeToSurveyConfig((cfg) => callback(cfg.questions));
}

export async function saveSurveyConfig(config: SurveyConfig): Promise<SurveyConfig> {
  await testConnectionOnce();
  const normalized = sanitizeSurveyConfig(config);
  const path = `${SETTINGS_COLLECTION}/${SURVEY_QUESTIONS_DOC_ID}`;
  const payload = {
    title: normalized.title,
    subtitle: normalized.subtitle,
    isMandatory: normalized.isMandatory !== false,
    questions: normalized.questions,
    updatedAt: new Date().toISOString(),
  };

  writeCachedSurveyConfig(normalized);

  try {
    await setDoc(doc(db, SETTINGS_COLLECTION, SURVEY_QUESTIONS_DOC_ID), payload, {
      merge: true,
    });
    return normalized;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function resetSurveyConfig(): Promise<SurveyConfig> {
  return saveSurveyConfig(DEFAULT_SURVEY_CONFIG);
}

/**
 * Menyimpan perubahan 3 pertanyaan survei oleh Admin ke Firestore.
 */
export async function saveSurveyQuestions(
  questions: SurveyQuestionDef[]
): Promise<SurveyQuestionDef[]> {
  const current = getCachedSurveyConfig();
  const saved = await saveSurveyConfig({
    ...current,
    questions,
  });
  return saved.questions;
}

export async function resetSurveyQuestions(): Promise<SurveyQuestionDef[]> {
  const saved = await resetSurveyConfig();
  return saved.questions;
}

