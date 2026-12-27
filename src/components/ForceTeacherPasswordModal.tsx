import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { TeacherUser } from '../types';
import { syncTeacherSessionAfterPortalAuth } from '../services/teacherStorage';
import {
  loginTeacherPortalWithPassword,
  setTeacherPortalPassword,
} from '../services/teacherPortalAuthService';

interface ForceTeacherPasswordModalProps {
  isOpen: boolean;
  teacher: TeacherUser;
  mode: 'needs_create' | 'needs_verify' | 'schema_missing' | 'network_error';
  statusMessage?: string;
  onVerified: (updatedTeacher: TeacherUser) => void;
  onLogoutTeacher: () => void;
  onRetryCheck: () => void;
  onRequestAdminLogin?: () => void;
}

export const ForceTeacherPasswordModal: React.FC<ForceTeacherPasswordModalProps> = ({
  isOpen,
  teacher,
  mode,
  statusMessage,
  onVerified,
  onLogoutTeacher,
  onRetryCheck,
  onRequestAdminLogin,
}) => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [localMode, setLocalMode] = useState<
    'needs_create' | 'needs_verify' | 'schema_missing' | 'network_error'
  >(mode);

  React.useEffect(() => {
    setLocalMode(mode);
    setError('');
    setPassword('');
    setConfirmPassword('');
  }, [mode, teacher.id]);

  if (!isOpen) return null;

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      setError('Password baru minimal 6 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Konfirmasi password belum sama. Ketik ulang dengan persis sama.');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      const res = await setTeacherPortalPassword(teacher.id, password, confirmPassword);
      if (!res.success) {
        if (res.alreadySet) {
          setLocalMode('needs_verify');
          setPassword('');
          setConfirmPassword('');
          setError('Akun Anda sudah punya password. Yuk ketik password Anda sekarang.');
          return;
        }
        if (res.schemaMissing) {
          setLocalMode('schema_missing');
          setError(res.message);
          return;
        }
        setError(res.message);
        return;
      }

      const synced = (await syncTeacherSessionAfterPortalAuth(teacher.id)) || teacher;
      onVerified(synced);
    } catch (err: any) {
      setError(err?.message || 'Gagal menyimpan password baru.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError('Ketik password pribadi Anda dulu ya.');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      const res = await loginTeacherPortalWithPassword(teacher.id, password);
      if (!res.success) {
        if (res.needsSetup) {
          setLocalMode('needs_create');
          setPassword('');
          setConfirmPassword('');
          setError('Password Anda baru direset oleh Admin. Yuk buat password baru sekarang.');
          return;
        }
        if (res.schemaMissing) {
          setLocalMode('schema_missing');
          setError(res.message);
          return;
        }
        setError(res.message || 'Password tidak sesuai.');
        return;
      }

      const synced = (await syncTeacherSessionAfterPortalAuth(teacher.id)) || teacher;
      onVerified(synced);
    } catch (err: any) {
      setError(err?.message || 'Gagal memverifikasi password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs font-sans"
      role="dialog"
      aria-modal="true"
      aria-labelledby="force-teacher-password-title"
    >
      <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 sm:p-7 shadow-2xl text-slate-800 max-h-[92dvh] overflow-y-auto">
        <div className="flex flex-col items-center text-center mb-5">
          <div className="w-13 h-13 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mb-3 shadow-xs">
            <Lock className="w-6 h-6" />
          </div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 mb-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Keamanan Portal Guru SDIT AL FIKRI</span>
          </p>
          <h2
            id="force-teacher-password-title"
            className="text-lg sm:text-xl font-bold text-slate-900 font-heading"
          >
            {localMode === 'needs_create'
              ? 'Buat Password Baru Wajib'
              : localMode === 'needs_verify'
              ? 'Masukkan Password Anda'
              : 'Menunggu Aktivasi Database'}
          </h2>
          <p className="text-xs text-slate-500 mt-1.5 max-w-sm leading-relaxed">
            {localMode === 'needs_create'
              ? 'Semua guru sekarang punya password pribadi biar arsip dan Google Drive sekolah tetap aman. Cukup bikin 1 kali saja ya.'
              : localMode === 'needs_verify'
              ? 'Yuk ketik password pribadi Anda dulu untuk lanjut membuka portal guru.'
              : statusMessage ||
                'Sistem keamanan password guru belum tersambung ke server.'}
          </p>
        </div>

        {/* Teacher Identity Card */}
        <div className="mb-4 p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Sesi Aktif Saat Ini
            </p>
            <p className="text-sm font-bold text-slate-900 truncate">{teacher.name}</p>
            <p className="text-[11px] text-slate-600 truncate">
              {teacher.roleTitle || 'Guru SDIT AL FIKRI'}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogoutTeacher}
            className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-[11px] font-semibold text-slate-600 hover:text-rose-700 inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
          >
            <LogOut className="w-3 h-3" />
            <span>Ganti Akun</span>
          </button>
        </div>

        {localMode === 'needs_create' && (
          <form onSubmit={handleCreateSubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="force-new-password"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Password Baru (Min. 6 Karakter) <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <input
                  id="force-new-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError('');
                  }}
                  placeholder="Buat password pribadi Anda..."
                  autoComplete="new-password"
                  autoFocus
                  required
                  className="w-full h-11 bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-600 rounded-xl pl-3.5 pr-11 text-sm text-slate-900 placeholder-slate-400 focus:outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="force-confirm-password"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Konfirmasi Password Baru <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <input
                  id="force-confirm-password"
                  type={showConfirm ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setError('');
                  }}
                  placeholder="Ketik ulang password baru..."
                  autoComplete="new-password"
                  required
                  className="w-full h-11 bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-600 rounded-xl pl-3.5 pr-11 text-sm text-slate-900 placeholder-slate-400 focus:outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((prev) => !prev)}
                  aria-label={showConfirm ? 'Sembunyikan konfirmasi' : 'Lihat konfirmasi'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center cursor-pointer"
                >
                  {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5 leading-relaxed">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[44px] py-3 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <span>Menyimpan Password...</span>
              ) : (
                <>
                  <span>Simpan Password &amp; Lanjutkan</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}

        {localMode === 'needs_verify' && (
          <form onSubmit={handleVerifySubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="force-verify-password"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Password Pribadi <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <input
                  id="force-verify-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError('');
                  }}
                  placeholder="Masukkan password pribadi Anda..."
                  autoComplete="current-password"
                  autoFocus
                  required
                  className="w-full h-11 bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-600 rounded-xl pl-3.5 pr-11 text-sm text-slate-900 placeholder-slate-400 focus:outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5 leading-relaxed">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[44px] py-3 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <span>Memverifikasi Password...</span>
              ) : (
                <>
                  <span>Buka Portal Guru</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <p className="text-[11px] text-slate-500 text-center">
              Lupa password? Hubungi <strong className="text-slate-700">Admin Sekolah</strong> untuk reset password.
            </p>
          </form>
        )}

        {(localMode === 'schema_missing' || localMode === 'network_error') && (
          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                {error ||
                  statusMessage ||
                  (localMode === 'schema_missing'
                    ? 'Admin perlu menjalankan skrip SQL 013 (Password Guru) di Supabase SQL Editor agar fitur password pribadi aktif.'
                    : 'Tidak dapat memverifikasi sesi ke server Supabase. Periksa koneksi internet Anda lalu coba ulang.')}
              </span>
            </div>

            <button
              type="button"
              onClick={onRetryCheck}
              className="w-full min-h-[42px] py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Periksa Ulang Koneksi</span>
            </button>
          </div>
        )}

        {onRequestAdminLogin && (
          <div className="mt-5 pt-4 border-t border-slate-200 text-center">
            <button
              type="button"
              onClick={onRequestAdminLogin}
              className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-amber-700 hover:text-amber-800 transition-colors cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Masuk sebagai Admin Sekolah</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
