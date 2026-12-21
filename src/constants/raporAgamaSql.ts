// SQL schema script for initializing a new Supabase project dedicated to Rapor Agama.
// Keep in sync with /supabase_rapor_agama_schema.sql

export const RAPOR_AGAMA_SCHEMA_SQL = `-- ============================================================
-- SCHEMA DATABASE SUPABASE BARU — KHUSUS RAPOR AGAMA
-- SDIT AL FIKRI TIGARAKSA
-- Jalankan seluruh skrip ini di SQL Editor Project Supabase Baru
-- ============================================================

-- 1. Tabel Konfigurasi Kop Yayasan, Kepala Sekolah, & Titimangsa
CREATE TABLE IF NOT EXISTS public.rapor_agama_settings (
  id TEXT PRIMARY KEY,
  foundation_name TEXT NOT NULL DEFAULT 'YAYASAN DAARUL FIKRI TIGARAKSA',
  school_name TEXT NOT NULL DEFAULT 'SEKOLAH DASAR ISLAM TERPADU AL FIKRI',
  legal_line TEXT NOT NULL DEFAULT 'Akte Notaris No.02 Tanggal 03 Juli 2001 Juncto No.01 Tanggal 02 Mei 2011 NSS : 102280302038 NPSN : 20614083',
  address_line TEXT NOT NULL DEFAULT 'Jl. Aria Jaya Sentika Perum Puri Permai 1 Blok B.9 No.12A Kec. Tigaraksa Kab. Tangerang Prov. Banten',
  contact_line TEXT NOT NULL DEFAULT 'Kode Pos 15720 Telp : 021-5991258 e-mail : sdsalfikri@gmail.com',
  logo_url TEXT DEFAULT '',
  headmaster_name TEXT NOT NULL DEFAULT 'H. M. HALIM MUSTOMI, S.Pd',
  report_date_place TEXT NOT NULL DEFAULT 'Tangerang, 21 Desember 2026',
  active_school_year TEXT NOT NULL DEFAULT '2026/2027',
  active_semester TEXT NOT NULL DEFAULT 'Ganjil' CHECK (active_semester IN ('Ganjil', 'Genap')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tabel Penugasan Ustadz / Guru Pembimbing per Jenjang (atau Override Rombel)
CREATE TABLE IF NOT EXISTS public.rapor_agama_mentors (
  id TEXT PRIMARY KEY,
  grade_level TEXT NOT NULL,
  class_override TEXT NOT NULL DEFAULT '',
  teacher_id TEXT DEFAULT '',
  signature_name TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rapor_agama_mentors_grade
  ON public.rapor_agama_mentors (grade_level, class_override);

-- 3. Tabel Master Materi Penilaian (Tahfidz, Do'a, Ibadah Amaliyah, Surah Pilihan, Hadits)
CREATE TABLE IF NOT EXISTS public.rapor_agama_items (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('tahfidz', 'doa', 'amaliyah', 'surah_pilihan', 'hadits')),
  title_latin TEXT NOT NULL,
  title_arabic TEXT DEFAULT '',
  scope_type TEXT NOT NULL DEFAULT 'global' CHECK (scope_type IN ('global', 'grade', 'class')),
  scope_value TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 100,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by_name TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rapor_agama_items_cat_order
  ON public.rapor_agama_items (category, sort_order);

-- 4. Tabel Nilai Capaian Rapor Agama per Siswa & Periode
CREATE TABLE IF NOT EXISTS public.rapor_agama_scores (
  id TEXT PRIMARY KEY,
  school_year TEXT NOT NULL,
  semester TEXT NOT NULL CHECK (semester IN ('Ganjil', 'Genap')),
  student_id TEXT NOT NULL,
  class_name TEXT NOT NULL,
  item_id TEXT NOT NULL REFERENCES public.rapor_agama_items(id) ON DELETE CASCADE,
  predicate TEXT NOT NULL DEFAULT '' CHECK (predicate IN ('A', 'B', 'C', '')),
  updated_by_name TEXT DEFAULT '',
  updated_by_role TEXT DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (school_year, semester, student_id, item_id)
);

CREATE INDEX IF NOT EXISTS idx_rapor_agama_scores_class_period
  ON public.rapor_agama_scores (school_year, semester, class_name);

CREATE INDEX IF NOT EXISTS idx_rapor_agama_scores_student_period
  ON public.rapor_agama_scores (school_year, semester, student_id);

-- ============================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================
ALTER TABLE public.rapor_agama_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rapor_agama_mentors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rapor_agama_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rapor_agama_scores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all on rapor_agama_settings" ON public.rapor_agama_settings;
CREATE POLICY "Allow all on rapor_agama_settings"
  ON public.rapor_agama_settings FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all on rapor_agama_mentors" ON public.rapor_agama_mentors;
CREATE POLICY "Allow all on rapor_agama_mentors"
  ON public.rapor_agama_mentors FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all on rapor_agama_items" ON public.rapor_agama_items;
CREATE POLICY "Allow all on rapor_agama_items"
  ON public.rapor_agama_items FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all on rapor_agama_scores" ON public.rapor_agama_scores;
CREATE POLICY "Allow all on rapor_agama_scores"
  ON public.rapor_agama_scores FOR ALL USING (true) WITH CHECK (true);

-- Grant eksplisit agar role anon & authenticated bisa membaca/menulis lewat API
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL PRIVILEGES ON TABLE
  public.rapor_agama_settings,
  public.rapor_agama_mentors,
  public.rapor_agama_items,
  public.rapor_agama_scores
TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- ============================================================
-- SEED DATA AWAL
-- ============================================================
INSERT INTO public.rapor_agama_settings (
  id, foundation_name, school_name, legal_line, address_line, contact_line,
  headmaster_name, report_date_place, active_school_year, active_semester
) VALUES (
  'default',
  'YAYASAN DAARUL FIKRI TIGARAKSA',
  'SEKOLAH DASAR ISLAM TERPADU AL FIKRI',
  'Akte Notaris No.02 Tanggal 03 Juli 2001 Juncto No.01 Tanggal 02 Mei 2011 NSS : 102280302038 NPSN : 20614083',
  'Jl. Aria Jaya Sentika Perum Puri Permai 1 Blok B.9 No.12A Kec. Tigaraksa Kab. Tangerang Prov. Banten',
  'Kode Pos 15720 Telp : 021-5991258 e-mail : sdsalfikri@gmail.com',
  'H. M. HALIM MUSTOMI, S.Pd',
  'Tangerang, 21 Desember 2026',
  '2026/2027',
  'Ganjil'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO public.rapor_agama_mentors (id, grade_level, class_override, teacher_id, signature_name) VALUES
  ('mentor_grade_1', '1', '', '', 'UST. IKSAN FAULIAN'),
  ('mentor_grade_2', '2', '', '', 'UST. IKSAN FAULIAN'),
  ('mentor_grade_3', '3', '', '', 'UST. IKSAN FAULIAN'),
  ('mentor_grade_4', '4', '', '', 'UST. IKHLASUL AMAL'),
  ('mentor_grade_5', '5', '', '', 'UST. IKHLASUL AMAL'),
  ('mentor_grade_6', '6', '', '', 'UST. IKHLASUL AMAL')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.rapor_agama_items (id, category, title_latin, title_arabic, scope_type, scope_value, sort_order, is_default, active) VALUES
  ('tahfidz_01', 'tahfidz', 'Al-Fatihah', 'الفاتحة', 'global', '', 1, TRUE, TRUE),
  ('tahfidz_02', 'tahfidz', 'An-Nas', 'الناس', 'global', '', 2, TRUE, TRUE),
  ('tahfidz_03', 'tahfidz', 'Al-Falaq', 'الفلق', 'global', '', 3, TRUE, TRUE),
  ('tahfidz_04', 'tahfidz', 'Al-Ikhlas', 'الإخلاص', 'global', '', 4, TRUE, TRUE),
  ('tahfidz_05', 'tahfidz', 'Al-Lahab', 'اللهب', 'global', '', 5, TRUE, TRUE),
  ('tahfidz_06', 'tahfidz', 'An-Nashr', 'النصر', 'global', '', 6, TRUE, TRUE),
  ('tahfidz_07', 'tahfidz', 'Al-Kafirun', 'الكافرون', 'global', '', 7, TRUE, TRUE),
  ('tahfidz_08', 'tahfidz', 'Al-Kautsar', 'الكوثر', 'global', '', 8, TRUE, TRUE),
  ('tahfidz_09', 'tahfidz', 'Al-Ma''un', 'الماعون', 'global', '', 9, TRUE, TRUE),
  ('tahfidz_10', 'tahfidz', 'Quraisy', 'القريش', 'global', '', 10, TRUE, TRUE),
  ('tahfidz_11', 'tahfidz', 'Al-Fil', 'الفيل', 'global', '', 11, TRUE, TRUE),
  ('tahfidz_12', 'tahfidz', 'Al-Humazah', 'الهمزة', 'global', '', 12, TRUE, TRUE),
  ('tahfidz_13', 'tahfidz', 'Al-''Ashr', 'العصر', 'global', '', 13, TRUE, TRUE),
  ('tahfidz_14', 'tahfidz', 'At-Takatsur', 'التكاثر', 'global', '', 14, TRUE, TRUE),
  ('tahfidz_15', 'tahfidz', 'Al-Qari''ah', 'القارعة', 'global', '', 15, TRUE, TRUE),
  ('tahfidz_16', 'tahfidz', 'Al-''Adiyat', 'العاديات', 'global', '', 16, TRUE, TRUE),
  ('tahfidz_17', 'tahfidz', 'Az-Zalzalah', 'الزلزلة', 'global', '', 17, TRUE, TRUE),
  ('tahfidz_18', 'tahfidz', 'Al-Bayyinah', 'البينة', 'global', '', 18, TRUE, TRUE),
  ('tahfidz_19', 'tahfidz', 'Al-Qadr', 'القدر', 'global', '', 19, TRUE, TRUE),
  ('tahfidz_20', 'tahfidz', 'Al-''Alaq', 'العلق', 'global', '', 20, TRUE, TRUE),
  ('tahfidz_21', 'tahfidz', 'At-Tin', 'التين', 'global', '', 21, TRUE, TRUE),
  ('tahfidz_22', 'tahfidz', 'Al-Insyirah', 'الإنشراح', 'global', '', 22, TRUE, TRUE),
  ('tahfidz_23', 'tahfidz', 'Ad-Dhuha', 'الضحى', 'global', '', 23, TRUE, TRUE),
  ('tahfidz_24', 'tahfidz', 'Al-Lail', 'الليل', 'global', '', 24, TRUE, TRUE),
  ('tahfidz_25', 'tahfidz', 'Asy-Syams', 'الشمس', 'global', '', 25, TRUE, TRUE),
  ('tahfidz_26', 'tahfidz', 'Al-Balad', 'البلد', 'global', '', 26, TRUE, TRUE),
  ('tahfidz_27', 'tahfidz', 'Al-Fajr', 'الفجر', 'global', '', 27, TRUE, TRUE),
  ('tahfidz_28', 'tahfidz', 'Al-Ghasyiyah', 'الغاشية', 'global', '', 28, TRUE, TRUE),
  ('tahfidz_29', 'tahfidz', 'Al-A''la', 'الأعلى', 'global', '', 29, TRUE, TRUE),
  ('tahfidz_30', 'tahfidz', 'Ath-Thariq', 'الطارق', 'global', '', 30, TRUE, TRUE),
  ('tahfidz_31', 'tahfidz', 'Al-Buruj', 'البروج', 'global', '', 31, TRUE, TRUE),
  ('tahfidz_32', 'tahfidz', 'Al-Insyiqaq', 'الإنشقاق', 'global', '', 32, TRUE, TRUE),
  ('tahfidz_33', 'tahfidz', 'Al-Muthaffifin', 'المطففين', 'global', '', 33, TRUE, TRUE),
  ('tahfidz_34', 'tahfidz', 'Al-Infithar', 'الإنفطار', 'global', '', 34, TRUE, TRUE),
  ('tahfidz_35', 'tahfidz', 'At-Takwir', 'التكوير', 'global', '', 35, TRUE, TRUE),
  ('tahfidz_36', 'tahfidz', '''Abasa', 'عبس', 'global', '', 36, TRUE, TRUE),
  ('tahfidz_37', 'tahfidz', 'An-Nazi''at', 'النازعات', 'global', '', 37, TRUE, TRUE),
  ('tahfidz_38', 'tahfidz', 'An-Naba''', 'النبأ', 'global', '', 38, TRUE, TRUE),
  ('doa_01', 'doa', 'Syahadatain', '', 'global', '', 1, TRUE, TRUE),
  ('doa_02', 'doa', 'Asmaul Husna', '', 'global', '', 2, TRUE, TRUE),
  ('doa_03', 'doa', 'Do''a Sebelum Belajar', '', 'global', '', 3, TRUE, TRUE),
  ('doa_04', 'doa', 'Do''a Mau Makan', '', 'global', '', 4, TRUE, TRUE),
  ('doa_05', 'doa', 'Do''a Setelah Makan', '', 'global', '', 5, TRUE, TRUE),
  ('doa_06', 'doa', 'Do''a Ayat Kursi', '', 'global', '', 6, TRUE, TRUE),
  ('doa_07', 'doa', 'Do''a Memakai Pakaian', '', 'global', '', 7, TRUE, TRUE),
  ('doa_08', 'doa', 'Do''a Melepas Pakaian', '', 'global', '', 8, TRUE, TRUE),
  ('doa_09', 'doa', 'Do''a Mau Tidur', '', 'global', '', 9, TRUE, TRUE),
  ('doa_10', 'doa', 'Do''a Bangun Tidur', '', 'global', '', 10, TRUE, TRUE),
  ('doa_11', 'doa', 'Do''a Masuk Toilet', '', 'global', '', 11, TRUE, TRUE),
  ('doa_12', 'doa', 'Do''a Keluar Toilet', '', 'global', '', 12, TRUE, TRUE),
  ('doa_13', 'doa', 'Do''a Sebelum Mandi', '', 'global', '', 13, TRUE, TRUE),
  ('doa_14', 'doa', 'Do''a Setelah Mandi', '', 'global', '', 14, TRUE, TRUE),
  ('doa_15', 'doa', 'Do''a Setelah Salat Duha', '', 'global', '', 15, TRUE, TRUE),
  ('doa_16', 'doa', 'Do''a Setelah Salat Fardu', '', 'global', '', 16, TRUE, TRUE),
  ('doa_17', 'doa', 'Do''a Bercermin', '', 'global', '', 17, TRUE, TRUE),
  ('doa_18', 'doa', 'Do''a Masuk Rumah', '', 'global', '', 18, TRUE, TRUE),
  ('doa_19', 'doa', 'Do''a Keluar Rumah', '', 'global', '', 19, TRUE, TRUE),
  ('doa_20', 'doa', 'Do''a Menjenguk Orang Sakit', '', 'global', '', 20, TRUE, TRUE),
  ('doa_21', 'doa', 'Do''a Sebelum Wudhu', '', 'global', '', 21, TRUE, TRUE),
  ('doa_22', 'doa', 'Do''a Setelah Wudhu', '', 'global', '', 22, TRUE, TRUE),
  ('doa_23', 'doa', 'Do''a Setelah Azan', '', 'global', '', 23, TRUE, TRUE),
  ('doa_24', 'doa', 'Do''a Masuk Masjid', '', 'global', '', 24, TRUE, TRUE),
  ('doa_25', 'doa', 'Do''a Keluar Masjid', '', 'global', '', 25, TRUE, TRUE),
  ('doa_26', 'doa', 'Do''a Ketika Bersin', '', 'global', '', 26, TRUE, TRUE),
  ('doa_27', 'doa', 'Do''a Mendengar Petir', '', 'global', '', 27, TRUE, TRUE),
  ('doa_28', 'doa', 'Do''a Turun Hujan', '', 'global', '', 28, TRUE, TRUE),
  ('doa_29', 'doa', 'Do''a Sesudah Hujan', '', 'global', '', 29, TRUE, TRUE),
  ('doa_30', 'doa', 'Do''a Naik Kendaraan', '', 'global', '', 30, TRUE, TRUE),
  ('doa_31', 'doa', 'Niat Wudhu', '', 'global', '', 31, TRUE, TRUE),
  ('doa_32', 'doa', 'Do''a Kafaratul Majlis', '', 'global', '', 32, TRUE, TRUE),
  ('doa_33', 'doa', 'Do''a Kedua Orang Tua', '', 'global', '', 33, TRUE, TRUE),
  ('doa_34', 'doa', 'Do''a Selamat Dunia Akherat', '', 'global', '', 34, TRUE, TRUE),
  ('doa_35', 'doa', 'Do''a Selamat', '', 'global', '', 35, TRUE, TRUE),
  ('doa_36', 'doa', 'Do''a Saidul Istighfar', '', 'global', '', 36, TRUE, TRUE),
  ('amaliyah_01', 'amaliyah', 'Praktik Berwudlu', '', 'global', '', 1, TRUE, TRUE),
  ('amaliyah_02', 'amaliyah', 'Praktik Shalat', '', 'global', '', 2, TRUE, TRUE),
  ('amaliyah_03', 'amaliyah', 'Tilawah Qur''an', '', 'global', '', 3, TRUE, TRUE),
  ('surah_pilihan_01', 'surah_pilihan', '(Ya Siin)', 'يس', 'global', '', 1, TRUE, TRUE),
  ('surah_pilihan_02', 'surah_pilihan', '(Ar-Rahmaan)', 'الرحمن', 'global', '', 2, TRUE, TRUE),
  ('surah_pilihan_03', 'surah_pilihan', '(Al-Waqi''ah)', 'الواقعة', 'global', '', 3, TRUE, TRUE),
  ('surah_pilihan_04', 'surah_pilihan', '(Al-Mulk)', 'الملك', 'global', '', 4, TRUE, TRUE),
  ('surah_pilihan_05', 'surah_pilihan', '(Al-Qalam)', 'القلم', 'global', '', 5, TRUE, TRUE),
  ('hadits_01', 'hadits', 'Kebersihan', '', 'global', '', 1, TRUE, TRUE),
  ('hadits_02', 'hadits', 'Kasih Sayang', '', 'global', '', 2, TRUE, TRUE),
  ('hadits_03', 'hadits', 'Shalat', '', 'global', '', 3, TRUE, TRUE),
  ('hadits_04', 'hadits', 'Surga Di Telapak Kaki Ibu', '', 'global', '', 4, TRUE, TRUE),
  ('hadits_05', 'hadits', 'Senyum Adalah Sodakoh', '', 'global', '', 5, TRUE, TRUE),
  ('hadits_06', 'hadits', 'Berkata Baik', '', 'global', '', 6, TRUE, TRUE),
  ('hadits_07', 'hadits', 'Berbuat Baik', '', 'global', '', 7, TRUE, TRUE),
  ('hadits_08', 'hadits', 'Dilarang Makan Dan Minum Sambil Berdiri', '', 'global', '', 8, TRUE, TRUE),
  ('hadits_09', 'hadits', 'Niat', '', 'global', '', 9, TRUE, TRUE),
  ('hadits_10', 'hadits', 'Jangan Sombong', '', 'global', '', 10, TRUE, TRUE),
  ('hadits_11', 'hadits', 'Orang Muslim Bersaudara', '', 'global', '', 11, TRUE, TRUE),
  ('hadits_12', 'hadits', 'Menuntut Ilmu', '', 'global', '', 12, TRUE, TRUE),
  ('hadits_13', 'hadits', 'Hormat Kepada Orang Yang Lebih Tua', '', 'global', '', 13, TRUE, TRUE),
  ('hadits_14', 'hadits', 'Taat Kepada Orang Tua', '', 'global', '', 14, TRUE, TRUE),
  ('hadits_15', 'hadits', 'Tentang Salat Berjamaah', '', 'global', '', 15, TRUE, TRUE),
  ('hadits_16', 'hadits', 'Perintah Berinfaq', '', 'global', '', 16, TRUE, TRUE),
  ('hadits_17', 'hadits', 'Tenang Dan Jangan Tergesa-Gesa', '', 'global', '', 17, TRUE, TRUE)
ON CONFLICT (id) DO NOTHING;

NOTIFY pgrst, 'reload schema';
`;

export const RAPOR_AGAMA_GRANT_SQL = `GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL PRIVILEGES ON TABLE
  public.rapor_agama_settings,
  public.rapor_agama_mentors,
  public.rapor_agama_items,
  public.rapor_agama_scores
TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
NOTIFY pgrst, 'reload schema';`;
