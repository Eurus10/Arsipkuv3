import React, { useState, useEffect } from 'react';
import {
  Key,
  Plus,
  Copy,
  Check,
  Trash2,
  Clock,
  X,
  RefreshCw,
  Search,
  AlertCircle,
  CheckCircle2,
  Building2,
  Lock,
  Unlock,
  Users,
  UserCheck,
  Edit3,
  UserX,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  AccessToken,
  TokenScope,
  DeviceInfo,
  fetchAllTokens,
  createToken,
  createBulkTokens,
  updateTokenExpiry,
  updateTokenMaxDevices,
  removeDeviceFromToken,
  revokeTokenStatus,
  deleteTokenPermanently,
  generateRandomTokenCode,
} from '../../services/tokenAuthService';

interface AdminTokenManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type PendingTokenConfirm =
  | { type: 'delete_token'; code: string }
  | { type: 'kick_user'; tokenCode: string; deviceId: string; userLabel: string }
  | null;

interface SafeNumericInputProps {
  value: number;
  min: number;
  max: number;
  required?: boolean;
  onChange: (val: number) => void;
  className?: string;
}

const SafeNumericInput: React.FC<SafeNumericInputProps> = ({
  value,
  min,
  max,
  required,
  onChange,
  className,
}) => {
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      required={required}
      value={draft !== null ? draft : String(value)}
      onFocus={() => setDraft(String(value))}
      onChange={(e) => {
        const cleaned = e.target.value.replace(/[^0-9]/g, '');
        setDraft(cleaned);
        if (cleaned !== '') {
          const parsed = parseInt(cleaned, 10);
          if (!Number.isNaN(parsed)) {
            onChange(Math.min(max, parsed));
          }
        }
      }}
      onBlur={() => {
        const parsed = parseInt(draft ?? String(value), 10);
        const finalVal = Number.isNaN(parsed) ? min : Math.max(min, Math.min(max, parsed));
        onChange(finalVal);
        setDraft(null);
      }}
      className={className}
    />
  );
};

