import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  getDocs,
} from 'firebase/firestore';
import { db } from './firebase';
import { GrafikKehadiranRow } from './administrasiExcelService';
import { sendTeacherNotification } from './teacherNotificationService';

export type AttendanceSubmissionStatus = 'menunggu' | 'telah_diprint' | 'disetujui' | 'revisi';

export interface AttendanceSubmissionItem {
  id: string;
  classId: string;
  className: string;
  schoolYear: string;
  periodType: 'month' | 'semester' | 'year';
  periodLabel: string;
  selectedMonth?: string;
  selectedYear?: string;
  teacherName: string;
  teacherId?: string;
  teacherRoleTitle?: string;
  headmasterName?: string;
  effectiveDays: number;
  totalStudents: number;
  totalH: number;
  totalS: number;
  totalI: number;
  totalA: number;
  attendanceRate: number; // e.g. 98.5
  status: AttendanceSubmissionStatus;
  adminNote?: string;
  teacherNote?: string;
  submittedAt: string;
  updatedAt: string;
  printedAt?: string;
  matrixData?: Record<
    string,
    { effectiveDays?: number; sakit?: number | string; izin?: number | string; alpha?: number | string }
  >;
  rows?: GrafikKehadiranRow[];
}

const LOCAL_STORAGE_KEY = 'sdit_attendance_submissions_v1';
const FIRESTORE_COLLECTION = 'attendance_submissions';

type AttendanceSubscriber = (items: AttendanceSubmissionItem[]) => void;
const attendanceSubscribers = new Set<AttendanceSubscriber>();

function notifyAttendanceSubscribers(items: AttendanceSubmissionItem[]): void {
  attendanceSubscribers.forEach((cb) => {
    try {
      cb(items);
    } catch (e) {
      console.warn('Error in attendance subscriber callback:', e);
    }
  });
}

function cleanObjectForFirestore(obj: any): any {
  if (obj === null || obj === undefined) return null;
  if (Array.isArray(obj)) return obj.map(cleanObjectForFirestore);
  if (typeof obj === 'object') {
    const cleaned: Record<string, any> = {};
    for (const key of Object.keys(obj)) {
      const val = obj[key];
      if (val !== undefined) {
        cleaned[key] = cleanObjectForFirestore(val);
      }
    }
    return cleaned;
  }
  return obj;
}

export function getLocalAttendanceSubmissions(): AttendanceSubmissionItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('Failed to get local attendance submissions:', err);
    return [];
  }
}

export function saveLocalAttendanceSubmissions(items: AttendanceSubmissionItem[]): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(items));
  } catch (err) {
    console.error('Failed to save local attendance submissions:', err);
  }
}

/**
 * Send attendance submission to Pak Zaki (Admin)
 * Uses smart deterministic matching to prevent duplicate documents.
 */
export async function sendAttendanceSubmission(
  data: Omit<AttendanceSubmissionItem, 'id' | 'submittedAt' | 'updatedAt' | 'status'>
): Promise<AttendanceSubmissionItem> {
  const currentLocal = getLocalAttendanceSubmissions();
  const now = new Date().toISOString();

  // Create deterministic ID based on class + period
  const cleanClass = (data.classId || '1A').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  const cleanPeriod = (data.periodLabel || 'Bulanan').replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
  const deterministicId = `abs_${cleanClass}_${cleanPeriod}`;

  const existing = currentLocal.find(
    (s) =>
      s.id === deterministicId ||
      (s.classId === data.classId &&
        s.periodLabel === data.periodLabel &&
        s.schoolYear === data.schoolYear)
  );

  const submissionId = existing ? existing.id : deterministicId;

  const targetSubmission: AttendanceSubmissionItem = {
    ...data,
    id: submissionId,
    status: existing?.status === 'telah_diprint' ? 'telah_diprint' : 'menunggu',
    submittedAt: existing?.submittedAt || now,
    updatedAt: now,
  };

  // 1. Update localStorage
  const updatedLocal = currentLocal.filter((s) => s.id !== submissionId);
  updatedLocal.unshift(targetSubmission);
  saveLocalAttendanceSubmissions(updatedLocal);

  // 2. Sync to Firestore
  try {
    const docRef = doc(db, FIRESTORE_COLLECTION, submissionId);
    await setDoc(docRef, cleanObjectForFirestore(targetSubmission), { merge: true });
  } catch (err) {
    console.warn('Firestore attendance sync error (saved locally):', err);
  }

  return targetSubmission;
}

/**
 * Subscribe to attendance submissions list
 */
