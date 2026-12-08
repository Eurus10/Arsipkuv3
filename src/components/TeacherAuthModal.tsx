import React, { useState } from 'react';
import {
  UserCheck,
  X,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  Info,
  KeyRound,
} from 'lucide-react';
import { loginTeacherByName } from '../services/teacherStorage';
import { TeacherUser } from '../types';

interface TeacherAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (teacher: TeacherUser) => void;
  targetFeatureName?: string;
  isRequired?: boolean;
  mode?: 'default' | 'token_identity';
  onRequestAdminLogin?: () => void;
}

export const TeacherAuthModal: React.FC<TeacherAuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  targetFeatureName = 'Arsip Guru',
  isRequired = false,
  mode = 'default',
  onRequestAdminLogin,
}) => {
  const [nameInput, setNameInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const isTokenIdentityMode = mode === 'token_identity';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) {
      setError('Harap masukkan nama lengkap atau nama panggilan Anda.');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const result = await loginTeacherByName(nameInput);
      if (result.success && result.teacher) {
        onSuccess(result.teacher);
        setNameInput('');
      } else {
        setError(result.message || 'Nama tidak ditemukan dalam whitelist guru.');
      }
    } catch (err: any) {
      setError(err?.message || 'Terjadi kesalahan sistem.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="teacher-auth-modal-title"
    >
      <div className="relative w-full max-w-md bg-[#181B26] border border-[#272D3E] rounded-3xl p-6 sm:p-8 shadow-2xl overflow-hidden">
        {/* Ambient Top Glow */}
        <div className="absolute -top-24 -left-24 w-48 h-48 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute -top-24 -right-24 w-48 h-48 bg-amber-500/15 rounded-full blur-3xl pointer-events-none"></div>

        {/* Close Button (hidden when mandatory) */}
        {!isRequired && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="absolute top-5 right-5 w-8 h-8 rounded-full bg-[#1F2332] hover:bg-[#2A3044] text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {/* Header Icon */}
        <div className="flex flex-col items-center text-center mb-5">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mb-3 shadow-lg shadow-emerald-500/10">
            <UserCheck className="w-7 h-7" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[11px] font-bold uppercase tracking-wider mb-2">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {isTokenIdentityMode
                ? 'Verifikasi Pengguna Token'
                : 'Identitas Guru SDIT AL FIKRI'}
            </span>
          </div>
          <h2
            id="teacher-auth-modal-title"
            className="text-xl font-bold text-white font-heading"
          >
            {isTokenIdentityMode
              ? 'Lengkapi Identitas Guru'
              : `Masuk Akses ${targetFeatureName}`}
          </h2>
          <p className="text-xs text-slate-400 mt-1.5 max-w-sm leading-relaxed">
            {isTokenIdentityMode
              ? 'Perangkat ini sudah memakai Token Lisensi namun belum tercatat nama gurunya (Tamu). Wajib isi identitas Anda agar akses token terdata resmi.'
              : 'Silakan masukkan nama lengkap atau nama panggilan Anda yang terdaftar pada whitelist SDIT AL FIKRI.'}
          </p>
        </div>

        {/* Clear Filling Instructions */}
        <div className="mb-4 p-3.5 rounded-2xl bg-[#12141D] border border-emerald-500/25 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
          <div className="text-[11.5px] text-slate-300 leading-relaxed space-y-1">
            <p className="font-bold text-emerald-300">Petunjuk Pengisian:</p>
            <p>
              Ketikkan <strong className="text-white">Nama Lengkap</strong> atau{' '}
              <strong className="text-white">Nama Panggilan</strong> Anda sesuai daftar guru di sistem.
            </p>
            <p className="text-[11px] text-slate-400">
              Tidak perlu kata sandi atau kode token lagi. Cukup isi 1 kali dan perangkat ini otomatis mengingat akun Anda.
            </p>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="teacher-whitelist-name-input"
              className="block text-xs font-semibold text-slate-300 mb-1.5"
            >
              Nama Lengkap / Nama Panggilan Guru <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <input
                id="teacher-whitelist-name-input"
                type="text"
                value={nameInput}
                onChange={(e) => {
                  setNameInput(e.target.value);
                  setError('');
                }}
                placeholder="Contoh: Ahmad Fauzi atau Pak Fauzi..."
                autoFocus
                required
                className="w-full bg-[#12141D] border border-[#2B3144] focus:border-emerald-400 rounded-2xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none transition-all"
              />
            </div>
          </div>

          {/* Error Message */}
          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2.5 leading-relaxed">
              <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3.5 px-5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-sm rounded-2xl shadow-lg shadow-emerald-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {isLoading ? (
              <span>Memeriksa Whitelist...</span>
            ) : (
              <>
                <span>
                  {isTokenIdentityMode
                    ? 'Simpan Identitas & Lanjutkan'
                    : 'Buka Akses Dokumen'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Footer info */}
        <div className="mt-5 pt-4 border-t border-[#23293B] text-center space-y-2.5">
          <p className="text-[11px] text-slate-400">
            Nama Anda belum terdaftar di whitelist? Hubungi{' '}
            <span className="text-slate-200 font-semibold">Administrator SDIT AL FIKRI</span>.
          </p>

          {onRequestAdminLogin && (
            <button
              type="button"
              onClick={onRequestAdminLogin}
              className="inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold text-amber-400 hover:text-amber-300 transition-colors cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Saya Administrator? Masuk Mode Admin</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

