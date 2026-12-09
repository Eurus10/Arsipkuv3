import { ExamType } from '../../types/analysisTypes';
import {
  AcademicPeriod,
  getActiveAcademicPeriod,
} from '../teacherAcademicAccessService';

export interface SmartAnalysisDefaults {
  examType: ExamType;
  schoolYear: string;
  semester: 'Ganjil' | 'Genap';
  periodLabel: string;
  isFromActivePeriod: boolean;
}

/**
 * Menentukan tahun pelajaran & semester fallback dari tanggal kalender
 * apabila periode akademik Supabase belum termuat / offline.
 */
export function inferCalendarAcademicFallback(nowDate: Date = new Date()): {
  schoolYear: string;
  semester: 'Ganjil' | 'Genap';
} {
  const month = nowDate.getMonth() + 1; // 1 - 12
  const year = nowDate.getFullYear();

  if (month >= 7) {
    return {
      schoolYear: `${year}/${year + 1}`,
      semester: 'Ganjil',
    };
  }

  return {
    schoolYear: `${year - 1}/${year}`,
    semester: 'Genap',
  };
}

/**
 * Menentukan default jenis ujian berdasarkan kombinasi:
 * - Semester aktif ('Ganjil' / 'Genap')
 * - Tanggal kalender:
 *   * Ganjil: sebelum 25 November => 'STS1'; mulai 25 November / Desember / Januari => 'SAS 1'
 *   * Genap : sebelum Mei (Januari - April) => 'STS2'; Mei - Juni => 'SAT'
 */
export function resolveDefaultExamTypeForPeriodAndDate(
  semester: 'Ganjil' | 'Genap',
  nowDate: Date = new Date()
): ExamType {
  const month = nowDate.getMonth() + 1; // 1 - 12
  const day = nowDate.getDate();

  if (semester === 'Ganjil') {
    if ((month === 11 && day >= 25) || month === 12 || month === 1) {
      return 'SAS 1';
    }
    return 'STS1';
  }

  // Semester === 'Genap'
  if (month >= 5 && month <= 6) {
    return 'SAT';
  }
  return 'STS2';
}

/**
 * Sinkron menyelesaikan default Tahun Pelajaran & Jenis Ujian.
 * - Tidak pernah mengubah periode aktif di database (hanya membaca).
 */
export function resolveSmartAnalysisDefaults(
  academicPeriod?: AcademicPeriod | null,
  nowDate: Date = new Date()
): SmartAnalysisDefaults {
  const fallback = inferCalendarAcademicFallback(nowDate);
  const semester = academicPeriod?.semester || fallback.semester;
  const schoolYear = academicPeriod?.schoolYear || fallback.schoolYear;
  const examType = resolveDefaultExamTypeForPeriodAndDate(semester, nowDate);
  const periodLabel = academicPeriod?.label || `${schoolYear} • ${semester}`;

  return {
    examType,
    schoolYear,
    semester,
    periodLabel,
    isFromActivePeriod: Boolean(academicPeriod),
  };
}

/**
 * Membaca periode aktif dari Supabase (read-only) lalu menghitung default Analisis Soal.
 * Aman jika offline/gagal: otomatis fallback ke kalender lokal.
 */
export async function fetchSmartAnalysisDefaults(
  nowDate: Date = new Date()
): Promise<SmartAnalysisDefaults> {
  try {
    const activePeriod = await getActiveAcademicPeriod();
    return resolveSmartAnalysisDefaults(activePeriod, nowDate);
  } catch (err) {
    console.warn('[analysisPeriodDefaults] Menggunakan fallback kalender lokal:', err);
    return resolveSmartAnalysisDefaults(null, nowDate);
  }
}
