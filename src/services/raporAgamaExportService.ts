import XLSX from 'xlsx-js-style';
import JSZip from 'jszip';
import {
  RaporAgamaCategory,
  RaporAgamaItem,
  RaporAgamaPredicate,
  RaporAgamaSettings,
  getRaporAgamaKeterangan,
} from '../types/raporAgama';
import type { Student } from './studentStorage';
import type { ClassScoresMap } from './raporAgamaService';

export interface ExportRaporAgamaExcelParams {
  className: string;
  students: Student[];
  initialStudentId?: string;
  items: RaporAgamaItem[];
  scoresMap: ClassScoresMap;
  settings: RaporAgamaSettings;
  mentorSignatureName: string;
  schoolYear: string;
  semester: 'Ganjil' | 'Genap';
  singleStudentOnly?: boolean;
}

const FONT_BOOKMAN = 'Bookman Old Style';
const FONT_KOP_TITLE = 'Impact';
const YELLOW_BG_HEX = 'FFFF00';
const HEADER_SOFT_GREEN = 'D1FAE5';
const HEADER_TEXT_GREEN = '065F46';
const PANEL_BG_SOFT = 'F8FAFC';
const PANEL_DROPDOWN_BG = 'FEF9C3';

const THIN_SIDE = { style: 'thin', color: { rgb: '000000' } };
const DOUBLE_SIDE = { style: 'double', color: { rgb: '000000' } };
const THICK_SIDE = { style: 'thick', color: { rgb: '000000' } };
const PANEL_BORDER_SIDE = { style: 'thin', color: { rgb: '94A3B8' } };

const THIN_BLACK_BORDER = {
  top: THIN_SIDE,
  bottom: THIN_SIDE,
  left: THIN_SIDE,
  right: THIN_SIDE,
};

// Left border double untuk pemisah tabel kiri (A..D) dan kanan (E..H)
const DOUBLE_LEFT_THIN_BORDER = {
  top: THIN_SIDE,
  bottom: THIN_SIDE,
  left: DOUBLE_SIDE,
  right: THIN_SIDE,
};

// Khusus sel Surah Pilihan kolom E (Arab) & kolom F (Latin) tanpa garis tengah
const SURAH_ARABIC_BORDER = {
  top: THIN_SIDE,
  bottom: THIN_SIDE,
  left: DOUBLE_SIDE,
};

const SURAH_LATIN_BORDER = {
  top: THIN_SIDE,
  bottom: THIN_SIDE,
  right: THIN_SIDE,
};

const PANEL_BOX_BORDER = {
  top: PANEL_BORDER_SIDE,
  bottom: PANEL_BORDER_SIDE,
  left: PANEL_BORDER_SIDE,
  right: PANEL_BORDER_SIDE,
};

const YELLOW_FILL = {
  fillType: 'pattern',
  patternType: 'solid',
  fgColor: { rgb: YELLOW_BG_HEX },
};

const SOFT_GREEN_FILL = {
  fillType: 'pattern',
  patternType: 'solid',
  fgColor: { rgb: HEADER_SOFT_GREEN },
};

const PANEL_SOFT_FILL = {
  fillType: 'pattern',
  patternType: 'solid',
  fgColor: { rgb: PANEL_BG_SOFT },
};

const PANEL_DROPDOWN_FILL = {
  fillType: 'pattern',
  patternType: 'solid',
  fgColor: { rgb: PANEL_DROPDOWN_BG },
};

const CATEGORY_SHEET_MAP: Record<RaporAgamaCategory, string> = {
  tahfidz: 'Nilai_Tahfidz',
  doa: 'Nilai_Doa',
  amaliyah: 'Nilai_Amaliyah',
  surah_pilihan: 'Nilai_Surah_Pilihan',
  hadits: 'Nilai_Hadits',
};

const RAPOR_REPORT_COLS: XLSX.ColInfo[] = [
  { wch: 7.2 },  // A: NO / Predikat
  { wch: 15.2 }, // B: SURAH
  { wch: 19.5 }, // C: PREDIKAT kiri / Keterangan
  { wch: 22.2 }, // D: KETERANGAN kiri
  { wch: 29.5 }, // E: AL-YAUMIYYAH / MATERI / Arab Surah Pilihan
  { wch: 27.5 }, // F: Gabung E:F / Latin Surah Pilihan / KELAS & SEMESTER
  { wch: 16.0 }, // G: PREDIKAT kanan
  { wch: 22.0 }, // H: KETERANGAN kanan
];

function formatNimNisn(nim?: string, nisn?: string): string {
  const n1 = (nim || '').trim();
  const n2 = (nisn || '').trim();
  if (n1 && n2) return `${n1} / ${n2}`;
  return n1 || n2 || '-';
}

function formatSchoolYearDisplay(schoolYear: string): string {
  return (schoolYear || '2026/2027').trim().replace('/', ' - ');
}

function formatSemesterDisplay(semester: 'Ganjil' | 'Genap'): string {
  return semester === 'Genap' ? 'II (GENAP)' : 'I (GANJIL)';
}

function setCell(
  ws: XLSX.WorkSheet,
  row: number,
  col: number,
  val: string | number,
  style?: Record<string, any>
): string {
  const ref = XLSX.utils.encode_cell({ r: row, c: col });
  const cell: XLSX.CellObject = {
    v: val !== undefined && val !== null ? val : '',
    t: typeof val === 'number' ? 'n' : 's',
  };
  if (style) {
    (cell as any).s = style;
  }
  ws[ref] = cell;
  return ref;
}

function setFormulaCell(
  ws: XLSX.WorkSheet,
  row: number,
  col: number,
  formula: string,
  cachedValue: string | number,
  style?: Record<string, any>
): string {
  const ref = XLSX.utils.encode_cell({ r: row, c: col });
  const cell: XLSX.CellObject = {
    t: typeof cachedValue === 'number' ? 'n' : 's',
    v: cachedValue,
    f: formula.startsWith('=') ? formula.slice(1) : formula,
  };
  if (style) {
    (cell as any).s = style;
  }
  ws[ref] = cell;
  return ref;
}

interface ItemLookupMeta {
  sheetName: string;
  tableRange: string;
  colIndex1Based: number;
}

/**
 * Sheet 1: Data_Siswa
 * Col A = Nama Siswa (kunci VLOOKUP)
 */