export const AdminTokenManagerModal: React.FC<AdminTokenManagerModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [tokens, setTokens] = useState<AccessToken[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Tab mode for form: 'single' | 'bulk'
  const [formMode, setFormMode] = useState<'single' | 'bulk'>('single');
  const [isCreating, setIsCreating] = useState(false);

  // Single Token Form State
  const [clientName, setClientName] = useState('');
  const [scope, setScope] = useState<TokenScope>('all');
  const [durationOption, setDurationOption] = useState<string>('180');
  const [customDays, setCustomDays] = useState<number>(30);
  const [customExpiryDate, setCustomExpiryDate] = useState<string>('');
  const [maxDevices, setMaxDevices] = useState<number>(1);
  const [customCode, setCustomCode] = useState('');
  const [tokenNote, setTokenNote] = useState('');

  // Bulk Generator State
  const [bulkCount, setBulkCount] = useState<number>(5);
  const [bulkPrefix, setBulkPrefix] = useState('AF');
  const [bulkClientBase, setBulkClientBase] = useState('Guru SDIT Al Fikri');
  const [bulkScope, setBulkScope] = useState<TokenScope>('all');
  const [bulkDuration, setBulkDuration] = useState<string>('180');
  const [bulkMaxDevices, setBulkMaxDevices] = useState<number>(1);
  const [bulkNote, setBulkNote] = useState('');
  const [generatedBulkCodes, setGeneratedBulkCodes] = useState<AccessToken[]>([]);

  // Extend / Edit Expiry Modal State
  const [editingToken, setEditingToken] = useState<AccessToken | null>(null);
  const [newExpiryOption, setNewExpiryOption] = useState<string>('180');
  const [newCustomDate, setNewCustomDate] = useState<string>('');
  const [newMaxDevicesInput, setNewMaxDevicesInput] = useState<number>(1);
  const [editModalError, setEditModalError] = useState('');

  // Inline confirmation modal state (avoids browser confirm/alert in iframe)
  const [pendingConfirm, setPendingConfirm] = useState<PendingTokenConfirm>(null);

  // User/slot inspection expansion
  const [expandedTokenCode, setExpandedTokenCode] = useState<string | null>(null);

  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const loadTokens = async () => {
    setIsLoading(true);
    try {
      const list = await fetchAllTokens();
      setTokens(list);
    } catch (e) {
      console.error('Failed to load tokens', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadTokens();
      setError('');
      setSuccessMessage('');
      setEditModalError('');
      setPendingConfirm(null);
      setCustomCode(generateRandomTokenCode('AF'));
      setGeneratedBulkCodes([]);
      setExpandedTokenCode(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // 1. Single Token Creator
  const handleCreateSingleToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) {
      setError('Harap isi nama klien atau nama sekolah penerima.');
      return;
    }
    const finalCode = (customCode.trim() || generateRandomTokenCode('AF')).toUpperCase();

    setError('');
    try {
      let duration: number | 'lifetime' | string = 180;
      if (durationOption === 'lifetime') {
        duration = 'lifetime';
      } else if (durationOption === 'custom_date') {
        if (!customExpiryDate) {
          setError('Harap pilih tanggal kedaluwarsa khusus.');
          return;
        }
        duration = new Date(`${customExpiryDate}T23:59:59Z`).toISOString();
      } else if (durationOption === 'custom_days') {
        duration = Math.max(1, customDays);
      } else {
        duration = parseInt(durationOption, 10);
      }

      const created = await createToken({
        code: finalCode,
        clientName: clientName.trim(),
        scope,
        durationDays: duration,
        maxDevices: Math.max(1, maxDevices),
        note: tokenNote.trim(),
      });

      setSuccessMessage(`Token "${created.code}" berhasil diterbitkan untuk ${created.clientName} (Maks: ${created.maxDevices} Pengguna).`);
      setClientName('');
      setTokenNote('');
      setCustomCode(generateRandomTokenCode('AF'));
      setIsCreating(false);
      await loadTokens();
      setTimeout(() => setSuccessMessage(''), 5000);
    } catch (err: any) {
      setError(err?.message || 'Gagal membuat token.');
    }
  };

  // 2. Bulk Token Generator
  const handleCreateBulkTokens = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      let duration: number | 'lifetime' | string = 180;
      if (bulkDuration === 'lifetime') {
        duration = 'lifetime';
      } else {
        duration = parseInt(bulkDuration, 10);
      }

      const createdList = await createBulkTokens({
        count: bulkCount,
        prefix: bulkPrefix.trim().toUpperCase() || 'AF',
        clientBaseName: bulkClientBase.trim() || 'Klien Lisensi',
        scope: bulkScope,
        durationDays: duration,
        maxDevices: Math.max(1, bulkMaxDevices),
        note: bulkNote.trim(),
      });

      setGeneratedBulkCodes(createdList);
      setSuccessMessage(`Berhasil menerbitkan ${createdList.length} token sekaligus.`);
      await loadTokens();
      setTimeout(() => setSuccessMessage(''), 6000);
    } catch (err: any) {
      setError(err?.message || 'Gagal menerbitkan bulk token.');
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2500);
  };

  const handleCopyAllBulk = () => {
    if (generatedBulkCodes.length === 0) return;
    const text = generatedBulkCodes
      .map((t, idx) => `${idx + 1}. [${t.code}] - ${t.clientName} (Masa Aktif: ${formatExpiry(t.expiresAt)})`)
      .join('\n');
    navigator.clipboard.writeText(text);
    setSuccessMessage('Seluruh daftar token batch telah disalin ke clipboard.');
    setTimeout(() => setSuccessMessage(''), 3000);
  };

  const handleToggleStatus = async (token: AccessToken) => {
    const newStatus = token.status === 'active' ? 'revoked' : 'active';
    try {
      await revokeTokenStatus(token.code, newStatus);
      await loadTokens();
    } catch (e) {
      console.error(e);
    }
  };

  const executeDeleteToken = async (code: string) => {
    setPendingConfirm(null);
    try {
      await deleteTokenPermanently(code);
      await loadTokens();
      setSuccessMessage(`Token "${code}" berhasil dihapus permanen.`);
      setTimeout(() => setSuccessMessage(''), 3500);
    } catch (e) {
      console.error(e);
      setError('Gagal menghapus token.');
    }
  };

  const executeKickUser = async (tokenCode: string, deviceId: string, userLabel: string) => {
    setPendingConfirm(null);
    try {
      await removeDeviceFromToken(tokenCode, deviceId);
      await loadTokens();
      setSuccessMessage(`Akses pengguna "${userLabel}" berhasil dicabut dari slot token.`);
      setTimeout(() => setSuccessMessage(''), 3500);
    } catch (e) {
      console.error(e);
      setError('Gagal mencabut akses pengguna.');
    }
  };

  // Open Edit / Extend Modal
  const handleOpenEditExpiry = (tok: AccessToken) => {
    setEditingToken(tok);
    setNewMaxDevicesInput(tok.maxDevices || 1);
    setNewExpiryOption('180');
    setNewCustomDate('');
    setEditModalError('');
  };

  const handleSaveExtendExpiry = async () => {
    if (!editingToken) return;
    setEditModalError('');
    try {
      let finalExp = 'lifetime';
      if (newExpiryOption === 'lifetime') {
        finalExp = 'lifetime';
      } else if (newExpiryOption === 'custom_date') {
        if (!newCustomDate) {
          setEditModalError('Pilih tanggal kedaluwarsa baru terlebih dahulu.');
          return;
        }
        finalExp = new Date(`${newCustomDate}T23:59:59Z`).toISOString();
      } else {
        const days = parseInt(newExpiryOption, 10);
        // Add from current expiration date or now
        const baseTime =
          editingToken.expiresAt !== 'lifetime' && new Date(editingToken.expiresAt).getTime() > Date.now()
            ? new Date(editingToken.expiresAt).getTime()
            : Date.now();
        finalExp = new Date(baseTime + days * 24 * 60 * 60 * 1000).toISOString();
      }

      await updateTokenExpiry(editingToken.code, finalExp);
      if (newMaxDevicesInput !== editingToken.maxDevices) {
        await updateTokenMaxDevices(editingToken.code, Math.max(1, newMaxDevicesInput));
      }

      setSuccessMessage(`Masa berlaku & kuota token "${editingToken.code}" berhasil diperbarui.`);
      setEditingToken(null);
      await loadTokens();
      setTimeout(() => setSuccessMessage(''), 4000);
    } catch (e: any) {
      setEditModalError(e?.message || 'Gagal memperbarui masa aktif token.');
    }
  };

  const searchQuery = search.toLowerCase();
  const filteredTokens = tokens.filter(
    (t) =>
      t.code.toLowerCase().includes(searchQuery) ||
      t.clientName.toLowerCase().includes(searchQuery) ||
      (t.note || '').toLowerCase().includes(searchQuery) ||
      (t.devices || []).some(
        (d) =>
          (d.accountName || '').toLowerCase().includes(searchQuery) ||
          (d.accountRole || '').toLowerCase().includes(searchQuery)
      )
  );

  const formatExpiry = (expiresAt: string) => {
    if (expiresAt === 'lifetime') return 'Permanen (Lifetime)';
    try {
      const d = new Date(expiresAt);
      const isExpired = Date.now() > d.getTime();
      return `${d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })} ${isExpired ? '(Expired)' : ''}`;
    } catch {
      return expiresAt;
    }
  };

  const getTokenSlotUserLabel = (dev: DeviceInfo): string => {
    if (dev.accountName && dev.accountName.trim()) {
      return dev.accountName.trim();
    }
    return 'Belum Login Akun (Tamu)';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-none sm:backdrop-blur-sm animate-fade-in text-slate-900"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !editingToken && !pendingConfirm) onClose();
      }}
    >
      <div className="w-full sm:max-w-5xl h-[100dvh] sm:h-auto sm:max-h-[92dvh] rounded-none sm:rounded-2xl bg-white border-0 sm:border sm:border-slate-200 shadow-2xl flex flex-col overflow-hidden animate-scale-up">
        {/* Header */}
        <div className="px-4 sm:px-6 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3.5 sm:py-4 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-2.5 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
              <Key className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight flex items-center gap-2 flex-wrap">
                <span className="truncate">Manajemen Token &amp; Lisensi</span>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-amber-100 text-amber-800 border border-amber-200 shrink-0">
                  Super Admin
                </span>
              </h3>
              <p className="hidden sm:block text-xs text-slate-500 mt-0.5">
                Kontrol kuota pengguna, pantau akun yang aktif memakai token, atur durasi fleksibel, dan cetak token massal
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel lisensi dan token"
            className="w-10 h-10 sm:w-9 sm:h-9 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 hover:text-slate-900 flex items-center justify-center transition-all cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action Bar & Search */}
        <div className="px-4 sm:px-6 py-2.5 sm:py-3.5 border-b border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 flex-shrink-0">
          <div className="relative flex-1 sm:max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode token, nama guru/pengguna, sekolah, atau batch..."
              className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-2 text-base sm:text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/15"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadTokens}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Refresh status real-time"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsCreating(!isCreating);
                setFormMode('single');
                setCustomCode(generateRandomTokenCode('AF'));
              }}
              className="flex-1 sm:flex-initial min-h-[40px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>{isCreating ? 'Tutup Form' : 'Terbitkan Token'}</span>
            </button>
          </div>
        </div>

        {/* Body content (Scrollable) */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-4 sm:space-y-5 bg-slate-50/40">
          {successMessage && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between gap-2 animate-fade-in">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <span>{successMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setSuccessMessage('')}
                className="text-emerald-600 hover:text-emerald-900 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center justify-between gap-2 animate-fade-in">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => setError('')}
                className="text-rose-500 hover:text-rose-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Form Section: Single or Bulk */}
          {isCreating && (
            <div className="rounded-2xl border border-amber-200 bg-white p-5 space-y-4 animate-scale-up shadow-sm">
              {/* Form Mode Selector */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setFormMode('single')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      formMode === 'single'
                        ? 'bg-amber-500 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    1. Terbitkan 1 Token Personal
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormMode('bulk')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      formMode === 'bulk'
                        ? 'bg-amber-500 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    2. Bulk / Cetak Banyak Token Sekaligus
                  </button>
                </div>
                <span className="text-[11px] text-slate-500 hidden sm:inline">
                  {formMode === 'single' ? 'Untuk 1 Klien/Guru' : 'Cetak 5 - 50 token voucher sekaligus'}
                </span>
              </div>

              {/* Form 1: Single Token */}
              {formMode === 'single' && (
                <form onSubmit={handleCreateSingleToken} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Nama Klien / Guru / Sekolah
                      </label>
                      <input
                        type="text"
                        required
                        value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        placeholder="Contoh: Bu Fatimah (SDIT Nurul Fikri)"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/15 font-medium"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Kode Token
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          required
                          value={customCode}
                          onChange={(e) => setCustomCode(e.target.value)}
                          onBlur={() => setCustomCode((prev) => prev.trim().toUpperCase())}
                          autoComplete="off"
                          autoCorrect="off"
                          autoCapitalize="characters"
                          spellCheck={false}
                          placeholder="AF-XXXX-XXXX"
                          className="w-full rounded-xl border border-slate-300 bg-amber-50/40 px-3 py-2 text-base sm:text-xs text-amber-800 font-mono font-bold outline-none focus:border-amber-500 uppercase"
                        />
                        <button
                          type="button"
                          onClick={() => setCustomCode(generateRandomTokenCode('AF'))}
                          className="px-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          Acak
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Batas Maksimal Pengguna
                      </label>
                      <div className="flex items-center gap-2">
                        <SafeNumericInput
                          min={1}
                          max={50}
                          value={maxDevices}
                          onChange={setMaxDevices}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base sm:text-xs text-slate-900 font-bold outline-none focus:border-amber-500"
                        />
                        <span className="text-[11px] text-slate-500 whitespace-nowrap">Slot Akun</span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Cakupan Fitur (Scope)
                      </label>
                      <select
                        value={scope}
                        onChange={(e) => setScope(e.target.value as TokenScope)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 font-medium outline-none focus:border-amber-500"
                      >
                        <option value="all">Paket Lengkap (Evaluasi + Generator Analisis)</option>
                        <option value="evaluation">Hanya Evaluasi Pembelajaran</option>
                        <option value="analysis">Hanya Generator Analisis Soal</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Durasi Masa Berlaku
                      </label>
                      <select
                        value={durationOption}
                        onChange={(e) => setDurationOption(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 font-medium outline-none focus:border-amber-500"
                      >
                        <option value="7">Trial / Demo (7 Hari)</option>
                        <option value="30">1 Bulan (30 Hari)</option>
                        <option value="90">3 Bulan (90 Hari)</option>
                        <option value="180">1 Semester (6 Bulan / 180 Hari)</option>
                        <option value="365">1 Tahun Ajaran (365 Hari)</option>
                        <option value="custom_days">Kustom Jumlah Hari...</option>
                        <option value="custom_date">Pilih Tanggal Kedaluwarsa Pasti...</option>
                        <option value="lifetime">Permanen (Seumur Hidup / Lifetime)</option>
                      </select>
                    </div>

                    {durationOption === 'custom_days' && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Masukkan Jumlah Hari
                        </label>
                        <SafeNumericInput
                          min={1}
                          max={3650}
                          value={customDays}
                          onChange={setCustomDays}
                          className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-base sm:text-xs text-slate-900 font-bold outline-none focus:border-amber-500"
                        />
                      </div>
                    )}

                    {durationOption === 'custom_date' && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Pilih Tanggal Hangus
                        </label>
                        <input
                          type="date"
                          value={customExpiryDate}
                          onChange={(e) => setCustomExpiryDate(e.target.value)}
                          className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs text-slate-900 font-bold outline-none focus:border-amber-500"
                        />
                      </div>
                    )}

                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Catatan Transaksi / Keterangan (Opsional)
                      </label>
                      <input
                        type="text"
                        value={tokenNote}
                        onChange={(e) => setTokenNote(e.target.value)}
                        placeholder="Contoh: Pembayaran Transfer Bank Mandiri #TRX-9901"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>

                  <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setIsCreating(false)}
                      className="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold cursor-pointer shadow-sm"
                    >
                      Simpan &amp; Terbitkan Token
                    </button>
                  </div>
                </form>
              )}

              {/* Form 2: Bulk / Mass Generator */}
              {formMode === 'bulk' && (
                <form onSubmit={handleCreateBulkTokens} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Jumlah Token Dibuat
                      </label>
                      <SafeNumericInput
                        min={1}
                        max={50}
                        required
                        value={bulkCount}
                        onChange={setBulkCount}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base sm:text-xs text-slate-900 font-bold outline-none focus:border-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Prefix Kode Token
                      </label>
                      <input
                        type="text"
                        required
                        value={bulkPrefix}
                        onChange={(e) => setBulkPrefix(e.target.value)}
                        onBlur={() => setBulkPrefix((prev) => prev.trim().toUpperCase())}
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        placeholder="AF atau SDIT"
                        className="w-full rounded-xl border border-slate-300 bg-amber-50/40 px-3 py-2 text-base sm:text-xs text-amber-800 font-mono font-bold outline-none focus:border-amber-500 uppercase"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Maksimal Pengguna Tiap Token
                      </label>
                      <SafeNumericInput
                        min={1}
                        max={20}
                        required
                        value={bulkMaxDevices}
                        onChange={setBulkMaxDevices}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base sm:text-xs text-slate-900 font-bold outline-none focus:border-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Durasi Masa Berlaku
                      </label>
                      <select
                        value={bulkDuration}
                        onChange={(e) => setBulkDuration(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 font-medium outline-none focus:border-amber-500"
                      >
                        <option value="7">Demo 7 Hari</option>
                        <option value="30">1 Bulan</option>
                        <option value="180">1 Semester (180 Hari)</option>
                        <option value="365">1 Tahun Ajaran (365 Hari)</option>
                        <option value="lifetime">Permanen</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Nama / Judul Kumpulan Lisensi
                      </label>
                      <input
                        type="text"
                        required
                        value={bulkClientBase}
                        onChange={(e) => setBulkClientBase(e.target.value)}
                        placeholder="Contoh: Guru SDIT Al-Ihsan Batch 1"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-amber-500 font-medium"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Cakupan Fitur
                      </label>
                      <select
                        value={bulkScope}
                        onChange={(e) => setBulkScope(e.target.value as TokenScope)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 font-medium outline-none focus:border-amber-500"
                      >
                        <option value="all">Paket Lengkap</option>
                        <option value="evaluation">Hanya Evaluasi</option>
                        <option value="analysis">Hanya Analisis</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Catatan Batch (Opsional)
                      </label>
                      <input
                        type="text"
                        value={bulkNote}
                        onChange={(e) => setBulkNote(e.target.value)}
                        placeholder="Contoh: Promo Workshop"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>

                  <div className="pt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200">
                    <span className="text-[11px] text-slate-500">
                      Sistem akan membuat <strong className="text-slate-900">{bulkCount}</strong> kode token unik otomatis.
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setIsCreating(false)}
                        className="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold cursor-pointer shadow-sm"
                      >
                        Generate {bulkCount} Token Sekaligus
                      </button>
                    </div>
                  </div>

                  {/* Generated Bulk Result Box */}
                  {generatedBulkCodes.length > 0 && (
                    <div className="mt-4 p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          Hasil Batch: {generatedBulkCodes.length} Token Baru
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyAllBulk}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin Semua Daftar Token</span>
                        </button>
                      </div>
                      <div className="max-h-36 overflow-y-auto divide-y divide-emerald-200/70 bg-white rounded-xl border border-emerald-200 px-3 text-xs font-mono">
                        {generatedBulkCodes.map((tok, i) => (
                          <div key={tok.code} className="py-2 flex items-center justify-between gap-2">
                            <span className="text-slate-800 font-semibold truncate">
                              {i + 1}. {tok.code} ({tok.clientName})
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyCode(tok.code)}
                              className="text-slate-600 hover:text-slate-900 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-sans font-semibold cursor-pointer shrink-0"
                            >
                              Salin
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </form>
              )}
            </div>
          )}

          {/* Tokens List Table */}
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between text-xs font-bold text-slate-700">
              <div className="flex items-center gap-2">
                <span>Daftar Token Lisensi ({filteredTokens.length})</span>
                <span className="text-[11px] font-normal text-slate-500 hidden sm:inline">
                  • Klik slot pengguna untuk melihat akun yang aktif
                </span>
              </div>
              <span className="text-[11px] text-amber-700 font-semibold">Sinkronisasi Langsung</span>
            </div>

            <div className="divide-y divide-slate-200">
              {filteredTokens.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Tidak ada token yang cocok dengan filter pencarian.
                </div>
              ) : (
                filteredTokens.map((tok) => {
                  const isRevoked = tok.status === 'revoked';
                  const isExp =
                    tok.expiresAt !== 'lifetime' && Date.now() > new Date(tok.expiresAt).getTime();
                  const registeredDevices = tok.devices || [];
                  const maxDev = tok.maxDevices || 1;
                  const isExpanded = expandedTokenCode === tok.code;

                  return (
                    <div key={tok.code} className="hover:bg-slate-50/70 transition-colors">
                      <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                        <div className="space-y-1.5 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {/* Token Code */}
                            <button
                              type="button"
                              onClick={() => handleCopyCode(tok.code)}
                              className="font-mono font-bold text-sm px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1.5 cursor-pointer transition"
                              title="Klik untuk Salin Token"
                            >
                              <span>{tok.code}</span>
                              {copiedCode === tok.code ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5 text-amber-600 opacity-75" />
                              )}
                            </button>

                            {/* Status Badge */}
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                                isRevoked
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : isExp
                                  ? 'bg-slate-100 text-slate-600 border border-slate-200'
                                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              }`}
                            >
                              {isRevoked ? 'Dinonaktifkan' : isExp ? 'Expired' : 'Aktif'}
                            </span>

                            {/* Scope Badge */}
                            <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 font-semibold">
                              {tok.scope === 'all'
                                ? 'Paket Lengkap'
                                : tok.scope === 'evaluation'
                                ? 'Evaluasi'
                                : 'Analisis'}
                            </span>

                            {/* Active Users Slot Indicator */}
                            <button
                              type="button"
                              onClick={() => setExpandedTokenCode(isExpanded ? null : tok.code)}
                              className={`text-[10px] px-2.5 py-0.5 rounded-md font-semibold flex items-center gap-1 border transition cursor-pointer ${
                                registeredDevices.length >= maxDev
                                  ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                                  : 'bg-cyan-50 text-cyan-800 border-cyan-200 hover:bg-cyan-100'
                              }`}
                              title="Lihat Pengguna Terdaftar"
                            >
                              <Users className="w-3 h-3" />
                              <span>
                                {registeredDevices.length} / {maxDev} Pengguna
                              </span>
                              {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5 text-slate-500 text-[11px]">
                            <span className="font-bold text-slate-900 flex items-center gap-1">
                              <Building2 className="w-3.5 h-3.5 text-cyan-600" />
                              {tok.clientName}
                            </span>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-amber-600" />
                              {formatExpiry(tok.expiresAt)}
                            </span>
                            {tok.note && (
                              <>
                                <span>•</span>
                                <span className="italic text-slate-500">&quot;{tok.note}&quot;</span>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-1.5 self-end sm:self-center">
                          <button
                            type="button"
                            onClick={() => handleOpenEditExpiry(tok)}
                            className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-amber-50 text-amber-700 text-xs font-semibold flex items-center gap-1 cursor-pointer transition border border-slate-200 hover:border-amber-200"
                            title="Ubah Masa Aktif & Kuota Pengguna"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span className="hidden md:inline">Perpanjang / Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleStatus(tok)}
                            className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer transition ${
                              tok.status === 'active'
                                ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                            }`}
                            title={tok.status === 'active' ? 'Nonaktifkan Token (Cabut Akses Klien)' : 'Aktifkan Kembali'}
                          >
                            {tok.status === 'active' ? (
                              <Lock className="w-3.5 h-3.5" />
                            ) : (
                              <Unlock className="w-3.5 h-3.5" />
                            )}
                            <span className="hidden sm:inline">
                              {tok.status === 'active' ? 'Revoke' : 'Aktifkan'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setPendingConfirm({ type: 'delete_token', code: tok.code })}
                            className="p-2 rounded-xl bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-700 border border-slate-200 hover:border-rose-200 cursor-pointer transition"
                            title="Hapus Permanen"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* User Monitor Sub-Drawer (If Expanded) */}
                      {isExpanded && (
                        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 text-xs space-y-2.5 animate-fade-in">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600 font-semibold text-[11px]">
                            <span>
                              Daftar Pengguna yang Masuk dengan Token Ini ({registeredDevices.length} / {maxDev})
                            </span>
                            <span className="text-[10.5px] font-normal text-slate-500">
                              Admin dapat mencabut (kick) pengguna jika kuota slot penuh
                            </span>
                          </div>

                          {registeredDevices.length === 0 ? (
                            <div className="py-2 text-slate-500 italic text-[11px]">
                              Belum ada pengguna yang mengaktifkan token ini.
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {registeredDevices.map((dev) => {
                                const userLabel = getTokenSlotUserLabel(dev);
                                const hasAccountName = Boolean(dev.accountName && dev.accountName.trim());

                                return (
                                  <div
                                    key={dev.deviceId}
                                    title={dev.deviceName ? `Perangkat: ${dev.deviceName}` : undefined}
                                    className="p-3 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2.5 shadow-2xs"
                                  >
                                    <div className="flex items-start gap-2.5 min-w-0">
                                      <div
                                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                                          hasAccountName
                                            ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                                            : 'bg-slate-100 border-slate-200 text-slate-500'
                                        }`}
                                      >
                                        {hasAccountName ? (
                                          <UserCheck className="w-4 h-4" />
                                        ) : (
                                          <Users className="w-4 h-4" />
                                        )}
                                      </div>

                                      <div className="min-w-0 space-y-0.5">
                                        <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                                          <span className="truncate">{userLabel}</span>
                                          {dev.accountRole && (
                                            <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-semibold">
                                              {dev.accountRole}
                                            </span>
                                          )}
                                        </div>
                                        <div className="text-[10.5px] text-slate-500 truncate">
                                          {dev.browser || 'Browser'} • Aktif:{' '}
                                          {new Date(dev.lastActiveAt || dev.activatedAt).toLocaleDateString('id-ID', {
                                            day: 'numeric',
                                            month: 'short',
                                            hour: '2-digit',
                                            minute: '2-digit',
                                          })}
                                        </div>
                                      </div>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPendingConfirm({
                                          type: 'kick_user',
                                          tokenCode: tok.code,
                                          deviceId: dev.deviceId,
                                          userLabel,
                                        })
                                      }
                                      className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer transition flex-shrink-0"
                                      title="Cabut akses pengguna ini"
                                    >
                                      <UserX className="w-3 h-3" />
                                      <span>Kick</span>
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/80 flex items-center justify-between gap-3 text-xs text-slate-500 flex-shrink-0">
          <span>
            Ketika token di-<strong className="text-slate-800">Revoke</strong>, pengguna yang sedang membuka menu akan otomatis terlempar keluar seketika.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold cursor-pointer transition shrink-0"
          >
            Tutup Panel
          </button>
        </div>
      </div>

      {/* Modal Edit / Extend Token Duration & Devices */}
      {editingToken && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-sm animate-fade-in text-slate-900"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setEditingToken(null);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-amber-600" />
                <span>Perpanjang / Edit Token [{editingToken.code}]</span>
              </h4>
              <button
                type="button"
                onClick={() => setEditingToken(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editModalError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{editModalError}</span>
              </div>
            )}

            <div className="text-xs text-slate-600 space-y-1 bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div>
                Klien: <strong className="text-slate-900">{editingToken.clientName}</strong>
              </div>
              <div>
                Masa Aktif Saat Ini: <strong className="text-amber-700">{formatExpiry(editingToken.expiresAt)}</strong>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Pilihan Perpanjangan Masa Berlaku
                </label>
                <select
                  value={newExpiryOption}
                  onChange={(e) => setNewExpiryOption(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 font-medium outline-none focus:border-amber-500"
                >
                  <option value="30">+ 1 Bulan (30 Hari)</option>
                  <option value="90">+ 3 Bulan (90 Hari)</option>
                  <option value="180">+ 1 Semester (180 Hari)</option>
                  <option value="365">+ 1 Tahun Ajaran (365 Hari)</option>
                  <option value="custom_date">Tentukan Tanggal Kedaluwarsa Baru...</option>
                  <option value="lifetime">Ubah Menjadi Permanen (Lifetime)</option>
                </select>
              </div>

              {newExpiryOption === 'custom_date' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal Kedaluwarsa Baru
                  </label>
                  <input
                    type="date"
                    value={newCustomDate}
                    onChange={(e) => setNewCustomDate(e.target.value)}
                    className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs text-slate-900 font-medium outline-none focus:border-amber-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kuota Maksimal Pengguna (Slot Akun)
                </label>
                <SafeNumericInput
                  min={1}
                  max={50}
                  value={newMaxDevicesInput}
                  onChange={setNewMaxDevicesInput}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base sm:text-xs text-slate-900 font-bold outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setEditingToken(null)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveExtendExpiry}
                className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold shadow-sm cursor-pointer"
              >
                Simpan Perubahan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Confirmation Modal (Delete Token / Kick User) */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 backdrop-blur-sm p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setPendingConfirm(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="token-confirm-title"
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl p-5"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5 text-rose-600" />
              </div>
              <div className="min-w-0 flex-1">
                <h4 id="token-confirm-title" className="text-sm font-bold text-slate-900">
                  {pendingConfirm.type === 'delete_token'
                    ? 'Hapus token permanen?'
                    : 'Cabut akses pengguna?'}
                </h4>
                <p className="mt-1 text-xs leading-5 text-slate-600">
                  {pendingConfirm.type === 'delete_token'
                    ? `Token "${pendingConfirm.code}" akan dihapus permanen. Pengguna tidak akan dapat mengakses modul menggunakan token ini lagi.`
                    : `Akses untuk "${pendingConfirm.userLabel}" akan dicabut dari slot token "${pendingConfirm.tokenCode}".`}
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  if (pendingConfirm.type === 'delete_token') {
                    void executeDeleteToken(pendingConfirm.code);
                  } else {
                    void executeKickUser(
                      pendingConfirm.tokenCode,
                      pendingConfirm.deviceId,
                      pendingConfirm.userLabel
                    );
                  }
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                {pendingConfirm.type === 'delete_token' ? 'Ya, Hapus Token' : 'Ya, Cabut Akses'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
