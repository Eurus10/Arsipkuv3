import React from 'react';
import { Lock, Shield, ShieldCheck, UserCheck, ArrowRight } from 'lucide-react';
import { AppBranding } from '../services/brandingStorage';

interface PortalGateScreenProps {
  branding: AppBranding;
  onTeacherLogin: () => void;
  onAdminLogin: () => void;
  notificationMessage?: string | null;
}

export const PortalGateScreen: React.FC<PortalGateScreenProps> = ({
  branding,
  onTeacherLogin,
  onAdminLogin,
  notificationMessage,
}) => {
  return (
    <div className="min-h-screen bg-[#F6FAF8] text-slate-800 flex flex-col justify-between px-4 py-8 sm:px-6 font-sans">
      <div className="max-w-lg w-full mx-auto my-auto space-y-6">
        {/* Top School Identity */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-[#176B45] to-[#125335] text-white flex items-center justify-center font-bold shadow-md ring-4 ring-emerald-500/15 overflow-hidden">
            {branding.logoImageUrl ? (
              <img
                src={branding.logoImageUrl}
                alt="Logo SDIT AL FIKRI"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-xl font-bold">{branding.logoText || 'AF'}</span>
            )}
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
            <span>Portal Privat Guru &amp; Staff SDIT AL FIKRI</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 font-heading tracking-tight">
            Arsipku SDIT AL FIKRI
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 max-w-md leading-relaxed">
            Biar berkas sekolah, Google Drive, Bank Soal, dan e-Rapor tetap aman, yuk masuk pakai akun Guru atau Admin dulu sebelum buka menu portal.
          </p>
        </div>

        {notificationMessage && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium text-center leading-relaxed">
            {notificationMessage}
          </div>
        )}

        {/* Main Gate Card */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-xl space-y-5">
          <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-[#176B45] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <h2 className="text-sm font-bold text-slate-900">
                Masuk Pakai Password Pribadi
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Klik tombol di bawah, ketik nama Anda, lalu masukkan password pribadi (atau bikin password baru kalau baru pertama kali).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onTeacherLogin}
            className="w-full min-h-[48px] py-3.5 px-5 bg-[#176B45] hover:bg-[#125335] text-white font-bold text-sm rounded-2xl shadow-sm transition-all flex items-center justify-center gap-2.5 cursor-pointer"
          >
            <UserCheck className="w-4 h-4 shrink-0" />
            <span>Masuk Guru / Staff SDIT AL FIKRI</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500">
            <span>Masuk sebagai Admin Sekolah?</span>
            <button
              type="button"
              onClick={onAdminLogin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition-colors cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5 text-amber-600" />
              <span>Mode Admin</span>
            </button>
          </div>
        </div>
      </div>

      <p className="text-center text-[11px] text-slate-400 mt-6">
        Portal Arsip Digital SDIT AL FIKRI
      </p>
    </div>
  );
};