function buildDataSiswaSheet(params: {
  students: Student[];
  className: string;
  schoolYearDisplay: string;
  semesterDisplay: string;
  mentorSignatureName: string;
  headmasterName: string;
  reportDatePlace: string;
}): { ws: XLSX.WorkSheet; lastRow1Based: number } {
  const {
    students,
    className,
    schoolYearDisplay,
    semesterDisplay,
    mentorSignatureName,
    headmasterName,
    reportDatePlace,
  } = params;

  const ws: XLSX.WorkSheet = {};
  const headers = [
    'Nama Siswa',
    'No',
    'NIM / NISN',
    'Kelas',
    'Tahun Pelajaran',
    'Semester',
    'Ustadz Pembimbing',
    'Kepala Sekolah',
    'Titimangsa',
  ];

  const headerStyle = {
    font: { name: FONT_BOOKMAN, sz: 10, bold: true, color: { rgb: HEADER_TEXT_GREEN } },
    fill: SOFT_GREEN_FILL,
    border: THIN_BLACK_BORDER,
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  };

  headers.forEach((h, c) => setCell(ws, 0, c, h, headerStyle));

  const effectiveRows =
    students.length > 0
      ? students
      : [
          {
            id: 'contoh',
            name: 'CONTOH SISWA',
            nim: '-',
            nisn: '',
            classId: className,
          } as Student,
        ];

  const cellLeft = {
    font: { name: FONT_BOOKMAN, sz: 10, color: { rgb: '000000' } },
    border: THIN_BLACK_BORDER,
    alignment: { horizontal: 'left', vertical: 'center' },
  };
  const cellCenter = {
    font: { name: FONT_BOOKMAN, sz: 10, color: { rgb: '000000' } },
    border: THIN_BLACK_BORDER,
    alignment: { horizontal: 'center', vertical: 'center' },
  };

  effectiveRows.forEach((stu, idx) => {
    const r = idx + 1;
    setCell(ws, r, 0, stu.name.toUpperCase(), {
      ...cellLeft,
      font: { name: FONT_BOOKMAN, sz: 10, bold: true, color: { rgb: '000000' } },
    });
    setCell(ws, r, 1, idx + 1, cellCenter);
    setCell(ws, r, 2, formatNimNisn(stu.nim, stu.nisn), cellCenter);
    setCell(ws, r, 3, className, cellCenter);
    setCell(ws, r, 4, schoolYearDisplay, cellCenter);
    setCell(ws, r, 5, semesterDisplay, cellCenter);
    setCell(ws, r, 6, mentorSignatureName, cellLeft);
    setCell(ws, r, 7, headmasterName, cellLeft);
    setCell(ws, r, 8, reportDatePlace, cellLeft);
  });

  const lastRow1Based = effectiveRows.length + 1;

  const noteRow = effectiveRows.length + 2;
  setCell(
    ws,
    noteRow,
    0,
    'Petunjuk: Untuk cetak per siswa, buka sheet Rapor_Agama lalu pilih Nama Siswa pada panel dropdown di sebelah kanan (kolom K). Untuk cetak langsung 1 kelas sekaligus, buka sheet Cetak_Semua_Siswa lalu tekan Ctrl+P.',
    {
      font: { name: FONT_BOOKMAN, sz: 9, italic: true, color: { rgb: '475569' } },
    }
  );

  ws['!cols'] = [
    { wch: 32 },
    { wch: 6 },
    { wch: 22 },
    { wch: 9 },
    { wch: 16 },
    { wch: 14 },
    { wch: 26 },
    { wch: 28 },
    { wch: 26 },
  ];
  ws['!rows'] = [{ hpt: 24 }, ...effectiveRows.map(() => ({ hpt: 20 }))];
  ws['!ref'] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: noteRow, c: 8 },
  });

  return { ws, lastRow1Based };
}

/**
 * Sheets 2..6: Nilai_<Kategori>
 * Col A = Nama Siswa (kunci VLOOKUP), Col B = No, Col C = NIM/NISN, Col D.. = predikat per materi
 */
function buildCategoryScoresSheet(params: {
  sheetName: string;
  students: Student[];
  className: string;
  itemsInCategory: RaporAgamaItem[];
  scoresMap: ClassScoresMap;
}): {
  ws: XLSX.WorkSheet;
  lookupByItemId: Record<string, ItemLookupMeta>;
} {
  const { sheetName, students, className, itemsInCategory, scoresMap } = params;
  const ws: XLSX.WorkSheet = {};
  const lookupByItemId: Record<string, ItemLookupMeta> = {};

  const headerStyle = {
    font: { name: FONT_BOOKMAN, sz: 9.5, bold: true, color: { rgb: '000000' } },
    fill: YELLOW_FILL,
    border: THIN_BLACK_BORDER,
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  };

  setCell(ws, 0, 0, 'Nama Siswa', headerStyle);
  setCell(ws, 0, 1, 'No', headerStyle);
  setCell(ws, 0, 2, 'NIM / NISN', headerStyle);

  const safeItems =
    itemsInCategory.length > 0
      ? itemsInCategory
      : [
          {
            id: '__empty__',
            category: 'doa',
            titleLatin: '(Belum ada materi)',
            titleArabic: '',
            scopeType: 'global',
            scopeValue: '',
            sortOrder: 1,
            isDefault: true,
            active: true,
          } as RaporAgamaItem,
        ];

  safeItems.forEach((item, idx) => {
    const col = 3 + idx;
    const label = item.titleArabic
      ? `${idx + 1}. ${item.titleLatin} (${item.titleArabic})`
      : `${idx + 1}. ${item.titleLatin}`;
    setCell(ws, 0, col, label, headerStyle);
  });

  const effectiveRows =
    students.length > 0
      ? students
      : [
          {
            id: 'contoh',
            name: 'CONTOH SISWA',
            nim: '-',
            nisn: '',
            classId: className,
          } as Student,
        ];

  const nameStyle = {
    font: { name: FONT_BOOKMAN, sz: 9.5, bold: true, color: { rgb: '000000' } },
    border: THIN_BLACK_BORDER,
    alignment: { horizontal: 'left', vertical: 'center' },
  };
  const centerStyle = {
    font: { name: FONT_BOOKMAN, sz: 9.5, color: { rgb: '000000' } },
    border: THIN_BLACK_BORDER,
    alignment: { horizontal: 'center', vertical: 'center' },
  };

  effectiveRows.forEach((stu, rIdx) => {
    const r = rIdx + 1;
    const stuScores = scoresMap[stu.id] || {};
    setCell(ws, r, 0, stu.name.toUpperCase(), nameStyle);
    setCell(ws, r, 1, rIdx + 1, centerStyle);
    setCell(ws, r, 2, formatNimNisn(stu.nim, stu.nisn), centerStyle);

    safeItems.forEach((item, iIdx) => {
      const col = 3 + iIdx;
      const pred: RaporAgamaPredicate =
        item.id === '__empty__' ? '' : stuScores[item.id] || '';
      setCell(ws, r, col, pred || '-', centerStyle);
    });
  });

  const lastColIdx = 2 + safeItems.length;
  const lastColLetter = XLSX.utils.encode_col(lastColIdx);
  const lastRow1Based = effectiveRows.length + 1;
  const tableRange = `${sheetName}!$A$2:$${lastColLetter}$${lastRow1Based}`;

  itemsInCategory.forEach((item, iIdx) => {
    lookupByItemId[item.id] = {
      sheetName,
      tableRange,
      colIndex1Based: 4 + iIdx,
    };
  });

  ws['!cols'] = [
    { wch: 30 },
    { wch: 5 },
    { wch: 20 },
    ...safeItems.map(() => ({ wch: 16 })),
  ];
  ws['!rows'] = [{ hpt: 32 }, ...effectiveRows.map(() => ({ hpt: 20 }))];
  ws['!ref'] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: effectiveRows.length, c: lastColIdx },
  });

  return { ws, lookupByItemId };
}

/**
 * Sheet 7: Ref_Predikat (A -> SANGAT BAIK, B -> BAIK, C -> CUKUP)
 */
function buildRefPredikatSheet(): XLSX.WorkSheet {
  const ws: XLSX.WorkSheet = {};
  const headerStyle = {
    font: { name: FONT_BOOKMAN, sz: 10, bold: true, color: { rgb: '000000' } },
    fill: YELLOW_FILL,
    border: THIN_BLACK_BORDER,
    alignment: { horizontal: 'center', vertical: 'center' },
  };
  const cellCenter = {
    font: { name: FONT_BOOKMAN, sz: 10, color: { rgb: '000000' } },
    border: THIN_BLACK_BORDER,
    alignment: { horizontal: 'center', vertical: 'center' },
  };
  const cellLeft = {
    font: { name: FONT_BOOKMAN, sz: 10, color: { rgb: '000000' } },
    border: THIN_BLACK_BORDER,
    alignment: { horizontal: 'left', vertical: 'center' },
  };

  setCell(ws, 0, 0, 'Predikat', headerStyle);
  setCell(ws, 0, 1, 'Keterangan', headerStyle);

  const rows: Array<[string, string]> = [
    ['A', 'SANGAT BAIK'],
    ['B', 'BAIK'],
    ['C', 'CUKUP'],
    ['-', '-'],
  ];

  rows.forEach(([p, ket], idx) => {
    setCell(ws, idx + 1, 0, p, cellCenter);
    setCell(ws, idx + 1, 1, ket, cellLeft);
  });

  ws['!cols'] = [{ wch: 12 }, { wch: 20 }];
  ws['!rows'] = [{ hpt: 22 }, ...rows.map(() => ({ hpt: 20 }))];
  ws['!ref'] = 'A1:B5';
  return ws;
}