export function subscribeToAttendanceSubmissions(
  callback: (items: AttendanceSubmissionItem[]) => void
): () => void {
  attendanceSubscribers.add(callback);
  // Initial immediate local delivery
  callback(getLocalAttendanceSubmissions());

  try {
    const colRef = collection(db, FIRESTORE_COLLECTION);
    const q = query(colRef, orderBy('updatedAt', 'desc'));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const firestoreItems: AttendanceSubmissionItem[] = [];
        snapshot.forEach((docSnap) => {
          const item = docSnap.data() as AttendanceSubmissionItem;
          firestoreItems.push({
            ...item,
            id: docSnap.id,
          });
        });

        // Merge with local fallback
        const localItems = getLocalAttendanceSubmissions();
        const mergedMap = new Map<string, AttendanceSubmissionItem>();

        localItems.forEach((item) => mergedMap.set(item.id, item));
        firestoreItems.forEach((item) => mergedMap.set(item.id, item));

        const mergedList = Array.from(mergedMap.values()).sort(
          (a, b) => new Date(b.updatedAt || b.submittedAt).getTime() - new Date(a.updatedAt || a.submittedAt).getTime()
        );

        saveLocalAttendanceSubmissions(mergedList);
        notifyAttendanceSubscribers(mergedList);
      },
      (err) => {
        console.warn('Firestore attendance subscription warning:', err);
        callback(getLocalAttendanceSubmissions());
      }
    );

    return () => {
      attendanceSubscribers.delete(callback);
      unsubscribe();
    };
  } catch (err) {
    console.error('Failed to setup attendance submissions listener:', err);
    return () => {
      attendanceSubscribers.delete(callback);
    };
  }
}

/**
 * Update attendance submission status (e.g. telah_diprint, disetujui, revisi)
 */
export async function updateAttendanceSubmissionStatus(
  id: string,
  status: AttendanceSubmissionStatus,
  adminNote?: string
): Promise<void> {
  const previousLocal = getLocalAttendanceSubmissions();
  const currentLocal = previousLocal.map((item) => ({ ...item }));
  const target = currentLocal.find((s) => s.id === id);
  const now = new Date().toISOString();

  // 1. Update Firestore terlebih dahulu agar status benar-benar tersimpan di cloud
  const docRef = doc(db, FIRESTORE_COLLECTION, id);
  const updateData: Record<string, any> = {
    status,
    updatedAt: now,
    ...(status === 'telah_diprint' ? { printedAt: now } : {}),
    ...(status === 'menunggu' ? { printedAt: null } : {}),
  };
  if (adminNote !== undefined) {
    updateData.adminNote = adminNote;
  }

  // Optimistic local update
  if (target) {
    target.status = status;
    target.updatedAt = now;
    if (status === 'telah_diprint') {
      target.printedAt = now;
    } else if (status === 'menunggu') {
      delete target.printedAt;
    }
    if (adminNote !== undefined) {
      target.adminNote = adminNote;
    }
    saveLocalAttendanceSubmissions(currentLocal);
    notifyAttendanceSubscribers(currentLocal);
  }

  try {
    await setDoc(docRef, updateData, { merge: true });
  } catch (err) {
    // Rollback optimistic local update jika gagal menulis ke Firestore
    saveLocalAttendanceSubmissions(previousLocal);
    notifyAttendanceSubscribers(previousLocal);
    console.error('Firestore attendance status update error:', err);
    throw err;
  }

  // 2. Send notification to teacher if printed or revised (non-blocking if fails)
  if (target?.teacherName && (status === 'telah_diprint' || status === 'revisi')) {
    try {
      await sendTeacherNotification({
        type: status === 'telah_diprint' ? 'print' : 'revision',
        title:
          status === 'telah_diprint'
            ? `🖨️ Rekap Absensi ${target.className} Telah Dicetak`
            : `⚠️ Catatan Revisi Rekap Absensi ${target.className}`,
        message:
          status === 'telah_diprint'
            ? `Alhamdulillah, rekap absensi periode ${target.periodLabel} untuk ${target.className} telah selesai dicetak fisik oleh Pak Zaki.`
            : adminNote || `Mohon cek kembali data presensi ${target.className} untuk periode ${target.periodLabel}.`,
        teacherId: target.teacherId,
        teacherName: target.teacherName,
        className: target.className,
        submissionId: target.id,
      });
    } catch (notifErr) {
      console.warn('Failed to send teacher notification for attendance:', notifErr);
    }
  }
}

/**
 * Delete an attendance submission
 */
export async function deleteAttendanceSubmission(id: string): Promise<void> {
  const currentLocal = getLocalAttendanceSubmissions();
  const filtered = currentLocal.filter((s) => s.id !== id);
  saveLocalAttendanceSubmissions(filtered);

  try {
    const docRef = doc(db, FIRESTORE_COLLECTION, id);
    await deleteDoc(docRef);
  } catch (err) {
    console.warn('Firestore attendance delete error:', err);
  }
}
