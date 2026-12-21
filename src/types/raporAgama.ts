export type RaporAgamaCategory =
  | 'tahfidz'
  | 'doa'
  | 'amaliyah'
  | 'surah_pilihan'
  | 'hadits';

export type RaporAgamaPredicate = 'A' | 'B' | 'C' | '';

export type RaporAgamaItemScope = 'global' | 'grade' | 'class';

export interface RaporAgamaItem {
  id: string;
  category: RaporAgamaCategory;
  titleLatin: string;
  titleArabic?: string;
  scopeType: RaporAgamaItemScope;
  scopeValue?: string; // '' for global, '1'..'6' for grade, '2C' for class
  sortOrder: number;
  isDefault: boolean;
  active: boolean;
  createdByName?: string;
}

export interface RaporAgamaMentorAssignment {
  id: string;
  gradeLevel: string; // '1'..'6'
  classOverride?: string; // '' for whole grade, or '2C' for rombel override
  teacherId?: string;
  signatureName: string; // e.g., 'UST. IKSAN FAULIAN'
}

export interface RaporAgamaSettings {
  id: string;
  foundationName: string;
  schoolName: string;
  legalLine: string;
  addressLine: string;
  contactLine: string;
  logoUrl?: string;
  headmasterName: string;
  reportDatePlace: string;
  activeSchoolYear: string;
  activeSemester: 'Ganjil' | 'Genap';
}

export interface RaporAgamaScoreRecord {
  studentId: string;
  className: string;
  schoolYear: string;
  semester: 'Ganjil' | 'Genap';
  itemId: string;
  predicate: RaporAgamaPredicate;
  updatedByName?: string;
  updatedByRole?: string;
  updatedAt?: string;
}

export type RaporAgamaRoleMode = 'admin' | 'mentor' | 'walas' | 'none';

export interface RaporAgamaClassPermission {
  className: string;
  gradeLevel: string;
  roleMode: RaporAgamaRoleMode;
  editableCategories: RaporAgamaCategory[];
  canManageCustomItems: boolean;
  mentorSignatureName: string;
}

export const RAPOR_AGAMA_CATEGORY_META: Record<
  RaporAgamaCategory,
  {
    key: RaporAgamaCategory;
    label: string;
    shortLabel: string;
    pdfTitle: string;
    pdfSubTitle?: string;
    description: string;
  }
> = {
  tahfidz: {
    key: 'tahfidz',
    label: 'Tahfidz (Juz 30)',
    shortLabel: 'Tahfidz',
    pdfTitle: 'TAHFIDZ',
    description: 'Hafalan 38 surah Juz 30 beserta predikat capaian',
  },
  doa: {
    key: 'doa',
    label: "Ibadah Qouliyah / Do'a",
    shortLabel: "Do'a",
    pdfTitle: 'IBADAH QOULIYAH',
    pdfSubTitle: 'AL-YAUMIYYAH',
    description: "Hafalan do'a sehari-hari (fleksibel tambah do'a baru)",
  },
  amaliyah: {
    key: 'amaliyah',
    label: "Ibadah 'Amaliyah",
    shortLabel: 'Amaliyah',
    pdfTitle: "IBADAH 'AMALIYAH",
    description: 'Penilaian praktik ibadah wudlu, shalat, dan tilawah',
  },
  surah_pilihan: {
    key: 'surah_pilihan',
    label: 'Surah Pilihan',
    shortLabel: 'Surah Pilihan',
    pdfTitle: 'SURAH PILIHAN',
    description: 'Hafalan dan bacaan surah-surah pilihan',
  },
  hadits: {
    key: 'hadits',
    label: 'Hadits Pilihan',
    shortLabel: 'Hadits',
    pdfTitle: 'HADITS PILIHAN',
    description: 'Hafalan hadits pilihan (fleksibel tambah hadits baru)',
  },
};

export function getRaporAgamaKeterangan(predicate: RaporAgamaPredicate): string {
  switch (predicate) {
    case 'A':
      return 'SANGAT BAIK';
    case 'B':
      return 'BAIK';
    case 'C':
      return 'CUKUP';
    default:
      return '-';
  }
}