/**
 * Menulis 1 blok lengkap Rapor Agama 2 halaman A4 (8 kolom A..H) mulai dari startRow (0-indexed).
 * Dipakai bersama oleh sheet Rapor_Agama (interaktif 1 siswa) dan Cetak_Semua_Siswa (1 kelas sekaligus).
 */
function appendStudentRaporBlock(params: {
  ws: XLSX.WorkSheet;
  merges: XLSX.Range[];
  rowHeights: XLSX.RowInfo[];
  startRow: number;
  student: Student;
  linkedDropdownCellRef?: string; // Jika diisi (mis. "$K$13"), sel NAMA C<row> mereferensikan dropdown kanan
  className: string;
  items: RaporAgamaItem[];
  scoresMap: ClassScoresMap;
  settings: RaporAgamaSettings;
  mentorSignatureName: string;
  schoolYearDisplay: string;
  semesterDisplay: string;
  dataSiswaLastRow: number;
  lookupByItemId: Record<string, ItemLookupMeta>;
}): {
  nextRow: number;
  identRow1Based: number;
  page1BreakRow1Based: number;
  page2BreakRow1Based: number;
} {
  const {
    ws,
    merges,
    rowHeights,
    startRow,
    student,
    linkedDropdownCellRef,
    className,
    items,
    scoresMap,
    settings,
    mentorSignatureName,
    schoolYearDisplay,
    semesterDisplay,
    dataSiswaLastRow,
    lookupByItemId,
  } = params;

  const addMerge = (sR: number, sC: number, eR: number, eC: number) => {
    merges.push({ s: { r: sR, c: sC }, e: { r: eR, c: eC } });
  };

  const applyRangeStyle = (
    sR: number,
    sC: number,
    eR: number,
    eC: number,
    style: Record<string, any>
  ) => {
    for (let rr = sR; rr <= eR; rr++) {
      for (let cc = sC; cc <= eC; cc++) {
        const ref = XLSX.utils.encode_cell({ r: rr, c: cc });
        if (!ws[ref]) {
          ws[ref] = { v: '', t: 's', s: style };
        } else {
          (ws[ref] as any).s = style;
        }
      }
    }
  };

  const applyDoubleLeftRangeStyle = (
    rowIdx: number,
    startCol: number,
    endCol: number,
    leftStyle: Record<string, any>,
    restStyle: Record<string, any>
  ) => {
    for (let cc = startCol; cc <= endCol; cc++) {
      const ref = XLSX.utils.encode_cell({ r: rowIdx, c: cc });
      const chosen = cc === startCol ? leftStyle : restStyle;
      if (!ws[ref]) {
        ws[ref] = { v: '', t: 's', s: chosen };
      } else {
        (ws[ref] as any).s = chosen;
      }
    }
  };

  const studentNameUpper = student.name.toUpperCase();
  const studentScores = scoresMap[student.id] || {};
  const dataSiswaRange = `Data_Siswa!$A$2:$I$${dataSiswaLastRow}`;

  let r = startRow;

  // ========== KOP YAYASAN & SEKOLAH (TEKS SAJA, SIMETRIS A..H) ==========
  const kopFoundationStyle = {
    font: { name: FONT_KOP_TITLE, sz: 34, bold: true, color: { rgb: '000000' } },
    alignment: { horizontal: 'center', vertical: 'center' },
  };
  const kopSchoolStyle = {
    font: { name: FONT_KOP_TITLE, sz: 26, color: { rgb: '000000' } },
    alignment: { horizontal: 'center', vertical: 'center' },
  };
  const kopLegalStyle = {
    font: { name: FONT_BOOKMAN, sz: 10, color: { rgb: '000000' } },
    alignment: { horizontal: 'center', vertical: 'center' },
  };
  const kopAddressStyle = {
    font: { name: FONT_BOOKMAN, sz: 11, color: { rgb: '000000' } },
    alignment: { horizontal: 'center', vertical: 'center' },
  };
  const kopThickDividerStyle = {
    border: { top: THICK_SIDE },
  };

  setCell(ws, r, 0, settings.foundationName, kopFoundationStyle);
  applyRangeStyle(r, 0, r + 1, 7, kopFoundationStyle);
  addMerge(r, 0, r + 1, 7);
  rowHeights[r] = { hpt: 22 };
  rowHeights[r + 1] = { hpt: 22 };
  r += 2;

  setCell(ws, r, 0, settings.schoolName, kopSchoolStyle);
  applyRangeStyle(r, 0, r, 7, kopSchoolStyle);
  addMerge(r, 0, r, 7);
  rowHeights[r] = { hpt: 32 };
  r++;

  setCell(ws, r, 0, settings.legalLine, kopLegalStyle);
  applyRangeStyle(r, 0, r, 7, kopLegalStyle);
  addMerge(r, 0, r, 7);
  rowHeights[r] = { hpt: 18 };
  r++;

  setCell(ws, r, 0, settings.addressLine, kopAddressStyle);
  applyRangeStyle(r, 0, r, 7, kopAddressStyle);
  addMerge(r, 0, r, 7);
  rowHeights[r] = { hpt: 18 };
  r++;

  setCell(ws, r, 0, settings.contactLine, kopAddressStyle);
  applyRangeStyle(r, 0, r, 7, kopAddressStyle);
  addMerge(r, 0, r, 7);
  rowHeights[r] = { hpt: 18 };
  r++;

  applyRangeStyle(r, 0, r, 7, kopThickDividerStyle);
  rowHeights[r] = { hpt: 5 };
  r++;

  rowHeights[r] = { hpt: 10 };
  r++;

  // ========== JUDUL RAPORT ==========
  const judulStyle = {
    font: { name: FONT_BOOKMAN, sz: 16, bold: true, color: { rgb: '000000' } },
    alignment: { horizontal: 'center', vertical: 'center' },
  };
  setCell(ws, r, 0, 'RAPORT PENCAPAIAN KEAGAMAAN', judulStyle);
  applyRangeStyle(r, 0, r, 7, judulStyle);
  addMerge(r, 0, r, 7);
  rowHeights[r] = { hpt: 28 };
  r++;

  const yearFormulaRow = r;
  applyRangeStyle(r, 0, r, 7, judulStyle);
  addMerge(r, 0, r, 7);
  rowHeights[r] = { hpt: 28 };
  r++;

  rowHeights[r] = { hpt: 12 };
  r++;

  // ========== IDENTITAS SISWA (C<row> = KUNCI VLOOKUP NAMA SISWA) ==========
  const identRow1 = r;
  const identRow2 = r + 1;
  const identRow1Based = identRow1 + 1;
  const NAME_CELL_REF = `$C$${identRow1Based}`;

  setFormulaCell(
    ws,
    yearFormulaRow,
    0,
    `"TAHUN PELAJARAN "&IFERROR(VLOOKUP(${NAME_CELL_REF},${dataSiswaRange},5,FALSE),"${schoolYearDisplay}")`,
    `TAHUN PELAJARAN ${schoolYearDisplay}`,
    judulStyle
  );

  const identStyle = {
    font: { name: FONT_BOOKMAN, sz: 14, color: { rgb: '000000' } },
    alignment: { horizontal: 'left', vertical: 'center' },
  };
  const identBoldStyle = {
    font: { name: FONT_BOOKMAN, sz: 14, bold: true, color: { rgb: '000000' } },
    alignment: { horizontal: 'left', vertical: 'center' },
  };

  setCell(ws, identRow1, 0, 'NAMA                :', identStyle);
  applyRangeStyle(identRow1, 0, identRow1, 1, identStyle);
  addMerge(identRow1, 0, identRow1, 1);

  if (linkedDropdownCellRef) {
    setFormulaCell(
      ws,
      identRow1,
      2,
      `IF(${linkedDropdownCellRef}<>"",${linkedDropdownCellRef},Data_Siswa!$A$2)`,
      studentNameUpper,
      identBoldStyle
    );
  } else {
    setCell(ws, identRow1, 2, studentNameUpper, identBoldStyle);
  }
  applyRangeStyle(identRow1, 2, identRow1, 4, identBoldStyle);
  addMerge(identRow1, 2, identRow1, 4);

  setCell(ws, identRow1, 5, 'KELAS         :', identStyle);
  setFormulaCell(
    ws,
    identRow1,
    6,
    `IFERROR(VLOOKUP(${NAME_CELL_REF},${dataSiswaRange},4,FALSE),"-")`,
    className,
    identStyle
  );
  applyRangeStyle(identRow1, 6, identRow1, 7, identStyle);
  addMerge(identRow1, 6, identRow1, 7);
  rowHeights[identRow1] = { hpt: 25 };

  setCell(ws, identRow2, 0, 'NIM/NISN         :', identStyle);
  applyRangeStyle(identRow2, 0, identRow2, 1, identStyle);
  addMerge(identRow2, 0, identRow2, 1);

  setFormulaCell(
    ws,
    identRow2,
    2,
    `IFERROR(VLOOKUP(${NAME_CELL_REF},${dataSiswaRange},3,FALSE),"-")`,
    formatNimNisn(student.nim, student.nisn),
    identStyle
  );
  applyRangeStyle(identRow2, 2, identRow2, 4, identStyle);
  addMerge(identRow2, 2, identRow2, 4);

  setCell(ws, identRow2, 5, 'SEMESTER :', identStyle);
  setFormulaCell(
    ws,
    identRow2,
    6,
    `IFERROR(VLOOKUP(${NAME_CELL_REF},${dataSiswaRange},6,FALSE),"-")`,
    semesterDisplay,
    identStyle
  );
  applyRangeStyle(identRow2, 6, identRow2, 7, identStyle);
  addMerge(identRow2, 6, identRow2, 7);
  rowHeights[identRow2] = { hpt: 25 };

  r = identRow2 + 1;

  rowHeights[r] = { hpt: 6 };
  r++;

  // ========== STYLES TABEL ==========
  const thYellowLeftSide = {
    font: { name: FONT_BOOKMAN, sz: 12, bold: true, color: { rgb: '000000' } },
    fill: YELLOW_FILL,
    border: THIN_BLACK_BORDER,
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  };
  const thYellowDoubleLeft = {
    font: { name: FONT_BOOKMAN, sz: 12, bold: true, color: { rgb: '000000' } },
    fill: YELLOW_FILL,
    border: DOUBLE_LEFT_THIN_BORDER,
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  };
  const tdCenterStyle = {
    font: { name: FONT_BOOKMAN, sz: 12, color: { rgb: '000000' } },
    border: THIN_BLACK_BORDER,
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  };
  const tdArabicTahfidzStyle = {
    font: { name: FONT_BOOKMAN, sz: 14, color: { rgb: '000000' } },
    border: THIN_BLACK_BORDER,
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  };
  const tdRightMateriStyle = {
    font: { name: FONT_BOOKMAN, sz: 13, color: { rgb: '000000' } },
    border: DOUBLE_LEFT_THIN_BORDER,
    alignment: { horizontal: 'left', vertical: 'center', wrapText: true },
  };
  const tdRightPredStyle = {
    font: { name: FONT_BOOKMAN, sz: 13, color: { rgb: '000000' } },
    border: THIN_BLACK_BORDER,
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  };
  const tdSurahArabicStyle = {
    font: { name: FONT_BOOKMAN, sz: 16, color: { rgb: '000000' } },
    border: SURAH_ARABIC_BORDER,
    alignment: { horizontal: 'center', vertical: 'center' },
  };
  const tdSurahLatinStyle = {
    font: { name: FONT_BOOKMAN, sz: 14, color: { rgb: '000000' } },
    border: SURAH_LATIN_BORDER,
    alignment: { horizontal: 'left', vertical: 'center' },
  };
  const tdLegendLabelStyle = {
    font: { name: FONT_BOOKMAN, sz: 12, color: { rgb: '000000' } },
    border: THIN_BLACK_BORDER,
    alignment: { horizontal: 'left', vertical: 'center', wrapText: true },
  };

  const tahfidzItems = items.filter((i) => i.category === 'tahfidz');
  const doaItems = items.filter((i) => i.category === 'doa');
  const amaliyahItems = items.filter((i) => i.category === 'amaliyah');
  const surahPilihanItems = items.filter((i) => i.category === 'surah_pilihan');
  const haditsItems = items.filter((i) => i.category === 'hadits');

  const page1DoaCap = 38;
  const page1DoaItems = doaItems.slice(0, page1DoaCap);
  const overflowDoaItems = doaItems.slice(page1DoaCap);
  const page1RowCount = Math.max(tahfidzItems.length, page1DoaItems.length, 38);

  // ========== HALAMAN 1 HEADER TABEL ==========
  setCell(ws, r, 0, 'TAHFIDZ', thYellowLeftSide);
  applyRangeStyle(r, 0, r, 3, thYellowLeftSide);
  addMerge(r, 0, r, 3);

  setCell(ws, r, 4, 'IBADAH QOULIYAH', thYellowDoubleLeft);
  applyDoubleLeftRangeStyle(r, 4, 7, thYellowDoubleLeft, thYellowLeftSide);
  addMerge(r, 4, r, 7);
  rowHeights[r] = { hpt: 23 };
  r++;

  setCell(ws, r, 0, 'NO', thYellowLeftSide);
  setCell(ws, r, 1, 'SURAH', thYellowLeftSide);
  setCell(ws, r, 2, 'PREDIKAT', thYellowLeftSide);
  setCell(ws, r, 3, 'KETERANGAN', thYellowLeftSide);

  setCell(ws, r, 4, 'AL-YAUMIYYAH', thYellowDoubleLeft);
  applyDoubleLeftRangeStyle(r, 4, 5, thYellowDoubleLeft, thYellowLeftSide);
  addMerge(r, 4, r, 5);

  setCell(ws, r, 6, 'PREDIKAT', thYellowLeftSide);
  setCell(ws, r, 7, 'KETERANGAN', thYellowLeftSide);
  rowHeights[r] = { hpt: 23 };
  r++;

  const writeLookupPredAndKet = (
    rowIdx: number,
    predCol: number,
    ketCol: number,
    item: RaporAgamaItem | undefined,
    predStyle: Record<string, any>
  ) => {
    if (!item) {
      setCell(ws, rowIdx, predCol, '', predStyle);
      setCell(ws, rowIdx, ketCol, '', tdCenterStyle);
      return;
    }
    const meta = lookupByItemId[item.id];
    const cachedPred = studentScores[item.id] || '-';
    const cachedKet = getRaporAgamaKeterangan(studentScores[item.id] || '');

    if (meta) {
      const predRef = setFormulaCell(
        ws,
        rowIdx,
        predCol,
        `IFERROR(VLOOKUP(${NAME_CELL_REF},${meta.tableRange},${meta.colIndex1Based},FALSE),"-")`,
        cachedPred,
        predStyle
      );
      setFormulaCell(
        ws,
        rowIdx,
        ketCol,
        `IFERROR(VLOOKUP(${predRef},Ref_Predikat!$A$2:$B$5,2,FALSE),"-")`,
        cachedKet,
        tdCenterStyle
      );
    } else {
      setCell(ws, rowIdx, predCol, cachedPred, predStyle);
      setCell(ws, rowIdx, ketCol, cachedKet, tdCenterStyle);
    }
  };

  // ========== HALAMAN 1 DATA ROWS ==========
  for (let i = 0; i < page1RowCount; i++) {
    const tItem = tahfidzItems[i];
    const dItem = page1DoaItems[i];

    setCell(ws, r, 0, tItem ? i + 1 : '', tdCenterStyle);
    setCell(
      ws,
      r,
      1,
      tItem ? tItem.titleArabic || tItem.titleLatin : '',
      tdArabicTahfidzStyle
    );
    writeLookupPredAndKet(r, 2, 3, tItem, tdCenterStyle);

    setCell(ws, r, 4, dItem ? dItem.titleLatin : '', tdRightMateriStyle);
    applyDoubleLeftRangeStyle(r, 4, 5, tdRightMateriStyle, {
      ...tdRightMateriStyle,
      border: THIN_BLACK_BORDER,
    });
    addMerge(r, 4, r, 5);

    writeLookupPredAndKet(r, 6, 7, dItem, tdRightPredStyle);

    rowHeights[r] = { hpt: page1RowCount > 38 ? 21 : 23 };
    r++;
  }

  const page1BreakRow1Based = r;

  // ========== HALAMAN 2 TABEL ==========
  type RightRow =
    | { kind: 'section'; title: string }
    | { kind: 'subheader'; label: string }
    | { kind: 'item'; item: RaporAgamaItem; isSurahPilihan?: boolean };

  const rightRows: RightRow[] = [];

  if (overflowDoaItems.length > 0) {
    rightRows.push({ kind: 'section', title: "LANJUTAN DO'A (AL-YAUMIYYAH)" });
    rightRows.push({ kind: 'subheader', label: "DO'A" });
    overflowDoaItems.forEach((item) => rightRows.push({ kind: 'item', item }));
  }

  rightRows.push({ kind: 'section', title: 'IBADAH   ‘AMALIYAH' });
  rightRows.push({ kind: 'subheader', label: 'MATERI' });
  amaliyahItems.forEach((item) => rightRows.push({ kind: 'item', item }));

  rightRows.push({ kind: 'section', title: 'SURAH PILIHAN' });
  rightRows.push({ kind: 'subheader', label: 'MATERI' });
  surahPilihanItems.forEach((item) =>
    rightRows.push({ kind: 'item', item, isSurahPilihan: true })
  );

  rightRows.push({ kind: 'section', title: 'HADITS PILIHAN' });
  rightRows.push({ kind: 'subheader', label: 'HADITS' });
  haditsItems.forEach((item) => rightRows.push({ kind: 'item', item }));

  const page2TotalRows = Math.max(rightRows.length, 31);

  for (let i = 0; i < page2TotalRows; i++) {
    const rr = rightRows[i];

    setCell(ws, r, 0, '', tdCenterStyle);
    setCell(ws, r, 1, '', tdCenterStyle);
    setCell(ws, r, 2, '', tdCenterStyle);
    setCell(ws, r, 3, '', tdCenterStyle);

    if (!rr) {
      setCell(ws, r, 4, '', tdRightMateriStyle);
      applyDoubleLeftRangeStyle(r, 4, 5, tdRightMateriStyle, {
        ...tdRightMateriStyle,
        border: THIN_BLACK_BORDER,
      });
      addMerge(r, 4, r, 5);
      setCell(ws, r, 6, '', tdRightPredStyle);
      setCell(ws, r, 7, '', tdCenterStyle);
    } else if (rr.kind === 'section') {
      setCell(ws, r, 4, rr.title, thYellowDoubleLeft);
      applyDoubleLeftRangeStyle(r, 4, 7, thYellowDoubleLeft, thYellowLeftSide);
      addMerge(r, 4, r, 7);
    } else if (rr.kind === 'subheader') {
      setCell(ws, r, 4, rr.label, thYellowDoubleLeft);
      applyDoubleLeftRangeStyle(r, 4, 5, thYellowDoubleLeft, thYellowLeftSide);
      addMerge(r, 4, r, 5);
      setCell(ws, r, 6, 'PREDIKAT', thYellowLeftSide);
      setCell(ws, r, 7, 'KETERANGAN', thYellowLeftSide);
    } else if (rr.isSurahPilihan) {
      setCell(ws, r, 4, rr.item.titleArabic || '', tdSurahArabicStyle);
      setCell(ws, r, 5, rr.item.titleLatin, tdSurahLatinStyle);
      writeLookupPredAndKet(r, 6, 7, rr.item, tdRightPredStyle);
    } else {
      const materiStyle = {
        ...tdRightMateriStyle,
        font: { name: FONT_BOOKMAN, sz: 12, color: { rgb: '000000' } },
      };
      setCell(ws, r, 4, rr.item.titleLatin, materiStyle);
      applyDoubleLeftRangeStyle(r, 4, 5, materiStyle, {
        ...materiStyle,
        border: THIN_BLACK_BORDER,
      });
      addMerge(r, 4, r, 5);
      writeLookupPredAndKet(r, 6, 7, rr.item, tdRightPredStyle);
    }

    rowHeights[r] = { hpt: 23 };
    r++;
  }

  rowHeights[r] = { hpt: 25 };
  r++;

  // ========== KOTAK LEGENDA PREDIKAT ==========
  setCell(ws, r, 0, 'Predikat', thYellowLeftSide);
  applyRangeStyle(r, 0, r, 1, thYellowLeftSide);
  addMerge(r, 0, r, 1);
  setCell(ws, r, 2, 'Keterangan', thYellowLeftSide);
  rowHeights[r] = { hpt: 25 };
  r++;

  (
    [
      ['A', 'SANGAT BAIK'],
      ['B', 'BAIK'],
      ['C', 'CUKUP'],
    ] as Array<[string, string]>
  ).forEach(([p, k]) => {
    setCell(ws, r, 0, p, tdCenterStyle);
    applyRangeStyle(r, 0, r, 1, tdCenterStyle);
    addMerge(r, 0, r, 1);
    setCell(ws, r, 2, k, tdLegendLabelStyle);
    rowHeights[r] = { hpt: 25 };
    r++;
  });

  rowHeights[r] = { hpt: 25 };
  r++;

  // ========== BLOK TANDA TANGAN 3 KOLOM ==========
  const ttdCenter = {
    font: { name: FONT_BOOKMAN, sz: 14, color: { rgb: '000000' } },
    alignment: { horizontal: 'center', vertical: 'center' },
  };
  const ttdNameBoldUnderline = {
    font: {
      name: FONT_BOOKMAN,
      sz: 14,
      bold: true,
      underline: true,
      color: { rgb: '000000' },
    },
    alignment: { horizontal: 'center', vertical: 'center' },
  };
  const ttdWaliUnderline = {
    font: {
      name: FONT_BOOKMAN,
      sz: 14,
      underline: true,
      color: { rgb: '000000' },
    },
    alignment: { horizontal: 'center', vertical: 'center' },
  };

  setCell(ws, r, 0, 'Mengetahui,', ttdCenter);
  addMerge(r, 0, r, 2);
  setCell(ws, r, 3, '', ttdCenter);
  addMerge(r, 3, r, 4);
  setFormulaCell(
    ws,
    r,
    5,
    `IFERROR(VLOOKUP(${NAME_CELL_REF},${dataSiswaRange},9,FALSE),"${settings.reportDatePlace}")`,
    settings.reportDatePlace,
    ttdCenter
  );
  addMerge(r, 5, r, 7);
  rowHeights[r] = { hpt: 25 };
  r++;

  setCell(ws, r, 0, 'Kepala Sekolah', ttdCenter);
  addMerge(r, 0, r, 2);
  setCell(ws, r, 3, 'Wali Murid', ttdCenter);
  addMerge(r, 3, r, 4);
  setCell(ws, r, 5, 'Ustadz Pembimbing', ttdCenter);
  addMerge(r, 5, r, 7);
  rowHeights[r] = { hpt: 25 };
  r++;

  for (let sp = 0; sp < 3; sp++) {
    rowHeights[r] = { hpt: 25 };
    r++;
  }

  setFormulaCell(
    ws,
    r,
    0,
    `IFERROR(VLOOKUP(${NAME_CELL_REF},${dataSiswaRange},8,FALSE),"${settings.headmasterName}")`,
    settings.headmasterName,
    ttdNameBoldUnderline
  );
  addMerge(r, 0, r, 2);

  setCell(ws, r, 3, '....................................', ttdWaliUnderline);
  addMerge(r, 3, r, 4);

  setFormulaCell(
    ws,
    r,
    5,
    `IFERROR(VLOOKUP(${NAME_CELL_REF},${dataSiswaRange},7,FALSE),"${mentorSignatureName}")`,
    mentorSignatureName,
    ttdNameBoldUnderline
  );
  addMerge(r, 5, r, 7);
  rowHeights[r] = { hpt: 25 };
  r++;

  for (let sp = 0; sp < 8; sp++) {
    rowHeights[r] = { hpt: 20 };
    r++;
  }

  const footerStyle = {
    font: {
      name: FONT_BOOKMAN,
      sz: 11,
      italic: true,
      underline: true,
      color: { rgb: '000000' },
    },
    alignment: { horizontal: 'left', vertical: 'center' },
  };
  setFormulaCell(ws, r, 0, `${NAME_CELL_REF}`, studentNameUpper, footerStyle);
  addMerge(r, 0, r, 3);
  rowHeights[r] = { hpt: 20 };
  r++;

  const page2BreakRow1Based = r;

  return {
    nextRow: r,
    identRow1Based,
    page1BreakRow1Based,
    page2BreakRow1Based,
  };
}

