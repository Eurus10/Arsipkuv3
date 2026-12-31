import {
  DEFAULT_RAPOR_AGAMA_ITEMS,
  DEFAULT_RAPOR_AGAMA_MENTORS,
  DEFAULT_RAPOR_AGAMA_SETTINGS,
  RaporAgamaCategory,
  RaporAgamaClassPermission,
  RaporAgamaItem,
  RaporAgamaItemScope,
  RaporAgamaMentorAssignment,
  RaporAgamaPredicate,
  RaporAgamaScoreRecord,
  RaporAgamaSettings,
} from '../types/raporAgama';
import {
  isRaporAgamaSupabaseConfigured,
  supabaseRaporAgama,
} from './supabaseRaporAgama';
import type { TeacherUser } from '../types';
import { getGradeLevel } from './raporScoreStorageService';

function formatRaporAgamaSupabaseError(actionLabel: string, error: any): Error {
  const msg = String(error?.message || 'Terjadi kesalahan pada Supabase.');
  const code = String(error?.code || '').toUpperCase();
  if (code === '42501' || msg.toLowerCase().includes('permission denied')) {
    return new Error(
      `${actionLabel}: permission denied (izin role anon belum aktif). Salin & jalankan SQL Perbaikan Izin (GRANT) di SQL Editor Supabase.`
    );
  }
  return new Error(`${actionLabel}: ${msg}`);
}

const LOCAL_SETTINGS_KEY = 'sdit_rapor_agama_settings_v1';
const LOCAL_MENTORS_KEY = 'sdit_rapor_agama_mentors_v1';
const LOCAL_ITEMS_KEY = 'sdit_rapor_agama_items_v1';
const LOCAL_META_TTL_KEY = 'sdit_rapor_agama_meta_ts_v1';
const LOCAL_SCORES_PREFIX = 'sdit_rapor_agama_scores_v1_';
const META_CACHE_TTL_MS = 20 * 60 * 1000; // 20 menit cache metadata agar hemat egress
const SCORES_CACHE_TTL_MS = 3 * 60 * 1000; // 3 menit cache skor per kelas dalam 1 sesi
const scoresFetchedAtByKey = new Map<string, number>();

type RaporAgamaSyncScope = 'settings' | 'mentors' | 'items' | 'scores';
const syncErrorsByScope: Partial<Record<RaporAgamaSyncScope, string>> = {};

function recordSyncError(scope: RaporAgamaSyncScope, actionLabel: string, err: any): void {
  const formatted = formatRaporAgamaSupabaseError(actionLabel, err);
  syncErrorsByScope[scope] = formatted.message;
}

function clearSyncError(scope: RaporAgamaSyncScope): void {
  delete syncErrorsByScope[scope];
}

export function clearRaporAgamaSyncErrors(): void {
  delete syncErrorsByScope.settings;
  delete syncErrorsByScope.mentors;
  delete syncErrorsByScope.items;
  delete syncErrorsByScope.scores;
}

export function getLastRaporAgamaSyncError(): string | null {
  const order: RaporAgamaSyncScope[] = ['scores', 'items', 'mentors', 'settings'];
  for (const scope of order) {
    if (syncErrorsByScope[scope]) {
      return syncErrorsByScope[scope] || null;
    }
  }
  return null;
}

export interface FetchMetaOptions {
  forceRefresh?: boolean;
}

function readMetaTimestamp(scope: 'settings' | 'mentors' | 'items'): number {
  const map = safeReadJson<Record<string, number>>(LOCAL_META_TTL_KEY, {});
  return Number(map[scope] || 0);
}

function writeMetaTimestamp(scope: 'settings' | 'mentors' | 'items', ts = Date.now()): void {
  const map = safeReadJson<Record<string, number>>(LOCAL_META_TTL_KEY, {});
  map[scope] = ts;
  safeWriteJson(LOCAL_META_TTL_KEY, map);
}

function isMetaCacheFresh(scope: 'settings' | 'mentors' | 'items'): boolean {
  const ts = readMetaTimestamp(scope);
  return ts > 0 && Date.now() - ts < META_CACHE_TTL_MS;
}

