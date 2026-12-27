import React, { useEffect, useRef } from 'react';
import {
  User,
  Shield,
  LogOut,
  X,
  Layers,
  BookOpen,
  Users,
  ChevronRight,
  Sparkles,
  Settings,
  Camera,
  Phone,
  Mail,
  Laptop,
  CheckCircle2,
} from 'lucide-react';

interface RaporTeacherProfilePopoverProps {
  isOpen: boolean;
  onClose: () => void;
  teacherName: string;
  teacherNickname?: string;
  teacherInitials: string;
  teacherPhotoUrl?: string;
  teacherRoleSubtitle: string;
  academicPeriodName?: string;
  teacherPhone?: string;
  teacherEmail?: string;
  teacherSubjectsNote?: string;
  teacherBio?: string;
  activeDeviceCount?: number;
  stats?: {
    totalClasses: number;
    totalSubjects: number;
    totalStudents: number;
  };
  onLogout: () => void;
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
  onOpenProfile?: (tab: 'profile' | 'security') => void;
}

export const RaporTeacherProfilePopover: React.FC<RaporTeacherProfilePopoverProps> = ({
  isOpen,
  onClose,
  teacherName,
  teacherNickname,
  teacherInitials,
  teacherPhotoUrl,
  teacherRoleSubtitle,
  academicPeriodName,
  teacherPhone,
  teacherEmail,
  teacherSubjectsNote,
  teacherBio,
  activeDeviceCount,
  stats,
  onLogout,
  isAdmin = false,
  onOpenAdmin,
  onOpenProfile,
}) => {
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        onClose();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const displayTitle = teacherNickname?.trim() ? teacherNickname.trim() : teacherName;
  const showFullNameSub = Boolean(
    teacherNickname?.trim() &&
      teacherNickname.trim().toLowerCase() !== teacherName.trim().toLowerCase(),
  );

  // Hitung kelengkapan profil untuk guru non-admin
  const completenessFields = [
    Boolean(teacherPhotoUrl),
    Boolean(teacherNickname?.trim()),
    Boolean(teacherPhone?.trim()),
    Boolean(teacherSubjectsNote?.trim()),
    Boolean(teacherBio?.trim()),
  ];
  const filledCount = completenessFields.filter(Boolean).length;
  const completenessPercent = Math.round((filledCount / completenessFields.length) * 100);

  return (
    <>
      <div
        className="sm:hidden fixed inset-0 bg-slate-900/20 backdrop-blur-[1px] z-40"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={popoverRef}
        className="fixed inset-x-3 top-[66px] sm:inset-auto sm:absolute sm:right-0 sm:top-full sm:mt-2.5 w-auto sm:w-[348px] max-h-[calc(100dvh-5.5rem)] overflow-y-auto rounded-2xl sm:rounded-3xl border border-slate-200/90 bg-white shadow-2xl shadow-slate-900/12 z-50 animate-in fade-in zoom-in-95 duration-150"
      >
      {/* Top Emerald Accent Line */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#176B45] via-emerald-400 to-teal-500" />

      {/* Popover Header with Teacher Info */}
      <div className="p-4 border-b border-slate-100 bg-gradient-to-br from-emerald-50/75 via-white to-slate-50/70">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            {/* Avatar Photo or Initials (clickable to edit photo if teacher) */}
            <div className="relative shrink-0">
              {onOpenProfile && !isAdmin ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenProfile('profile');
                  }}
                  className="group relative block rounded-2xl cursor-pointer focus:outline-none"
                  title="Klik untuk ganti foto profil"
                >
                  {teacherPhotoUrl ? (
                    <img
                      src={teacherPhotoUrl}
                      alt={teacherName}
                      className="w-14 h-14 rounded-2xl object-cover border-2 border-white shadow-md bg-white group-hover:brightness-95 transition-all"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#176B45] to-emerald-500 text-white font-bold text-base flex items-center justify-center shadow-md border-2 border-white">
                      {teacherInitials}
                    </div>
                  )}
                  <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-lg bg-white border border-slate-200 text-[#176B45] shadow-sm flex items-center justify-center group-hover:bg-[#176B45] group-hover:text-white transition-colors">
                    <Camera className="w-3 h-3" />
                  </span>
                </button>
              ) : teacherPhotoUrl ? (
                <img
                  src={teacherPhotoUrl}
                  alt={teacherName}
                  className="w-13 h-13 rounded-2xl object-cover border-2 border-white shadow-md bg-white"
                />
              ) : (
                <div className="w-13 h-13 rounded-2xl bg-gradient-to-br from-[#176B45] to-teal-500 text-white font-bold text-sm flex items-center justify-center shadow-md border-2 border-white">
                  {teacherInitials}
                </div>
              )}
            </div>

            {/* Name & Role */}
            <div className="min-w-0 flex-1">
              <h3 className="text-[15px] font-bold text-slate-900 truncate tracking-tight leading-snug">
                {displayTitle}
              </h3>
              {showFullNameSub && (
                <p className="text-[11px] font-medium text-slate-500 truncate">
                  {teacherName}
                </p>
              )}
              <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                <span className="px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200/90 text-[10px] font-bold text-[#176B45]">
                  {teacherRoleSubtitle}
                </span>
                {!isAdmin && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-white border border-slate-200 text-[10px] font-semibold text-slate-600">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    Aktif
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            title="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Bio / Catatan Singkat */}
        {!isAdmin && teacherBio?.trim() && (
          <p className="mt-3 px-3 py-2 rounded-xl bg-white/90 border border-emerald-100 text-[11px] text-slate-600 leading-relaxed italic">
            &ldquo;{teacherBio.trim()}&rdquo;
          </p>
        )}

        {/* Academic Period Info (especially in RaporWorkspace) */}
        {academicPeriodName && (
          <div className="mt-3 pt-2.5 border-t border-slate-200/70 flex items-center gap-1.5 text-[11px] text-slate-600 font-medium">
            <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className="truncate">{academicPeriodName}</span>
          </div>
        )}

        {/* Profile Completeness Bar for Teacher (only when < 100%) */}
        {!isAdmin && onOpenProfile && completenessPercent < 100 && (
          <div className="mt-3 pt-2.5 border-t border-slate-200/70 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="text-slate-500">Kelengkapan Profil</span>
              <span className="text-[#176B45]">{completenessPercent}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#176B45] to-emerald-400 transition-all duration-300"
                style={{ width: `${completenessPercent}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Quick Profile Contact Summary (shown in main Navbar popover for teachers) */}
      {!isAdmin && !stats && (
        <div className="px-3.5 py-3 bg-white border-b border-slate-100 space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Info Singkat Guru
            </p>
            {completenessPercent === 100 && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700">
                <CheckCircle2 className="w-3 h-3" />
                Profil Lengkap
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-1.5">
            <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200/70">
              <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="text-[11px] font-semibold text-slate-500 shrink-0">WhatsApp:</span>
              <span
                className={`text-[11px] truncate flex-1 text-right ${
                  teacherPhone?.trim() ? 'font-bold text-slate-800' : 'text-slate-400 italic'
                }`}
              >
                {teacherPhone?.trim() || 'Belum diisi'}
              </span>
            </div>

            <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200/70">
              <BookOpen className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span className="text-[11px] font-semibold text-slate-500 shrink-0">Mengajar:</span>
              <span
                className={`text-[11px] truncate flex-1 text-right ${
                  teacherSubjectsNote?.trim()
                    ? 'font-bold text-slate-800'
                    : 'text-slate-400 italic'
                }`}
              >
                {teacherSubjectsNote?.trim() || 'Belum diisi'}
              </span>
            </div>

            {teacherEmail?.trim() && (
              <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200/70">
                <Mail className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span className="text-[11px] font-semibold text-slate-500 shrink-0">Email:</span>
                <span className="text-[11px] font-bold text-slate-800 truncate flex-1 text-right">
                  {teacherEmail.trim()}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Teaching Load Summary Stats (when passed by RaporWorkspace) */}
      {stats && (
        <div className="p-3 bg-white border-b border-slate-100">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1 mb-2">
            Ringkasan Tugas Mengajar
          </p>

          <div className="grid grid-cols-3 gap-2">
            <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-center">
              <div className="flex items-center justify-center text-amber-500 mb-1">
                <Layers className="w-3.5 h-3.5" />
              </div>
              <p className="text-base font-bold text-slate-900 leading-tight">
                {stats.totalClasses}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">Kelas</p>
            </div>

            <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-center">
              <div className="flex items-center justify-center text-emerald-600 mb-1">
                <BookOpen className="w-3.5 h-3.5" />
              </div>
              <p className="text-base font-bold text-slate-900 leading-tight">
                {stats.totalSubjects}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">Mapel</p>
            </div>

            <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-center">
              <div className="flex items-center justify-center text-sky-600 mb-1">
                <Users className="w-3.5 h-3.5" />
              </div>
              <p className="text-base font-bold text-slate-900 leading-tight">
                {stats.totalStudents}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">Siswa</p>
            </div>
          </div>
        </div>
      )}

      {/* Admin Quick Menu */}
      {isAdmin && onOpenAdmin && (
        <div className="p-2.5 border-b border-slate-100 bg-white">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAdmin();
            }}
            className="w-full px-3 py-2.5 rounded-2xl text-xs font-bold text-[#176B45] bg-emerald-50/70 hover:bg-emerald-50 border border-emerald-200 transition-all flex items-center justify-between cursor-pointer group"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-[#176B45] text-white flex items-center justify-center shrink-0">
                <Settings className="w-3.5 h-3.5" />
              </div>
              <span>Pengaturan Admin</span>
            </div>
            <ChevronRight className="w-4 h-4 text-emerald-600 group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>
      )}

      {/* Interactive Teacher Profile Menu Items */}
      {onOpenProfile && !isAdmin && (
        <div className="p-2.5 space-y-1.5 bg-white">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenProfile('profile');
            }}
            className="w-full px-3 py-2.5 rounded-2xl flex items-center justify-between bg-emerald-50/50 hover:bg-emerald-50 border border-emerald-200/70 hover:border-emerald-300 text-left transition-all cursor-pointer group"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#176B45] text-white flex items-center justify-center shrink-0 shadow-xs">
                <User className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-slate-900 group-hover:text-[#176B45] transition-colors">
                    Edit Profil &amp; Foto Saya
                  </span>
                  {!teacherPhotoUrl && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[11px] font-bold">
                      Pasang Foto
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-slate-500 truncate">
                  Atur foto, sapaan, WhatsApp &amp; info mengajar
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#176B45] group-hover:translate-x-0.5 transition-transform shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenProfile('security');
            }}
            className="w-full px-3 py-2.5 rounded-2xl flex items-center justify-between bg-slate-50/70 hover:bg-slate-100/80 border border-slate-200/80 text-left transition-all cursor-pointer group"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-slate-800 block">
                  Keamanan &amp; Perangkat Aktif
                </span>
                <span className="text-[10px] text-slate-500 inline-flex items-center gap-1">
                  <Laptop className="w-3 h-3 text-slate-400" />
                  {activeDeviceCount && activeDeviceCount > 0
                    ? `${activeDeviceCount} perangkat tercatat aktif`
                    : 'Cek password portal & kunci e-Rapor'}
                </span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-transform shrink-0" />
          </button>
        </div>
      )}

      {/* Logout Action */}
      <div className="p-2.5 border-t border-slate-100 bg-slate-50/80">
        <button
          type="button"
          onClick={() => {
            onClose();
            onLogout();
          }}
          className="w-full px-3 py-2.5 rounded-2xl text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200/80 transition-all flex items-center justify-between cursor-pointer group"
        >
          <div className="flex items-center gap-2">
            <LogOut className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
            <span>{isAdmin ? 'Keluar Mode Admin' : 'Keluar Akun Guru'}</span>
          </div>
          <ChevronRight className="w-3.5 h-3.5 text-rose-400 group-hover:translate-x-0.5 transition-transform" />
        </button>
      </div>
      </div>
    </>
  );
};