/**
 * Sheet 8: Rapor_Agama (1 Siswa Interaktif + Panel Dropdown Pilih Siswa di sebelah kanan Kolom J..K)
 */
function buildRaporAgamaVlookupSheet(params: {
  initialStudent: Student;
  studentsCount: number;
  className: string;
  items: RaporAgamaItem[];
  scoresMap: ClassScoresMap;
  settings: RaporAgamaSettings;
  mentorSignatureName: string;
  schoolYearDisplay: string;
  semesterDisplay: string;
  dataSiswaLastRow: number;
  lookupByItemId: Record<string, ItemLookupMeta>;
}): {
  ws: XLSX.WorkSheet;
  dropdownCellRefNoDollar: string;
  page1BreakRow1Based: number;
  reportLastRow1Based: number;
} {
  const {
    initialStudent,
    studentsCount,
    className,
    items,
    scoresMap,
    settings,
    mentorSignatureName,
    schoolYearDisplay,
    semesterDisplay,
    dataSiswaLastRow,
    lookupByItemId,
  } = params;

  const ws: XLSX.WorkSheet = {};
  const merges: XLSX.Range[] = [];
  const rowHeights: XLSX.RowInfo[] = [];

  // Letakkan panel kontrol siswa tepat di sebelah kanan baris Identitas (J11:K18)
  const panelStartRow0 = 10; // Excel Row 11
  const dropdownRow0 = panelStartRow0 + 2; // Excel Row 13
  const dropdownCellRefNoDollar = `K${dropdownRow0 + 1}`;
  const dropdownCellAbsRef = `$K$${dropdownRow0 + 1}`;

  const block = appendStudentRaporBlock({
    ws,
    merges,
    rowHeights,
    startRow: 0,
    student: initialStudent,
    linkedDropdownCellRef: dropdownCellAbsRef,
    className,
    items,
    scoresMap,
    settings,
    mentorSignatureName,
    schoolYearDisplay,
    semesterDisplay,
    dataSiswaLastRow,
    lookupByItemId,
  });

  // ========== PANEL KONTROL PILIH SISWA DI SEBELAH KANAN RAPOR (KOLOM J..K, DI LUAR PRINT_AREA) ==========
  const panelHeaderStyle = {
    font: { name: FONT_BOOKMAN, sz: 12, bold: true, color: { rgb: HEADER_TEXT_GREEN } },
    fill: SOFT_GREEN_FILL,
    border: PANEL_BOX_BORDER,
    alignment: { horizontal: 'center', vertical: 'center' },
  };
  const panelLabelStyle = {
    font: { name: FONT_BOOKMAN, sz: 11, bold: true, color: { rgb: '334155' } },
    fill: PANEL_SOFT_FILL,
    border: PANEL_BOX_BORDER,
    alignment: { horizontal: 'left', vertical: 'center' },
  };
  const panelNumberStyle = {
    font: { name: FONT_BOOKMAN, sz: 12, bold: true, color: { rgb: '0F172A' } },
    fill: PANEL_SOFT_FILL,
    border: PANEL_BOX_BORDER,
    alignment: { horizontal: 'center', vertical: 'center' },
  };
  const panelDropdownStyle = {
    font: { name: FONT_BOOKMAN, sz: 12, bold: true, color: { rgb: '000000' } },
    fill: PANEL_DROPDOWN_FILL,
    border: THIN_BLACK_BORDER,
    alignment: { horizontal: 'left', vertical: 'center', wrapText: true },
  };
  const panelGuideStyle = {
    font: { name: FONT_BOOKMAN, sz: 10, italic: true, color: { rgb: '475569' } },
    fill: PANEL_SOFT_FILL,
    border: PANEL_BOX_BORDER,
    alignment: { horizontal: 'left', vertical: 'top', wrapText: true },
  };

  // Row 11: Header Panel
  setCell(ws, panelStartRow0, 9, 'PANEL PILIH SISWA (TIDAK TERCETAK)', panelHeaderStyle);
  setCell(ws, panelStartRow0, 10, '', panelHeaderStyle);
  merges.push({ s: { r: panelStartRow0, c: 9 }, e: { r: panelStartRow0, c: 10 } });

  // Row 12: No. Urut Siswa otomatis via MATCH
  const urutRow0 = panelStartRow0 + 1;
  setCell(ws, urutRow0, 9, 'No. Urut', panelLabelStyle);
  setFormulaCell(
    ws,
    urutRow0,
    10,
    `IFERROR(MATCH(${dropdownCellAbsRef},Data_Siswa!$A$2:$A$${dataSiswaLastRow},0)&" dari ${studentsCount} siswa","-")`,
    `1 dari ${studentsCount} siswa`,
    panelNumberStyle
  );

  // Row 13: Dropdown Nama Siswa (K13)
  setCell(ws, dropdownRow0, 9, 'Pilih Nama ▼', panelLabelStyle);
  const dropdownAddr = setCell(
    ws,
    dropdownRow0,
    10,
    initialStudent.name.toUpperCase(),
    panelDropdownStyle
  );
  (ws[dropdownAddr] as any).c = [
    {
      a: 'Arsipku',
      t: 'Klik tanda panah dropdown di sebelah kanan sel ini (atau tekan Alt+Panah Bawah lalu ↑/↓) untuk mengganti siswa. Area panel kanan ini tidak ikut tercetak saat Ctrl+P.',
    },
  ];

  // Row 14-16: Petunjuk Cetak Individu & 1 Kelas
  const guideRow0 = panelStartRow0 + 3;
  setCell(
    ws,
    guideRow0,
    9,
    '• Cetak 1 Siswa: Pilih nama pada kotak kuning (K13) lalu tekan Ctrl + P.\n• Cetak 1 Kelas Sekaligus: Buka sheet "Cetak_Semua_Siswa" lalu tekan Ctrl + P.',
    panelGuideStyle
  );
  for (let rr = guideRow0; rr <= guideRow0 + 2; rr++) {
    for (let cc = 9; cc <= 10; cc++) {
      const ref = XLSX.utils.encode_cell({ r: rr, c: cc });
      if (!ws[ref]) {
        ws[ref] = { v: '', t: 's', s: panelGuideStyle };
      } else {
        (ws[ref] as any).s = panelGuideStyle;
      }
    }
  }
  merges.push({ s: { r: guideRow0, c: 9 }, e: { r: guideRow0 + 2, c: 10 } });

  ws['!cols'] = [
    ...RAPOR_REPORT_COLS,
    { wch: 4 },  // I: Spacer pemisah area cetak (A..H) dan panel kanan
    { wch: 16 }, // J: Label panel
    { wch: 36 }, // K: Dropdown Nama Siswa
  ];
  ws['!rows'] = rowHeights;
  ws['!merges'] = merges;
  ws['!margins'] = {
    left: 0.45,
    right: 0.45,
    top: 0.5,
    bottom: 0.5,
    header: 0.25,
    footer: 0.25,
  };
  ws['!ref'] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: block.nextRow - 1, c: 10 },
  });

  return {
    ws,
    dropdownCellRefNoDollar,
    page1BreakRow1Based: block.page1BreakRow1Based,
    reportLastRow1Based: block.nextRow,
  };
}

