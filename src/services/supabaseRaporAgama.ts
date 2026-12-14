import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { isPlaceholderKey, isPlaceholderUrl } from './supabase';

const STORAGE_URL_KEY = 'sdit_rapor_agama_supabase_url_v1';
const STORAGE_KEY_KEY = 'sdit_rapor_agama_supabase_key_v1';
const FIRESTORE_CONFIG_DOC_COLLECTION = 'rapor_sts_settings';
const FIRESTORE_CONFIG_DOC_ID = 'rapor_agama_supabase';

/**
 * Normalize Supabase URL input:
 * - trims whitespace and trailing slashes
 * - converts dashboard links (https://supabase.com/dashboard/project/<ref>) into https://<ref>.supabase.co
 * - prepends https:// if omitted on a *.supabase.co string
 */
export function normalizeRaporAgamaSupabaseUrl(raw: string): string {
  let cleaned = (raw || '').trim().replace(/\/+$/, '');
  if (!cleaned) return '';

  const dashboardMatch = cleaned.match(
    /^https?:\/\/(?:app\.)?supabase\.com\/dashboard\/project\/([a-z0-9]+)/i
  );
  if (dashboardMatch && dashboardMatch[1]) {
    return `https://${dashboardMatch[1]}.supabase.co`;
  }

  const legacyDashboardMatch = cleaned.match(
    /^https?:\/\/app\.supabase\.com\/project\/([a-z0-9]+)/i
  );
  if (legacyDashboardMatch && legacyDashboardMatch[1]) {
    return `https://${legacyDashboardMatch[1]}.supabase.co`;
  }

  if (!/^https?:\/\//i.test(cleaned) && cleaned.includes('.supabase.co')) {
    cleaned = `https://${cleaned}`;
  }

  return cleaned.replace(/\/+$/, '');
}

export function getStoredRaporAgamaSupabaseConfig(): {
  url: string;
  anonKey: string;
  source: 'env' | 'storage' | 'none';
} {
  const envUrl = normalizeRaporAgamaSupabaseUrl(
    String(
      (typeof import.meta !== 'undefined' && import.meta.env?.VITE_RAPOR_AGAMA_SUPABASE_URL) ||
        (typeof process !== 'undefined' && process.env?.VITE_RAPOR_AGAMA_SUPABASE_URL) ||
        ''
    )
  );
  const envKey = String(
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_RAPOR_AGAMA_SUPABASE_ANON_KEY) ||
      (typeof process !== 'undefined' && process.env?.VITE_RAPOR_AGAMA_SUPABASE_ANON_KEY) ||
      ''
  ).trim();

  let localUrl = '';
  let localKey = '';
  try {
    localUrl = normalizeRaporAgamaSupabaseUrl(localStorage.getItem(STORAGE_URL_KEY) || '');
    localKey = (localStorage.getItem(STORAGE_KEY_KEY) || '').trim();
  } catch {
    // ignore
  }

  if (!isPlaceholderUrl(localUrl) && !isPlaceholderKey(localKey)) {
    return { url: localUrl, anonKey: localKey, source: 'storage' };
  }

  if (!isPlaceholderUrl(envUrl) && !isPlaceholderKey(envKey)) {
    return { url: envUrl, anonKey: envKey, source: 'env' };
  }

  return {
    url: localUrl || envUrl || '',
    anonKey: localKey || envKey || '',
    source: 'none',
  };
}

export function saveLocalRaporAgamaSupabaseConfig(url: string, anonKey: string): void {
  const normalizedUrl = normalizeRaporAgamaSupabaseUrl(url);
  const cleanedKey = (anonKey || '').trim();
  try {
    if (normalizedUrl && cleanedKey) {
      localStorage.setItem(STORAGE_URL_KEY, normalizedUrl);
      localStorage.setItem(STORAGE_KEY_KEY, cleanedKey);
    } else {
      localStorage.removeItem(STORAGE_URL_KEY);
      localStorage.removeItem(STORAGE_KEY_KEY);
    }
  } catch (e) {
    console.error('Failed to save Rapor Agama Supabase config:', e);
  }
  reinitRaporAgamaSupabaseClient();
}

