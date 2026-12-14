import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Megaphone,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_TEACHER_INFO_BOARD_CONFIG,
  InfoBoardFrequency,
  TeacherInfoBoardConfig,
  getCachedTeacherInfoBoardConfig,
  saveTeacherInfoBoardConfig,
  subscribeToTeacherInfoBoardConfig,
} from '../../services/teacherInfoBoardService';
import { TeacherToolsInfoModal } from '../dashboard/TeacherToolsInfoModal';

interface AdminInfoBoardModalProps {
  isOpen: boolean;
  onClose: () => void;
  showNotification?: (message: string, type?: 'success' | 'info') => void;
}

export const AdminInfoBoardModal: React.FC<AdminInfoBoardModalProps> = ({
  isOpen,
  onClose,
  showNotification,
}) => {
  const [draft, setDraft] = useState<TeacherInfoBoardConfig>(() =>
    getCachedTeacherInfoBoardConfig()
  );
  const [isSaving, setIsSaving] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStatusMsg(null);
    const unsub = subscribeToTeacherInfoBoardConfig((cfg) => {
      setDraft(cfg);
    });
    return () => unsub();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || showPreview) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, showPreview, onClose]);

  if (!isOpen) return null;

  const handlePointChange = (index: number, value: string) => {
    setDraft((prev) => {
      const next = [...prev.points];
      next[index] = value;
      return { ...prev, points: next };
    });
  };

  const handleAddPoint = () => {
    if (draft.points.length >= 8) return;
    setDraft((prev) => ({
      ...prev,
      points: [...prev.points, ''],
    }));
  };

  const handleRemovePoint = (index: number) => {
    setDraft((prev) => ({
      ...prev,
      points: prev.points.filter((_, idx) => idx !== index),
    }));
  };

  const handleResetDefault = () => {
    setDraft({
      ...DEFAULT_TEACHER_INFO_BOARD_CONFIG,
      points: [...DEFAULT_TEACHER_INFO_BOARD_CONFIG.points],
    });
    setStatusMsg({
      type: 'success',
      message:
        'Teks dikembalikan ke bawaan. Klik "Simpan ke Cloud" untuk menerapkan ke seluruh guru.',
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setStatusMsg(null);
    try {
      const saved = await saveTeacherInfoBoardConfig(draft, 'Admin');
      setDraft(saved);
      setStatusMsg({
        type: 'success',
        message:
          'Papan informasi berhasil disimpan ke Cloud dan langsung sinkron ke HP & Laptop guru.',
      });
      showNotification?.(
        'Pengaturan Papan Info Guru berhasil disimpan ke Cloud.',
        'success'
      );
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        message:
          'Gagal menyimpan pengaturan: ' +
          (err?.message || 'Periksa koneksi internet Anda.'),
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[85] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn font-sans"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-info-board-title"
          className="w-full max-w-2xl bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        >
          {/* Header */}
          <div className="px-5 py-4 sm:px-6 sm:py-5 bg-gradient-to-r from-amber-600 to-orange-600 text-white flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                <Megaphone className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2
                  id="admin-info-board-title"
                  className="font-heading text-base sm:text-lg font-bold tracking-tight truncate"
                >
                  Pengaturan Papan Informasi Pop-up Guru
                </h2>
                <p className="text-xs text-amber-100 mt-0.5 truncate">
                  Tersinkronisasi Cloud Firestore &bull; Muncul di HP &amp; Laptop saat guru buka web
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              aria-label="Tutup pengaturan papan informasi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Form Body */}
          <form onSubmit={handleSave} className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1">
            {/* Enable & Frequency Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-800 block">
                    Aktifkan Pop-up Himbauan
                  </span>
                  <span className="text-[11px] text-slate-500 block mt-0.5">
                    {draft.enabled
                      ? 'Muncul otomatis saat guru membuka portal.'
                      : 'Disembunyikan sementara dari guru.'}
                  </span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={draft.enabled}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, enabled: e.target.checked }))
                    }
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600" />
                </label>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Frekuensi Kemunculan
                </label>
                <select
                  value={draft.frequency}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      frequency: e.target.value as InfoBoardFrequency,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-amber-500 focus:outline-none"
                >
                  <option value="per_session">
                    Setiap buka web / tab baru (Direkomendasikan)
                  </option>
                  <option value="daily">Maksimal 1x sehari per perangkat</option>
                  <option value="every_refresh">
                    Setiap kali refresh / reload halaman
                  </option>
                </select>
              </div>
            </div>

            {/* Badge, Title, Subtitle */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Label Atas (Badge)
                </label>
                <input
                  type="text"
                  value={draft.badgeText}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, badgeText: e.target.value }))
                  }
                  maxLength={80}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-800 outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Teks Tombol Lanjutkan
                </label>
                <input
                  type="text"
                  value={draft.buttonLabel}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, buttonLabel: e.target.value }))
                  }
                  maxLength={60}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-800 outline-none"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Judul Utama Papan Informasi
              </label>
              <input
                type="text"
                value={draft.title}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, title: e.target.value }))
                }
                maxLength={120}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 px-3.5 py-2 text-sm font-bold text-slate-900 outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Subjudul Singkat
              </label>
              <input
                type="text"
                value={draft.subtitle}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, subtitle: e.target.value }))
                }
                maxLength={200}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 px-3.5 py-2 text-xs text-slate-700 outline-none"
              />
            </div>

            {/* Highlight Box */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Kotak Peringatan Inti (Highlight)
              </label>
              <textarea
                rows={3}
                value={draft.highlightText}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, highlightText: e.target.value }))
                }
                maxLength={600}
                className="w-full rounded-xl border border-amber-300 bg-amber-50/40 focus:bg-white focus:border-amber-500 px-3.5 py-2.5 text-xs font-medium text-slate-800 leading-relaxed outline-none"
                required
              />
            </div>

            {/* Bullet Points */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-slate-700">
                  Poin-Poin Himbauan ({draft.points.length}/8)
                </label>
                <button
                  type="button"
                  onClick={handleAddPoint}
                  disabled={draft.points.length >= 8}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 border border-emerald-200 text-emerald-800 text-[11px] font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Poin</span>
                </button>
              </div>

              <div className="space-y-2">
                {draft.points.map((point, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <span className="w-6 h-8 rounded-lg bg-slate-100 border border-slate-200 text-slate-600 text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                      {idx + 1}
                    </span>
                    <textarea
                      rows={2}
                      value={point}
                      onChange={(e) => handlePointChange(idx, e.target.value)}
                      maxLength={320}
                      placeholder={`Poin himbauan ke-${idx + 1}...`}
                      className="flex-1 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 px-3 py-1.5 text-xs text-slate-800 outline-none"
                    />
                    {draft.points.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemovePoint(idx)}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                        title="Hapus poin"
                        aria-label={`Hapus poin ${idx + 1}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Mandatory Checkbox Option */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-bold text-slate-800 block">
                    Wajib Centang Persetujuan Sebelum Menutup Pop-up
                  </span>
                  <span className="text-[11px] text-slate-500 block">
                    Jika aktif, tombol lanjut baru bisa diklik setelah guru mencentang pernyataan.
                  </span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={draft.requireAcknowledgeCheckbox}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        requireAcknowledgeCheckbox: e.target.checked,
                      }))
                    }
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-600" />
                </label>
              </div>

              {draft.requireAcknowledgeCheckbox && (
                <input
                  type="text"
                  value={draft.acknowledgeLabel}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      acknowledgeLabel: e.target.value,
                    }))
                  }
                  maxLength={200}
                  placeholder="Teks persetujuan di samping kotak centang..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-amber-500"
                />
              )}
            </div>

            {statusMsg && (
              <div
                className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-medium ${
                  statusMsg.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                {statusMsg.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{statusMsg.message}</span>
              </div>
            )}

            {/* Footer Actions */}
            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetDefault}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Bawaan</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowPreview(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold transition-colors cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Pratinjau Pop-up</span>
                </button>
              </div>

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'Menyimpan...' : 'Simpan ke Cloud'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      <TeacherToolsInfoModal
        isOpen={showPreview}
        config={draft}
        isPreview={true}
        onAcknowledge={() => setShowPreview(false)}
      />
    </>
  );
};