/**
 * Sheet 9: Cetak_Semua_Siswa
 * Menyusun seluruh siswa 1 kelas berurutan (2 halaman A4 per siswa + VLOOKUP) agar siap cetak sekaligus via Ctrl+P tanpa macro VBA.
 */
function buildCetakSemuaSiswaSheet(params: {
  students: Student[];
  className: string;
  items: RaporAgamaItem[];
  scoresMap: ClassScoresMap;
  settings: RaporAgamaSettings;
  mentorSignatureName: string;
  schoolYearDisplay: string;
  semesterDisplay: string;
  dataSiswaLastRow: number;
  lookupByItemId: Record<string, ItemLookupMeta>;
}): {
  ws: XLSX.WorkSheet;
  rowBreaks1Based: number[];
  lastRow1Based: number;
} {
  const {
    students,
    className,
    items,
    scoresMap,
    settings,
    mentorSignatureName,
    schoolYearDisplay,
    semesterDisplay,
    dataSiswaLastRow,
    lookupByItemId,
  } = params;

  const ws: XLSX.WorkSheet = {};
  const merges: XLSX.Range[] = [];
  const rowHeights: XLSX.RowInfo[] = [];
  const rowBreaks1Based: number[] = [];

  const effectiveStudents =
    students.length > 0
      ? students
      : [
          {
            id: 'contoh',
            name: 'CONTOH SISWA',
            nim: '-',
            nisn: '',
            classId: className,
          } as Student,
        ];

  let cursorRow = 0;
  effectiveStudents.forEach((stu, idx) => {
    const block = appendStudentRaporBlock({
      ws,
      merges,
      rowHeights,
      startRow: cursorRow,
      student: stu,
      className,
      items,
      scoresMap,
      settings,
      mentorSignatureName,
      schoolYearDisplay,
      semesterDisplay,
      dataSiswaLastRow,
      lookupByItemId,
    });

    rowBreaks1Based.push(block.page1BreakRow1Based);
    if (idx < effectiveStudents.length - 1) {
      rowBreaks1Based.push(block.page2BreakRow1Based);
    }

    cursorRow = block.nextRow;
  });

  ws['!cols'] = RAPOR_REPORT_COLS;
  ws['!rows'] = rowHeights;
  ws['!merges'] = merges;
  ws['!margins'] = {
    left: 0.45,
    right: 0.45,
    top: 0.5,
    bottom: 0.5,
    header: 0.25,
    footer: 0.25,
  };
  ws['!ref'] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: cursorRow - 1, c: 7 },
  });

  return {
    ws,
    rowBreaks1Based,
    lastRow1Based: cursorRow,
  };
}