export async function saveStoredRaporAgamaSupabaseConfig(
  url: string,
  anonKey: string
): Promise<void> {
  const normalizedUrl = normalizeRaporAgamaSupabaseUrl(url);
  const cleanedKey = (anonKey || '').trim();

  saveLocalRaporAgamaSupabaseConfig(normalizedUrl, cleanedKey);

  // Also sync public URL + anon/publishable key to Firestore so all teacher/ustadz browsers
  // and Shared App URL automatically receive the connection config.
  try {
    const docRef = doc(db, FIRESTORE_CONFIG_DOC_COLLECTION, FIRESTORE_CONFIG_DOC_ID);
    await setDoc(
      docRef,
      {
        url: normalizedUrl,
        anonKey: cleanedKey,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('Could not sync Rapor Agama Supabase config to Firestore:', err);
  }
}

export async function syncRaporAgamaSupabaseConfigFromCloud(): Promise<boolean> {
  // Never overwrite explicit Vite env overrides unless none exist
  const current = getStoredRaporAgamaSupabaseConfig();
  if (current.source === 'env') {
    return true;
  }

  try {
    const docRef = doc(db, FIRESTORE_CONFIG_DOC_COLLECTION, FIRESTORE_CONFIG_DOC_ID);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data() as { url?: string; anonKey?: string } | undefined;
      const cloudUrl = normalizeRaporAgamaSupabaseUrl(data?.url || '');
      const cloudKey = (data?.anonKey || '').trim();
      if (!isPlaceholderUrl(cloudUrl) && !isPlaceholderKey(cloudKey)) {
        if (cloudUrl !== current.url || cloudKey !== current.anonKey) {
          saveLocalRaporAgamaSupabaseConfig(cloudUrl, cloudKey);
        }
        return true;
      }
    }
  } catch (err) {
    console.warn('Could not hydrate Rapor Agama Supabase config from Firestore:', err);
  }

  return isRaporAgamaSupabaseConfigured();
}

export async function clearStoredRaporAgamaSupabaseConfig(): Promise<void> {
  try {
    localStorage.removeItem(STORAGE_URL_KEY);
    localStorage.removeItem(STORAGE_KEY_KEY);
  } catch {
    // ignore
  }
  reinitRaporAgamaSupabaseClient();

  try {
    const docRef = doc(db, FIRESTORE_CONFIG_DOC_COLLECTION, FIRESTORE_CONFIG_DOC_ID);
    await setDoc(
      docRef,
      {
        url: '',
        anonKey: '',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('Could not clear Rapor Agama Supabase config in Firestore:', err);
  }
}

export function isRaporAgamaSupabaseConfigured(): boolean {
  const cfg = getStoredRaporAgamaSupabaseConfig();
  return !isPlaceholderUrl(cfg.url) && !isPlaceholderKey(cfg.anonKey);
}

function createInternalClient(): SupabaseClient {
  const { url, anonKey } = getStoredRaporAgamaSupabaseConfig();
  return createClient(
    url || 'https://placeholder.supabase.co',
    anonKey || 'placeholder-anon-key',
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    }
  );
}

let activeClient: SupabaseClient = createInternalClient();

export function reinitRaporAgamaSupabaseClient(): SupabaseClient {
  activeClient = createInternalClient();
  return activeClient;
}

export const supabaseRaporAgama: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    return (activeClient as any)[prop];
  },
});

function isMissingTableError(error: any, status?: number): boolean {
  const code = String(error?.code || '').toUpperCase();
  const msg = String(error?.message || '').toLowerCase();
  const details = String(error?.details || '').toLowerCase();
  return (
    status === 404 ||
    code === '42P01' ||
    code === 'PGRST205' ||
    code === 'PGRST200' ||
    code === 'PGRST106' ||
    msg.includes('relation') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache') ||
    msg.includes('could not find the table') ||
    details.includes('does not exist')
  );
}

