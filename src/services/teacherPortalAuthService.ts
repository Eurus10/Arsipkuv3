import { supabase, isSupabaseConfigured, syncSupabaseConfigFromCloud } from './supabase';
import { getDeviceFriendlyName, getOrGenerateDeviceId } from './tokenAuthService';

export const PORTAL_SESSION_STORAGE_KEY = 'sdit_portal_teacher_session_v1';

export interface PortalTeacherSession {
  teacherId: string;
  teacherName: string;
  sessionToken: string;
  verifiedAt: number;
  expiresAt?: string;
}

export interface TeacherPortalLookupResult {
  schemaReady: boolean;
  found: boolean;
  teacherId?: string;
  teacherName?: string;
  roleTitle?: string;
  status?: 'active' | 'blocked' | string;
  hasPassword?: boolean;
  message?: string;
}

export interface TeacherPasswordStatusInfo {
  hasPassword: boolean;
  passwordUpdatedAt?: string | null;
}

export type TeacherPortalGateState =
  | 'verified'
  | 'needs_create'
  | 'needs_verify'
  | 'blocked'
  | 'not_found'
  | 'schema_missing'
  | 'network_error';

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof localStorage !== 'undefined';
}

export function isMissingPortalRpcError(error: any): boolean {
  const code = String(error?.code || '').toUpperCase();
  const msg = String(error?.message || '').toLowerCase();

  // PGRST202 / "Could not find the function public.teacher_portal_..." in PostgREST schema cache
  if (
    code === 'PGRST202' ||
    msg.includes('could not find the function') ||
    msg.includes('schema cache')
  ) {
    return true;
  }

  // Only treat Postgres missing object errors as "SQL 013 missing" if they specifically reference
  // the portal password functions/columns/tables (not unrelated internal errors like gen_random_bytes).
  if (code === '42883' || code === '42703' || code === '42P01') {
    return (
      msg.includes('teacher_portal_') ||
      msg.includes('portal_register_teacher_device') ||
      msg.includes('normalize_teacher_lookup_text') ||
      msg.includes('portal_password_hash') ||
      msg.includes('portal_password_updated_at') ||
      msg.includes('portal_teacher_sessions')
    );
  }

  return false;
}