export const DEFAULT_RAPOR_AGAMA_SETTINGS: RaporAgamaSettings = {
  id: 'default',
  foundationName: 'YAYASAN DAARUL FIKRI TIGARAKSA',
  schoolName: 'SEKOLAH DASAR ISLAM TERPADU AL FIKRI',
  legalLine:
    'Akte Notaris No.02 Tanggal 03 Juli 2001 Juncto No.01 Tanggal 02 Mei 2011 NSS : 102280302038 NPSN : 20614083',
  addressLine:
    'Jl. Aria Jaya Sentika Perum Puri Permai 1 Blok B.9 No.12A Kec. Tigaraksa Kab. Tangerang Prov. Banten',
  contactLine: 'Kode Pos 15720 Telp : 021-5991258 e-mail : sdsalfikri@gmail.com',
  logoUrl: '',
  headmasterName: 'H. M. HALIM MUSTOMI, S.Pd',
  reportDatePlace: 'Tangerang, 21 Desember 2026',
  activeSchoolYear: '2026/2027',
  activeSemester: 'Ganjil',
};

export const DEFAULT_RAPOR_AGAMA_MENTORS: RaporAgamaMentorAssignment[] = [
  { id: 'mentor_grade_1', gradeLevel: '1', classOverride: '', teacherId: '', signatureName: 'UST. IKSAN FAULIAN' },
  { id: 'mentor_grade_2', gradeLevel: '2', classOverride: '', teacherId: '', signatureName: 'UST. IKSAN FAULIAN' },
  { id: 'mentor_grade_3', gradeLevel: '3', classOverride: '', teacherId: '', signatureName: 'UST. IKSAN FAULIAN' },
  { id: 'mentor_grade_4', gradeLevel: '4', classOverride: '', teacherId: '', signatureName: 'UST. IKHLASUL AMAL' },
  { id: 'mentor_grade_5', gradeLevel: '5', classOverride: '', teacherId: '', signatureName: 'UST. IKHLASUL AMAL' },
  { id: 'mentor_grade_6', gradeLevel: '6', classOverride: '', teacherId: '', signatureName: 'UST. IKHLASUL AMAL' },
];

const RAW_TAHFIDZ: Array<{ id: string; ar: string; latin: string }> = [
  { id: 'tahfidz_01', ar: 'الفاتحة', latin: 'Al-Fatihah' },
  { id: 'tahfidz_02', ar: 'الناس', latin: 'An-Nas' },
  { id: 'tahfidz_03', ar: 'الفلق', latin: 'Al-Falaq' },
  { id: 'tahfidz_04', ar: 'الإخلاص', latin: 'Al-Ikhlas' },
  { id: 'tahfidz_05', ar: 'اللهب', latin: 'Al-Lahab' },
  { id: 'tahfidz_06', ar: 'النصر', latin: 'An-Nashr' },
  { id: 'tahfidz_07', ar: 'الكافرون', latin: 'Al-Kafirun' },
  { id: 'tahfidz_08', ar: 'الكوثر', latin: 'Al-Kautsar' },
  { id: 'tahfidz_09', ar: 'الماعون', latin: "Al-Ma'un" },
  { id: 'tahfidz_10', ar: 'القريش', latin: 'Quraisy' },
  { id: 'tahfidz_11', ar: 'الفيل', latin: 'Al-Fil' },
  { id: 'tahfidz_12', ar: 'الهمزة', latin: 'Al-Humazah' },
  { id: 'tahfidz_13', ar: 'العصر', latin: "Al-'Ashr" },
  { id: 'tahfidz_14', ar: 'التكاثر', latin: 'At-Takatsur' },
  { id: 'tahfidz_15', ar: 'القارعة', latin: "Al-Qari'ah" },
  { id: 'tahfidz_16', ar: 'العاديات', latin: "Al-'Adiyat" },
  { id: 'tahfidz_17', ar: 'الزلزلة', latin: 'Az-Zalzalah' },
  { id: 'tahfidz_18', ar: 'البينة', latin: 'Al-Bayyinah' },
  { id: 'tahfidz_19', ar: 'القدر', latin: 'Al-Qadr' },
  { id: 'tahfidz_20', ar: 'العلق', latin: "Al-'Alaq" },
  { id: 'tahfidz_21', ar: 'التين', latin: 'At-Tin' },
  { id: 'tahfidz_22', ar: 'الإنشراح', latin: 'Al-Insyirah' },
  { id: 'tahfidz_23', ar: 'الضحى', latin: 'Ad-Dhuha' },
  { id: 'tahfidz_24', ar: 'الليل', latin: 'Al-Lail' },
  { id: 'tahfidz_25', ar: 'الشمس', latin: 'Asy-Syams' },
  { id: 'tahfidz_26', ar: 'البلد', latin: 'Al-Balad' },
  { id: 'tahfidz_27', ar: 'الفجر', latin: 'Al-Fajr' },
  { id: 'tahfidz_28', ar: 'الغاشية', latin: 'Al-Ghasyiyah' },
  { id: 'tahfidz_29', ar: 'الأعلى', latin: "Al-A'la" },
  { id: 'tahfidz_30', ar: 'الطارق', latin: 'Ath-Thariq' },
  { id: 'tahfidz_31', ar: 'البروج', latin: 'Al-Buruj' },
  { id: 'tahfidz_32', ar: 'الإنشقاق', latin: 'Al-Insyiqaq' },
  { id: 'tahfidz_33', ar: 'المطففين', latin: 'Al-Muthaffifin' },
  { id: 'tahfidz_34', ar: 'الإنفطار', latin: 'Al-Infithar' },
  { id: 'tahfidz_35', ar: 'التكوير', latin: 'At-Takwir' },
  { id: 'tahfidz_36', ar: 'عبس', latin: "'Abasa" },
  { id: 'tahfidz_37', ar: 'النازعات', latin: "An-Nazi'at" },
  { id: 'tahfidz_38', ar: 'النبأ', latin: "An-Naba'" },
];

