import React, { useState, useMemo } from 'react';
import {
  FileSpreadsheet,
  Search,
  Trophy,
  LayoutGrid,
  Table2,
} from 'lucide-react';
import { RaporStsClassData } from '../../types/raporSts';
import { Student } from '../../services/studentStorage';
import { exportLegerToExcel } from '../../services/raporStsService';

interface RaporLegerTableProps {
  classData: RaporStsClassData;
  students: Student[];
}

export const RaporLegerTable: React.FC<RaporLegerTableProps> = ({
  classData,
  students,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortByRank, setSortByRank] = useState(false);
  const [mobileDisplayMode, setMobileDisplayMode] = useState<'cards' | 'table'>('cards');
  const { config, subjects, subjectRecords } = classData;

  // Compute calculated values and rankings for each student
  const computedStudents = useMemo(() => {
    const list = students.map((st, idx) => {
      let total = 0;
      let count = 0;
      const subjectScores: Record<string, number | null> = {};

      subjects.forEach((subj) => {
        const score = subjectRecords[subj.id]?.scores[st.id]?.finalScore ?? null;
        subjectScores[subj.id] = score;
        if (typeof score === 'number' && !isNaN(score)) {
          total += score;
          count++;
        }
      });

      const avg = count > 0 ? parseFloat((total / count).toFixed(1)) : 0;

      return {
        student: st,
        originalIndex: idx + 1,
        subjectScores,
        total,
        avg,
      };
    });

    // Rank by total score descending
    const sorted = [...list].sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      if (b.avg !== a.avg) return b.avg - a.avg;
      return a.student.name.localeCompare(b.student.name);
    });
    const rankMap: Record<string, number> = {};
    sorted.forEach((item, index) => {
      rankMap[item.student.id] = index + 1;
    });

    return list.map((item) => ({
      ...item,
      ranking: rankMap[item.student.id] || 0,
    }));
  }, [students, subjects, subjectRecords]);

  const filteredList = useMemo(() => {
    let list = computedStudents;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (item) =>
          item.student.name.toLowerCase().includes(q) ||
          (item.student.nim && item.student.nim.toLowerCase().includes(q))
      );
    }
    if (sortByRank) {
      return [...list].sort((a, b) => {
        if (a.ranking > 0 && b.ranking > 0) {
          if (a.ranking !== b.ranking) return a.ranking - b.ranking;
          return a.student.name.localeCompare(b.student.name);
        }
        if (a.ranking > 0) return -1;
        if (b.ranking > 0) return 1;
        return a.student.name.localeCompare(b.student.name);
      });
    }
    return list;
  }, [computedStudents, searchQuery, sortByRank]);

  const handleExportExcel = () => {
    exportLegerToExcel(classData, students);
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Top action bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4 p-4 rounded-2xl bg-white border border-slate-200/90 shadow-xs">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
            <span>Rekapitulasi Leger Nilai e-Rapor — Kelas {config.classLevel}</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Semester {config.semester === '1' ? 'Ganjil' : 'Genap'} ({config.schoolYear}) • {students.length} Siswa Terdaftar
            {sortByRank && (
              <span className="ml-2 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 font-semibold border border-amber-200">
                Mode Urut Peringkat Aktif
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* Search box */}
          <div className="relative w-full sm:w-48">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari siswa..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-2 sm:py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-sm sm:text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500/20 w-full transition-all"
            />
          </div>

          {/* Mobile Mode Switcher */}
          <div className="inline-flex md:hidden rounded-xl border border-slate-200 bg-slate-100 p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setMobileDisplayMode('cards')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer ${
                mobileDisplayMode === 'cards'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Kartu</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileDisplayMode('table')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer ${
                mobileDisplayMode === 'table'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>Matriks</span>
            </button>
          </div>

          {/* Tombol Filter Peringkat */}
          <button
            type="button"
            onClick={() => setSortByRank((prev) => !prev)}
            className={`px-3 sm:px-3.5 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 border transition-all cursor-pointer flex-1 sm:flex-initial ${
              sortByRank
                ? 'bg-amber-50 text-amber-800 border-amber-300 shadow-xs'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
            }`}
            title={sortByRank ? 'Kembalikan ke urutan daftar nama siswa' : 'Urutkan siswa berdasarkan peringkat & total nilai'}
          >
            <Trophy className={`w-4 h-4 ${sortByRank ? 'text-amber-500' : 'text-slate-400'}`} />
            <span>{sortByRank ? 'Urut Peringkat' : 'Filter Peringkat'}</span>
          </button>

          {/* Tombol Download Excel */}
          <button
            type="button"
            onClick={handleExportExcel}
            className="px-3.5 sm:px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer w-full sm:w-auto"
            title="Download Excel dengan 2 Sheet (Urut Nama & Urut Peringkat)"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Download Excel (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* Mobile Cards List */}
      <div className={`${mobileDisplayMode === 'cards' ? 'md:hidden' : 'hidden'} space-y-2.5`}>
        {filteredList.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
            Tidak ada siswa yang cocok dengan pencarian.
          </div>
        ) : (
          filteredList.map((item, idx) => (
            <div
              key={item.student.id}
              className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <h4 className="text-sm font-bold text-slate-900 truncate">{item.student.name}</h4>
                  </div>
                  <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-500 tabular-nums">
                    <span>L/P: <b className="text-slate-700">{item.student.gender || '-'}</b></span>
                    <span>Jumlah: <b className="text-sky-700">{item.total > 0 ? item.total : '-'}</b></span>
                    <span>Rerata: <b className="text-emerald-700">{item.avg > 0 ? item.avg : '-'}</b></span>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  {item.total > 0 ? (
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-extrabold border tabular-nums ${
                        item.ranking === 1
                          ? 'bg-amber-100 text-amber-800 border-amber-300'
                          : item.ranking <= 3
                          ? 'bg-slate-100 text-slate-800 border-slate-300'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}
                    >
                      Rank #{item.ranking}
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400">-</span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {subjects.map((s) => {
                  const sc = item.subjectScores[s.id];
                  const isBelow = typeof sc === 'number' && sc < config.passingGrade;
                  return (
                    <div
                      key={s.id}
                      className={`px-2 py-1.5 rounded-xl border flex items-center justify-between gap-1 text-[11px] ${
                        isBelow ? 'bg-rose-50 border-rose-200' : 'bg-slate-50 border-slate-200/80'
                      }`}
                      title={s.name}
                    >
                      <span className="font-bold text-amber-800 truncate">{s.code}</span>
                      <span
                        className={`font-extrabold tabular-nums ${
                          typeof sc === 'number'
                            ? isBelow
                              ? 'text-rose-700'
                              : 'text-slate-900'
                            : 'text-slate-400'
                        }`}
                      >
                        {typeof sc === 'number' ? sc : '-'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Leger Matrix Table */}
      <div className={`${mobileDisplayMode === 'table' ? 'block' : 'hidden md:block'} overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs`}>
        <div className="overflow-x-auto custom-scrollbar max-h-[600px]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 sticky top-0 z-20">
                <th className="py-3 px-2 text-center w-9 font-bold sticky left-0 z-30 bg-slate-50">
                  No
                </th>
                <th className="py-3 px-2.5 sm:px-3 min-w-[125px] sm:min-w-[170px] font-bold sticky left-9 z-30 bg-slate-50 border-r border-slate-200 shadow-[4px_0_10px_rgba(0,0,0,0.03)] text-slate-800">
                  Nama Siswa
                </th>
                <th className="py-3 px-2 text-center w-12 font-bold">L/P</th>
                {subjects.map((s) => (
                  <th
                    key={s.id}
                    className="py-3 px-2 text-center font-bold border-l border-slate-200 bg-slate-50 min-w-[65px]"
                    title={s.name}
                  >
                    <span className="text-amber-700 font-extrabold">{s.code}</span>
                  </th>
                ))}
                <th className="py-3 px-2 text-center font-bold text-sky-700 border-l border-slate-200 bg-slate-50 w-16">
                  Jumlah
                </th>
                <th className="py-3 px-2 text-center font-bold text-emerald-700 border-l border-slate-200 bg-slate-50 w-16">
                  Rerata
                </th>
                <th className="py-3 px-2 text-center font-bold text-amber-700 border-l border-slate-200 bg-slate-50 w-14">
                  Rank
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredList.map((item, idx) => (
                <tr key={item.student.id} className="hover:bg-slate-50/80 transition-colors group">
                  <td className="py-2.5 px-2 text-center text-slate-600 font-medium sticky left-0 z-10 bg-white group-hover:bg-slate-50 tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 px-2.5 sm:px-3 font-bold text-slate-900 sticky left-9 z-10 bg-white group-hover:bg-slate-50 border-r border-slate-200 shadow-[4px_0_10px_rgba(0,0,0,0.03)]">
                    <span className="block truncate max-w-[115px] sm:max-w-none">{item.student.name}</span>
                  </td>
                  <td className="py-2.5 px-2 text-center text-slate-500">
                    {item.student.gender || '-'}
                  </td>
                  {subjects.map((s) => {
                    const sc = item.subjectScores[s.id];
                    return (
                      <td
                        key={s.id}
                        className="py-2.5 px-2 text-center font-semibold border-l border-slate-100 tabular-nums"
                      >
                        {typeof sc === 'number' ? (
                          <span
                            className={
                              sc >= config.passingGrade
                                ? 'text-slate-800'
                                : 'text-rose-600 font-bold'
                            }
                          >
                            {sc}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                    );
                  })}
                  <td className="py-2.5 px-2 text-center font-bold text-sky-700 border-l border-slate-100 bg-sky-50/30 tabular-nums">
                    {item.total > 0 ? item.total : '-'}
                  </td>
                  <td className="py-2.5 px-2 text-center font-bold text-emerald-700 border-l border-slate-100 bg-emerald-50/30 tabular-nums">
                    {item.avg > 0 ? item.avg : '-'}
                  </td>
                  <td className="py-2.5 px-2 text-center font-bold text-amber-700 border-l border-slate-100 bg-amber-50/30 tabular-nums">
                    {item.total > 0 ? (
                      item.ranking === 1 ? (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-extrabold text-[11px] border border-amber-300">
                          🥇 #1
                        </span>
                      ) : item.ranking === 2 ? (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-extrabold text-[11px] border border-slate-300">
                          🥈 #2
                        </span>
                      ) : item.ranking === 3 ? (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 font-extrabold text-[11px] border border-amber-200">
                          🥉 #3
                        </span>
                      ) : (
                        `#${item.ranking}`
                      )
                    ) : (
                      '-'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
