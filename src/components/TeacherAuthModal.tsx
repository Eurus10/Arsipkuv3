import React, { useEffect, useState } from 'react';
import {
  UserCheck,
  X,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  AlertCircle,
  Info,
  KeyRound,
  Eye,
  EyeOff,
  Lock,
} from 'lucide-react';
import { syncTeacherSessionAfterPortalAuth } from '../services/teacherStorage';
import {
  lookupTeacherPortalAccount,
  loginTeacherPortalWithPassword,
  setTeacherPortalPassword,
  type TeacherPortalLookupResult,
} from '../services/teacherPortalAuthService';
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

type AuthStep = 'name' | 'enter_password' | 'create_password';

export const TeacherAuthModal: React.FC<TeacherAuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  targetFeatureName = 'Arsip Guru',
  isRequired = false,
  mode = 'default',
  onRequestAdminLogin,
}) => {
  const [step, setStep] = useState<AuthStep>('name');
  const [nameInput, setNameInput] = useState('');
  const [matchedAccount, setMatchedAccount] = useState<TeacherPortalLookupResult | null>(null);

  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoNotice, setInfoNotice] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setStep('name');
      setMatchedAccount(null);
      setPasswordInput('');
      setConfirmPasswordInput('');
      setError('');
      setInfoNotice('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const isTokenIdentityMode = mode === 'token_identity';

  const handleBackToName = () => {
    setStep('name');
    setMatchedAccount(null);
    setPasswordInput('');
    setConfirmPasswordInput('');
    setError('');
    setInfoNotice('');
  };

  const handleNameLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) {
      setError('Ketik nama lengkap atau panggilan Anda dulu ya.');
      return;
    }

    setIsLoading(true);
    setError('');
    setInfoNotice('');

    try {
      const lookup = await lookupTeacherPortalAccount(nameInput);
      if (!lookup.schemaReady) {
        setError(
          lookup.message ||
            'Sistem password guru (SQL 013) belum aktif di server. Coba kabari Admin Sekolah ya.'
        );
        return;
      }

      if (!lookup.found || !lookup.teacherId) {
        setError(
          lookup.message ||
            'Namanya belum ketemu nih. Coba ketik tanpa gelar (misal: Ahmad Fauzi atau Bu Ani), atau minta Admin untuk mendaftarkan nama Anda.'
        );
        return;
      }

      if (lookup.status === 'blocked') {
        setError(
          `Akses untuk ${lookup.teacherName || 'akun ini'} lagi dinonaktifkan oleh Admin Sekolah.`
        );
        return;
      }

      setMatchedAccount(lookup);
      setPasswordInput('');
      setConfirmPasswordInput('');
      setStep(lookup.hasPassword ? 'enter_password' : 'create_password');
    } catch (err: any) {
      setError(err?.message || 'Ada kendala saat mengecek nama Anda. Coba lagi sebentar ya.');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchedAccount?.teacherId) return;

    if (!passwordInput) {
      setError('Ketik password pribadi Anda dulu ya.');
      return;
    }

    setIsLoading(true);
    setError('');
    setInfoNotice('');

    try {
      const res = await loginTeacherPortalWithPassword(
        matchedAccount.teacherId,
        passwordInput
      );

      if (!res.success) {
        if (res.needsSetup) {
          setPasswordInput('');
          setConfirmPasswordInput('');
          setStep('create_password');
          setInfoNotice(
            'Password Anda belum dibuat atau baru direset Admin. Yuk bikin password baru sekarang.'
          );
          return;
        }
        setError(res.message || 'Passwordnya belum pas nih.');
        return;
      }

      const teacher = await syncTeacherSessionAfterPortalAuth(matchedAccount.teacherId);
      if (!teacher) {
        setError('Profil guru gagal dimuat dari server. Silakan coba lagi.');
        return;
      }

      setNameInput('');
      setPasswordInput('');
      setConfirmPasswordInput('');
      onSuccess(teacher);
    } catch (err: any) {
      setError(err?.message || 'Terjadi kesalahan saat login.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreatePasswordAndLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchedAccount?.teacherId) return;

    if (passwordInput.length < 6) {
      setError('Password baru minimal 6 karakter.');
      return;
    }

    if (passwordInput !== confirmPasswordInput) {
      setError('Konfirmasi password belum sama. Ketik ulang dengan persis sama.');
      return;
    }

    setIsLoading(true);
    setError('');
    setInfoNotice('');

    try {
      const res = await setTeacherPortalPassword(
        matchedAccount.teacherId,
        passwordInput,
        confirmPasswordInput
      );

      if (!res.success) {
        if (res.alreadySet) {
          setPasswordInput('');
          setConfirmPasswordInput('');
          setStep('enter_password');
          setInfoNotice('Akun ini sudah punya password. Yuk langsung ketik password Anda.');
          return;
        }
        setError(res.message || 'Gagal menyimpan password baru.');
        return;
      }

      const teacher = await syncTeacherSessionAfterPortalAuth(matchedAccount.teacherId);
      if (!teacher) {
        setError('Profil guru gagal dimuat setelah membuat password. Silakan coba masuk lagi.');
        return;
      }

      setNameInput('');
      setPasswordInput('');
      setConfirmPasswordInput('');
      onSuccess(teacher);
    } catch (err: any) {
      setError(err?.message || 'Terjadi kesalahan saat menyimpan password.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs font-sans"
      role="dialog"
      aria-modal="true"
      aria-labelledby="teacher-auth-modal-title"
      onMouseDown={(e) => {
        if (!isRequired && e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 sm:p-7 shadow-2xl overflow-hidden text-slate-800 max-h-[92dvh] overflow-y-auto">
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
            {step === 'name' ? (
              <UserCheck className="w-6 h-6" />
            ) : (
              <Lock className="w-6 h-6" />
            )}
          </div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 mb-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {isTokenIdentityMode
                ? 'Kenalan Dulu Yuk'
                : 'Masuk Guru SDIT AL FIKRI'}
            </span>
          </p>
          <h2
            id="teacher-auth-modal-title"
            className="text-lg sm:text-xl font-bold text-slate-900 font-heading"
          >
            {step === 'name'
              ? isTokenIdentityMode
                ? 'Isi Nama Guru Dulu'
                : `Masuk ke ${targetFeatureName}`
              : step === 'create_password'
              ? 'Buat Password Pribadi Baru'
              : 'Masukkan Password Anda'}
          </h2>
          <p className="text-xs text-slate-500 mt-1 max-w-sm leading-relaxed">
            {step === 'name'
              ? 'Ketik nama lengkap atau nama panggilan Anda biar sistem mengenali akun guru Anda.'
              : step === 'create_password'
              ? 'Karena baru pertama kali masuk, yuk buat password pribadi 1 kali saja biar akun dan arsip sekolah tetap aman.'
              : 'Ketik password pribadi Anda untuk membuka portal guru SDIT AL FIKRI.'}
          </p>
        </div>

        {/* STEP 1: NAMA */}
        {step === 'name' && (
          <>
            <div className="mb-4 p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-emerald-700 flex-shrink-0 mt-0.5" />
              <div className="text-xs text-slate-700 leading-relaxed space-y-1">
                <p className="font-bold text-emerald-950">Cara Pengisian Mudah:</p>
                <p>
                  Ketik <strong className="text-slate-900">Nama Lengkap</strong> atau{' '}
                  <strong className="text-slate-900">Nama Panggilan</strong> tanpa gelar (misal:{' '}
                  <span className="font-semibold text-emerald-800">Ahmad Fauzi</span> atau{' '}
                  <span className="font-semibold text-emerald-800">Bu Ani</span>).
                </p>
              </div>
            </div>

            <form onSubmit={handleNameLookup} className="space-y-3.5">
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

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5 leading-relaxed">
                  <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-[44px] py-3 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isLoading ? (
                  <span>Memeriksa Data Guru...</span>
                ) : (
                  <>
                    <span>Lanjutkan</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </>
        )}

        {/* STEP 2A: MASUK DENGAN PASSWORD YANG SUDAH ADA */}
        {step === 'enter_password' && matchedAccount && (
          <form onSubmit={handlePasswordLogin} className="space-y-3.5">
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                  Akun Guru Ketemu
                </p>
                <p className="text-sm font-bold text-slate-900 truncate">
                  {matchedAccount.teacherName}
                </p>
                <p className="text-[11px] text-slate-600 truncate">
                  {matchedAccount.roleTitle || 'Guru SDIT AL FIKRI'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleBackToName}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-600 inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3 h-3" />
                <span>Ganti</span>
              </button>
            </div>

            {infoNotice && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{infoNotice}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="teacher-portal-password-login"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Password Pribadi <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <input
                  id="teacher-portal-password-login"
                  type={showPassword ? 'text' : 'password'}
                  value={passwordInput}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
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
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5 leading-relaxed">
                <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full min-h-[44px] py-3 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isLoading ? (
                <span>Memverifikasi Password...</span>
              ) : (
                <>
                  <span>Masuk & Buka Portal</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <p className="text-[11px] text-slate-500 text-center">
              Lupa password? Hubungi <strong className="text-slate-700">Admin Sekolah</strong> untuk reset password Anda.
            </p>
          </form>
        )}

        {/* STEP 2B: BUAT PASSWORD BARU (BELUM PUNYA PASSWORD / BARU DIRESET ADMIN) */}
        {step === 'create_password' && matchedAccount && (
          <form onSubmit={handleCreatePasswordAndLogin} className="space-y-3.5">
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                  Pembuatan Password Baru
                </p>
                <p className="text-sm font-bold text-slate-900 truncate">
                  {matchedAccount.teacherName}
                </p>
                <p className="text-[11px] text-slate-600 truncate">
                  {matchedAccount.roleTitle || 'Guru SDIT AL FIKRI'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleBackToName}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-600 inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3 h-3" />
                <span>Ganti</span>
              </button>
            </div>

            {infoNotice && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{infoNotice}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="teacher-new-password-input"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Password Baru (Min. 6 Karakter) <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <input
                  id="teacher-new-password-input"
                  type={showPassword ? 'text' : 'password'}
                  value={passwordInput}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    setError('');
                  }}
                  placeholder="Buat password yang mudah diingat..."
                  autoComplete="new-password"
                  autoFocus
                  required
                  className="w-full h-11 bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-600 rounded-xl pl-3.5 pr-11 text-sm text-slate-900 placeholder-slate-400 focus:outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="teacher-confirm-password-input"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Konfirmasi Password Baru <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <input
                  id="teacher-confirm-password-input"
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPasswordInput}
                  onChange={(e) => {
                    setConfirmPasswordInput(e.target.value);
                    setError('');
                  }}
                  placeholder="Ketik ulang password baru..."
                  autoComplete="new-password"
                  required
                  className="w-full h-11 bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-600 rounded-xl pl-3.5 pr-11 text-sm text-slate-900 placeholder-slate-400 focus:outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? 'Sembunyikan konfirmasi' : 'Lihat konfirmasi'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center transition-colors cursor-pointer"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5 leading-relaxed">
                <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full min-h-[44px] py-3 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isLoading ? (
                <span>Menyimpan Password...</span>
              ) : (
                <>
                  <span>Simpan Password & Buka Portal</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}

        {/* Footer info */}
        <div className="mt-5 pt-4 border-t border-slate-200 text-center space-y-2">
          <p className="text-[11px] text-slate-500">
            Nama belum terdaftar atau lupa password? Hubungi{' '}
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
