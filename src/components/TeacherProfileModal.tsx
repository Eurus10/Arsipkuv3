import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  KeyRound,
  Laptop,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type { TeacherUser } from '../types';
import {
  processTeacherProfilePhoto,
  saveTeacherProfile,
} from '../services/teacherProfileService';

export type TeacherProfileTab = 'profile' | 'security';

interface TeacherProfileModalProps {
  isOpen: boolean;
  initialTab?: TeacherProfileTab;
  teacher: TeacherUser | null;
  onClose: () => void;
  onProfileSaved: (updated: TeacherUser) => void;
  onOpenEraporAuth?: () => void;
}

export const TeacherProfileModal: React.FC<TeacherProfileModalProps> = ({
  isOpen,
  initialTab = 'profile',
  teacher,
  onClose,
  onProfileSaved,
  onOpenEraporAuth,
}) => {
  const [activeTab, setActiveTab] = useState<TeacherProfileTab>(initialTab);
  const [nickname, setNickname] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [subjectsNote, setSubjectsNote] = useState('');
  const [bio, setBio] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');

  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen || !teacher) return;
    setActiveTab(initialTab);
    setNickname(teacher.nickname || '');
    setRoleTitle(teacher.roleTitle || '');
    setPhone(teacher.phone || '');
    setEmail(teacher.email || '');
    setSubjectsNote(teacher.subjectsNote || '');
    setBio(teacher.bio || '');
    setPhotoUrl(teacher.photoUrl || '');
    setErrorMessage(null);
    setSuccessMessage(null);
  }, [isOpen, initialTab, teacher]);

  if (!isOpen || !teacher) return null;

  const initials = teacher.name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handlePhotoChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setErrorMessage(null);
    setSuccessMessage(null);
    setIsProcessingPhoto(true);

    try {
      const processed = await processTeacherProfilePhoto(file);
      setPhotoUrl(processed);
      setSuccessMessage('Foto berhasil disiapkan. Jangan lupa klik "Simpan Profil" di bawah ya!');
    } catch (error: any) {
      setErrorMessage(error?.message || 'Foto belum bisa diproses. Coba pilih file JPG atau PNG.');
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    setPhotoUrl('');
    setErrorMessage(null);
    setSuccessMessage('Foto dihapus dari pratinjau. Klik "Simpan Profil" untuk menyimpan perubahan.');
  };

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSaving(true);

    try {
      const saved = await saveTeacherProfile(teacher.id, {
        nickname,
        roleTitle,
        phone,
        email,
        subjectsNote,
        bio,
        photoUrl,
      });

      onProfileSaved({
        ...teacher,
        nickname: saved.nickname,
        roleTitle: saved.roleTitle || teacher.roleTitle,
        phone: saved.phone,
        email: saved.email,
        subjectsNote: saved.subjectsNote,
        bio: saved.bio,
        photoUrl: saved.photoUrl,
        profileUpdatedAt: saved.updatedAt,
      });

      setSuccessMessage('Mantap! Profil & foto kamu sudah tersimpan.');
    } catch (error: any) {
      console.error('[TeacherProfileModal] Save failed:', error);
      setErrorMessage(
        'Waduh, profil belum berhasil tersimpan ke server. Pastikan koneksi lancar lalu coba lagi ya.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const renderDeviceIcon = (deviceType?: string) => {
    if (deviceType === 'mobile') return <Smartphone className="w-4 h-4 text-emerald-600" />;
    if (deviceType === 'tablet') return <Tablet className="w-4 h-4 text-sky-600" />;
    return <Laptop className="w-4 h-4 text-indigo-600" />;
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn font-sans">
      <div className="relative w-full max-w-xl bg-white border border-slate-200 rounded-[28px] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#176B45] via-emerald-400 to-amber-400 shrink-0" />

        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 text-[#176B45] flex items-center justify-center shrink-0">
              <User className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-slate-900 truncate">Profil Guru Saya</h2>
              <p className="text-xs text-slate-500 truncate">
                Lengkapi info diri, foto profil, dan cek keamanan akunmu di sini
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
            title="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-Tabs */}
        <div className="px-6 pt-4 pb-1 bg-white border-b border-slate-100 shrink-0">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100 border border-slate-200/70">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-white text-[#176B45] shadow-xs border border-slate-200/60'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              Profil & Foto
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('security')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'security'
                  ? 'bg-white text-[#176B45] shadow-xs border border-slate-200/60'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Keamanan & Perangkat
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5 bg-white">
          {errorMessage && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-700 font-medium">
              {errorMessage}
            </div>
          )}

          {successMessage && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800 font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {activeTab === 'profile' ? (
            <form onSubmit={handleSaveProfile} className="space-y-5">
              {/* Avatar Upload Section */}
              <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200/70">
                <div className="relative shrink-0">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt={teacher.name}
                      className="w-22 h-22 rounded-2xl object-cover border-2 border-white shadow-md bg-white"
                    />
                  ) : (
                    <div className="w-22 h-22 rounded-2xl bg-gradient-to-br from-[#176B45] to-emerald-500 text-white font-bold text-2xl flex items-center justify-center shadow-md border-2 border-white">
                      {initials || 'GR'}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isProcessingPhoto || isSaving}
                    className="absolute -bottom-2 -right-2 w-8 h-8 rounded-xl bg-white border border-slate-200 text-[#176B45] hover:bg-emerald-50 shadow-md flex items-center justify-center transition-all cursor-pointer"
                    title="Ganti Foto Profil"
                  >
                    {isProcessingPhoto ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Camera className="w-4 h-4" />
                    )}
                  </button>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handlePhotoChange}
                  className="hidden"
                />

                <div className="flex-1 text-center sm:text-left min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">{teacher.name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Foto ini bakal tampil di pojok kanan atas dan kartu sambutan beranda.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isProcessingPhoto || isSaving}
                      className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 flex items-center gap-1.5 shadow-2xs cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5 text-[#176B45]" />
                      {photoUrl ? 'Ganti Foto' : 'Pilih Foto'}
                    </button>
                    {photoUrl && (
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        disabled={isProcessingPhoto || isSaving}
                        className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-xs font-bold text-rose-600 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus Foto
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Form Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Nama Sapaan / Panggilan
                  </label>
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="Contoh: Pak Zaki / Bu Mae"
                    maxLength={60}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#176B45]/20 focus:border-[#176B45]"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">Biar sapaan di web terasa lebih akrab.</p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Tugas / Wali Kelas
                  </label>
                  <input
                    type="text"
                    value={roleTitle}
                    onChange={(e) => setRoleTitle(e.target.value)}
                    placeholder="Contoh: Wali Kelas 3A / Guru PAI"
                    maxLength={80}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#176B45]/20 focus:border-[#176B45]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-emerald-600" />
                    Nomor WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Contoh: 081234567890"
                    maxLength={32}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#176B45]/20 focus:border-[#176B45]"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Terisi otomatis saat setor soal jadi nggak perlu ngetik ulang.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-sky-600" />
                    Email Aktif (Opsional)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@gmail.com"
                    maxLength={120}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#176B45]/20 focus:border-[#176B45]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  Mapel / Fokus Mengajar
                </label>
                <input
                  type="text"
                  value={subjectsNote}
                  onChange={(e) => setSubjectsNote(e.target.value)}
                  placeholder="Contoh: Matematika, IPAS, & Pembina Tahfidz"
                  maxLength={140}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#176B45]/20 focus:border-[#176B45]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <MessageCircle className="w-3.5 h-3.5 text-slate-500" />
                    Motto / Catatan Singkat (Opsional)
                  </label>
                  <span className="text-[11px] text-slate-400">{bio.length}/200</span>
                </div>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Contoh: Semangat mendampingi anak-anak sholeh & cerdas setiap hari!"
                  maxLength={200}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#176B45]/20 focus:border-[#176B45] resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSaving}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={isSaving || isProcessingPhoto}
                  className="px-5 py-2.5 rounded-xl bg-[#176B45] hover:bg-[#125335] text-white text-xs font-semibold flex items-center gap-2 shadow-md shadow-[#176B45]/20 transition-all disabled:opacity-50 cursor-pointer"
                >
                  {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  {isSaving ? 'Menyimpan...' : 'Simpan Profil'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {/* Portal Password & PIN Info */}
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#176B45] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-slate-900">Password Portal Guru Aktif</p>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Akun kamu sudah terlindungi password pribadi supaya pengunjung umum nggak bisa masuk ke berkas guru. Kalau suatu saat lupa atau mau ganti password, cukup hubungi Pak Zaki / Admin di menu Pengaturan.
                  </p>
                </div>
              </div>

              {/* Quick PIN e-Rapor Card */}
              <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <KeyRound className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-bold text-slate-900">PIN Khusus e-Rapor</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      PIN 4–6 karakter ini dipakai khusus buat menjaga nilai siswa tetap aman di menu e-Rapor.
                    </p>
                  </div>
                </div>
                {onOpenEraporAuth && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenEraporAuth();
                    }}
                    className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold whitespace-nowrap cursor-pointer shadow-xs"
                  >
                    Buka Kunci e-Rapor
                  </button>
                )}
              </div>

              {/* Active Devices */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-800">
                    Perangkat yang Sedang Login
                  </p>
                  <span className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-bold text-slate-600">
                    {(teacher.activeSessions || []).length} / {teacher.maxDevices || 2} perangkat
                  </span>
                </div>

                {teacher.activeSessions && teacher.activeSessions.length > 0 ? (
                  <div className="space-y-2">
                    {teacher.activeSessions.map((session) => (
                      <div
                        key={session.deviceId}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white border border-slate-200"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                            {renderDeviceIcon(session.deviceType)}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800 truncate">
                              {session.deviceName || 'Perangkat Terdaftar'}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {session.browser || 'Browser'} • Aktif{' '}
                              {session.lastActiveAt
                                ? new Date(session.lastActiveAt).toLocaleDateString('id-ID', {
                                    day: 'numeric',
                                    month: 'short',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : 'baru saja'}
                            </p>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700 shrink-0">
                          Aktif
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 py-2">
                    Belum ada catatan perangkat aktif.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TeacherProfileModal;