const RAW_DOA: Array<{ id: string; title: string }> = [
  { id: 'doa_01', title: 'Syahadatain' },
  { id: 'doa_02', title: 'Asmaul Husna' },
  { id: 'doa_03', title: "Do'a Sebelum Belajar" },
  { id: 'doa_04', title: "Do'a Mau Makan" },
  { id: 'doa_05', title: "Do'a Setelah Makan" },
  { id: 'doa_06', title: "Do'a Ayat Kursi" },
  { id: 'doa_07', title: "Do'a Memakai Pakaian" },
  { id: 'doa_08', title: "Do'a Melepas Pakaian" },
  { id: 'doa_09', title: "Do'a Mau Tidur" },
  { id: 'doa_10', title: "Do'a Bangun Tidur" },
  { id: 'doa_11', title: "Do'a Masuk Toilet" },
  { id: 'doa_12', title: "Do'a Keluar Toilet" },
  { id: 'doa_13', title: "Do'a Sebelum Mandi" },
  { id: 'doa_14', title: "Do'a Setelah Mandi" },
  { id: 'doa_15', title: "Do'a Setelah Salat Duha" },
  { id: 'doa_16', title: "Do'a Setelah Salat Fardu" },
  { id: 'doa_17', title: "Do'a Bercermin" },
  { id: 'doa_18', title: "Do'a Masuk Rumah" },
  { id: 'doa_19', title: "Do'a Keluar Rumah" },
  { id: 'doa_20', title: "Do'a Menjenguk Orang Sakit" },
  { id: 'doa_21', title: "Do'a Sebelum Wudhu" },
  { id: 'doa_22', title: "Do'a Setelah Wudhu" },
  { id: 'doa_23', title: "Do'a Setelah Azan" },
  { id: 'doa_24', title: "Do'a Masuk Masjid" },
  { id: 'doa_25', title: "Do'a Keluar Masjid" },
  { id: 'doa_26', title: "Do'a Ketika Bersin" },
  { id: 'doa_27', title: "Do'a Mendengar Petir" },
  { id: 'doa_28', title: "Do'a Turun Hujan" },
  { id: 'doa_29', title: "Do'a Sesudah Hujan" },
  { id: 'doa_30', title: "Do'a Naik Kendaraan" },
  { id: 'doa_31', title: 'Niat Wudhu' },
  { id: 'doa_32', title: "Do'a Kafaratul Majlis" },
  { id: 'doa_33', title: "Do'a Kedua Orang Tua" },
  { id: 'doa_34', title: "Do'a Selamat Dunia Akherat" },
  { id: 'doa_35', title: "Do'a Selamat" },
  { id: 'doa_36', title: "Do'a Saidul Istighfar" },
];

