import { doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { TeacherProfileData } from '../types';

const TEACHER_PROFILE_CACHE_PREFIX = 'sdit_af_teacher_profile_v1_';
const MAX_PHOTO_DATA_URL_LENGTH = 115000;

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
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }>;
  };
}

function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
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
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function sanitizeTeacherDocId(teacherId: string): string {
  return String(teacherId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '_');
}

function getCacheKey(teacherId: string): string {
  return `${TEACHER_PROFILE_CACHE_PREFIX}${sanitizeTeacherDocId(teacherId)}`;
}

export function getCachedTeacherProfile(teacherId: string): TeacherProfileData | null {
  if (typeof window === 'undefined' || !teacherId) return null;
  try {
    const raw = window.localStorage.getItem(getCacheKey(teacherId));
    if (!raw) return null;
    return JSON.parse(raw) as TeacherProfileData;
  } catch {
    return null;
  }
}

export function saveCachedTeacherProfile(profile: TeacherProfileData): void {
  if (typeof window === 'undefined' || !profile?.id) return;
  try {
    window.localStorage.setItem(getCacheKey(profile.id), JSON.stringify(profile));
  } catch {
    // Abaikan jika quota storage penuh
  }
}

export async function getTeacherProfile(teacherId: string): Promise<TeacherProfileData | null> {
  const safeId = sanitizeTeacherDocId(teacherId);
  if (!safeId) return null;

  const cached = getCacheKey(safeId) ? getCachedTeacherProfile(safeId) : null;
  const path = `teacher_profiles/${safeId}`;

  try {
    const snap = await getDoc(doc(db, 'teacher_profiles', safeId));
    if (!snap.exists()) return cached;
    const data = snap.data() as TeacherProfileData;
    saveCachedTeacherProfile(data);
    return data;
  } catch (error) {
    console.warn('[TeacherProfile] Gagal mengambil profil dari server, pakai cache lokal:', error);
    return cached;
  }
}

export function subscribeToTeacherProfile(
  teacherId: string,
  onUpdate: (profile: TeacherProfileData | null) => void,
): () => void {
  const safeId = sanitizeTeacherDocId(teacherId);
  if (!safeId) {
    onUpdate(null);
    return () => {};
  }

  const cached = getCachedTeacherProfile(safeId);
  if (cached) {
    onUpdate(cached);
  }

  const path = `teacher_profiles/${safeId}`;
  return onSnapshot(
    doc(db, 'teacher_profiles', safeId),
    (snapshot) => {
      if (!snapshot.exists()) {
        onUpdate(cached);
        return;
      }
      const data = snapshot.data() as TeacherProfileData;
      saveCachedTeacherProfile(data);
      onUpdate(data);
    },
    (error) => {
      console.warn(`[TeacherProfile] Listener warning (${path}):`, error);
    },
  );
}

export async function saveTeacherProfile(
  teacherId: string,
  input: Omit<TeacherProfileData, 'id' | 'updatedAt'>,
): Promise<TeacherProfileData> {
  const safeId = sanitizeTeacherDocId(teacherId);
  if (!safeId) {
    throw new Error('ID guru tidak ditemukan.');
  }

  const cleanPhotoUrl = (input.photoUrl || '').trim();
  if (cleanPhotoUrl.length > MAX_PHOTO_DATA_URL_LENGTH) {
    throw new Error('Ukuran foto terlalu besar. Coba pilih foto lain yang lebih ringan ya.');
  }

  const cached = getCachedTeacherProfile(safeId);
  const nextFields = {
    id: safeId,
    nickname: (input.nickname || '').trim().slice(0, 60),
    roleTitle: (input.roleTitle || '').trim().slice(0, 80),
    phone: (input.phone || '').trim().slice(0, 32),
    email: (input.email || '').trim().slice(0, 120),
    subjectsNote: (input.subjectsNote || '').trim().slice(0, 140),
    bio: (input.bio || '').trim().slice(0, 300),
    photoUrl: cleanPhotoUrl,
  };

  if (
    cached &&
    cached.nickname === nextFields.nickname &&
    cached.roleTitle === nextFields.roleTitle &&
    cached.phone === nextFields.phone &&
    cached.email === nextFields.email &&
    cached.subjectsNote === nextFields.subjectsNote &&
    cached.bio === nextFields.bio &&
    cached.photoUrl === nextFields.photoUrl
  ) {
    return cached;
  }

  const payload: TeacherProfileData = {
    ...nextFields,
    updatedAt: new Date().toISOString(),
  };

  saveCachedTeacherProfile(payload);

  const path = `teacher_profiles/${safeId}`;
  try {
    await setDoc(doc(db, 'teacher_profiles', safeId), payload, { merge: true });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Potong tengah (square crop) & kompres foto profil guru menjadi <= 240x240px
 * agar ringan disimpan di server dan langsung muncul tanpa lemot.
 */
export async function processTeacherProfilePhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File yang dipilih harus berupa gambar (JPG, PNG, atau WebP).');
  }

  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Ukuran file foto maksimal 8 MB ya. Pilih foto yang lebih kecil.');
  }

  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Gambar gagal dibaca. Coba pilih foto lain.'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Gagal membuka file gambar.'));
    reader.readAsDataURL(file);
  });

  const targetSize = 240;
  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pengolahan gambar.');
  }

  const sourceSide = Math.min(image.naturalWidth || image.width, image.naturalHeight || image.height);
  const sx = Math.max(0, Math.floor(((image.naturalWidth || image.width) - sourceSide) / 2));
  const sy = Math.max(0, Math.floor(((image.naturalHeight || image.height) - sourceSide) / 2));

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetSize, targetSize);
  ctx.drawImage(image, sx, sy, sourceSide, sourceSide, 0, 0, targetSize, targetSize);

  const candidates = [
    canvas.toDataURL('image/webp', 0.82),
    canvas.toDataURL('image/jpeg', 0.8),
    canvas.toDataURL('image/jpeg', 0.64),
    canvas.toDataURL('image/jpeg', 0.48),
  ];

  const valid = candidates.find((url) => url.startsWith('data:image/') && url.length <= MAX_PHOTO_DATA_URL_LENGTH);
  if (!valid) {
    throw new Error('Foto masih terlalu padat setelah dikompres. Coba pakai foto lain yang lebih sederhana ya.');
  }

  return valid;
}
