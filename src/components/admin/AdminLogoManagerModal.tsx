import React, { useState, useRef } from 'react';
import { X, Upload, Image as ImageIcon, Type, RotateCcw, Check, Sparkles, ShieldCheck } from 'lucide-react';
import { AppBranding, DEFAULT_BRANDING, processLogoImage, updateStoredBranding } from '../../services/brandingStorage';

interface AdminLogoManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBranding: AppBranding;
  onBrandingUpdated: (newBranding: AppBranding) => void;
  showNotification?: (message: string, type?: 'success' | 'info') => void;
}

export const AdminLogoManagerModal: React.FC<AdminLogoManagerModalProps> = ({
  isOpen,
  onClose,
  currentBranding,
  onBrandingUpdated,
  showNotification,
}) => {
  const [logoType, setLogoType] = useState<'text' | 'image'>(currentBranding.logoType || 'text');
  const [logoText, setLogoText] = useState<string>(currentBranding.logoText || 'AF');
  const [logoImageUrl, setLogoImageUrl] = useState<string>(currentBranding.logoImageUrl || '');
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [dragActive, setDragActive] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await handleFileUpload(file);
  };

  const handleFileUpload = async (file: File) => {
    setErrorMsg(null);
    try {
      setIsUploading(true);
      const compressedDataUrl = await processLogoImage(file);
      setLogoImageUrl(compressedDataUrl);
      setLogoType('image');
      if (showNotification) showNotification('Gambar logo siap dipasang! Tinggal klik Simpan ya.', 'info');
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal memproses file gambar logo.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      await handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  const handleSave = async () => {
    setErrorMsg(null);
    try {
      setIsSaving(true);
      if (logoType === 'text' && !logoText.trim()) {
        setErrorMsg('Inisial teks logonya jangan dikosongin ya.');
        return;
      }
      if (logoType === 'image' && !logoImageUrl) {
        setErrorMsg('Pilih gambar logonya dulu ya.');
        return;
      }

      const updated: AppBranding = {
        logoType,
        logoText: logoText.trim().toUpperCase().slice(0, 4) || 'AF',
        logoImageUrl: logoType === 'image' ? logoImageUrl : '',
      };

      await updateStoredBranding(updated);
      onBrandingUpdated(updated);
      if (showNotification) showNotification('Sip! Logo aplikasi berhasil diperbarui.', 'success');
      onClose();
    } catch (err) {
      console.error('Failed to save branding:', err);
      setErrorMsg('Gagal menyimpan logo nih. Coba lagi ya.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefault = async () => {
    setErrorMsg(null);
    try {
      setIsSaving(true);
      await updateStoredBranding(DEFAULT_BRANDING);
      setLogoType('text');
      setLogoText('AF');
      setLogoImageUrl('');
      onBrandingUpdated(DEFAULT_BRANDING);
      if (showNotification) showNotification('Logo dikembalikan ke standar "AF".', 'info');
      onClose();
    } catch (err) {
      console.error('Reset branding failed:', err);
      setErrorMsg('Belum berhasil reset logo. Coba lagi ya.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-sm animate-fade-in">
      <div className="bg-white border border-slate-200 w-full max-w-lg h-[100dvh] sm:h-auto sm:max-h-[92dvh] rounded-none sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col text-slate-800">
        {/* Header */}
        <div className="px-4 sm:px-6 pt-[max(1rem,env(safe-area-inset-top))] pb-4 sm:py-5 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl sm:rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shadow-xs shrink-0">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight truncate">Ganti Logo Aplikasi</h3>
              <p className="hidden sm:block text-xs text-slate-500">Pasang logo sekolah atau pakai inisial huruf sesuai selera</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-10 h-10 sm:w-8 sm:h-8 rounded-xl sm:rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            title="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 min-h-0 p-4 sm:p-6 overflow-y-auto overscroll-contain space-y-5 sm:space-y-6 bg-white">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {errorMsg}
            </div>
          )}

          {/* Option Toggle */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
              Pilih Model Logo
            </label>
            <div className="grid grid-cols-2 gap-2 sm:gap-3 p-1 bg-slate-100 border border-slate-200 rounded-2xl">
              <button
                type="button"
                onClick={() => setLogoType('image')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  logoType === 'image'
                    ? 'bg-amber-500 text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ImageIcon className="w-4 h-4 shrink-0" />
                <span>Unggah Gambar</span>
              </button>
              <button
                type="button"
                onClick={() => setLogoType('text')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  logoType === 'text'
                    ? 'bg-amber-500 text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Type className="w-4 h-4 shrink-0" />
                <span>Inisial Huruf</span>
              </button>
            </div>
          </div>

          {/* Mode 1: Image Upload */}
          {logoType === 'image' && (
            <div className="space-y-4">
              <label className="block text-xs font-bold text-slate-700">
                Pilih Gambar Logo Sekolah (PNG, JPG, SVG, WebP)
              </label>

              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-3 ${
                  dragActive
                    ? 'border-amber-500 bg-amber-50'
                    : 'border-slate-300 hover:border-amber-400 bg-slate-50'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png, image/jpeg, image/svg+xml, image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />

                {logoImageUrl ? (
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-20 h-20 rounded-2xl p-2 bg-white border border-slate-200 flex items-center justify-center shadow-sm overflow-hidden">
                      <img src={logoImageUrl} alt="Pratinjau Logo" className="max-w-full max-h-full object-contain" />
                    </div>
                    <span className="text-xs text-amber-700 font-bold">Klik atau tarik gambar baru ke sini buat ganti</span>
                  </div>
                ) : (
                  <>
                    <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-amber-600 shadow-xs">
                      <Upload className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-800">Klik buat pilih file gambar logo</p>
                      <p className="text-[11px] text-slate-500 mt-1">Atau tarik gambarnya ke kotak ini</p>
                    </div>
                    <span className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider bg-white px-2.5 py-1 rounded-full border border-slate-200">
                      Bagusnya rasio kotak 1:1
                    </span>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Mode 2: Text Initials */}
          {logoType === 'text' && (
            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-700">
                Inisial Huruf Singkatan (Maksimal 4 huruf)
              </label>
              <input
                type="text"
                value={logoText}
                onChange={(e) => setLogoText(e.target.value.toUpperCase().slice(0, 4))}
                placeholder="Contoh: AF / SD / AL"
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-amber-500 text-slate-900 text-lg font-bold tracking-widest uppercase px-4 py-3 rounded-2xl outline-none transition-colors"
              />
              <p className="text-[11px] text-slate-500">
                Huruf inisial ini bakal tampil di kotak hijau khas Arsipku.
              </p>
            </div>
          )}

          {/* Live Preview Box */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                Pratinjau Tampilan
              </span>
              <span className="text-[10px] text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                Aktif
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 items-center pt-1">
              <div className="flex flex-col items-center p-3 rounded-xl bg-white border border-slate-200">
                <span className="text-[10px] text-slate-500 mb-2">Di Layar Laptop</span>
                <div
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center overflow-hidden ${
                    logoType === 'image' && logoImageUrl
                      ? 'bg-transparent shadow-none p-0'
                      : 'bg-gradient-to-br from-[#176B45] to-[#125335] text-white font-bold text-sm shadow-sm p-1'
                  }`}
                >
                  {logoType === 'image' && logoImageUrl ? (
                    <img src={logoImageUrl} alt="Logo" className="w-full h-full object-contain" />
                  ) : (
                    <span>{logoText || 'AF'}</span>
                  )}
                </div>
              </div>

              <div className="flex flex-col items-center p-3 rounded-xl bg-white border border-slate-200">
                <span className="text-[10px] text-slate-500 mb-2">Di Layar HP</span>
                <div className="flex items-center gap-2">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center overflow-hidden ${
                      logoType === 'image' && logoImageUrl
                        ? 'bg-transparent shadow-none p-0'
                        : 'bg-gradient-to-br from-[#176B45] to-[#125335] text-white font-semibold text-xs shadow-sm p-0.5'
                    }`}
                  >
                    {logoType === 'image' && logoImageUrl ? (
                      <img src={logoImageUrl} alt="Logo" className="w-full h-full object-contain" />
                    ) : (
                      <span>{logoText || 'AF'}</span>
                    )}
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-900 block leading-none">Arsip Digital</span>
                    <span className="text-[11px] text-slate-500 font-semibold">SDIT AL FIKRI</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-4 sm:px-6 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:py-4 bg-slate-50/80 border-t border-slate-200 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={handleResetDefault}
            disabled={isSaving}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors cursor-pointer w-full sm:w-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset ke AF</span>
          </button>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="flex-1 sm:flex-initial px-4 py-2.5 sm:py-2 rounded-xl bg-slate-200/80 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving || isUploading}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-5 py-2.5 sm:py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{isSaving ? 'Menyimpan...' : 'Simpan Logo'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