const RAW_AMALIYAH: Array<{ id: string; title: string }> = [
  { id: 'amaliyah_01', title: 'Praktik Berwudlu' },
  { id: 'amaliyah_02', title: 'Praktik Shalat' },
  { id: 'amaliyah_03', title: "Tilawah Qur'an" },
];

const RAW_SURAH_PILIHAN: Array<{ id: string; ar: string; latin: string }> = [
  { id: 'surah_pilihan_01', ar: 'يس', latin: '(Ya Siin)' },
  { id: 'surah_pilihan_02', ar: 'الرحمن', latin: '(Ar-Rahmaan)' },
  { id: 'surah_pilihan_03', ar: 'الواقعة', latin: "(Al-Waqi'ah)" },
  { id: 'surah_pilihan_04', ar: 'الملك', latin: '(Al-Mulk)' },
  { id: 'surah_pilihan_05', ar: 'القلم', latin: '(Al-Qalam)' },
];

const RAW_HADITS: Array<{ id: string; title: string }> = [
  { id: 'hadits_01', title: 'Kebersihan' },
  { id: 'hadits_02', title: 'Kasih Sayang' },
  { id: 'hadits_03', title: 'Shalat' },
  { id: 'hadits_04', title: 'Surga Di Telapak Kaki Ibu' },
  { id: 'hadits_05', title: 'Senyum Adalah Sodakoh' },
  { id: 'hadits_06', title: 'Berkata Baik' },
  { id: 'hadits_07', title: 'Berbuat Baik' },
  { id: 'hadits_08', title: 'Dilarang Makan Dan Minum Sambil Berdiri' },
  { id: 'hadits_09', title: 'Niat' },
  { id: 'hadits_10', title: 'Jangan Sombong' },
  { id: 'hadits_11', title: 'Orang Muslim Bersaudara' },
  { id: 'hadits_12', title: 'Menuntut Ilmu' },
  { id: 'hadits_13', title: 'Hormat Kepada Orang Yang Lebih Tua' },
  { id: 'hadits_14', title: 'Taat Kepada Orang Tua' },
  { id: 'hadits_15', title: 'Tentang Salat Berjamaah' },
  { id: 'hadits_16', title: 'Perintah Berinfaq' },
  { id: 'hadits_17', title: 'Tenang Dan Jangan Tergesa-Gesa' },
];

export const DEFAULT_RAPOR_AGAMA_ITEMS: RaporAgamaItem[] = [
  ...RAW_TAHFIDZ.map((item, idx) => ({
    id: item.id,
    category: 'tahfidz' as const,
    titleLatin: item.latin,
    titleArabic: item.ar,
    scopeType: 'global' as const,
    scopeValue: '',
    sortOrder: idx + 1,
    isDefault: true,
    active: true,
  })),
  ...RAW_DOA.map((item, idx) => ({
    id: item.id,
    category: 'doa' as const,
    titleLatin: item.title,
    titleArabic: '',
    scopeType: 'global' as const,
    scopeValue: '',
    sortOrder: idx + 1,
    isDefault: true,
    active: true,
  })),
  ...RAW_AMALIYAH.map((item, idx) => ({
    id: item.id,
    category: 'amaliyah' as const,
    titleLatin: item.title,
    titleArabic: '',
    scopeType: 'global' as const,
    scopeValue: '',
    sortOrder: idx + 1,
    isDefault: true,
    active: true,
  })),
  ...RAW_SURAH_PILIHAN.map((item, idx) => ({
    id: item.id,
    category: 'surah_pilihan' as const,
    titleLatin: item.latin,
    titleArabic: item.ar,
    scopeType: 'global' as const,
    scopeValue: '',
    sortOrder: idx + 1,
    isDefault: true,
    active: true,
  })),
  ...RAW_HADITS.map((item, idx) => ({
    id: item.id,
    category: 'hadits' as const,
    titleLatin: item.title,
    titleArabic: '',
    scopeType: 'global' as const,
    scopeValue: '',
    sortOrder: idx + 1,
    isDefault: true,
    active: true,
  })),
];
