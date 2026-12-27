import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  getDocs,
  query,
  orderBy,
  limit,
} from 'firebase/firestore';
import { db } from './firebase';
import { TeacherNotificationItem } from '../types/teacherNotificationTypes';

const LOCAL_STORAGE_KEY = 'sdit_teacher_notifications_v1';
const LOCAL_META_KEY = 'sdit_teacher_notifications_meta_v1';
const FIRESTORE_COLLECTION = 'teacher_notifications';

// Hemat kuota Firestore: fetch 1x via getDocs (bukan listener onSnapshot terbuka),
// cache lokal aktif selama 5 menit, dan pool satu promise untuk semua komponen.
const FETCH_TTL_MS = 5 * 60 * 1000;
const FETCH_LIMIT = 20;

interface NotificationSubscriber {
  teacherId?: string | null;
  teacherName?: string | null;
  callback: (notifications: TeacherNotificationItem[]) => void;
}

const subscribers = new Set<NotificationSubscriber>();
let activeFetchPromise: Promise<TeacherNotificationItem[]> | null = null;
let memoryLastFetchedAt = 0;

/**
 * Deteksi ID notifikasi turunan (bukan dokumen nyata di koleksi teacher_notifications).
 * Contoh: sub-rev-..., sub-prt-..., sub-msg-..., sub-app-...
 * Mencegah penulisan/penghapusan dokumen sampah ke Firestore!
 */
export function isSyntheticNotificationId(id: string): boolean {
  return typeof id === 'string' && id.startsWith('sub-');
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

function getLastFetchedAt(): number {
  if (memoryLastFetchedAt > 0) return memoryLastFetchedAt;
  try {
    const raw = localStorage.getItem(LOCAL_META_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    const ts = typeof parsed?.lastFetchedAt === 'number' ? parsed.lastFetchedAt : 0;
    memoryLastFetchedAt = ts;
    return ts;
  } catch {
    return 0;
  }
}

function setLastFetchedAt(ts: number): void {
  memoryLastFetchedAt = ts;
  try {
    localStorage.setItem(LOCAL_META_KEY, JSON.stringify({ lastFetchedAt: ts }));
  } catch {
    // Abaikan jika kuota localStorage penuh
  }
}

function emitToSubscribers(allItems: TeacherNotificationItem[]): void {
  subscribers.forEach((sub) => {
    const filtered = filterNotificationsForTeacher(allItems, sub.teacherId, sub.teacherName);
    sub.callback(filtered);
  });
}

export function getLocalTeacherNotifications(): TeacherNotificationItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Bersihkan kemungkinan entri kosong/rusak yang hanya berisi { isRead: true }
    return parsed.filter((item) => item && typeof item.id === 'string' && !isSyntheticNotificationId(item.id) && item.title);
  } catch (err) {
    console.error('Failed to get local teacher notifications:', err);
    return [];
  }
}

export function saveLocalTeacherNotifications(items: TeacherNotificationItem[]): void {
  try {
    const valid = items
      .filter((item) => item && typeof item.id === 'string' && !isSyntheticNotificationId(item.id) && item.title)
      .slice(0, 50);
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(valid));
  } catch (err) {
    console.error('Failed to save local teacher notifications:', err);
  }
}

/**
 * Ambil notifikasi dari Firestore 1x (hemat kuota baca) dengan proteksi TTL 5 menit.
 */
export async function fetchTeacherNotificationsFromCloud(
  force: boolean = false
): Promise<TeacherNotificationItem[]> {
  const cached = getLocalTeacherNotifications();
  const lastFetchedAt = getLastFetchedAt();
  const isFresh = lastFetchedAt > 0 && Date.now() - lastFetchedAt < FETCH_TTL_MS;

  if (!force && isFresh) {
    return cached;
  }

  if (activeFetchPromise) {
    return activeFetchPromise;
  }

  activeFetchPromise = (async () => {
    try {
      const q = query(
        collection(db, FIRESTORE_COLLECTION),
        orderBy('createdAt', 'desc'),
        limit(FETCH_LIMIT)
      );
      const snapshot = await getDocs(q);
      const items: TeacherNotificationItem[] = [];

      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as TeacherNotificationItem;
        if (!data || isSyntheticNotificationId(docSnap.id) || !data.title) return;
        items.push({
          ...data,
          id: data.id || docSnap.id,
        });
      });

      saveLocalTeacherNotifications(items);
      setLastFetchedAt(Date.now());
      emitToSubscribers(items);
      return items;
    } catch (err) {
      console.warn('Firestore teacher notifications fetch error, using cache:', err);
      // Set cooldown singkat 30 detik agar tidak spam request saat offline/error
      setLastFetchedAt(Date.now() - FETCH_TTL_MS + 30_000);
      return cached;
    } finally {
      activeFetchPromise = null;
    }
  })();

  return activeFetchPromise;
}

/**
 * Manual refresh helper untuk tombol segarkan (opsional).
 */
export async function refreshTeacherNotifications(): Promise<TeacherNotificationItem[]> {
  return fetchTeacherNotificationsFromCloud(true);
}

/**
 * Send a notification to a specific teacher or all teachers
 */