function injectWorksheetPrintAndValidation(
  xml: string,
  options: {
    zoomScale?: number;
    fitToHeight: number;
    rowBreaks1Based: number[];
    dropdownValidation?: {
      sqref: string;
      dataSiswaLastRow: number;
    };
  }
): string {
  const { zoomScale, fitToHeight, rowBreaks1Based, dropdownValidation } = options;

  let nextXml = xml;

  // 1. Pastikan <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr> ada sebelum <dimension>
  if (!nextXml.includes('<sheetPr')) {
    nextXml = nextXml.replace(
      '<dimension ',
      '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension '
    );
  }

  // 2. Atur zoomScale agar nyaman dibaca saat sheet dibuka
  if (zoomScale) {
    nextXml = nextXml.replace(
      /<sheetView\b([^>]*?)\/>/,
      (_m, attrs) =>
        `<sheetView${attrs.includes('zoomScale') ? attrs : `${attrs} zoomScale="${zoomScale}"`}/>`
    );
  }

  // 3. Sisipkan <dataValidations> setelah </mergeCells>
  if (dropdownValidation && !nextXml.includes('<dataValidations')) {
    const dvTag = `<dataValidations count="1"><dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="0" promptTitle="Pilih Siswa" prompt="Pilih nama siswa untuk memindahkan seluruh isi rapor secara otomatis via VLOOKUP." sqref="${dropdownValidation.sqref}"><formula1>Data_Siswa!$A$2:$A$${dropdownValidation.dataSiswaLastRow}</formula1></dataValidation></dataValidations>`;
    if (nextXml.includes('</mergeCells>')) {
      nextXml = nextXml.replace('</mergeCells>', `</mergeCells>${dvTag}`);
    } else {
      nextXml = nextXml.replace('</sheetData>', `</sheetData>${dvTag}`);
    }
  }

  // 4. Sisipkan <pageSetup> & <rowBreaks> setelah <pageMargins .../>
  const pageSetupTag = `<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="${fitToHeight}"/>`;
  const rowBreaksTag =
    rowBreaks1Based.length > 0
      ? `<rowBreaks count="${rowBreaks1Based.length}" manualBreakCount="${rowBreaks1Based.length}">${rowBreaks1Based
          .map((id) => `<brk id="${id}" max="16383" man="1"/>`)
          .join('')}</rowBreaks>`
      : '';

  if (nextXml.includes('<pageMargins')) {
    nextXml = nextXml.replace(
      /<pageMargins\b[^>]*\/>/,
      (match) => `${match}${pageSetupTag}${rowBreaksTag}`
    );
  } else {
    nextXml = nextXml.replace(
      '</worksheet>',
      `${pageSetupTag}${rowBreaksTag}</worksheet>`
    );
  }

  return nextXml;
}

