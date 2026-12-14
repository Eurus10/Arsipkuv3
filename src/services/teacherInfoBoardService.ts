import {
  doc,
  getDocFromServer,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { auth, db } from './firebase';

const SETTINGS_COLLECTION = 'settings';
const INFO_BOARD_DOC_ID = 'teacher_info_board';
const LOCAL_CACHE_KEY = 'sdit_teacher_info_board_v1';
const SESSION_SEEN_KEY = 'sdit_info_board_seen_session_v1';
const DAILY_SEEN_KEY = 'sdit_info_board_seen_daily_v1';

export type InfoBoardFrequency = 'per_session' | 'daily' | 'every_refresh';

export interface TeacherInfoBoardConfig {
  enabled: boolean;
  badgeText: string;
  title: string;
  subtitle: string;
  highlightText: string;
  points: string[];
  requireAcknowledgeCheckbox: boolean;
  acknowledgeLabel: string;
  buttonLabel: string;
  frequency: InfoBoardFrequency;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_TEACHER_INFO_BOARD_CONFIG: TeacherInfoBoardConfig = {
  enabled: true,
  badgeText: 'HIMBAUAN PENTING • BACA SEBELUM BEKERJA',
  title: 'Web Ini Alat Bantu, Wajib Download Arsip Sendiri',
  subtitle:
    'Pengingat penting untuk seluruh Guru pengguna Arsipku (HP maupun Laptop)',
  highlightText:
    'Portal Arsipku — khususnya Generator Analisis Soal & Rapor — hanya berfungsi sebagai tools (alat bantu kerja), BUKAN tempat penyimpanan arsip pribadi jangka panjang. Setiap selesai mengolah data, Bapak/Ibu WAJIB mengunduh (.xlsx / .docx) dan menyimpannya di HP, Laptop, atau Google Drive pribadi.',
  points: [
    'Setelah selesai mengisi Generator Analisis Soal atau Rapor, segera klik tombol Download Excel / Word agar file tersimpan aman di perangkat Anda.',
    'Jangan mengandalkan data sementara di browser atau mengira arsip otomatis aman tersimpan permanen di akun Admin.',
    'Data browser bisa hilang sewaktu-waktu saat ganti perangkat (HP/Laptop), hapus cache, atau pembersihan sistem berkala.',
    'Fitur "Kirim ke Admin" hanya digunakan untuk antrean cetak/setoran resmi ke panitia — tetap simpan salinan pribadi Anda sendiri.',
  ],
  requireAcknowledgeCheckbox: false,
  acknowledgeLabel:
    'Saya memahami bahwa web ini hanya alat bantu dan saya akan selalu mengunduh arsip saya sendiri.',
  buttonLabel: 'Saya Mengerti, Lanjutkan',
  frequency: 'per_session',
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

export function sanitizeTeacherInfoBoardConfig(
  input?: Partial<TeacherInfoBoardConfig> | null
): TeacherInfoBoardConfig {
  const validFrequencies: InfoBoardFrequency[] = [
    'per_session',
    'daily',
    'every_refresh',
  ];
  const frequency: InfoBoardFrequency =
    input?.frequency && validFrequencies.includes(input.frequency)
      ? input.frequency
      : DEFAULT_TEACHER_INFO_BOARD_CONFIG.frequency;

  const rawPoints = Array.isArray(input?.points)
    ? input.points
        .map((p) => String(p || '').trim().slice(0, 320))
        .filter(Boolean)
        .slice(0, 8)
    : DEFAULT_TEACHER_INFO_BOARD_CONFIG.points;

  return {
    enabled:
      typeof input?.enabled === 'boolean'
        ? input.enabled
        : DEFAULT_TEACHER_INFO_BOARD_CONFIG.enabled,
    badgeText:
      String(input?.badgeText || '').trim().slice(0, 80) ||
      DEFAULT_TEACHER_INFO_BOARD_CONFIG.badgeText,
    title:
      String(input?.title || '').trim().slice(0, 120) ||
      DEFAULT_TEACHER_INFO_BOARD_CONFIG.title,
    subtitle:
      String(input?.subtitle || '').trim().slice(0, 200) ||
      DEFAULT_TEACHER_INFO_BOARD_CONFIG.subtitle,
    highlightText:
      String(input?.highlightText || '').trim().slice(0, 600) ||
      DEFAULT_TEACHER_INFO_BOARD_CONFIG.highlightText,
    points:
      rawPoints.length > 0
        ? rawPoints
        : DEFAULT_TEACHER_INFO_BOARD_CONFIG.points,
    requireAcknowledgeCheckbox:
      typeof input?.requireAcknowledgeCheckbox === 'boolean'
        ? input.requireAcknowledgeCheckbox
        : DEFAULT_TEACHER_INFO_BOARD_CONFIG.requireAcknowledgeCheckbox,
    acknowledgeLabel:
      String(input?.acknowledgeLabel || '').trim().slice(0, 200) ||
      DEFAULT_TEACHER_INFO_BOARD_CONFIG.acknowledgeLabel,
    buttonLabel:
      String(input?.buttonLabel || '').trim().slice(0, 60) ||
      DEFAULT_TEACHER_INFO_BOARD_CONFIG.buttonLabel,
    frequency,
    updatedAt: input?.updatedAt ? String(input.updatedAt) : undefined,
    updatedBy: input?.updatedBy ? String(input.updatedBy) : undefined,
  };
}

export function getCachedTeacherInfoBoardConfig(): TeacherInfoBoardConfig {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return DEFAULT_TEACHER_INFO_BOARD_CONFIG;
  }
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return DEFAULT_TEACHER_INFO_BOARD_CONFIG;
    return sanitizeTeacherInfoBoardConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_TEACHER_INFO_BOARD_CONFIG;
  }
}

function writeCachedTeacherInfoBoardConfig(config: TeacherInfoBoardConfig): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function subscribeToTeacherInfoBoardConfig(
  callback: (config: TeacherInfoBoardConfig) => void
): () => void {
  callback(getCachedTeacherInfoBoardConfig());
  void testConnectionOnce();

  const docRef = doc(db, SETTINGS_COLLECTION, INFO_BOARD_DOC_ID);
  const path = `${SETTINGS_COLLECTION}/${INFO_BOARD_DOC_ID}`;

  const unsubscribe = onSnapshot(
    docRef,
    (snap) => {
      if (snap.exists()) {
        const normalized = sanitizeTeacherInfoBoardConfig(
          snap.data() as Partial<TeacherInfoBoardConfig>
        );
        writeCachedTeacherInfoBoardConfig(normalized);
        callback(normalized);
      } else {
        callback(getCachedTeacherInfoBoardConfig());
      }
    },
    (error) => {
      console.warn('[TeacherInfoBoard] Gagal memantau papan informasi:', error);
      callback(getCachedTeacherInfoBoardConfig());
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        // Logged structurally
      }
    }
  );

  return unsubscribe;
}