export async function sendTeacherNotification(
  data: Omit<TeacherNotificationItem, 'id' | 'createdAt' | 'isRead'>
): Promise<TeacherNotificationItem> {
  const notifId = 'notif-' + Date.now().toString(36) + '-' + Math.random().toString(36).substring(2, 6);
  const now = new Date().toISOString();

  const newNotification: TeacherNotificationItem = {
    ...data,
    id: notifId,
    createdAt: now,
    isRead: false,
  };

  // 1. Update local cache & emit instan ke subscriber
  const local = getLocalTeacherNotifications();
  const updatedLocal = [newNotification, ...local.filter((n) => n.id !== notifId)].slice(0, 50);
  saveLocalTeacherNotifications(updatedLocal);
  setLastFetchedAt(Date.now());
  emitToSubscribers(updatedLocal);

  // 2. Persist to Firestore
  try {
    const docRef = doc(db, FIRESTORE_COLLECTION, notifId);
    await setDoc(docRef, cleanObjectForFirestore(newNotification));
  } catch (err) {
    console.warn('Failed to sync notification to Firestore, saved locally:', err);
  }

  return newNotification;
}

/**
 * Filter notifications for a specific teacher (matching teacherId, teacherName, or broadcast 'all')
 */
export function filterNotificationsForTeacher(
  allNotifications: TeacherNotificationItem[],
  teacherId?: string | null,
  teacherName?: string | null
): TeacherNotificationItem[] {
  if (!allNotifications || allNotifications.length === 0) return [];
  const cleanId = (teacherId || '').trim().toLowerCase();
  const cleanName = (teacherName || '').trim().toLowerCase();

  return allNotifications.filter((n) => {
    const isBroadcast = n.teacherId === 'all' || (!n.teacherId && !n.teacherName);
    if (isBroadcast) return true;

    if (cleanId && n.teacherId && n.teacherId.trim().toLowerCase() === cleanId) return true;

    if (cleanName && n.teacherName) {
      const notifName = n.teacherName.trim().toLowerCase();
      if (notifName === cleanName || notifName.includes(cleanName) || cleanName.includes(notifName)) {
        return true;
      }
    }

    return false;
  });
}

/**
 * Quota-efficient pooled subscription for Teacher Notifications.
 * - Langsung kirim cache lokal (0ms UI render).
 * - Semua komponen berbagi 1 kali fetch getDocs (limit 20) dengan TTL 5 menit.
 */
export function subscribeToTeacherNotifications(
  teacherId: string | null | undefined,
  teacherName: string | null | undefined,
  onUpdate: (notifications: TeacherNotificationItem[]) => void
): () => void {
  const localFiltered = filterNotificationsForTeacher(
    getLocalTeacherNotifications(),
    teacherId,
    teacherName
  );
  onUpdate(localFiltered);

  const sub: NotificationSubscriber = {
    teacherId,
    teacherName,
    callback: onUpdate,
  };
  subscribers.add(sub);

  void fetchTeacherNotificationsFromCloud(false);

  return () => {
    subscribers.delete(sub);
  };
}

/**
 * Mark a notification as read (skip write untuk ID turunan sub-* dan jika sudah dibaca!)
 */
export async function markTeacherNotificationRead(id: string): Promise<void> {
  if (!id || isSyntheticNotificationId(id)) return;

  const local = getLocalTeacherNotifications();
  const target = local.find((n) => n.id === id);
  if (!target || target.isRead) return;

  const updated = local.map((n) => (n.id === id ? { ...n, isRead: true } : n));
  saveLocalTeacherNotifications(updated);
  emitToSubscribers(updated);

  try {
    const docRef = doc(db, FIRESTORE_COLLECTION, id);
    await setDoc(docRef, { isRead: true }, { merge: true });
  } catch (err) {
    console.error('Failed to mark notification read in Firestore:', err);
  }
}

/**
 * Mark all notifications as read for a teacher (hanya ID Firestore asli yang belum dibaca)
 */
export async function markAllTeacherNotificationsRead(
  teacherId?: string | null,
  teacherName?: string | null
): Promise<void> {
  const local = getLocalTeacherNotifications();
  const targetIds: string[] = [];

  const updated = local.map((n) => {
    if (isSyntheticNotificationId(n.id)) return n;
    const isTarget =
      n.teacherId === 'all' ||
      (!n.teacherId && !n.teacherName) ||
      (teacherId && n.teacherId === teacherId) ||
      (teacherName && n.teacherName?.toLowerCase() === teacherName.toLowerCase());

    if (isTarget && !n.isRead) {
      targetIds.push(n.id);
      return { ...n, isRead: true };
    }
    return n;
  });

  if (targetIds.length === 0) return;

  saveLocalTeacherNotifications(updated);
  emitToSubscribers(updated);

  try {
    await Promise.all(
      targetIds.map((id) =>
        setDoc(doc(db, FIRESTORE_COLLECTION, id), { isRead: true }, { merge: true })
      )
    );
  } catch (err) {
    console.error('Failed to batch mark notifications as read:', err);
  }
}

/**
 * Delete a notification (skip delete untuk ID turunan sub-*)
 */
export async function deleteTeacherNotification(id: string): Promise<void> {
  if (!id || isSyntheticNotificationId(id)) return;

  const local = getLocalTeacherNotifications();
  const exists = local.some((n) => n.id === id);
  if (!exists) return;

  const updated = local.filter((n) => n.id !== id);
  saveLocalTeacherNotifications(updated);
  emitToSubscribers(updated);

  try {
    const docRef = doc(db, FIRESTORE_COLLECTION, id);
    await deleteDoc(docRef);
  } catch (err) {
    console.error('Failed to delete notification in Firestore:', err);
  }
}

/**
 * Send school broadcast announcement to all teachers
 */
export async function createBroadcastAnnouncement(
  title: string,
  message: string,
  adminSenderName: string = 'Pak Zaki (Admin)',
  linkAction?: 'analysis' | 'discussion' | 'rapor'
): Promise<TeacherNotificationItem> {
  return sendTeacherNotification({
    teacherId: 'all',
    teacherName: 'Semua Dewan Guru',
    title,
    message,
    type: 'announcement',
    adminSenderName,
    linkAction: linkAction || 'analysis',
  });
}