export function clearRaporAgamaMetaCache(): void {
  scoresFetchedAtByKey.clear();
  try {
    localStorage.removeItem(LOCAL_META_TTL_KEY);
  } catch {
    // ignore
  }
}

export const ALL_RAPOR_AGAMA_CATEGORIES: RaporAgamaCategory[] = [
  'tahfidz',
  'doa',
  'amaliyah',
  'surah_pilihan',
  'hadits',
];

export const WALAS_EDITABLE_CATEGORIES: RaporAgamaCategory[] = ['doa', 'hadits'];

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('LocalStorage write warning (Rapor Agama):', err);
  }
}

/**
 * Normalize person name by removing titles (Ust., Usth., Ustadz, S.Pd, H., etc.)
 * so mentor matching works reliably both by teacherId AND signatureName.
 */
export function normalizePersonNameForMatch(raw?: string): string {
  if (!raw) return '';
  return raw
    .toLowerCase()
    .replace(/,.*$/g, '') // remove trailing degrees after comma
    .replace(/\b(ustadzah|ustadz|usth|ust|bpk|ibu|h|hj|drs|dra|dr)\b\.?/gi, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function doesTeacherMatchSignature(
  teacher: TeacherUser | null | undefined,
  assignment: Pick<RaporAgamaMentorAssignment, 'teacherId' | 'signatureName'>
): boolean {
  if (!teacher) return false;
  if (assignment.teacherId && teacher.id && assignment.teacherId === teacher.id) {
    return true;
  }
  const sigNorm = normalizePersonNameForMatch(assignment.signatureName);
  if (!sigNorm) return false;

  const candidateNames = [
    teacher.name,
    teacher.normalizedName,
    ...(teacher.loginAliases || []),
  ];

  return candidateNames.some((cand) => {
    const candNorm = normalizePersonNameForMatch(cand);
    if (!candNorm) return false;
    return candNorm === sigNorm || candNorm.includes(sigNorm) || sigNorm.includes(candNorm);
  });
}

// ============================================================
// SETTINGS (Kop Yayasan, Kepala Sekolah, Titimangsa)
// ============================================================

export async function fetchRaporAgamaSettings(
  options?: FetchMetaOptions
): Promise<RaporAgamaSettings> {
  const local = safeReadJson<RaporAgamaSettings>(
    LOCAL_SETTINGS_KEY,
    DEFAULT_RAPOR_AGAMA_SETTINGS
  );

  if (!isRaporAgamaSupabaseConfigured()) {
    return local;
  }

  if (!options?.forceRefresh && isMetaCacheFresh('settings')) {
    return local;
  }

  try {
    const { data, error } = await supabaseRaporAgama
      .from('rapor_agama_settings')
      .select('*')
      .eq('id', 'default')
      .maybeSingle();

    if (error) {
      console.warn('Supabase Rapor Agama settings fetch error:', error.message);
      recordSyncError('settings', 'Gagal memuat pengaturan Rapor Agama', error);
      return local;
    }

    clearSyncError('settings');
    if (!data) return local;

    const mapped: RaporAgamaSettings = {
      id: data.id || 'default',
      foundationName: data.foundation_name || DEFAULT_RAPOR_AGAMA_SETTINGS.foundationName,
      schoolName: data.school_name || DEFAULT_RAPOR_AGAMA_SETTINGS.schoolName,
      legalLine: data.legal_line || DEFAULT_RAPOR_AGAMA_SETTINGS.legalLine,
      addressLine: data.address_line || DEFAULT_RAPOR_AGAMA_SETTINGS.addressLine,
      contactLine: data.contact_line || DEFAULT_RAPOR_AGAMA_SETTINGS.contactLine,
      logoUrl: data.logo_url || '',
      headmasterName: data.headmaster_name || DEFAULT_RAPOR_AGAMA_SETTINGS.headmasterName,
      reportDatePlace: data.report_date_place || DEFAULT_RAPOR_AGAMA_SETTINGS.reportDatePlace,
      activeSchoolYear: data.active_school_year || DEFAULT_RAPOR_AGAMA_SETTINGS.activeSchoolYear,
      activeSemester: data.active_semester === 'Genap' ? 'Genap' : 'Ganjil',
    };
    safeWriteJson(LOCAL_SETTINGS_KEY, mapped);
    writeMetaTimestamp('settings');
    return mapped;
  } catch (err) {
    console.warn('Error fetching Rapor Agama settings:', err);
    recordSyncError('settings', 'Gagal terhubung ke pengaturan Rapor Agama', err);
    return local;
  }
}

export async function saveRaporAgamaSettings(
  updates: Partial<RaporAgamaSettings>
): Promise<RaporAgamaSettings> {
  const current = await fetchRaporAgamaSettings();
  const merged: RaporAgamaSettings = {
    ...current,
    ...updates,
    id: 'default',
  };

  safeWriteJson(LOCAL_SETTINGS_KEY, merged);

  if (isRaporAgamaSupabaseConfigured()) {
    const { error } = await supabaseRaporAgama.from('rapor_agama_settings').upsert(
      {
        id: 'default',
        foundation_name: merged.foundationName,
        school_name: merged.schoolName,
        legal_line: merged.legalLine,
        address_line: merged.addressLine,
        contact_line: merged.contactLine,
        logo_url: merged.logoUrl || '',
        headmaster_name: merged.headmasterName,
        report_date_place: merged.reportDatePlace,
        active_school_year: merged.activeSchoolYear,
        active_semester: merged.activeSemester,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    if (error) {
      throw formatRaporAgamaSupabaseError('Gagal menyimpan pengaturan Rapor Agama ke Supabase', error);
    }
  }

  safeWriteJson(LOCAL_SETTINGS_KEY, merged);
  writeMetaTimestamp('settings');

  return merged;
}

// ============================================================
// MENTOR ASSIGNMENTS PER JENJANG (1-6) & OPTIONAL OVERRIDE
// ============================================================

export async function fetchRaporAgamaMentors(
  options?: FetchMetaOptions
): Promise<RaporAgamaMentorAssignment[]> {
  const local = safeReadJson<RaporAgamaMentorAssignment[]>(
    LOCAL_MENTORS_KEY,
    DEFAULT_RAPOR_AGAMA_MENTORS
  );

  if (!isRaporAgamaSupabaseConfigured()) {
    return local;
  }

  if (!options?.forceRefresh && isMetaCacheFresh('mentors')) {
    return local;
  }

  try {
    const { data, error } = await supabaseRaporAgama
      .from('rapor_agama_mentors')
      .select('*')
      .order('grade_level', { ascending: true });

    if (error) {
      console.warn('Supabase Rapor Agama mentors fetch error:', error.message);
      recordSyncError('mentors', 'Gagal memuat penugasan pembimbing', error);
      return local;
    }

    clearSyncError('mentors');
    if (!data || data.length === 0) {
      return local;
    }

    const mapped: RaporAgamaMentorAssignment[] = data.map((row: any) => ({
      id: row.id,
      gradeLevel: String(row.grade_level || '1'),
      classOverride: row.class_override || '',
      teacherId: row.teacher_id || '',
      signatureName: row.signature_name || '',
    }));

    safeWriteJson(LOCAL_MENTORS_KEY, mapped);
    writeMetaTimestamp('mentors');
    return mapped;
  } catch (err) {
    console.warn('Error fetching Rapor Agama mentors:', err);
    recordSyncError('mentors', 'Gagal terhubung ke data pembimbing Rapor Agama', err);
    return local;
  }
}

export async function saveRaporAgamaMentors(
  mentors: RaporAgamaMentorAssignment[]
): Promise<RaporAgamaMentorAssignment[]> {
  safeWriteJson(LOCAL_MENTORS_KEY, mentors);

  if (isRaporAgamaSupabaseConfigured()) {
    // Delete removed class overrides that aren't in new list, then upsert current list
    const { data: existingRows, error: existingErr } = await supabaseRaporAgama
      .from('rapor_agama_mentors')
      .select('id');

    if (existingErr) {
      throw formatRaporAgamaSupabaseError('Gagal memeriksa data pembimbing di Supabase', existingErr);
    }

    const incomingIds = new Set(mentors.map((m) => m.id));
    const toDeleteIds = (existingRows || [])
      .map((r: any) => String(r.id))
      .filter((id) => !incomingIds.has(id));

    if (toDeleteIds.length > 0) {
      const { error: delError } = await supabaseRaporAgama
        .from('rapor_agama_mentors')
        .delete()
        .in('id', toDeleteIds);

      if (delError) {
        throw formatRaporAgamaSupabaseError('Gagal menghapus data pembimbing lama di Supabase', delError);
      }
    }

    if (mentors.length > 0) {
      const payload = mentors.map((m) => ({
        id: m.id,
        grade_level: m.gradeLevel,
        class_override: m.classOverride || '',
        teacher_id: m.teacherId || '',
        signature_name: m.signatureName,
        updated_at: new Date().toISOString(),
      }));

      const { error } = await supabaseRaporAgama
        .from('rapor_agama_mentors')
        .upsert(payload, { onConflict: 'id' });

      if (error) {
        throw formatRaporAgamaSupabaseError('Gagal menyimpan penugasan pembimbing ke Supabase', error);
      }
    }
  }

  writeMetaTimestamp('mentors');
  return mentors;
}

export function getMentorForClass(
  mentors: RaporAgamaMentorAssignment[],
  className: string
): RaporAgamaMentorAssignment | undefined {
  const normalizedClass = className.trim().toUpperCase();
  const grade = getGradeLevel(normalizedClass);

  const override = mentors.find(
    (m) => m.classOverride && m.classOverride.trim().toUpperCase() === normalizedClass
  );
  if (override) return override;

  return mentors.find(
    (m) => m.gradeLevel === grade && (!m.classOverride || m.classOverride.trim() === '')
  );
}

// ============================================================
// ITEMS (5 CATEGORIES + CUSTOM DOA & HADITS)
// ============================================================

export async function seedDefaultItemsToSupabase(): Promise<void> {
  if (!isRaporAgamaSupabaseConfigured()) return;

  const payload = DEFAULT_RAPOR_AGAMA_ITEMS.map((item) => ({
    id: item.id,
    category: item.category,
    title_latin: item.titleLatin,
    title_arabic: item.titleArabic || '',
    scope_type: item.scopeType,
    scope_value: item.scopeValue || '',
    sort_order: item.sortOrder,
    is_default: item.isDefault,
    active: item.active,
    created_by_name: item.createdByName || '',
    updated_at: new Date().toISOString(),
  }));

  const { error } = await supabaseRaporAgama
    .from('rapor_agama_items')
    .upsert(payload, { onConflict: 'id', ignoreDuplicates: true });

  if (error) {
    throw formatRaporAgamaSupabaseError('Gagal melakukan seed materi Rapor Agama', error);
  }
}

export async function fetchRaporAgamaItems(
  options?: FetchMetaOptions
): Promise<RaporAgamaItem[]> {
  const local = safeReadJson<RaporAgamaItem[]>(LOCAL_ITEMS_KEY, DEFAULT_RAPOR_AGAMA_ITEMS);

  if (!isRaporAgamaSupabaseConfigured()) {
    return local;
  }

  if (!options?.forceRefresh && isMetaCacheFresh('items')) {
    return local;
  }

  try {
    const { data, error } = await supabaseRaporAgama
      .from('rapor_agama_items')
      .select('*')
      .order('sort_order', { ascending: true });

    if (error) {
      console.warn('Supabase Rapor Agama items fetch error:', error.message);
      recordSyncError('items', 'Gagal memuat daftar materi Rapor Agama', error);
      return local;
    }

    clearSyncError('items');
    if (!data || data.length === 0) {
      // Auto-seed default items on first connect if table is empty
      try {
        await seedDefaultItemsToSupabase();
      } catch (seedErr) {
        console.warn('Auto-seed skipped:', seedErr);
      }
      return DEFAULT_RAPOR_AGAMA_ITEMS;
    }

    const mapped: RaporAgamaItem[] = data.map((row: any) => ({
      id: row.id,
      category: row.category as RaporAgamaCategory,
      titleLatin: row.title_latin || '',
      titleArabic: row.title_arabic || '',
      scopeType: (row.scope_type || 'global') as RaporAgamaItemScope,
      scopeValue: row.scope_value || '',
      sortOrder: Number(row.sort_order) || 100,
      isDefault: Boolean(row.is_default),
      active: row.active !== false,
      createdByName: row.created_by_name || '',
    }));

    safeWriteJson(LOCAL_ITEMS_KEY, mapped);
    writeMetaTimestamp('items');
    return mapped;
  } catch (err) {
    console.warn('Error fetching Rapor Agama items:', err);
    recordSyncError('items', 'Gagal terhubung ke daftar materi Rapor Agama', err);
    return local;
  }
}

export function filterItemsForClass(
  allItems: RaporAgamaItem[],
  className: string,
  includeInactive = false
): RaporAgamaItem[] {
  const normalizedClass = className.trim().toUpperCase();
  const grade = getGradeLevel(normalizedClass);

  return allItems
    .filter((item) => {
      if (!includeInactive && !item.active) return false;
      if (item.scopeType === 'global') return true;
      if (item.scopeType === 'grade') return String(item.scopeValue) === grade;
      if (item.scopeType === 'class') {
        return String(item.scopeValue || '').trim().toUpperCase() === normalizedClass;
      }
      return true;
    })
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
}

export async function addCustomRaporAgamaItem(input: {
  category: 'doa' | 'hadits' | 'amaliyah' | 'tahfidz' | 'surah_pilihan';
  titleLatin: string;
  titleArabic?: string;
  scopeType: RaporAgamaItemScope;
  scopeValue?: string;
  createdByName?: string;
  currentItems?: RaporAgamaItem[];
}): Promise<RaporAgamaItem> {
  const existing =
    input.currentItems && input.currentItems.length > 0
      ? input.currentItems
      : await fetchRaporAgamaItems();
  const sameCategory = existing.filter((i) => i.category === input.category);
  const maxOrder = sameCategory.reduce((max, i) => Math.max(max, i.sortOrder), 0);

  const cleanSlug = input.titleLatin
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 24);
  const newItem: RaporAgamaItem = {
    id: `${input.category}_custom_${cleanSlug || 'item'}_${Date.now()}`,
    category: input.category,
    titleLatin: input.titleLatin.trim(),
    titleArabic: (input.titleArabic || '').trim(),
    scopeType: input.scopeType,
    scopeValue: (input.scopeValue || '').trim(),
    sortOrder: maxOrder + 1,
    isDefault: false,
    active: true,
    createdByName: input.createdByName || '',
  };

  if (isRaporAgamaSupabaseConfigured()) {
    const { error } = await supabaseRaporAgama.from('rapor_agama_items').insert({
      id: newItem.id,
      category: newItem.category,
      title_latin: newItem.titleLatin,
      title_arabic: newItem.titleArabic || '',
      scope_type: newItem.scopeType,
      scope_value: newItem.scopeValue || '',
      sort_order: newItem.sortOrder,
      is_default: false,
      active: true,
      created_by_name: newItem.createdByName || '',
      updated_at: new Date().toISOString(),
    });
    if (error) {
      throw formatRaporAgamaSupabaseError('Gagal menambah materi baru ke Supabase', error);
    }
  }

  const next = [...existing, newItem];
  safeWriteJson(LOCAL_ITEMS_KEY, next);
  writeMetaTimestamp('items');

  return newItem;
}

export async function updateRaporAgamaItem(
  itemId: string,
  updates: Partial<
    Pick<
      RaporAgamaItem,
      'titleLatin' | 'titleArabic' | 'active' | 'sortOrder' | 'scopeType' | 'scopeValue'
    >
  >,
  currentItems?: RaporAgamaItem[]
): Promise<RaporAgamaItem[]> {
  const existing =
    currentItems && currentItems.length > 0
      ? currentItems
      : await fetchRaporAgamaItems();

  if (isRaporAgamaSupabaseConfigured()) {
    const dbUpdates: Record<string, any> = { updated_at: new Date().toISOString() };
    if (updates.titleLatin !== undefined) dbUpdates.title_latin = updates.titleLatin;
    if (updates.titleArabic !== undefined) dbUpdates.title_arabic = updates.titleArabic;
    if (updates.active !== undefined) dbUpdates.active = updates.active;
    if (updates.sortOrder !== undefined) dbUpdates.sort_order = updates.sortOrder;
    if (updates.scopeType !== undefined) dbUpdates.scope_type = updates.scopeType;
    if (updates.scopeValue !== undefined) dbUpdates.scope_value = updates.scopeValue;

    const { error } = await supabaseRaporAgama
      .from('rapor_agama_items')
      .update(dbUpdates)
      .eq('id', itemId);

    if (error) {
      throw formatRaporAgamaSupabaseError('Gagal memperbarui materi di Supabase', error);
    }
  }

  const next = existing.map((item) =>
    item.id === itemId ? { ...item, ...updates } : item
  );
  safeWriteJson(LOCAL_ITEMS_KEY, next);
  writeMetaTimestamp('items');

  return next;
}

export async function archiveRaporAgamaItem(
  itemId: string,
  currentItems?: RaporAgamaItem[]
): Promise<RaporAgamaItem[]> {
  return updateRaporAgamaItem(itemId, { active: false }, currentItems);
}

export async function deleteCustomRaporAgamaItem(
  itemId: string,
  currentItems?: RaporAgamaItem[]
): Promise<RaporAgamaItem[]> {
  const existing =
    currentItems && currentItems.length > 0
      ? currentItems
      : await fetchRaporAgamaItems();
  const target = existing.find((i) => i.id === itemId);
  if (!target) return existing;

  if (target.isDefault) {
    // Default items are soft-deactivated so seed integrity stays intact
    return updateRaporAgamaItem(itemId, { active: false }, existing);
  }

  if (isRaporAgamaSupabaseConfigured()) {
    const { error } = await supabaseRaporAgama
      .from('rapor_agama_items')
      .delete()
      .eq('id', itemId);

    if (error) {
      throw formatRaporAgamaSupabaseError('Gagal menghapus materi di Supabase', error);
    }
  }

  const next = existing.filter((i) => i.id !== itemId);
  safeWriteJson(LOCAL_ITEMS_KEY, next);
  writeMetaTimestamp('items');

  return next;
}

// ============================================================
// SCORES (PER CLASS + PERIOD)
// ============================================================

function buildScoresCacheKey(
  schoolYear: string,
  semester: 'Ganjil' | 'Genap',
  className: string
): string {
  const cleanYear = schoolYear.replace(/[^0-9a-zA-Z]/g, '_');
  return `${LOCAL_SCORES_PREFIX}${cleanYear}_${semester}_${className.toUpperCase()}`;
}

export type ClassScoresMap = Record<string, Record<string, RaporAgamaPredicate>>; // { [studentId]: { [itemId]: predicate } }

export async function fetchRaporAgamaClassScores(params: {
  schoolYear: string;
  semester: 'Ganjil' | 'Genap';
  className: string;
  forceRefresh?: boolean;
}): Promise<ClassScoresMap> {
  const { schoolYear, semester, className, forceRefresh = false } = params;
  const cacheKey = buildScoresCacheKey(schoolYear, semester, className);
  const localMap = safeReadJson<ClassScoresMap>(cacheKey, {});

  if (!isRaporAgamaSupabaseConfigured()) {
    return localMap;
  }

  // Hemat egress saat guru berpindah-pindah kelas/tab dalam 3 menit terakhir
  if (!forceRefresh) {
    const lastFetched = scoresFetchedAtByKey.get(cacheKey) || 0;
    if (lastFetched > 0 && Date.now() - lastFetched < SCORES_CACHE_TTL_MS) {
      return localMap;
    }
  }

  try {
    // Paginate in chunks of 1000 rows so classes with >10 students × 99 items are never truncated
    const PAGE_SIZE = 1000;
    const allRows: Array<{ student_id: string; item_id: string; predicate: string }> = [];
    let from = 0;

    while (true) {
      const { data, error } = await supabaseRaporAgama
        .from('rapor_agama_scores')
        .select('student_id, item_id, predicate')
        .eq('school_year', schoolYear)
        .eq('semester', semester)
        .eq('class_name', className)
        .neq('predicate', '')
        .order('id', { ascending: true })
        .range(from, from + PAGE_SIZE - 1);

      if (error) {
        console.warn('Supabase Rapor Agama scores fetch error:', error.message);
        recordSyncError('scores', 'Gagal memuat nilai Rapor Agama', error);
        return localMap;
      }

      if (!data || data.length === 0) {
        break;
      }

      allRows.push(...(data as Array<{ student_id: string; item_id: string; predicate: string }>));

      if (data.length < PAGE_SIZE) {
        break;
      }

      from += PAGE_SIZE;
      // Safety cap to prevent accidental infinite loop
      if (from > 50000) break;
    }

    clearSyncError('scores');
    const map: ClassScoresMap = {};
    allRows.forEach((row) => {
      const sid = String(row.student_id);
      const iid = String(row.item_id);
      const pred = (row.predicate || '') as RaporAgamaPredicate;
      if (!map[sid]) map[sid] = {};
      map[sid][iid] = pred;
    });

    safeWriteJson(cacheKey, map);
    scoresFetchedAtByKey.set(cacheKey, Date.now());
    return map;
  } catch (err) {
    console.warn('Error fetching Rapor Agama class scores:', err);
    recordSyncError('scores', 'Gagal terhubung ke server nilai Rapor Agama', err);
    return localMap;
  }
}

export async function saveRaporAgamaScoresBatch(params: {
  schoolYear: string;
  semester: 'Ganjil' | 'Genap';
  className: string;
  records: Array<{ studentId: string; itemId: string; predicate: RaporAgamaPredicate }>;
  itemsLookup: Record<string, RaporAgamaItem>;
  permission: RaporAgamaClassPermission;
  actorName: string;
  baseScoresMap?: ClassScoresMap;
}): Promise<ClassScoresMap> {
  const {
    schoolYear,
    semester,
    className,
    records,
    itemsLookup,
    permission,
    actorName,
    baseScoresMap,
  } = params;

  // Enforce strict category write permission before writing anywhere
  const allowedCategories = new Set(permission.editableCategories);
  const filteredRecords = records.filter((rec) => {
    const item = itemsLookup[rec.itemId];
    if (!item) return false;
    return allowedCategories.has(item.category);
  });

  if (filteredRecords.length === 0) {
    return baseScoresMap || fetchRaporAgamaClassScores({ schoolYear, semester, className });
  }

  // Write to Supabase FIRST so local cache never diverges on server/network failure
  if (isRaporAgamaSupabaseConfigured()) {
    const now = new Date().toISOString();
    const toUpsert = filteredRecords.filter((rec) => rec.predicate !== '');
    const toDelete = filteredRecords.filter((rec) => rec.predicate === '');

    if (toDelete.length > 0) {
      const deleteIds = toDelete.map(
        (rec) => `${schoolYear.replace(/[^0-9]/g, '')}_${semester}_${rec.studentId}_${rec.itemId}`
      );
      const DEL_CHUNK = 200;
      for (let i = 0; i < deleteIds.length; i += DEL_CHUNK) {
        const sliceIds = deleteIds.slice(i, i + DEL_CHUNK);
        const { error: delError } = await supabaseRaporAgama
          .from('rapor_agama_scores')
          .delete()
          .in('id', sliceIds);

        if (delError) {
          throw formatRaporAgamaSupabaseError('Gagal menghapus nilai kosong di Supabase', delError);
        }
      }
    }

    if (toUpsert.length > 0) {
      const payload: Array<Record<string, any>> = toUpsert.map((rec) => ({
        id: `${schoolYear.replace(/[^0-9]/g, '')}_${semester}_${rec.studentId}_${rec.itemId}`,
        school_year: schoolYear,
        semester,
        student_id: rec.studentId,
        class_name: className,
        item_id: rec.itemId,
        predicate: rec.predicate,
        updated_by_name: actorName,
        updated_by_role: permission.roleMode,
        updated_at: now,
      }));

      // Batch upserts in chunks of 300 rows to stay well under payload limits
      const CHUNK = 300;
      for (let i = 0; i < payload.length; i += CHUNK) {
        const slice = payload.slice(i, i + CHUNK);
        const { error } = await supabaseRaporAgama
          .from('rapor_agama_scores')
          .upsert(slice, { onConflict: 'school_year,semester,student_id,item_id' });

        if (error) {
          throw formatRaporAgamaSupabaseError('Gagal menyimpan nilai Rapor Agama ke Supabase', error);
        }
      }
    }
  }

  // Only update local cache AFTER server write succeeds (or when in offline/local mode)
  const cacheKey = buildScoresCacheKey(schoolYear, semester, className);
  const sourceMap = baseScoresMap || safeReadJson<ClassScoresMap>(cacheKey, {});
  const currentMap: ClassScoresMap = {};
  Object.entries(sourceMap).forEach(([sid, itemsObj]) => {
    currentMap[sid] = { ...itemsObj };
  });

  filteredRecords.forEach((rec) => {
    if (!currentMap[rec.studentId]) currentMap[rec.studentId] = {};
    if (rec.predicate) {
      currentMap[rec.studentId][rec.itemId] = rec.predicate;
    } else {
      delete currentMap[rec.studentId][rec.itemId];
    }
  });

  safeWriteJson(cacheKey, currentMap);
  scoresFetchedAtByKey.set(cacheKey, Date.now());

  return currentMap;
}

// ============================================================
// ACCESS RESOLUTION (ADMIN vs USTADZ PEMBIMBING vs WALI KELAS)
// ============================================================

export function resolveRaporAgamaPermissions(params: {
  allClasses: string[];
  isAdmin: boolean;
  teacher: TeacherUser | null;
  mentors: RaporAgamaMentorAssignment[];
  walasClassNames: string[]; // Classes where this teacher is Wali Kelas
}): Record<string, RaporAgamaClassPermission> {
  const { allClasses, isAdmin, teacher, mentors, walasClassNames } = params;
  const walasSet = new Set(walasClassNames.map((c) => c.trim().toUpperCase()));
  const result: Record<string, RaporAgamaClassPermission> = {};

  allClasses.forEach((cls) => {
    const normalizedClass = cls.trim().toUpperCase();
    const gradeLevel = getGradeLevel(normalizedClass);
    const assignedMentor = getMentorForClass(mentors, normalizedClass);
    const mentorSignatureName = assignedMentor?.signatureName || 'USTADZ PEMBIMBING';

    if (isAdmin) {
      result[cls] = {
        className: cls,
        gradeLevel,
        roleMode: 'admin',
        editableCategories: ALL_RAPOR_AGAMA_CATEGORIES,
        canManageCustomItems: true,
        mentorSignatureName,
      };
      return;
    }

    const isMentorForClass =
      Boolean(teacher) &&
      Boolean(assignedMentor) &&
      doesTeacherMatchSignature(teacher, assignedMentor!);

    if (isMentorForClass) {
      result[cls] = {
        className: cls,
        gradeLevel,
        roleMode: 'mentor',
        editableCategories: ALL_RAPOR_AGAMA_CATEGORIES,
        canManageCustomItems: true,
        mentorSignatureName,
      };
      return;
    }

    if (walasSet.has(normalizedClass)) {
      result[cls] = {
        className: cls,
        gradeLevel,
        roleMode: 'walas',
        editableCategories: WALAS_EDITABLE_CATEGORIES, // STRICTLY Do'a & Hadits ONLY
        canManageCustomItems: true, // Can add Do'a & Hadits ONLY
        mentorSignatureName,
      };
      return;
    }

    result[cls] = {
      className: cls,
      gradeLevel,
      roleMode: 'none',
      editableCategories: [],
      canManageCustomItems: false,
      mentorSignatureName,
    };
  });

  return result;
}
