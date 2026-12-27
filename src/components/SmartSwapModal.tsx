import React, { useState } from 'react';
import {
  ArrowLeftRight,
  UserCheck,
  Calendar,
  Clock3,
  Sparkles,
  AlertCircle,
  Check,
  X,
  Building2,
  TrendingDown,
  TrendingUp,
  ShieldAlert,
} from 'lucide-react';
import { ExamScheduleRow, ExamProctorCodeItem } from '../types';
import {
  SwapRecommendation,
  generateSwapRecommendations,
} from '../utils/examScheduleSwapEngine';

interface SmartSwapModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentRows: ExamScheduleRow[];
  proctorCodes: ExamProctorCodeItem[];
  sourceRowIndex: number;
  sourceRoom: string;
  sourceTeacherCode: string;
  onApplySwap: (recommendation: SwapRecommendation) => void;
}

export const SmartSwapModal: React.FC<SmartSwapModalProps> = ({
  isOpen,
  onClose,
  currentRows,
  proctorCodes,
  sourceRowIndex,
  sourceRoom,
  sourceTeacherCode,
  onApplySwap,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'all' | 'swap' | 'substitute'>('all');

  if (!isOpen) return null;

  const sourceRow = currentRows[sourceRowIndex];
  const upperSourceCode = (sourceTeacherCode || '').trim().toUpperCase();
  const sourceTeacher = proctorCodes.find(
    (p) => p.code.trim().toUpperCase() === upperSourceCode
  );

  const recommendations = generateSwapRecommendations({
    currentRows,
    proctorCodes,
    sourceRowIndex,
    sourceRoom,
    sourceTeacherCode,
  });

  const filteredRecs = recommendations.filter((r) => {
    if (activeSubTab === 'all') return true;
    return r.type === activeSubTab;
  });

  return (
    <div className="fixed inset-0 z-70 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-2xl w-full p-5 sm:p-6 space-y-4 text-slate-800 animate-in zoom-in-95 duration-150 max-h-[90vh] flex flex-col">
        {/* Header Modal */}
        <div className="flex items-center justify-between border-b border-slate-200 pb-3.5 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
              <ArrowLeftRight className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2 flex-wrap">
                <span>Rekomendasi Tukar Pengawas</span>
                <span className="text-xs font-medium text-emerald-700">· Bebas Bentrok</span>
              </h4>
              <p className="text-xs text-slate-500">
                Pilih pertukaran 1-ke-1 atau substitusi guru untuk pemerataan beban.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Source Duty Context Card */}
        {sourceRow && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 flex-shrink-0">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-semibold flex items-center justify-center flex-shrink-0">
                {upperSourceCode}
              </span>
              <div>
                <div className="text-xs sm:text-sm text-rose-700 font-bold flex items-center gap-1.5 flex-wrap">
                  <span>Guru yang Berhalangan:</span>
                  <span className="text-slate-900">{sourceTeacher?.name || `Guru [${upperSourceCode}]`}</span>
                </div>
                <div className="text-xs text-slate-600 flex items-center gap-2 mt-1 flex-wrap">
                  <span className="flex items-center gap-1 text-slate-700 font-medium">
                    <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                    {sourceRow.day}{sourceRow.date ? `, ${sourceRow.date}` : ''}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="flex items-center gap-1 text-slate-700 font-mono tabular-nums">
                    <Clock3 className="w-3.5 h-3.5 text-emerald-600" />
                    {sourceRow.session}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="text-amber-700 font-bold">
                    Ruang {sourceRoom}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-700 truncate max-w-[180px]">
                    {sourceRow.subject}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Filter Subtabs */}
        <div className="flex items-center justify-between gap-2 flex-shrink-0 border-b border-slate-200 pb-2.5">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveSubTab('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                activeSubTab === 'all'
                  ? 'bg-white text-amber-700 border border-slate-200 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua ({recommendations.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('swap')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                activeSubTab === 'swap'
                  ? 'bg-white text-amber-700 border border-slate-200 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tukar Sesi Silang (1-on-1)
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('substitute')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                activeSubTab === 'substitute'
                  ? 'bg-white text-amber-700 border border-slate-200 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pengganti Bebas
            </button>
          </div>
          <span className="text-xs text-slate-500 hidden sm:inline">
            Diurutkan paling optimal
          </span>
        </div>

        {/* Recommendations List */}
        <div className="space-y-2.5 overflow-y-auto pr-1 flex-1 min-h-[220px]">
          {filteredRecs.length > 0 ? (
            filteredRecs.map((rec, rIdx) => {
              const isSwap = rec.type === 'swap';

              return (
                <div
                  key={rIdx}
                  className={`border ${
                    rIdx === 0 ? 'border-amber-300 bg-amber-50/40' : 'border-slate-200 bg-white'
                  } hover:border-amber-400 rounded-xl p-3.5 space-y-2.5 transition-all shadow-2xs`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    {/* Teacher Target Info */}
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center justify-center flex-shrink-0 mt-0.5">
                        {rec.targetTeacherCode}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900 text-xs sm:text-sm">
                            {rec.targetTeacherName}
                          </span>
                          {rIdx === 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-bold flex items-center gap-1">
                              <Sparkles className="w-3 h-3 text-amber-600" />
                              Rekomendasi Terbaik
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                              isSwap
                                ? 'bg-violet-50 text-violet-700 border-violet-200'
                                : 'bg-sky-50 text-sky-700 border-sky-200'
                            }`}
                          >
                            {isSwap ? 'Tukar Sesi Silang' : 'Pengganti Langsung'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1 leading-snug">
                          {rec.reason}
                        </p>
                      </div>
                    </div>

                    {/* Action Button */}
                    <button
                      type="button"
                      onClick={() => onApplySwap(rec)}
                      className="self-end sm:self-center px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer flex-shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Terapkan</span>
                    </button>
                  </div>

                  {/* Swap Details Preview */}
                  {isSwap && rec.swapWith && (
                    <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-xs text-slate-700 flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-slate-500 font-medium">Jadwal diambil alih:</span>
                        <span className="font-bold text-slate-900">{rec.swapWith.day}</span>
                        <span className="font-mono text-emerald-700 tabular-nums">({rec.swapWith.session})</span>
                        <span className="text-amber-700 font-bold">Ruang {rec.swapWith.room}</span>
                        <span className="text-slate-500 truncate max-w-[160px]">({rec.swapWith.subject})</span>
                      </div>
                      <span className="text-emerald-700 font-semibold text-[11px] bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        Beban Tetap Imbang
                      </span>
                    </div>
                  )}

                  {/* Load balance preview */}
                  {!isSwap && (
                    <div className="flex items-center gap-3 text-xs text-slate-500 pt-0.5">
                      <span>
                        Beban Guru Pengganti: {rec.targetBeforeLoad} sesi ➔{' '}
                        <strong className="text-emerald-700">{rec.targetAfterLoad} sesi</strong>
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <div className="text-center py-10 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
              <AlertCircle className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="text-xs sm:text-sm font-bold text-slate-700">
                Tidak ada rekomendasi pertukaran yang valid
              </div>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Seluruh guru lainnya mungkin sedang bertugas di jam yang sama (bentrok). Anda bisa mengubah manual atau menambah guru baru.
              </p>
            </div>
          )}
        </div>

        {/* Footer info */}
        <div className="pt-2.5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 flex-shrink-0">
          <span>*Seluruh rekomendasi dijamin bebas bentrok jam pengawasan.</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer transition-colors"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