function isPermissionDeniedError(error: any, status?: number): boolean {
  const code = String(error?.code || '').toUpperCase();
  const msg = String(error?.message || '').toLowerCase();
  return (
    status === 401 ||
    status === 403 ||
    code === '42501' ||
    msg.includes('permission denied')
  );
}

export async function testRaporAgamaSupabaseConnection(
  customUrl?: string,
  customKey?: string
): Promise<{
  success: boolean;
  message: string;
  tablesReady?: boolean;
  permissionDenied?: boolean;
  normalizedUrl?: string;
  latencyMs?: number;
}> {
  const start = Date.now();
  try {
    const cfg = getStoredRaporAgamaSupabaseConfig();
    const url = normalizeRaporAgamaSupabaseUrl(
      customUrl !== undefined ? customUrl : cfg.url
    );
    const anonKey = (customKey !== undefined ? customKey : cfg.anonKey).trim();

    if (!url || isPlaceholderUrl(url)) {
      return {
        success: false,
        normalizedUrl: url,
        message:
          'URL Project Supabase belum valid. Gunakan URL API seperti https://xxxxx.supabase.co (atau tempel URL dashboard Supabase).',
      };
    }

    if (!anonKey || isPlaceholderKey(anonKey)) {
      return {
        success: false,
        normalizedUrl: url,
        message: 'Anon / Publishable Key Supabase Rapor Agama belum diisi.',
      };
    }

    if (anonKey.startsWith('sb_secret_') || anonKey.includes('"role":"service_role"')) {
      return {
        success: false,
        normalizedUrl: url,
        message:
          'Jangan gunakan Secret / Service Role Key di browser. Gunakan Anon Public Key atau Publishable Key.',
      };
    }

    const testClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const tables = [
      'rapor_agama_settings',
      'rapor_agama_mentors',
      'rapor_agama_items',
      'rapor_agama_scores',
    ];

    const checks = await Promise.all(
      tables.map(async (table) => {
        const res = await testClient.from(table).select('id').limit(1);
        return { table, error: res.error, status: res.status };
      })
    );

    const missing: string[] = [];
    const denied: string[] = [];
    for (const chk of checks) {
      if (!chk.error) continue;
      if (isMissingTableError(chk.error, chk.status)) {
        missing.push(chk.table);
      } else if (isPermissionDeniedError(chk.error, chk.status)) {
        denied.push(chk.table);
      } else {
        const errCode = chk.error.code ? ` (${chk.error.code})` : '';
        const errDetail =
          chk.error.message || chk.error.hint || `HTTP ${chk.status || 'Error'}`;
        return {
          success: false,
          normalizedUrl: url,
          latencyMs: Date.now() - start,
          message: `Gagal terhubung ke ${chk.table}${errCode}: ${errDetail}`,
        };
      }
    }

    const latencyMs = Date.now() - start;
    if (denied.length > 0) {
      return {
        success: true,
        tablesReady: false,
        permissionDenied: true,
        normalizedUrl: url,
        latencyMs,
        message: `Project Supabase terhubung (${latencyMs}ms), namun role API (anon) belum memiliki izin akses tabel (${denied.join(', ')}). Klik "Salin SQL Perbaikan Izin (GRANT)" lalu jalankan di SQL Editor Supabase.`,
      };
    }

    if (missing.length > 0) {
      return {
        success: true,
        tablesReady: false,
        normalizedUrl: url,
        latencyMs,
        message: `Project Supabase terhubung (${latencyMs}ms), namun 4 tabel Rapor Agama belum ada di SQL Editor (${missing.join(', ')}). Klik "Salin Skrip SQL Lengkap" lalu jalankan di SQL Editor Supabase.`,
      };
    }

    return {
      success: true,
      tablesReady: true,
      normalizedUrl: url,
      latencyMs,
      message: `Koneksi Supabase Rapor Agama BERHASIL & siap digunakan (${latencyMs}ms).`,
    };
  } catch (err: any) {
    return {
      success: false,
      message: `Kesalahan jaringan: ${
        err?.message || 'Tidak dapat menjangkau server Supabase.'
      }`,
    };
  }
}