export async function saveTeacherInfoBoardConfig(
  config: TeacherInfoBoardConfig,
  updatedBy = 'Admin'
): Promise<TeacherInfoBoardConfig> {
  await testConnectionOnce();
  const normalized = sanitizeTeacherInfoBoardConfig({
    ...config,
    updatedAt: new Date().toISOString(),
    updatedBy,
  });
  const path = `${SETTINGS_COLLECTION}/${INFO_BOARD_DOC_ID}`;

  writeCachedTeacherInfoBoardConfig(normalized);

  try {
    await setDoc(doc(db, SETTINGS_COLLECTION, INFO_BOARD_DOC_ID), normalized, {
      merge: true,
    });
    return normalized;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function resetTeacherInfoBoardConfig(): Promise<TeacherInfoBoardConfig> {
  return saveTeacherInfoBoardConfig(DEFAULT_TEACHER_INFO_BOARD_CONFIG, 'Admin');
}

function getLocalDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getRevisionToken(config: TeacherInfoBoardConfig): string {
  return config.updatedAt || 'default';
}

export function shouldShowInfoBoardThisVisit(
  config: TeacherInfoBoardConfig
): boolean {
  if (!config.enabled) return false;
  if (typeof window === 'undefined') return false;

  const rev = getRevisionToken(config);

  if (config.frequency === 'every_refresh') {
    return true;
  }

  if (config.frequency === 'daily') {
    try {
      const expected = `${getLocalDateKey()}|${rev}`;
      return localStorage.getItem(DAILY_SEEN_KEY) !== expected;
    } catch {
      return true;
    }
  }

  // Default: 'per_session'
  try {
    return sessionStorage.getItem(SESSION_SEEN_KEY) !== rev;
  } catch {
    return true;
  }
}

export function markInfoBoardSeen(config: TeacherInfoBoardConfig): void {
  if (typeof window === 'undefined') return;
  const rev = getRevisionToken(config);

  try {
    sessionStorage.setItem(SESSION_SEEN_KEY, rev);
  } catch {
    // Ignore storage errors
  }

  if (config.frequency === 'daily') {
    try {
      localStorage.setItem(DAILY_SEEN_KEY, `${getLocalDateKey()}|${rev}`);
    } catch {
      // Ignore storage errors
    }
  }
}

export function clearLocalInfoBoardSeen(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(SESSION_SEEN_KEY);
    localStorage.removeItem(DAILY_SEEN_KEY);
  } catch {
    // Ignore storage errors
  }
}
