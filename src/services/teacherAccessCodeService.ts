import {
  doc,
  getDocFromServer,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { auth, db } from './firebase';

const SETTINGS_COLLECTION = 'settings';
const ACCESS_CODE_DOC_ID = 'teacher_access_code';
const LOCAL_CACHE_KEY = 'sdit_teacher_access_code_v1';

export interface TeacherAccessCodeConfig {
  enabled: boolean;
  accessCode: string;
  hint: string;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_TEACHER_ACCESS_CODE_CONFIG: TeacherAccessCodeConfig = {
  enabled: true,
  accessCode: 'ALFIKRI',
  hint: 'Tanyakan Kode Sekolah ke Admin atau grup WhatsApp guru jika belum tahu.',
};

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

export function normalizeSchoolAccessCode(value: string): string {
  return String(value || '')
    .trim()
    .replace(/\s+/g, '')
    .toUpperCase();
}

export function sanitizeTeacherAccessCodeConfig(
  input?: Partial<TeacherAccessCodeConfig> | null
): TeacherAccessCodeConfig {
  const cleanedCode = normalizeSchoolAccessCode(
    input?.accessCode || DEFAULT_TEACHER_ACCESS_CODE_CONFIG.accessCode
  ).slice(0, 32);

  return {
    enabled:
      typeof input?.enabled === 'boolean'
        ? input.enabled
        : DEFAULT_TEACHER_ACCESS_CODE_CONFIG.enabled,
    accessCode: cleanedCode || DEFAULT_TEACHER_ACCESS_CODE_CONFIG.accessCode,
    hint:
      String(input?.hint || '').trim().slice(0, 200) ||
      DEFAULT_TEACHER_ACCESS_CODE_CONFIG.hint,
    updatedAt: input?.updatedAt ? String(input.updatedAt) : undefined,
    updatedBy: input?.updatedBy ? String(input.updatedBy) : undefined,
  };
}

export function getCachedTeacherAccessCodeConfig(): TeacherAccessCodeConfig {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return DEFAULT_TEACHER_ACCESS_CODE_CONFIG;
  }
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return DEFAULT_TEACHER_ACCESS_CODE_CONFIG;
    return sanitizeTeacherAccessCodeConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_TEACHER_ACCESS_CODE_CONFIG;
  }
}

function writeCachedTeacherAccessCodeConfig(
  config: TeacherAccessCodeConfig
): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function subscribeToTeacherAccessCodeConfig(
  callback: (config: TeacherAccessCodeConfig) => void
): () => void {
  callback(getCachedTeacherAccessCodeConfig());

  const docRef = doc(db, SETTINGS_COLLECTION, ACCESS_CODE_DOC_ID);
  const path = `${SETTINGS_COLLECTION}/${ACCESS_CODE_DOC_ID}`;

  return onSnapshot(
    docRef,
    (snap) => {
      if (snap.exists()) {
        const normalized = sanitizeTeacherAccessCodeConfig(
          snap.data() as Partial<TeacherAccessCodeConfig>
        );
        writeCachedTeacherAccessCodeConfig(normalized);
        callback(normalized);
      } else {
        callback(getCachedTeacherAccessCodeConfig());
      }
    },
    (error) => {
      console.warn('[TeacherAccessCode] Gagal memantau pengaturan kode sekolah:', error);
      callback(getCachedTeacherAccessCodeConfig());
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        // Logged structurally
      }
    }
  );
}

export async function fetchLatestTeacherAccessCodeConfig(): Promise<TeacherAccessCodeConfig> {
  const docRef = doc(db, SETTINGS_COLLECTION, ACCESS_CODE_DOC_ID);
  try {
    const snap = await getDocFromServer(docRef);
    if (snap.exists()) {
      const normalized = sanitizeTeacherAccessCodeConfig(
        snap.data() as Partial<TeacherAccessCodeConfig>
      );
      writeCachedTeacherAccessCodeConfig(normalized);
      return normalized;
    }
  } catch {
    // Fall back to cached config if offline or not yet seeded
  }
  return getCachedTeacherAccessCodeConfig();
}

export async function saveTeacherAccessCodeConfig(
  config: Partial<TeacherAccessCodeConfig>,
  updatedBy = 'Admin'
): Promise<TeacherAccessCodeConfig> {
  const normalized = sanitizeTeacherAccessCodeConfig({
    ...config,
    updatedAt: new Date().toISOString(),
    updatedBy,
  });
  const path = `${SETTINGS_COLLECTION}/${ACCESS_CODE_DOC_ID}`;

  writeCachedTeacherAccessCodeConfig(normalized);

  try {
    await setDoc(doc(db, SETTINGS_COLLECTION, ACCESS_CODE_DOC_ID), normalized, {
      merge: true,
    });
    return normalized;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function verifyTeacherSchoolAccessCode(
  inputCode: string
): Promise<{ valid: boolean; message?: string }> {
  const config = await fetchLatestTeacherAccessCodeConfig();
  if (!config.enabled) {
    return { valid: true };
  }

  const normalizedInput = normalizeSchoolAccessCode(inputCode);
  if (!normalizedInput) {
    return {
      valid: false,
      message: 'Harap masukkan Kode Sekolah terlebih dahulu.',
    };
  }

  if (normalizedInput !== config.accessCode) {
    return {
      valid: false,
      message:
        'Kode Sekolah belum sesuai. Periksa huruf/angkanya atau tanyakan ke Admin sekolah.',
    };
  }

  return { valid: true };
}
