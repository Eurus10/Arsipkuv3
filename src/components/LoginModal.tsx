import React, { useState, useEffect, useRef } from 'react';
import { Lock, Eye, EyeOff, ShieldAlert, Check, X, ShieldCheck, UserCheck } from 'lucide-react';
import { loginAdmin, loginAdminWithGoogle } from '../services/auth';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onBackToTeacherLogin?: () => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  onBackToTeacherLogin,
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setPassword('');
      setError(null);
      setShowPassword(false);
      setIsSubmitting(false);
      setIsGoogleSubmitting(false);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      setError('Ketik kata sandi admin dulu ya.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const ok = await loginAdmin(password, rememberMe);
      setIsSubmitting(false);
      if (ok) {
        onSuccess();
      } else {
        setError('Kata sandinya belum pas nih. Coba cek dan ketik ulang ya.');
      }
    } catch {
      setIsSubmitting(false);
      setError('Yah, ada kendala waktu masuk. Coba sekali lagi ya.');
    }
  };

  const handleGoogleLogin = async () => {
    setIsGoogleSubmitting(true);
    setError(null);
    try {
      const res = await loginAdminWithGoogle(rememberMe);
      setIsGoogleSubmitting(false);
      if (res.success) {
        onSuccess();
      } else if (res.error) {
        setError(res.error);
      }
    } catch {
      setIsGoogleSubmitting(false);
      setError('Gagal masuk dengan akun Google Admin.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs font-sans"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-login-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Modal Card (Seragam tema terang dengan Login Guru — tanpa flick animasi) */}
      <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 sm:p-7 shadow-2xl overflow-hidden text-slate-800 max-h-[92dvh] overflow-y-auto">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="absolute top-4 right-4 w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Centered Header matching TeacherAuthModal */}
        <div className="flex flex-col items-center text-center mb-5">
          <div className="w-13 h-13 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mb-3 shadow-xs">
            <Lock className="w-6 h-6" />
          </div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-700 mb-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Area Pengelola</span>
          </p>
          <h3
            id="admin-login-modal-title"
            className="text-lg sm:text-xl font-bold text-slate-900 font-heading"
          >
            Masuk Mode Admin
          </h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm leading-relaxed">
            Khusus Admin SDIT AL FIKRI untuk mengatur arsip, akun guru, dan pengaturan sekolah.
          </p>
        </div>

        {/* Protection Note */}
        <div className="mb-4 p-3.5 bg-amber-50/70 rounded-2xl border border-amber-200/80 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-amber-700 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-slate-700 leading-relaxed">
            Menu <strong className="text-slate-900">Pengaturan &amp; Kelola Data</strong> dikunci khusus untuk admin biar data arsip sekolah tetap aman dan rapi.
          </p>
        </div>

        {/* Error Message */}
        {error && (
          <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-start gap-2 leading-relaxed">
            <X className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
            <span className="font-medium">{error}</span>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label
              htmlFor="admin-password-input"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              Kata Sandi Admin <span className="text-rose-600">*</span>
            </label>
            <div className="relative">
              <input
                ref={inputRef}
                id="admin-password-input"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Masukkan kata sandi admin..."
                className="w-full h-11 bg-slate-50 border border-slate-200 focus:bg-white focus:border-amber-500 rounded-xl pl-3.5 pr-11 text-sm text-slate-900 placeholder-slate-400 focus:outline-none transition-all font-medium"
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center transition-colors cursor-pointer"
                aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Remember me checkbox */}
          <div className="flex items-center justify-between pt-0.5">
            <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded-md bg-white border-slate-300 text-emerald-600 focus:ring-0 focus:ring-offset-0 cursor-pointer accent-emerald-600"
              />
              <span>Ingat sesi di perangkat ini</span>
            </label>
          </div>

          {/* Submit Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              id="admin-login-submit-btn"
              type="submit"
              disabled={isSubmitting || isGoogleSubmitting}
              className="flex-1 sm:flex-initial px-5 py-2.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <span>Memverifikasi...</span>
              ) : (
                <>
                  <span>Masuk Pengaturan</span>
                  <Check className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </form>

        {/* Divider & Google Admin Sign-In for Cloud Security */}
        <div className="mt-5 pt-4 border-t border-slate-200 space-y-2.5">
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={isSubmitting || isGoogleSubmitting}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.14H1.02v3.14C3.05 21.2 7.21 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.03 14.03c-.25-.74-.39-1.54-.39-2.36s.14-1.62.39-2.36V6.17H1.02C.37 7.47 0 8.94 0 10.67c0 1.73.37 3.2 1.02 4.5l4.01-3.14z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.8 1.02 6.83l4.01 3.14c.98-2.95 3.73-5.22 6.97-5.22z"
              />
            </svg>
            <span>
              {isGoogleSubmitting
                ? 'Menghubungkan Akun Google...'
                : 'Masuk dengan Google Admin (Cloud Sync)'}
            </span>
          </button>

          <p className="text-[11px] text-center text-slate-500 leading-relaxed">
            Disarankan pakai Google Admin biar perubahan data dan ceklis Tracking Soal otomatis tersimpan aman di server.
          </p>

          {onBackToTeacherLogin && (
            <div className="pt-2 border-t border-slate-100 text-center">
              <button
                type="button"
                onClick={onBackToTeacherLogin}
                className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 transition-colors cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Kembali ke Login Guru</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default LoginModal;