export async function hashPortalPassword(teacherId: string, password: string): Promise<string> {
  const payload = `SDIT-AL-FIKRI-PORTAL::${teacherId.trim()}::${password}`;
  const encoder = new TextEncoder();
  const data = encoder.encode(payload);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function getStoredPortalSession(): PortalTeacherSession | null {
  if (!isBrowser()) return null;
  try {
    const raw = localStorage.getItem(PORTAL_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PortalTeacherSession>;
    if (
      parsed &&
      typeof parsed.teacherId === 'string' &&
      parsed.teacherId.trim() &&
      typeof parsed.sessionToken === 'string' &&
      parsed.sessionToken.trim()
    ) {
      return {
        teacherId: parsed.teacherId,
        teacherName: parsed.teacherName || '',
        sessionToken: parsed.sessionToken,
        verifiedAt: Number(parsed.verifiedAt) || Date.now(),
        expiresAt: parsed.expiresAt,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredPortalSession(session: PortalTeacherSession): void {
  if (!isBrowser()) return;
  try {
    localStorage.setItem(PORTAL_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch (err) {
    console.warn('[PortalAuth] Gagal menyimpan token sesi portal:', err);
  }
}

export function clearPortalSessionToken(): void {
  const current = getStoredPortalSession();
  if (isBrowser()) {
    try {
      localStorage.removeItem(PORTAL_SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  if (current?.sessionToken && isSupabaseConfigured()) {
    void Promise.resolve(
      supabase.rpc('teacher_portal_logout', {
        p_session_token: current.sessionToken,
      })
    ).catch(() => {});
  }
}

function buildDeviceInfoPayload(): Record<string, string> {
  const deviceId = getOrGenerateDeviceId();
  const { deviceName, browser, deviceType } = getDeviceFriendlyName();
  return {
    deviceId,
    deviceName,
    browser,
    deviceType,
  };
}

export function validateNewPortalPassword(password: string, confirmPassword: string): string | null {
  const trimmed = password.trim();
  if (!trimmed) {
    return 'Password baru wajib diisi.';
  }
  if (password.length < 6) {
    return 'Password minimal 6 karakter agar aman.';
  }
  if (password.length > 64) {
    return 'Password maksimal 64 karakter.';
  }
  if (password !== confirmPassword) {
    return 'Konfirmasi password belum sama. Ketik ulang dengan persis sama.';
  }
  return null;
}

export async function lookupTeacherPortalAccount(
  nameOrAliasOrId: string
): Promise<TeacherPortalLookupResult> {
  const clean = (nameOrAliasOrId || '').trim();
  if (!clean) {
    return {
      schemaReady: true,
      found: false,
      message: 'Ketik nama Anda dulu ya.',
    };
  }

  if (!isSupabaseConfigured()) {
    await syncSupabaseConfigFromCloud();
  }

  if (!isSupabaseConfigured()) {
    return {
      schemaReady: true,
      found: false,
      message: 'Database sekolah belum terhubung. Silakan muat ulang atau hubungi Admin.',
    };
  }

  const { data, error } = await supabase.rpc('teacher_portal_lookup', {
    p_name_or_alias: clean,
  });

  if (error) {
    if (isMissingPortalRpcError(error)) {
      return {
        schemaReady: false,
        found: false,
        message:
          'Sistem keamanan password guru (SQL 013) belum diaktifkan di Supabase. Hubungi Admin Sekolah untuk menjalankan skrip SQL 013.',
      };
    }
    return {
      schemaReady: true,
      found: false,
      message: error.message || 'Gagal memeriksa akun guru di server.',
    };
  }

  const res = (data || {}) as Record<string, any>;
  if (!res.found) {
    return {
      schemaReady: true,
      found: false,
      message: `Nama "${clean}" belum terdaftar di daftar guru SDIT AL FIKRI.`,
    };
  }

  return {
    schemaReady: true,
    found: true,
    teacherId: String(res.teacher_id || ''),
    teacherName: String(res.teacher_name || ''),
    roleTitle: String(res.role_title || ''),
    status: String(res.status || 'active'),
    hasPassword: Boolean(res.has_password),
  };
}

export async function setTeacherPortalPassword(
  teacherId: string,
  newPassword: string,
  confirmPassword: string
): Promise<{
  success: boolean;
  alreadySet?: boolean;
  schemaMissing?: boolean;
  session?: PortalTeacherSession;
  message: string;
}> {
  const validationErr = validateNewPortalPassword(newPassword, confirmPassword);
  if (validationErr) {
    return { success: false, message: validationErr };
  }

  if (!isSupabaseConfigured()) {
    await syncSupabaseConfigFromCloud();
  }

  if (!isSupabaseConfigured()) {
    return {
      success: false,
      message: 'Server database belum tersambung. Periksa koneksi internet Anda.',
    };
  }

  const passwordHash = await hashPortalPassword(teacherId, newPassword);
  const { data, error } = await supabase.rpc('teacher_portal_set_password', {
    p_teacher_id: teacherId,
    p_password_hash: passwordHash,
    p_device_info: buildDeviceInfoPayload(),
  });

  if (error) {
    if (isMissingPortalRpcError(error)) {
      return {
        success: false,
        schemaMissing: true,
        message: 'Database password guru (SQL 013) belum dijalankan Admin di Supabase.',
      };
    }
    return {
      success: false,
      message: error.message || 'Gagal menyimpan password baru ke server.',
    };
  }

  const res = (data || {}) as Record<string, any>;
  if (!res.success) {
    return {
      success: false,
      alreadySet: Boolean(res.already_set),
      message: String(res.message || 'Gagal menyimpan password.'),
    };
  }

  const session: PortalTeacherSession = {
    teacherId: String(res.teacher_id || teacherId),
    teacherName: String(res.teacher_name || ''),
    sessionToken: String(res.session_token || ''),
    verifiedAt: Date.now(),
    expiresAt: res.expires_at ? String(res.expires_at) : undefined,
  };
  saveStoredPortalSession(session);

  return {
    success: true,
    session,
    message: String(res.message || 'Password berhasil dibuat.'),
  };
}

export async function loginTeacherPortalWithPassword(
  teacherId: string,
  password: string
): Promise<{
  success: boolean;
  needsSetup?: boolean;
  schemaMissing?: boolean;
  session?: PortalTeacherSession;
  message: string;
}> {
  if (!password) {
    return { success: false, message: 'Masukkan password Anda terlebih dahulu.' };
  }

  if (!isSupabaseConfigured()) {
    await syncSupabaseConfigFromCloud();
  }

  if (!isSupabaseConfigured()) {
    return {
      success: false,
      message: 'Server database belum tersambung. Periksa koneksi internet Anda.',
    };
  }

  const passwordHash = await hashPortalPassword(teacherId, password);
  const { data, error } = await supabase.rpc('teacher_portal_login', {
    p_teacher_id: teacherId,
    p_password_hash: passwordHash,
    p_device_info: buildDeviceInfoPayload(),
  });

  if (error) {
    if (isMissingPortalRpcError(error)) {
      return {
        success: false,
        schemaMissing: true,
        message: 'Database password guru (SQL 013) belum dijalankan Admin di Supabase.',
      };
    }
    return {
      success: false,
      message: error.message || 'Gagal memverifikasi password.',
    };
  }

  const res = (data || {}) as Record<string, any>;
  if (!res.success) {
    return {
      success: false,
      needsSetup: Boolean(res.needs_setup),
      message: String(res.message || 'Password tidak sesuai.'),
    };
  }

  const session: PortalTeacherSession = {
    teacherId: String(res.teacher_id || teacherId),
    teacherName: String(res.teacher_name || ''),
    sessionToken: String(res.session_token || ''),
    verifiedAt: Date.now(),
    expiresAt: res.expires_at ? String(res.expires_at) : undefined,
  };
  saveStoredPortalSession(session);

  return {
    success: true,
    session,
    message: String(res.message || 'Berhasil masuk.'),
  };
}

export async function verifyTeacherPortalSession(
  teacherId: string
): Promise<{
  state: TeacherPortalGateState;
  message?: string;
}> {
  if (!teacherId) {
    return { state: 'not_found', message: 'Sesi guru tidak ditemukan.' };
  }

  if (!isSupabaseConfigured()) {
    await syncSupabaseConfigFromCloud();
  }

  if (!isSupabaseConfigured()) {
    return {
      state: 'network_error',
      message: 'Konfigurasi database server belum siap.',
    };
  }

  const stored = getStoredPortalSession();
  const token = stored && stored.teacherId === teacherId ? stored.sessionToken : '';

  const { data, error } = await supabase.rpc('teacher_portal_verify_session', {
    p_teacher_id: teacherId,
    p_session_token: token,
  });

  if (error) {
    if (isMissingPortalRpcError(error)) {
      return {
        state: 'schema_missing',
        message: 'Sistem password guru (SQL 013) belum diaktifkan di Supabase.',
      };
    }
    return {
      state: 'network_error',
      message: error.message || 'Gagal memverifikasi sesi password ke server.',
    };
  }

  const res = (data || {}) as Record<string, any>;
  if (res.not_found) {
    return { state: 'not_found', message: String(res.reason || '') };
  }
  if (res.blocked) {
    return { state: 'blocked', message: String(res.reason || '') };
  }
  if (!res.has_password) {
    return {
      state: 'needs_create',
      message: String(res.reason || 'Silakan buat password pribadi Anda terlebih dahulu.'),
    };
  }
  if (res.valid) {
    return { state: 'verified' };
  }

  // Has password, but token missing / invalid / expired
  if (stored && stored.teacherId === teacherId) {
    clearPortalSessionToken();
  }
  return {
    state: 'needs_verify',
    message: String(res.reason || 'Masukkan password Anda untuk melanjutkan sesi.'),
  };
}

export async function fetchTeachersPasswordStatusMap(): Promise<{
  schemaReady: boolean;
  statusMap: Record<string, TeacherPasswordStatusInfo>;
}> {
  if (!isSupabaseConfigured()) {
    await syncSupabaseConfigFromCloud();
  }
  if (!isSupabaseConfigured()) {
    return { schemaReady: false, statusMap: {} };
  }

  const { data, error } = await supabase.rpc('teacher_portal_admin_status');
  if (error) {
    if (isMissingPortalRpcError(error)) {
      return { schemaReady: false, statusMap: {} };
    }
    console.warn('[PortalAuth] Gagal memuat status password guru:', error.message);
    return { schemaReady: true, statusMap: {} };
  }

  const statusMap: Record<string, TeacherPasswordStatusInfo> = {};
  if (Array.isArray(data)) {
    data.forEach((item: any) => {
      if (item && item.id) {
        statusMap[String(item.id)] = {
          hasPassword: Boolean(item.has_password),
          passwordUpdatedAt: item.password_updated_at || null,
        };
      }
    });
  }

  return { schemaReady: true, statusMap };
}

export async function resetTeacherPortalPassword(teacherId: string): Promise<{
  success: boolean;
  schemaMissing?: boolean;
  message: string;
}> {
  if (!isSupabaseConfigured()) {
    return {
      success: false,
      message: 'Database Supabase belum tersambung.',
    };
  }

  const { data, error } = await supabase.rpc('teacher_portal_reset_password', {
    p_teacher_id: teacherId,
  });

  if (error) {
    if (isMissingPortalRpcError(error)) {
      return {
        success: false,
        schemaMissing: true,
        message: 'Skrip SQL 013 belum dijalankan di Supabase. Jalankan SQL 013 terlebih dahulu.',
      };
    }
    return {
      success: false,
      message: error.message || 'Gagal mereset password guru.',
    };
  }

  const res = (data || {}) as Record<string, any>;
  return {
    success: Boolean(res.success),
    message: String(res.message || 'Status reset password diperbarui.'),
  };
}