/**
 * Menyempurnakan XML workbook:
 * - Print_Area pada sheet Rapor_Agama (A..H saja agar panel kanan tidak tercetak)
 * - Print_Area pada sheet Cetak_Semua_Siswa (A..H seluruh siswa)
 * - A4 Portrait, rowBreaks tepat per 2 halaman, serta dropdown Data Validation di panel kanan Rapor_Agama.
 */
async function enhanceWorkbookXml(params: {
  rawBuffer: ArrayBuffer;
  raporSheetIndex1Based: number;
  raporLastRow1Based: number;
  raporPage1BreakRow1Based: number;
  dropdownCellRefNoDollar: string;
  allSheetIndex1Based?: number;
  allLastRow1Based?: number;
  allRowBreaks1Based?: number[];
  dataSiswaLastRow: number;
}): Promise<Blob> {
  const {
    rawBuffer,
    raporSheetIndex1Based,
    raporLastRow1Based,
    raporPage1BreakRow1Based,
    dropdownCellRefNoDollar,
    allSheetIndex1Based,
    allLastRow1Based,
    allRowBreaks1Based,
    dataSiswaLastRow,
  } = params;

  const zip = await JSZip.loadAsync(rawBuffer);

  // Sheet 8: Rapor_Agama (individu)
  const raporPath = `xl/worksheets/sheet${raporSheetIndex1Based}.xml`;
  const raporFile = zip.file(raporPath);
  if (raporFile) {
    const xml = await raporFile.async('string');
    zip.file(
      raporPath,
      injectWorksheetPrintAndValidation(xml, {
        zoomScale: 55,
        fitToHeight: 2,
        rowBreaks1Based: [raporPage1BreakRow1Based],
        dropdownValidation: {
          sqref: dropdownCellRefNoDollar,
          dataSiswaLastRow,
        },
      })
    );
  }

  // Sheet 9: Cetak_Semua_Siswa (1 kelas sekaligus — opsional)
  if (allSheetIndex1Based && allRowBreaks1Based) {
    const allPath = `xl/worksheets/sheet${allSheetIndex1Based}.xml`;
    const allFile = zip.file(allPath);
    if (allFile) {
      const xml = await allFile.async('string');
      zip.file(
        allPath,
        injectWorksheetPrintAndValidation(xml, {
          zoomScale: 55,
          fitToHeight: 0,
          rowBreaks1Based: allRowBreaks1Based,
        })
      );
    }
  }

  // Workbook XML: sisipkan _xlnm.Print_Area untuk sheet Rapor_Agama (& Cetak_Semua_Siswa jika ada)
  const wbFile = zip.file('xl/workbook.xml');
  if (wbFile) {
    let wbXml = await wbFile.async('string');
    if (!wbXml.includes('<definedNames')) {
      const raporLocalId = raporSheetIndex1Based - 1;
      let definedNamesInner = `<definedName name="_xlnm.Print_Area" localSheetId="${raporLocalId}">Rapor_Agama!$A$1:$H$${raporLastRow1Based}</definedName>`;
      if (allSheetIndex1Based && allLastRow1Based) {
        const allLocalId = allSheetIndex1Based - 1;
        definedNamesInner += `<definedName name="_xlnm.Print_Area" localSheetId="${allLocalId}">Cetak_Semua_Siswa!$A$1:$H$${allLastRow1Based}</definedName>`;
      }
      const definedNamesTag = `<definedNames>${definedNamesInner}</definedNames>`;
      wbXml = wbXml.replace('</sheets>', `</sheets>${definedNamesTag}`);
      zip.file('xl/workbook.xml', wbXml);
    }
  }

  return await zip.generateAsync({
    type: 'blob',
    mimeType:
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Ekspor Rapor Agama 1 Kelas ke 1 File Excel Multi-Sheet (.xlsx)
 * Sheet 1: Data_Siswa
 * Sheet 2..6: Nilai_Tahfidz, Nilai_Doa, Nilai_Amaliyah, Nilai_Surah_Pilihan, Nilai_Hadits
 * Sheet 7: Ref_Predikat
 * Sheet 8: Rapor_Agama (individu + panel dropdown pilih siswa di sebelah kanan kolom K)
 * Sheet 9: Cetak_Semua_Siswa (seluruh siswa 1 kelas siap cetak sekaligus via Ctrl+P)
 */
export async function exportRaporAgamaClassToExcel(
  params: ExportRaporAgamaExcelParams
): Promise<void> {
  const {
    className,
    students,
    initialStudentId,
    items,
    scoresMap,
    settings,
    mentorSignatureName,
    schoolYear,
    semester,
    singleStudentOnly = false,
  } = params;

  const schoolYearDisplay = formatSchoolYearDisplay(schoolYear);
  const semesterDisplay = formatSemesterDisplay(semester);

  const wb = XLSX.utils.book_new();

  // Sheet 1: Data_Siswa
  const { ws: wsSiswa, lastRow1Based: dataSiswaLastRow } = buildDataSiswaSheet({
    students,
    className,
    schoolYearDisplay,
    semesterDisplay,
    mentorSignatureName,
    headmasterName: settings.headmasterName,
    reportDatePlace: settings.reportDatePlace,
  });
  XLSX.utils.book_append_sheet(wb, wsSiswa, 'Data_Siswa');

  // Sheets 2..6: Nilai_<Kategori>
  const lookupByItemId: Record<string, ItemLookupMeta> = {};
  const orderedCategories: RaporAgamaCategory[] = [
    'tahfidz',
    'doa',
    'amaliyah',
    'surah_pilihan',
    'hadits',
  ];

  orderedCategories.forEach((cat) => {
    const sheetName = CATEGORY_SHEET_MAP[cat];
    const itemsInCategory = items.filter((i) => i.category === cat);
    const { ws, lookupByItemId: catLookup } = buildCategoryScoresSheet({
      sheetName,
      students,
      className,
      itemsInCategory,
      scoresMap,
    });
    Object.assign(lookupByItemId, catLookup);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  });

  // Sheet 7: Ref_Predikat
  const wsRef = buildRefPredikatSheet();
  XLSX.utils.book_append_sheet(wb, wsRef, 'Ref_Predikat');

  // Sheet 8: Rapor_Agama (1 siswa interaktif + dropdown kanan)
  const initialStudent =
    students.find((s) => s.id === initialStudentId) ||
    students[0] ||
    ({
      id: 'contoh',
      name: 'CONTOH SISWA',
      nim: '-',
      nisn: '',
      classId: className,
    } as Student);

  const {
    ws: wsRapor,
    dropdownCellRefNoDollar,
    page1BreakRow1Based: raporPage1BreakRow1Based,
    reportLastRow1Based: raporLastRow1Based,
  } = buildRaporAgamaVlookupSheet({
    initialStudent,
    studentsCount: Math.max(students.length, 1),
    className,
    items,
    scoresMap,
    settings,
    mentorSignatureName,
    schoolYearDisplay,
    semesterDisplay,
    dataSiswaLastRow,
    lookupByItemId,
  });
  XLSX.utils.book_append_sheet(wb, wsRapor, 'Rapor_Agama');
  const raporSheetIndex1Based = wb.SheetNames.length;

  // Sheet 9: Cetak_Semua_Siswa (opsional; dilewati saat ekspor ringan 1 siswa dari HP)
  let allSheetIndex1Based: number | undefined;
  let allLastRow1Based: number | undefined;
  let allRowBreaks1Based: number[] | undefined;

  if (!singleStudentOnly) {
    const builtAll = buildCetakSemuaSiswaSheet({
      students,
      className,
      items,
      scoresMap,
      settings,
      mentorSignatureName,
      schoolYearDisplay,
      semesterDisplay,
      dataSiswaLastRow,
      lookupByItemId,
    });
    allRowBreaks1Based = builtAll.rowBreaks1Based;
    allLastRow1Based = builtAll.lastRow1Based;
    XLSX.utils.book_append_sheet(wb, builtAll.ws, 'Cetak_Semua_Siswa');
    allSheetIndex1Based = wb.SheetNames.length;
  }

  const safeYear = schoolYear.replace(/[^a-zA-Z0-9]+/g, '-');
  const safeStudentSlug = singleStudentOnly
    ? `_${initialStudent.name
        .trim()
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .slice(0, 28)}`
    : '';
  const fileName = `Rapor_Agama_${className}${safeStudentSlug}_${safeYear}_${semester}.xlsx`;

  const rawArrayBuffer = XLSX.write(wb, {
    type: 'array',
    bookType: 'xlsx',
  }) as ArrayBuffer;

  const enhancedBlob = await enhanceWorkbookXml({
    rawBuffer: rawArrayBuffer,
    raporSheetIndex1Based,
    raporLastRow1Based,
    raporPage1BreakRow1Based,
    dropdownCellRefNoDollar,
    allSheetIndex1Based,
    allLastRow1Based,
    allRowBreaks1Based,
    dataSiswaLastRow,
  });

  triggerBlobDownload(enhancedBlob, fileName);
}
