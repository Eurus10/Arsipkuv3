import React, { useState, useEffect } from 'react';
import {
  Key,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles,
  X,
  Lock,
  ExternalLink,
  MessageCircle,
  HelpCircle,
  Loader2,
  LogOut,
  Building2,
  FileSpreadsheet,
  Layers,
} from 'lucide-react';
import {
  AccessToken,
  activateUserToken,
  getUserActivatedToken,
  deactivateUserToken,
} from '../../services/tokenAuthService';

interface TokenAccessModalProps {
  isOpen: boolean;
  featureName?: string;
  onClose: () => void;
  onSuccess: (token: AccessToken) => void;
  onRequestAdminLogin?: () => void;
}

export const TokenAccessModal: React.FC<TokenAccessModalProps> = ({
  isOpen,
  featureName = 'Modul Evaluasi & Generator Analisis Soal',
  onClose,
  onSuccess,
  onRequestAdminLogin,
}) => {
  const [tokenInput, setTokenInput] = useState('');
  const [activeToken, setActiveToken] = useState<AccessToken | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    if (isOpen) {
      const current = getUserActivatedToken();
      setActiveToken(current);
      setError('');
      setSuccessMessage('');
      setTokenInput('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenInput.trim()) {
      setError('Silakan masukkan kode token lisensi Anda.');
      return;
    }

    setIsLoading(true);
    setError('');
    setSuccessMessage('');

    try {
      const result = await activateUserToken(tokenInput);
      if (result.success && result.token) {
        setActiveToken(result.token);
        setSuccessMessage(result.message);
        setTimeout(() => {
          onSuccess(result.token!);
        }, 1200);
      } else {
        setError(result.message);
      }
    } catch (err: any) {
      setError(err?.message || 'Gagal memvalidasi token.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeactivate = () => {
    deactivateUserToken();
    setActiveToken(null);
    setSuccessMessage('Token lisensi berhasil dinonaktifkan dari perangkat ini.');
    setTimeout(() => setSuccessMessage(''), 3000);
  };

  const formatExpiry = (expiresAt: string) => {
    if (expiresAt === 'lifetime') return 'Permanen (Seumur Hidup)';
    try {
      const d = new Date(expiresAt);
      return d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    } catch {
      return expiresAt;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fade-in text-slate-800"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isLoading) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-[28px] bg-white border border-slate-200 shadow-2xl overflow-hidden animate-scale-up">
        <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 via-[#176B45] to-amber-400" />
        {/* Header */}
        <div className="relative px-6 py-5 border-b border-slate-200 bg-slate-50/70">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shadow-xs">
                <Key className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 tracking-tight flex items-center gap-2">
                  <span>Buka Fitur dengan Kode Token</span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase bg-amber-50 text-amber-700 border border-amber-200">
                    Token
                  </span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Khusus buat akses {featureName}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-all cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-5 bg-white">
          {/* Active Token Info Card if already activated */}
          {activeToken ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span className="text-xs font-bold text-emerald-800">
                    Token Sudah Aktif di Perangkat Ini
                  </span>
                </div>
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-md bg-white text-emerald-700 border border-emerald-200">
                  {activeToken.code}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-slate-500 text-[11px] block">Nama Pemilik:</span>
                  <span className="font-bold text-slate-900">{activeToken.clientName}</span>
                </div>
                <div>
                  <span className="text-slate-500 text-[11px] block">Berlaku Sampai:</span>
                  <span className="font-bold text-emerald-700">{formatExpiry(activeToken.expiresAt)}</span>
                </div>
              </div>
              <div className="pt-2 flex items-center justify-between border-t border-emerald-200 text-xs">
                <button
                  type="button"
                  onClick={() => onSuccess(activeToken)}
                  className="px-4 py-2 rounded-xl bg-[#176B45] hover:bg-[#125335] text-white font-bold cursor-pointer shadow-sm transition-all"
                >
                  Lanjut Buka Menu
                </button>
                <button
                  type="button"
                  onClick={handleDeactivate}
                  className="text-slate-500 hover:text-rose-600 text-[11px] font-semibold cursor-pointer flex items-center gap-1"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Ganti Token</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Feature Perks Highlights */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>Yang Bisa Dipakai Setelah Aktif:</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11.5px] text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                    <span>Bikin Kisi-Kisi &amp; Soal Otomatis</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                    <span>Analisis Butir Soal per Kelas</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                    <span>Download Excel Siap Print</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                    <span>Kelola Banyak Kelas Sekaligus</span>
                  </div>
                </div>
              </div>

              {/* Activation Form */}
              <form onSubmit={handleActivate} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Ketik Kode Token di Sini
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value)}
                      onBlur={() => setTokenInput((prev) => prev.trim().toUpperCase())}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      enterKeyHint="done"
                      placeholder="Contoh: AF-PRO-2026"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-base sm:text-sm font-mono font-bold tracking-wider text-slate-900 placeholder-slate-400 outline-none focus:bg-white focus:border-amber-500 uppercase transition-all"
                    />
                    <Key className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none" />
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-600" />
                    <span>{error}</span>
                  </div>
                )}

                {successMessage && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-600" />
                    <span>{successMessage}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 cursor-pointer transition-all disabled:opacity-50"
                >
                  {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{isLoading ? 'Lagi cek token...' : 'Aktifkan Sekarang'}</span>
                </button>
              </form>

              {/* Need Token / Contact Section */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-slate-800">Belum punya kode token?</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Chat Pak Zaki / Admin via WhatsApp untuk minta kode tokennya ya.
                  </div>
                </div>
                <a
                  href="https://wa.me/6281388139377?text=Halo%20Admin%2C%20saya%20butuh%20Token%20Akses%20untuk%20Modul%20Evaluasi%20dan%20Analisis%20Soal%20SDIT%20Al%20Fikri."
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#176B45] font-bold text-xs transition-all cursor-pointer flex-shrink-0"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[#176B45]" />
                  <span>Chat Admin (WA)</span>
                </a>
              </div>
            </>
          )}

          {/* Admin Login Link at bottom */}
          {onRequestAdminLogin && (
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span>Admin SDIT AL FIKRI?</span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequestAdminLogin();
                }}
                className="text-[#176B45] hover:text-emerald-800 font-bold cursor-pointer hover:underline"
              >
                Masuk Pakai Password Admin &rarr;
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
