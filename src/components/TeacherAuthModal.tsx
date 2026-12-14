import React, { useEffect, useState } from 'react';
import {
  UserCheck,
  X,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  Info,
  KeyRound,
  Eye,
  EyeOff,
} from 'lucide-react';
import { loginTeacherByName } from '../services/teacherStorage';
import {
  getCachedTeacherAccessCodeConfig,
  subscribeToTeacherAccessCodeConfig,
  verifyTeacherSchoolAccessCode,
  type TeacherAccessCodeConfig,
} from '../services/teacherAccessCodeService';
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
  const [schoolCodeInput, setSchoolCodeInput] = useState('');
  const [showSchoolCode, setShowSchoolCode] = useState(false);
  const [accessConfig, setAccessConfig] = useState<TeacherAccessCodeConfig>(() =>
    getCachedTeacherAccessCodeConfig()
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const unsub = subscribeToTeacherAccessCodeConfig((cfg) => {
      setAccessConfig(cfg);
    });
    return () => unsub();
  }, [isOpen]);

  if (!isOpen) return null;

  const isTokenIdentityMode = mode === 'token_identity';
  const requireSchoolCode = accessConfig.enabled && !isTokenIdentityMode;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) {
      setError('Harap ketik nama lengkap atau nama panggilan Anda terlebih dahulu.');
      return;
    }

    if (requireSchoolCode && !schoolCodeInput.trim()) {
      setError('Harap masukkan Kode Sekolah terlebih dahulu.');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      // 1. Verifikasi Kode Sekolah (Opsi B) sebelum memeriksa nama agar pihak luar tidak bisa menebak daftar guru
      if (requireSchoolCode) {
        const codeCheck = await verifyTeacherSchoolAccessCode(schoolCodeInput);
        if (!codeCheck.valid) {
          setError(codeCheck.message || 'Kode Sekolah tidak sesuai.');
          setIsLoading(false);
          return;
        }
      }

      // 2. Verifikasi nama terhadap whitelist guru (tanpa membocorkan daftar nama ke layar)
      const result = await loginTeacherByName(nameInput);
      if (result.success && result.teacher) {
        onSuccess(result.teacher);
        setNameInput('');
        setSchoolCodeInput('');
      } else {
        setError(
          result.message ||
            'Nama belum cocok. Pastikan penulisan tanpa gelar (contoh: Ahmad Fauzi atau Bu Ani) dan hubungi Admin jika belum terdaftar.'
        );
      }
    } catch (err: any) {
      setError(err?.message || 'Terjadi kesalahan sistem. Silakan coba lagi.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs animate-fade-in font-sans"
      role="dialog"
      aria-modal="true"
      aria-labelledby="teacher-auth-modal-title"
      onMouseDown={(e) => {
        if (!isRequired && e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 sm:p-7 shadow-2xl overflow-hidden text-slate-800">
        {/* Close Button (hidden when mandatory) */}
        {!isRequired && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="absolute top-4 right-4 w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {/* Header Icon */}
        <div className="flex flex-col items-center text-center mb-5">
          <div className="w-13 h-13 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mb-3 shadow-xs">
            <UserCheck className="w-6 h-6" />
          </div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 mb-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {isTokenIdentityMode
                ? 'Verifikasi Pengguna Token'
                : 'Masuk Guru SDIT AL FIKRI'}
            </span>
          </p>
          <h2
            id="teacher-auth-modal-title"
            className="text-lg sm:text-xl font-bold text-slate-900 font-heading"
          >
            {isTokenIdentityMode
              ? 'Lengkapi Nama Guru'
              : `Masuk ke ${targetFeatureName}`}
          </h2>
          <p className="text-xs text-slate-500 mt-1 max-w-sm leading-relaxed">
            {isTokenIdentityMode
              ? 'Perangkat ini memakai akses token namun belum tercatat nama gurunya. Isi nama Anda agar akses tercatat resmi.'
              : requireSchoolCode
              ? 'Isi nama Anda yang terdaftar dan Kode Sekolah. Cukup 1 kali di perangkat ini, tidak perlu login ulang setiap buka web.'
              : 'Ketikkan nama lengkap atau nama panggilan Anda yang terdaftar di sekolah.'}
          </p>
        </div>

        {/* Clear Filling Instructions */}
        <div className="mb-4 p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-emerald-700 flex-shrink-0 mt-0.5" />
          <div className="text-xs text-slate-700 leading-relaxed space-y-1">
            <p className="font-bold text-emerald-950">Cara Pengisian Mudah:</p>
            <p>
              Ketik <strong className="text-slate-900">Nama Lengkap</strong> atau{' '}
              <strong className="text-slate-900">Nama Panggilan</strong> tanpa gelar (misal: <span className="font-semibold text-emerald-800">Ahmad Fauzi</span> atau <span className="font-semibold text-emerald-800">Bu Ani</span>).
            </p>
            {requireSchoolCode && (
              <p className="text-[11px] text-slate-600">
                {accessConfig.hint}
              </p>
            )}
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label
              htmlFor="teacher-whitelist-name-input"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              Nama Lengkap / Panggilan Guru <span className="text-rose-600">*</span>
            </label>
            <input
              id="teacher-whitelist-name-input"
              type="text"
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value);
                setError('');
              }}
              placeholder="Contoh: Ahmad Fauzi atau Pak Fauzi"
              autoComplete="off"
              autoFocus
              required
              className="w-full h-11 bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-600 rounded-xl px-3.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none transition-all"
            />
          </div>

          {requireSchoolCode && (
            <div>
              <label
                htmlFor="teacher-school-code-input"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Kode Sekolah <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <input
                  id="teacher-school-code-input"
                  type={showSchoolCode ? 'text' : 'password'}
                  value={schoolCodeInput}
                  onChange={(e) => {
                    setSchoolCodeInput(e.target.value);
                    setError('');
                  }}
                  placeholder="Masukkan kode dari Admin / grup guru..."
                  autoComplete="off"
                  required
                  className="w-full h-11 bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-600 rounded-xl pl-3.5 pr-11 text-sm text-slate-900 placeholder-slate-400 focus:outline-none transition-all tracking-wide"
                />
                <button
                  type="button"
                  onClick={() => setShowSchoolCode((prev) => !prev)}
                  aria-label={showSchoolCode ? 'Sembunyikan kode' : 'Lihat kode'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center transition-colors cursor-pointer"
                >
                  {showSchoolCode ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5 leading-relaxed">
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full min-h-[44px] py-3 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {isLoading ? (
              <span>Memeriksa Data Guru...</span>
            ) : (
              <>
                <span>
                  {isTokenIdentityMode
                    ? 'Simpan Nama & Lanjutkan'
                    : 'Masuk & Buka Menu'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Footer info */}
        <div className="mt-5 pt-4 border-t border-slate-200 text-center space-y-2">
          <p className="text-[11px] text-slate-500">
            Nama belum terdaftar atau lupa Kode Sekolah? Hubungi{' '}
            <span className="text-slate-800 font-semibold">Admin Sekolah</span>.
          </p>

          {onRequestAdminLogin && (
            <button
              type="button"
              onClick={onRequestAdminLogin}
              className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-amber-700 hover:text-amber-800 transition-colors cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Masuk sebagai Admin Sekolah</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
