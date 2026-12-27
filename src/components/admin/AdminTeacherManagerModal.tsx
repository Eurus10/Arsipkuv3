import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  UserCheck,
  UserX,
  Plus,
  Trash2,
  Lock,
  Unlock,
  Laptop,
  Smartphone,
  Tablet,
  Search,
  Check,
  X,
  AlertCircle,
  Clock,
  ShieldCheck,
  RefreshCw,
  Edit3,
  Radio,
  Filter,
  Eye,
  KeyRound,
  Copy,
  Save,
} from 'lucide-react';

import {
  TeacherUser,
  TeacherDeviceSession,
} from '../../types';

import {
  fetchAllTeachers,
  subscribeToTeachers,
  addTeacher,
  updateTeacher,
  setTeacherLoginAliases,
  toggleTeacherStatus,
  kickTeacherDevice,
  deleteTeacher,
  bootstrapTeachersToSupabase,
  subscribeToUnregisteredTeacherSignals,
  dismissUnregisteredTeacherSignal,
  UnregisteredTeacherSignal,
} from '../../services/teacherStorage';
import {
  fetchTeachersPasswordStatusMap,
  resetTeacherPortalPassword,
  type TeacherPasswordStatusInfo,
} from '../../services/teacherPortalAuthService';
import { TEACHER_PORTAL_PASSWORD_SQL } from '../../constants/teacherPortalSql';

export type TeacherFilterStatus =
  | 'all'
  | 'online'
  | 'offline'
  | 'never_logged_in'
  | 'blocked';

interface AdminTeacherManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPreviewTeacher?: (teacher: TeacherUser) => void;
}

export const AdminTeacherManagerModal: React.FC<
  AdminTeacherManagerModalProps
> = ({ isOpen, onClose, onPreviewTeacher }) => {
  // =====================================================
  // STATE
  // =====================================================

  const [teachers, setTeachers] =
    useState<TeacherUser[]>([]);

  const [isLoading, setIsLoading] =
    useState(true);

  const [search, setSearch] =
    useState('');

  const [filterStatus, setFilterStatus] =
    useState<TeacherFilterStatus>('all');

  // Form State
  const [isAdding, setIsAdding] =
    useState(false);

  const [name, setName] =
    useState('');

  const [roleTitle, setRoleTitle] =
    useState('');

  const [maxDevices, setMaxDevices] =
    useState<number>(2);

  const [note, setNote] =
    useState('');

  // Edit State
  const [editingTeacher, setEditingTeacher] =
    useState<TeacherUser | null>(null);

  const [editName, setEditName] =
    useState('');

  const [editRoleTitle, setEditRoleTitle] =
    useState('');

  const [editMaxDevices, setEditMaxDevices] =
    useState<number>(2);

  const [editNote, setEditNote] =
    useState('');

  const [editAliases, setEditAliases] =
    useState<string[]>([]);

  const [newAlias, setNewAlias] =
    useState('');

  const [expandedTeacherId, setExpandedTeacherId] =
    useState<string | null>(null);

  const [error, setError] =
    useState('');

  const [successMessage, setSuccessMessage] =
    useState('');

  const [processingTeacherId, setProcessingTeacherId] =
    useState<string | null>(null);

  const [processingDeviceId, setProcessingDeviceId] =
    useState<string | null>(null);

  type PendingConfirmation =
    | { type: 'delete'; teacher: TeacherUser }
    | { type: 'kick'; teacherId: string; deviceId: string; teacherName: string; deviceName: string }
    | { type: 'reset_password'; teacher: TeacherUser }
    | null;

  const [pendingConfirmation, setPendingConfirmation] =
    useState<PendingConfirmation>(null);

  const [passwordStatusMap, setPasswordStatusMap] =
    useState<Record<string, TeacherPasswordStatusInfo>>({});
  const [passwordSchemaReady, setPasswordSchemaReady] = useState<boolean>(true);
  const [copiedPortalSql, setCopiedPortalSql] = useState<boolean>(false);
  const [isCheckingPasswordSchema, setIsCheckingPasswordSchema] = useState<boolean>(false);

  const [unregisteredSignals, setUnregisteredSignals] =
    useState<UnregisteredTeacherSignal[]>([]);

  const [aliasTargetSignal, setAliasTargetSignal] =
    useState<UnregisteredTeacherSignal | null>(null);

  const [selectedTeacherForAlias, setSelectedTeacherForAlias] =
    useState<string>('');

  const [isProcessingUnregistered, setIsProcessingUnregistered] =
    useState<string | null>(null);

  // =====================================================
  // SUPABASE REALTIME LISTENER & UNREGISTERED SIGNALS
  // =====================================================

  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;

    setIsLoading(true);
    setError('');
    setSuccessMessage('');

    // Subscribe to unregistered teacher signals from Firestore
    const unsubSignals = subscribeToUnregisteredTeacherSignals((signals) => {
      if (!isMounted) return;
      setUnregisteredSignals(signals);
    });

    // Initial check & bootstrap if empty
    fetchAllTeachers()
      .then(async (list) => {
        if (!isMounted) return;

        if (list.length === 0) {
          try {
            const seeded =
              await bootstrapTeachersToSupabase();

            if (!isMounted) return;

            setTeachers(seeded);
          } catch (bootstrapError: any) {
            console.error(
              'Error bootstrapping teachers:',
              bootstrapError
            );

            if (!isMounted) return;

            setError(
              bootstrapError?.message ||
                'Gagal menyiapkan data awal akun guru.'
            );

            setTeachers([]);
          }
        } else {
          setTeachers(list);
        }

        if (isMounted) {
          setIsLoading(false);
        }
      })
      .catch((err) => {
        console.error(
          'Error loading initial teachers:',
          err
        );

        if (!isMounted) return;

        setError(
          err?.message ||
            'Gagal mengambil data akun guru dari server.'
        );

        setTeachers([]);
        setIsLoading(false);
      });

    // Subscribe to Supabase Realtime for live updates
    const unsubscribe =
      subscribeToTeachers(
        (liveTeachers) => {
          if (!isMounted) return;

          setTeachers(liveTeachers);
          setIsLoading(false);
        }
      );

    void fetchTeachersPasswordStatusMap().then((res) => {
      if (!isMounted) return;
      setPasswordSchemaReady(res.schemaReady);
      setPasswordStatusMap(res.statusMap);
    });

    return () => {
      isMounted = false;

      try {
        unsubSignals?.();
        unsubscribe?.();
      } catch (unsubscribeError) {
        console.warn(
          'Failed to unsubscribe teacher listener:',
          unsubscribeError
        );
      }
    };
  }, [isOpen]);

  // =====================================================
  // COUNTS
  //
  // IMPORTANT:
  // Semua Hook harus berada SEBELUM:
  // if (!isOpen) return null;
  // =====================================================

  const counts = useMemo(() => {
    let online = 0;
    let offline = 0;
    let neverLoggedIn = 0;
    let blocked = 0;

    teachers.forEach((t) => {
      const activeCount =
        t.activeSessions?.length || 0;

      const isBlocked =
        t.status === 'blocked';

      const hasLoggedIn = Boolean(
        t.lastLoginAt &&
          t.lastLoginAt.trim() !== ''
      );

      if (isBlocked) {
        blocked++;
      } else if (activeCount > 0) {
        online++;
      } else if (hasLoggedIn) {
        offline++;
      }

      if (!hasLoggedIn) {
        neverLoggedIn++;
      }
    });

    return {
      all: teachers.length,
      online,
      offline,
      neverLoggedIn,
      blocked,
    };
  }, [teachers]);

  // =====================================================
  // UNREGISTERED TEACHER SIGNALS (PENDING REGISTRATION)
  // =====================================================

  const pendingUnregistered = useMemo(() => {
    if (teachers.length === 0) return unregisteredSignals;
    return unregisteredSignals.filter((signal) => {
      const norm = signal.normalizedName || signal.name.toLowerCase().trim();
      const isAlreadyInTeachers = teachers.some((t) => {
        if (t.normalizedName === norm || t.name.toLowerCase().trim() === signal.name.toLowerCase().trim()) return true;
        if ((t.loginAliases || []).some((a) => a.toLowerCase().trim() === signal.name.toLowerCase().trim())) return true;
        return false;
      });
      return !isAlreadyInTeachers;
    });
  }, [unregisteredSignals, teachers]);

  const handleQuickRegisterUnregistered = async (signal: UnregisteredTeacherSignal) => {
    setError('');
    setSuccessMessage('');
    setIsProcessingUnregistered(signal.id);
    try {
      const newTeacher = await addTeacher({
        name: signal.name,
        roleTitle: signal.roleTitle || 'Guru SDIT',
        maxDevices: 2,
      });
      setTeachers((current) => [newTeacher, ...current.filter((t) => t.id !== newTeacher.id)]);
      await dismissUnregisteredTeacherSignal(signal.id);
      setSuccessMessage(`Guru "${signal.name}" berhasil masuk ke Daftar Akun Guru. Sesi perangkatnya bakal segera aktif.`);
    } catch (err: any) {
      console.error('Error adding unregistered teacher:', err);
      setError(err?.message || 'Gagal mendaftarkan guru.');
    } finally {
      setIsProcessingUnregistered(null);
    }
  };

  const handleLinkAliasToTeacher = async () => {
    if (!aliasTargetSignal || !selectedTeacherForAlias) return;
    setError('');
    setSuccessMessage('');
    setIsProcessingUnregistered(aliasTargetSignal.id);
    try {
      const targetTeacher = teachers.find((t) => t.id === selectedTeacherForAlias);
      if (!targetTeacher) return;
      const currentAliases = targetTeacher.loginAliases || [];
      if (!currentAliases.includes(aliasTargetSignal.name)) {
        const updated = [...currentAliases, aliasTargetSignal.name];
        await setTeacherLoginAliases(targetTeacher.id, updated);
        setTeachers((current) =>
          current.map((t) => (t.id === targetTeacher.id ? { ...t, loginAliases: updated } : t))
        );
      }
      await dismissUnregisteredTeacherSignal(aliasTargetSignal.id);
      setSuccessMessage(`Nama "${aliasTargetSignal.name}" berhasil dijadikan alias untuk ${targetTeacher.name}.`);
      setAliasTargetSignal(null);
      setSelectedTeacherForAlias('');
    } catch (err: any) {
      console.error('Error linking alias:', err);
      setError(err?.message || 'Gagal menambahkan alias.');
    } finally {
      setIsProcessingUnregistered(null);
    }
  };

  const handleDismissSignal = async (signalId: string) => {
    try {
      await dismissUnregisteredTeacherSignal(signalId);
    } catch (err) {
      console.warn('Failed to dismiss signal:', err);
    }
  };

  // =====================================================
  // FILTERED TEACHERS
  // =====================================================

  const filteredTeachers = useMemo(() => {
    const q = search
      .toLowerCase()
      .trim();

    return teachers.filter((t) => {
      const normalizedName =
        t.normalizedName ||
        t.name ||
        '';

      const roleTitle =
        t.roleTitle || '';

      const note =
        t.note || '';

      const aliasesText =
        (t.loginAliases || []).join(' ');

      const matchesSearch =
        !q ||
        t.name
          .toLowerCase()
          .includes(q) ||
        normalizedName
          .toLowerCase()
          .includes(q) ||
        roleTitle
          .toLowerCase()
          .includes(q) ||
        note
          .toLowerCase()
          .includes(q) ||
        aliasesText
          .toLowerCase()
          .includes(q) ||
        t.id
          .toLowerCase()
          .includes(q);

      if (!matchesSearch) {
        return false;
      }

      const activeCount =
        t.activeSessions?.length || 0;

      const isBlocked =
        t.status === 'blocked';

      const hasLoggedIn = Boolean(
        t.lastLoginAt &&
          t.lastLoginAt.trim() !== ''
      );

      if (
        filterStatus === 'online'
      ) {
        return (
          !isBlocked &&
          activeCount > 0
        );
      }

      if (
        filterStatus === 'offline'
      ) {
        return (
          !isBlocked &&
          activeCount === 0 &&
          hasLoggedIn
        );
      }

      if (
        filterStatus ===
        'never_logged_in'
      ) {
        return !hasLoggedIn;
      }

      if (
        filterStatus === 'blocked'
      ) {
        return isBlocked;
      }

      return true;
    });
  }, [
    teachers,
    search,
    filterStatus,
  ]);

  // =====================================================
  // TOTAL ACTIVE SESSIONS
  // =====================================================

  const totalActiveSessions =
    useMemo(() => {
      return teachers.reduce(
        (acc, t) =>
          acc +
          (t.activeSessions
            ?.length || 0),
        0
      );
    }, [teachers]);

  // =====================================================
  // CONDITIONAL RETURN
  //
  // This MUST be AFTER every Hook.
  // =====================================================

  if (!isOpen) {
    return null;
  }

  // =====================================================
  // ADD TEACHER
  // =====================================================

  const handleAddTeacher = async (
    e: React.FormEvent
  ) => {
    e.preventDefault();

    setError('');
    setSuccessMessage('');

    if (!name.trim()) {
      setError(
        'Nama guru wajib diisi.'
      );
      return;
    }

    try {
      await addTeacher({
        name: name.trim(),
        roleTitle:
          roleTitle.trim() ||
          'Guru SDIT AL FIKRI',
        maxDevices,
        note: note.trim(),
      });

      setSuccessMessage(
        `Guru "${name.trim()}" berhasil ditambahkan ke Daftar Akun Guru.`
      );

      setName('');
      setRoleTitle('');
      setNote('');
      setMaxDevices(2);
      setIsAdding(false);
    } catch (err: any) {
      console.error(
        'Error adding teacher:',
        err
      );

      setError(
        err?.message ||
          'Gagal menambahkan guru.'
      );
    }
  };

  // =====================================================
  // SAVE EDIT
  // =====================================================

  const handleSaveEdit = async (
    e: React.FormEvent
  ) => {
    e.preventDefault();

    if (!editingTeacher) {
      return;
    }

    setError('');
    setSuccessMessage('');

    if (!editName.trim()) {
      setError(
        'Nama guru tidak boleh kosong.'
      );
      return;
    }

    try {
      await updateTeacher(
        editingTeacher.id,
        {
          name: editName.trim(),
          roleTitle:
            editRoleTitle.trim(),
          maxDevices:
            editMaxDevices,
          note: editNote.trim(),
        }
      );

      await setTeacherLoginAliases(
        editingTeacher.id,
        editAliases
      );

      setSuccessMessage(
        `Data guru "${editName.trim()}" berhasil diperbarui.`
      );

      setEditingTeacher(null);
    } catch (err: any) {
      console.error(
        'Error updating teacher:',
        err
      );

      setError(
        err?.message ||
          'Gagal memperbarui data guru.'
      );
    }
  };

  // =====================================================
  // TOGGLE STATUS
  // =====================================================

  const handleToggleStatus = async (
    t: TeacherUser
  ) => {
    setError('');
    setSuccessMessage('');

    const nextStatus =
      t.status === 'active'
        ? 'blocked'
        : 'active';

    try {
      await toggleTeacherStatus(
        t.id,
        nextStatus
      );

      setSuccessMessage(
        nextStatus === 'blocked'
          ? `Akses ${t.name} dinonaktifkan (diblokir).`
          : `Akses ${t.name} diaktifkan kembali.`
      );
    } catch (err: any) {
      console.error(
        'Error toggling teacher status:',
        err
      );

      setError(
        err?.message ||
          'Gagal mengubah status akses.'
      );
    }
  };

  // =====================================================
  // KICK DEVICE
  // =====================================================

  const handleKickDevice = async (
    teacherId: string,
    deviceId: string
  ) => {
    if (!deviceId) {
      setError('ID perangkat tidak ditemukan. Sesi tidak dapat dicabut.');
      return;
    }

    const teacher = teachers.find((item) => item.id === teacherId);
    const session = teacher?.activeSessions?.find(
      (item) => item.deviceId === deviceId
    );

    setPendingConfirmation({
      type: 'kick',
      teacherId,
      deviceId,
      teacherName: teacher?.name || 'Guru',
      deviceName: session?.deviceName || 'Perangkat ini',
    });
  };

  const executeKickDevice = async (
    teacherId: string,
    deviceId: string
  ) => {
    setPendingConfirmation(null);
    setError('');
    setSuccessMessage('');
    setProcessingTeacherId(teacherId);
    setProcessingDeviceId(deviceId);

    try {
      await kickTeacherDevice(teacherId, deviceId);

      setTeachers((current) =>
        current.map((teacher) =>
          teacher.id === teacherId
            ? {
                ...teacher,
                activeSessions: (teacher.activeSessions || []).filter(
                  (session) => session.deviceId !== deviceId
                ),
              }
            : teacher
        )
      );

      setSuccessMessage('Sesi perangkat berhasil dicabut.');
    } catch (err: any) {
      setError(err?.message || 'Gagal mencabut sesi perangkat.');
    } finally {
      setProcessingTeacherId(null);
      setProcessingDeviceId(null);
    }
  };

  const refreshPasswordStatuses = async () => {
    setIsCheckingPasswordSchema(true);
    try {
      const res = await fetchTeachersPasswordStatusMap();
      setPasswordSchemaReady(res.schemaReady);
      setPasswordStatusMap(res.statusMap);
    } finally {
      setIsCheckingPasswordSchema(false);
    }
  };

  const executeResetPassword = async (t: TeacherUser) => {
    setPendingConfirmation(null);
    setError('');
    setSuccessMessage('');
    setProcessingTeacherId(t.id);

    try {
      const res = await resetTeacherPortalPassword(t.id);
      if (!res.success) {
        if (res.schemaMissing) {
          setPasswordSchemaReady(false);
        }
        setError(res.message);
        return;
      }

      setPasswordStatusMap((prev) => ({
        ...prev,
        [t.id]: { hasPassword: false, passwordUpdatedAt: null },
      }));
      setTeachers((prev) =>
        prev.map((item) =>
          item.id === t.id ? { ...item, activeSessions: [] } : item
        )
      );
      setSuccessMessage(res.message);
    } catch (err: any) {
      setError(err?.message || 'Gagal mereset password guru.');
    } finally {
      setProcessingTeacherId(null);
    }
  };

  // =====================================================
  // DELETE TEACHER
  // =====================================================

  const handleDeleteTeacher = async (
    t: TeacherUser
  ) => {
    setPendingConfirmation({
      type: 'delete',
      teacher: t,
    });
  };

  const executeDeleteTeacher = async (t: TeacherUser) => {
    setPendingConfirmation(null);
    setError('');
    setSuccessMessage('');
    setProcessingTeacherId(t.id);

    try {
      await deleteTeacher(t.id);

      setTeachers((current) =>
        current.filter((teacher) => teacher.id !== t.id)
      );

      if (expandedTeacherId === t.id) {
        setExpandedTeacherId(null);
      }

      if (editingTeacher?.id === t.id) {
        setEditingTeacher(null);
      }

      setSuccessMessage(`Guru "${t.name}" berhasil dihapus.`);
    } catch (err: any) {
      console.error('Error deleting teacher:', err);
      setError(err?.message || 'Gagal menghapus guru.');
    } finally {
      setProcessingTeacherId(null);
    }
  };

  // =====================================================
  // DEVICE ICON
  // =====================================================

  const getDeviceIcon = (
    session: TeacherDeviceSession
  ) => {
    const type =
      session.deviceType
        ?.toLowerCase() || '';

    const deviceName =
      (
        session.deviceName || ''
      ).toLowerCase();

    if (
      type === 'mobile' ||
      deviceName.includes(
        'phone'
      ) ||
      deviceName.includes(
        'android'
      ) ||
      deviceName.includes('ios')
    ) {
      return (
        <Smartphone className="w-3.5 h-3.5 text-sky-600 flex-shrink-0" />
      );
    }

    if (
      type === 'tablet' ||
      deviceName.includes(
        'ipad'
      ) ||
      deviceName.includes(
        'tablet'
      )
    ) {
      return (
        <Tablet className="w-3.5 h-3.5 text-indigo-600 flex-shrink-0" />
      );
    }

    return (
      <Laptop className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
    );
  };

  // =====================================================
  // DEVICE LABEL
  // =====================================================

  const getDeviceLabel = (
    session: TeacherDeviceSession
  ) => {
    const type =
      session.deviceType
        ?.toLowerCase() || '';

    if (type === 'mobile') {
      return 'HP / Smartphone';
    }

    if (type === 'tablet') {
      return 'Tablet / iPad';
    }

    if (type === 'desktop') {
      return 'Laptop / PC';
    }

    return 'Perangkat';
  };

  // =====================================================
  // ALIAS LOGIN HELPERS
  // =====================================================

  const addEditAlias = () => {
    const value = newAlias.trim();

    if (!value) return;

    const normalized = value.toLowerCase().replace(/\s+/g, ' ');
    const exists = editAliases.some(
      (alias) => alias.trim().toLowerCase().replace(/\s+/g, ' ') === normalized
    );

    if (exists) {
      setError(`Alias "${value}" sudah ada pada guru ini.`);
      return;
    }

    setEditAliases((current) => [...current, value]);
    setNewAlias('');
    setError('');
  };

  const removeEditAlias = (aliasToRemove: string) => {
    setEditAliases((current) =>
      current.filter((alias) => alias !== aliasToRemove)
    );
  };

  // =====================================================
  // RENDER
  // =====================================================

  return (
    <div className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-none sm:backdrop-blur-sm animate-fade-in text-slate-900">
      <div className="relative w-full sm:max-w-5xl bg-white border-0 sm:border sm:border-slate-200 rounded-none sm:rounded-2xl shadow-2xl flex flex-col h-[100dvh] sm:h-auto sm:max-h-[92dvh] overflow-hidden">

        {/* =================================================
            HEADER (SHRINK-0)
        ================================================= */}

        <div className="relative flex items-start sm:items-center justify-between gap-3 px-4 sm:px-6 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3.5 sm:py-4 border-b border-slate-200 bg-white shrink-0">
          <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center flex-shrink-0">
              <Users className="w-5 h-5" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-emerald-700 mb-0.5">
                <span>Daftar Akun Guru SDIT AL FIKRI</span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="inline-flex items-center gap-1 text-cyan-700">
                  <Radio className="w-3 h-3 text-cyan-600 flex-shrink-0" />
                  <span>Pembaruan Otomatis</span>
                </span>
              </div>

              <h2 className="text-base sm:text-xl font-bold text-slate-900 leading-tight break-words">
                Kelola Akun &amp; Perangkat Aktif Guru
              </h2>

              <p className="hidden sm:block text-xs text-slate-500 mt-0.5 max-w-3xl leading-5">
                Atur nama login guru, nama panggilan, status aktif, reset password, dan daftar perangkat yang sedang dipakai di sini.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel akun guru"
            className="w-10 h-10 sm:w-9 sm:h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 border border-slate-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* =================================================
            SCROLLABLE BODY
        ================================================= */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">

        {/* =================================================
            QUICK STATS
        ================================================= */}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">

          {/* TOTAL GURU */}
          <button
            type="button"
            onClick={() => setFilterStatus('all')}
            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
              filterStatus === 'all'
                ? 'bg-indigo-50/70 border-indigo-400 ring-1 ring-indigo-300 shadow-sm'
                : 'bg-slate-50/80 border-slate-200 hover:border-slate-300 hover:bg-white'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center flex-shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">
                  Total Guru
                </p>
                <p className="text-base font-bold text-slate-900">
                  {teachers.length}
                </p>
              </div>
            </div>
          </button>

          {/* ONLINE */}
          <button
            type="button"
            onClick={() =>
              setFilterStatus(filterStatus === 'online' ? 'all' : 'online')
            }
            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
              filterStatus === 'online'
                ? 'bg-emerald-50/70 border-emerald-400 ring-1 ring-emerald-300 shadow-sm'
                : 'bg-slate-50/80 border-slate-200 hover:border-slate-300 hover:bg-white'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center flex-shrink-0">
                <UserCheck className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">
                  Guru Aktif (Online)
                </p>
                <p className="text-base font-bold text-emerald-700">
                  {counts.online}
                </p>
              </div>
            </div>
          </button>

          {/* SESI TERHUBUNG */}
          <button
            type="button"
            onClick={() => setFilterStatus('all')}
            className="p-3 rounded-xl border text-left transition-all cursor-pointer bg-slate-50/80 border-slate-200 hover:border-slate-300 hover:bg-white"
            title="Menampilkan semua guru yang memiliki sesi aktif"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-cyan-100 text-cyan-700 flex items-center justify-center flex-shrink-0">
                <Laptop className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">
                  Sesi Terhubung
                </p>
                <p className="text-base font-bold text-cyan-700">
                  {totalActiveSessions} Perangkat
                </p>
              </div>
            </div>
          </button>

          {/* BLOCKED */}
          <button
            type="button"
            onClick={() =>
              setFilterStatus(filterStatus === 'blocked' ? 'all' : 'blocked')
            }
            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
              filterStatus === 'blocked'
                ? 'bg-rose-50/70 border-rose-400 ring-1 ring-rose-300 shadow-sm'
                : 'bg-slate-50/80 border-slate-200 hover:border-slate-300 hover:bg-white'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center flex-shrink-0">
                <UserX className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">
                  Diblokir
                </p>
                <p className="text-base font-bold text-rose-700">
                  {counts.blocked}
                </p>
              </div>
            </div>
          </button>

        </div>

        {/* =================================================
            NOTIFICATIONS
        ================================================= */}

        {error && (
          <div className="p-3 mb-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError('')}
              className="ml-auto text-rose-500 hover:text-rose-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {successMessage && (
          <div className="p-3 mb-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>{successMessage}</span>
            <button
              type="button"
              onClick={() => setSuccessMessage('')}
              className="ml-auto text-emerald-600 hover:text-emerald-900 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* =================================================
            SQL 013 PASSWORD SYSTEM NOTICE (IF NOT APPLIED YET)
        ================================================= */}
        {!passwordSchemaReady && (
          <div className="mb-4 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-slate-800 space-y-2.5 animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 border border-rose-200 flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-bold text-rose-950">
                    Skrip SQL Password Guru (013) Belum Dijalankan di Supabase
                  </h4>
                  <p className="text-[11px] text-rose-900/90 mt-0.5 leading-relaxed">
                    Salin SQL ini lalu jalankan 1 kali di <strong>SQL Editor Supabase</strong> agar seluruh guru wajib membuat password pribadi dan Admin bisa mereset password guru dari sini.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (typeof navigator !== 'undefined' && navigator.clipboard) {
                      void navigator.clipboard.writeText(TEACHER_PORTAL_PASSWORD_SQL);
                      setCopiedPortalSql(true);
                      setTimeout(() => setCopiedPortalSql(false), 2500);
                    }
                  }}
                  className="h-9 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedPortalSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedPortalSql ? 'SQL 013 Tersalin' : 'Salin SQL Password (013)'}</span>
                </button>

                <button
                  type="button"
                  disabled={isCheckingPasswordSchema}
                  onClick={() => void refreshPasswordStatuses()}
                  className="h-9 px-3 rounded-xl bg-white hover:bg-slate-50 border border-rose-200 text-rose-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCheckingPasswordSchema ? 'animate-spin' : ''}`} />
                  <span>Cek Ulang</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =================================================
            UNREGISTERED TEACHERS DETECTED ALERT BANNER
        ================================================= */}
        {pendingUnregistered.length > 0 && (
          <div className="mb-4 p-4 rounded-2xl bg-amber-50/90 border border-amber-200 text-slate-800 space-y-3 animate-fade-in">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
                  <AlertCircle className="w-4 h-4 text-amber-600" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2 flex-wrap">
                    <span>Ada Guru Aktif yang Belum Terdaftar</span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">
                      {pendingUnregistered.length} Guru
                    </span>
                  </h4>
                  <p className="text-[11px] text-amber-800">
                    Nama berikut terdeteksi sempat dipakai login tapi belum ada di Daftar Akun Guru. Daftarkan supaya perangkatnya tercatat rapi.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
              {pendingUnregistered.map((signal) => (
                <div
                  key={signal.id}
                  className="bg-white border border-amber-200 rounded-xl p-3 flex flex-col justify-between gap-2.5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-slate-900">{signal.name}</span>
                        <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 text-[10px] font-semibold border border-amber-200">
                          {signal.roleTitle || 'Guru SDIT'}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        Perangkat: {signal.deviceInfo || 'Browser Mobile/Desktop'}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDismissSignal(signal.id)}
                      className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
                      title="Sembunyikan pemberitahuan"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      disabled={isProcessingUnregistered === signal.id}
                      onClick={() => handleQuickRegisterUnregistered(signal)}
                      className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm transition-all disabled:opacity-50 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isProcessingUnregistered === signal.id ? 'Mendaftarkan...' : 'Daftarkan Akun Guru'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isProcessingUnregistered === signal.id}
                      onClick={() => {
                        setAliasTargetSignal(signal);
                        setSelectedTeacherForAlias(teachers[0]?.id || '');
                      }}
                      className="py-1.5 px-2.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer"
                      title="Jadikan nama ini sebagai alias dari guru yang sudah terdaftar"
                    >
                      <span>+ Alias</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Modal Link Alias */}
            {aliasTargetSignal && (
              <div className="p-3 bg-white border border-indigo-200 rounded-xl space-y-2 mt-2 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-700">
                    Jadikan &quot;{aliasTargetSignal.name}&quot; sebagai alias untuk guru:
                  </span>
                  <button
                    type="button"
                    onClick={() => setAliasTargetSignal(null)}
                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={selectedTeacherForAlias}
                    onChange={(e) => setSelectedTeacherForAlias(e.target.value)}
                    className="flex-1 bg-white border border-slate-300 text-slate-900 text-xs rounded-lg p-2 focus:outline-none focus:border-indigo-500"
                  >
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.roleTitle || 'Guru'})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleLinkAliasToTeacher}
                    disabled={!selectedTeacherForAlias || isProcessingUnregistered === aliasTargetSignal.id}
                    className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-all cursor-pointer disabled:opacity-50"
                  >
                    Simpan Alias
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* =================================================
            SEARCH & ADD
        ================================================= */}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, alias, ID guru, jabatan, atau catatan..."
              className="w-full min-h-[42px] bg-white border border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 rounded-xl pl-10 pr-4 py-2 text-base sm:text-xs text-slate-900 placeholder-slate-400 focus:outline-none transition-all"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (typeof navigator !== 'undefined' && navigator.clipboard) {
                  void navigator.clipboard.writeText(TEACHER_PORTAL_PASSWORD_SQL);
                  setCopiedPortalSql(true);
                  setTimeout(() => setCopiedPortalSql(false), 2500);
                }
              }}
              className="min-h-[42px] px-3 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-semibold text-xs rounded-xl inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
              title="Salin skrip SQL Password Guru (013) versi terbaru untuk Supabase SQL Editor"
            >
              {copiedPortalSql ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedPortalSql ? 'SQL 013 Tersalin' : 'Salin SQL 013'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsAdding(!isAdding);
                setEditingTeacher(null);
              }}
              className="w-full sm:w-auto min-h-[42px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{isAdding ? 'Tutup Form' : 'Tambah Guru Baru'}</span>
            </button>
          </div>
        </div>

        {/* =================================================
            FILTER PILLS
        ================================================= */}

        <div className="flex items-center gap-2 overflow-x-auto sm:flex-wrap sm:overflow-visible pb-1 sm:pb-0">
          <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 mr-1 flex-shrink-0">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <span className="hidden sm:inline">Filter:</span>
          </div>

          <button
            type="button"
            onClick={() => setFilterStatus('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              filterStatus === 'all'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Semua</span>
            <span
              className={`px-1.5 py-0.5 text-[10px] rounded-full font-bold ${
                filterStatus === 'all'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {counts.all}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus('online')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              filterStatus === 'online'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-slate-50 text-emerald-700 hover:bg-emerald-50 border border-slate-200'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${filterStatus === 'online' ? 'bg-white' : 'bg-emerald-500'}`} />
            <span>Sesi Aktif (Online)</span>
            <span
              className={`px-1.5 py-0.5 text-[10px] rounded-full font-bold ${
                filterStatus === 'online'
                  ? 'bg-white/20 text-white'
                  : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {counts.online}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus('offline')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              filterStatus === 'offline'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-50 text-indigo-700 hover:bg-indigo-50 border border-slate-200'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Pernah Login (Offline)</span>
            <span
              className={`px-1.5 py-0.5 text-[10px] rounded-full font-bold ${
                filterStatus === 'offline'
                  ? 'bg-white/20 text-white'
                  : 'bg-indigo-100 text-indigo-700'
              }`}
            >
              {counts.offline}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus('never_logged_in')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              filterStatus === 'never_logged_in'
                ? 'bg-amber-500 text-white shadow-sm'
                : 'bg-slate-50 text-amber-700 hover:bg-amber-50 border border-slate-200'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Belum Pernah Login</span>
            <span
              className={`px-1.5 py-0.5 text-[10px] rounded-full font-bold ${
                filterStatus === 'never_logged_in'
                  ? 'bg-white/20 text-white'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {counts.neverLoggedIn}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus('blocked')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              filterStatus === 'blocked'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-slate-50 text-rose-700 hover:bg-rose-50 border border-slate-200'
            }`}
          >
            <UserX className="w-3.5 h-3.5" />
            <span>Diblokir</span>
            <span
              className={`px-1.5 py-0.5 text-[10px] rounded-full font-bold ${
                filterStatus === 'blocked'
                  ? 'bg-white/20 text-white'
                  : 'bg-rose-100 text-rose-700'
              }`}
            >
              {counts.blocked}
            </span>
          </button>
        </div>

        {/* =================================================
            FORM TAMBAH GURU
        ================================================= */}

        {isAdding && (
          <form
            onSubmit={handleAddTeacher}
            className="p-4 sm:p-5 mb-5 rounded-2xl bg-emerald-50/40 border border-emerald-200 space-y-3 animate-fade-in"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-emerald-700 uppercase tracking-wider">
                Tambah Akun Guru Baru
              </h3>
              <button
                type="button"
                onClick={() => setIsAdding(false)}
                className="text-slate-400 hover:text-slate-700 text-xs cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Nama Lengkap / Panggilan Guru *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Bu Rini / Pak Megi / Rini"
                  className="w-full bg-white border border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Peran / Jabatan / Kelas
                </label>
                <input
                  type="text"
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                  placeholder="Contoh: Guru Kelas 5 / Guru PAI"
                  className="w-full bg-white border border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Maksimal Kuota Perangkat
                </label>
                <select
                  value={maxDevices}
                  onChange={(e) => setMaxDevices(Number(e.target.value))}
                  className="w-full bg-white border border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none"
                >
                  <option value={1}>1 Perangkat (Hanya 1 HP atau 1 Laptop)</option>
                  <option value={2}>2 Perangkat (Rekomendasi: 1 Laptop + 1 HP)</option>
                  <option value={3}>3 Perangkat</option>
                  <option value={5}>5 Perangkat (Fleksibel)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Catatan / Keterangan (Opsional)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Contoh: Koordinator Level 3"
                  className="w-full bg-white border border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsAdding(false)}
                className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl shadow-sm transition-all cursor-pointer"
              >
                Simpan Guru
              </button>
            </div>
          </form>
        )}

        {/* =================================================
            FORM EDIT GURU
        ================================================= */}

        {editingTeacher && (
          <form
            onSubmit={handleSaveEdit}
            className="p-4 sm:p-5 mb-5 rounded-2xl bg-amber-50/40 border border-amber-200 space-y-3 animate-fade-in"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-amber-800 uppercase tracking-wider">
                Edit Data Guru: {editingTeacher.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingTeacher(null)}
                className="text-slate-400 hover:text-slate-700 text-xs cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Nama Guru *
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full bg-white border border-slate-300 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/15 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Peran / Jabatan / Kelas
                </label>
                <input
                  type="text"
                  value={editRoleTitle}
                  onChange={(e) => setEditRoleTitle(e.target.value)}
                  className="w-full bg-white border border-slate-300 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/15 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Maksimal Kuota Perangkat
                </label>
                <select
                  value={editMaxDevices}
                  onChange={(e) => setEditMaxDevices(Number(e.target.value))}
                  className="w-full bg-white border border-slate-300 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/15 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none"
                >
                  <option value={1}>1 Perangkat</option>
                  <option value={2}>2 Perangkat</option>
                  <option value={3}>3 Perangkat</option>
                  <option value={5}>5 Perangkat</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Catatan / Keterangan
                </label>
                <input
                  type="text"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  className="w-full bg-white border border-slate-300 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/15 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none"
                />
              </div>
            </div>

            <div className="rounded-xl border border-cyan-200 bg-white p-3.5 sm:p-4">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 mb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-cyan-800 uppercase tracking-wider">Alias Login Guru</span>
                    <span className="px-1.5 py-0.5 rounded-md bg-cyan-50 border border-cyan-200 text-[11px] font-bold text-cyan-700">LOGIN</span>
                  </div>
                  <p className="text-[11px] leading-4 text-slate-500 mt-1">
                    Alias hanya menjadi nama panggilan saat login. Semua alias tetap mengarah ke ID guru yang sama.
                  </p>
                </div>
                <div className="text-[10px] text-slate-500 shrink-0">
                  ID: <span className="text-slate-700 font-mono">{editingTeacher.id}</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 min-h-7 mb-3">
                {editAliases.length > 0 ? (
                  editAliases.map((alias) => (
                    <span
                      key={alias}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-50 border border-cyan-200 text-[11px] font-medium text-cyan-800"
                    >
                      {alias}
                      <button
                        type="button"
                        onClick={() => removeEditAlias(alias)}
                        className="text-cyan-500 hover:text-rose-600 transition-colors cursor-pointer"
                        aria-label={`Hapus alias ${alias}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))
                ) : (
                  <span className="text-[11px] text-slate-400 py-1">Belum ada alias login.</span>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newAlias}
                  onChange={(e) => setNewAlias(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addEditAlias();
                    }
                  }}
                  placeholder="Contoh: Mae / Bu Mae"
                  className="flex-1 min-w-0 bg-white border border-slate-300 focus:border-cyan-500 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addEditAlias}
                  className="px-4 py-2 bg-cyan-50 hover:bg-cyan-100 text-cyan-700 border border-cyan-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 inline mr-1" /> Tambah Alias
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingTeacher(null)}
                className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white font-semibold text-xs rounded-xl shadow-sm transition-all cursor-pointer"
              >
                Simpan Perubahan
              </button>
            </div>
          </form>
        )}

        {/* =================================================
            TEACHER LIST
        ================================================= */}

        {isLoading ? (
          <div className="py-14 text-center text-slate-500 text-xs flex-1 flex flex-col items-center justify-center">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
            <span>Menghubungkan ke basis data guru...</span>
          </div>
        ) : filteredTeachers.length === 0 ? (
          <div className="py-12 text-center bg-slate-50 rounded-2xl border border-slate-200 text-slate-500 text-xs flex-1 flex flex-col items-center justify-center p-6">
            <Users className="w-8 h-8 mx-auto mb-2 text-slate-400" />

            {search ? (
              <p>
                Tidak ada data guru yang cocok dengan kata kunci &quot;{search}&quot;.
              </p>
            ) : filterStatus === 'online' ? (
              <p>Tidak ada guru dengan sesi aktif / online saat ini.</p>
            ) : filterStatus === 'offline' ? (
              <p>Tidak ada guru yang sedang offline.</p>
            ) : filterStatus === 'never_logged_in' ? (
              <p>Semua guru yang terdaftar sudah pernah masuk ke portal minimal 1 kali.</p>
            ) : filterStatus === 'blocked' ? (
              <p>Tidak ada akun guru yang sedang diblokir.</p>
            ) : (
              <p>Belum ada data guru terdaftar.</p>
            )}

            {(filterStatus !== 'all' || search) && (
              <button
                type="button"
                onClick={() => {
                  setFilterStatus('all');
                  setSearch('');
                }}
                className="mt-3 px-3.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Reset Filter &amp; Pencarian
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredTeachers.map((t) => {
              const activeCount = t.activeSessions?.length || 0;
              const isExpanded = expandedTeacherId === t.id;
              const isBlocked = t.status === 'blocked';

              return (
                <div
                  key={t.id}
                  className={`relative flex flex-col justify-between p-4 rounded-2xl border transition-all duration-200 ${
                    isBlocked
                      ? 'bg-rose-50/40 border-rose-200'
                      : activeCount > 0
                      ? 'bg-emerald-50/35 border-emerald-200 shadow-sm'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {/* CARD HEADER */}
                  <div>
                    <div className="flex items-start justify-between gap-2.5 mb-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 font-bold text-xs ${
                            isBlocked
                              ? 'bg-rose-100 text-rose-700 border border-rose-200'
                              : activeCount > 0
                              ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}
                        >
                          {(t.name || '??').slice(0, 2).toUpperCase()}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h4 className="text-sm font-bold text-slate-900 truncate max-w-[150px] sm:max-w-[180px]">
                              {t.name}
                            </h4>

                            {isBlocked ? (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200 font-semibold">
                                Diblokir
                              </span>
                            ) : activeCount > 0 ? (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 font-semibold flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                                Online
                              </span>
                            ) : (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 font-medium">
                                Offline
                              </span>
                            )}
                          </div>

                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {t.roleTitle || 'Guru SDIT AL FIKRI'}
                          </p>

                          <div className="text-[11px] text-slate-400 font-mono mt-0.5 truncate">
                            ID: {t.id}
                          </div>
                        </div>
                      </div>

                      {/* ACTIONS */}
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {onPreviewTeacher && !isBlocked && (
                          <button
                            type="button"
                            onClick={() => {
                              onPreviewTeacher(t);
                              onClose();
                            }}
                            title="Preview e-Rapor sebagai guru ini"
                            className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center bg-violet-50 hover:bg-violet-100 text-violet-700 rounded-lg border border-violet-200 transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setEditingTeacher(t);
                            setEditName(t.name);
                            setEditRoleTitle(t.roleTitle || '');
                            setEditMaxDevices(t.maxDevices || 2);
                            setEditNote(t.note || '');
                            setEditAliases(
                              Array.isArray(t.loginAliases) ? [...t.loginAliases] : []
                            );
                            setNewAlias('');
                            setIsAdding(false);
                          }}
                          title="Edit guru"
                          className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center bg-slate-50 hover:bg-amber-50 text-slate-600 hover:text-amber-700 rounded-lg border border-slate-200 hover:border-amber-200 transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setPendingConfirmation({
                              type: 'reset_password',
                              teacher: t,
                            })
                          }
                          disabled={processingTeacherId === t.id}
                          title="Reset password guru (guru wajib buat password baru)"
                          className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center bg-slate-50 hover:bg-sky-50 text-slate-600 hover:text-sky-700 rounded-lg border border-slate-200 hover:border-sky-200 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleStatus(t)}
                          title={isBlocked ? 'Buka Blokir' : 'Blokir Akses'}
                          className={`w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                            isBlocked
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-slate-50 hover:bg-rose-50 text-slate-600 hover:text-rose-700 border-slate-200 hover:border-rose-200'
                          }`}
                        >
                          {isBlocked ? (
                            <Unlock className="w-3.5 h-3.5" />
                          ) : (
                            <Lock className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteTeacher(t)}
                          disabled={processingTeacherId === t.id}
                          title="Hapus guru"
                          className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center bg-slate-50 hover:bg-rose-50 text-slate-600 hover:text-rose-700 rounded-lg border border-slate-200 hover:border-rose-200 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {processingTeacherId === t.id ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* METADATA */}
                    <div className="flex items-center gap-2 flex-wrap text-[11px] mb-2 text-slate-600">
                      <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 border border-slate-200">
                        <Laptop className="w-3 h-3 text-cyan-600" />
                        <span>
                          Perangkat:{' '}
                          <strong
                            className={
                              activeCount >= t.maxDevices
                                ? 'text-amber-700'
                                : 'text-slate-900'
                            }
                          >
                            {activeCount}/{t.maxDevices}
                          </strong>
                        </span>
                      </div>

                      {t.lastLoginAt ? (
                        <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 border border-slate-200">
                          <Clock className="w-3 h-3 text-slate-500" />
                          <span>
                            {new Date(t.lastLoginAt).toLocaleDateString('id-ID')}
                          </span>
                        </div>
                      ) : (
                        <div className="px-2 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-500">
                          Belum pernah login
                        </div>
                      )}

                      {passwordSchemaReady && (
                        <div
                          className={`flex items-center gap-1 px-2 py-0.5 rounded-lg border ${
                            passwordStatusMap[t.id]?.hasPassword
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-amber-50 border-amber-200 text-amber-800'
                          }`}
                        >
                          <KeyRound className="w-3 h-3 shrink-0" />
                          <span className="font-semibold">
                            {passwordStatusMap[t.id]?.hasPassword
                              ? 'Password Aktif'
                              : 'Belum Ada Password'}
                          </span>
                        </div>
                      )}

                      {t.note && (
                        <span className="text-[10.5px] text-slate-500 italic truncate max-w-[160px]">
                          • {t.note}
                        </span>
                      )}
                    </div>

                    {(t.loginAliases?.length || 0) > 0 && (
                      <div className="flex items-start gap-1.5 text-[10px] mb-2">
                        <span className="text-slate-500 shrink-0 pt-0.5">Alias:</span>
                        <div className="flex flex-wrap gap-1">
                          {t.loginAliases?.slice(0, 4).map((alias) => (
                            <span
                              key={alias}
                              className="px-1.5 py-0.5 rounded-md bg-cyan-50 border border-cyan-200 text-cyan-800 font-medium"
                            >
                              {alias}
                            </span>
                          ))}
                          {(t.loginAliases?.length || 0) > 4 && (
                            <span className="px-1.5 py-0.5 text-slate-500">
                              +{(t.loginAliases?.length || 0) - 4}
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* SESSION AREA */}
                  <div className="mt-2 pt-2.5 border-t border-slate-200/80">
                    {activeCount > 0 ? (
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wide">
                            {activeCount} Perangkat Terhubung
                          </span>

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedTeacherId(isExpanded ? null : t.id)
                            }
                            className="text-[10.5px] font-semibold text-cyan-700 hover:text-cyan-900 underline cursor-pointer"
                          >
                            {isExpanded ? 'Tutup Detail' : 'Kelola Sesi'}
                          </button>
                        </div>

                        {!isExpanded && (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {t.activeSessions?.map((s, idx) => (
                              <div
                                key={s.deviceId || `${t.id}-device-${idx}`}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] text-slate-700"
                                title={`${s.deviceName || 'Perangkat'} (${s.browser || 'Browser'})`}
                              >
                                {getDeviceIcon(s)}
                                <span className="truncate max-w-[130px]">
                                  {s.deviceName || getDeviceLabel(s)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {isExpanded && (
                          <div className="space-y-1.5 mt-2 animate-fade-in">
                            {t.activeSessions?.map((s, idx) => (
                              <div
                                key={s.deviceId || `${t.id}-expanded-${idx}`}
                                className="flex items-center justify-between p-2 rounded-xl bg-white border border-slate-200 text-[11px]"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <div className="w-6 h-6 rounded-lg bg-slate-100 flex items-center justify-center flex-shrink-0">
                                    {getDeviceIcon(s)}
                                  </div>

                                  <div className="min-w-0">
                                    <p className="font-semibold text-slate-800 truncate">
                                      {s.deviceName || getDeviceLabel(s)}
                                    </p>
                                    <p className="text-[10px] text-slate-500 truncate">
                                      {s.browser || 'Browser'} •{' '}
                                      {s.lastActiveAt
                                        ? new Date(s.lastActiveAt).toLocaleTimeString('id-ID', {
                                            hour: '2-digit',
                                            minute: '2-digit',
                                          })
                                        : '--:--'}
                                    </p>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleKickDevice(t.id, s.deviceId)}
                                  disabled={
                                    processingTeacherId === t.id &&
                                    processingDeviceId === s.deviceId
                                  }
                                  className="px-2 py-1 text-[10px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg transition-colors cursor-pointer flex-shrink-0 ml-2 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  {processingTeacherId === t.id &&
                                  processingDeviceId === s.deviceId ? (
                                    <RefreshCw className="w-3 h-3 animate-spin" />
                                  ) : (
                                    'Cabut'
                                  )}
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between text-[11px] text-slate-400 py-0.5">
                        <span>Tidak ada sesi aktif</span>
                        <span className="text-[10px] text-slate-500">
                          Kuota: {t.maxDevices} device
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* =================================================
            CUSTOM CONFIRMATION MODAL
        ================================================= */}

        {pendingConfirmation && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 backdrop-blur-sm p-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                setPendingConfirmation(null);
              }
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="teacher-confirm-title"
              className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl p-5"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center flex-shrink-0">
                  <AlertCircle className="w-5 h-5 text-rose-600" />
                </div>

                <div className="min-w-0 flex-1">
                  <h3
                    id="teacher-confirm-title"
                    className="text-sm font-bold text-slate-900"
                  >
                    {pendingConfirmation.type === 'delete'
                      ? 'Hapus data guru?'
                      : pendingConfirmation.type === 'reset_password'
                      ? 'Reset password guru?'
                      : 'Cabut sesi perangkat?'}
                  </h3>

                  <p className="mt-1 text-xs leading-5 text-slate-600">
                    {pendingConfirmation.type === 'delete'
                      ? `Akun guru "${pendingConfirmation.teacher.name}" akan dihapus dari Daftar Akun Guru.`
                      : pendingConfirmation.type === 'reset_password'
                      ? `Password pribadi milik "${pendingConfirmation.teacher.name}" akan dihapus dan seluruh sesi aktifnya diputus. Guru tersebut wajib membuat password baru saat masuk portal.`
                      : `Sesi ${pendingConfirmation.deviceName} milik ${pendingConfirmation.teacherName} akan dicabut.`}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingConfirmation(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Batal
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (pendingConfirmation.type === 'delete') {
                      void executeDeleteTeacher(pendingConfirmation.teacher);
                    } else if (pendingConfirmation.type === 'reset_password') {
                      void executeResetPassword(pendingConfirmation.teacher);
                    } else {
                      void executeKickDevice(
                        pendingConfirmation.teacherId,
                        pendingConfirmation.deviceId
                      );
                    }
                  }}
                  className={`px-4 py-2 rounded-xl text-white text-xs font-semibold transition-colors cursor-pointer ${
                    pendingConfirmation.type === 'reset_password'
                      ? 'bg-sky-600 hover:bg-sky-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {pendingConfirmation.type === 'delete'
                    ? 'Ya, Hapus'
                    : pendingConfirmation.type === 'reset_password'
                    ? 'Ya, Reset Password'
                    : 'Ya, Cabut Sesi'}
                </button>
              </div>
            </div>
          </div>
        )}

        </div>

        {/* =================================================
            FOOTER (SHRINK-0)
        ================================================= */}

        <div className="px-4 sm:px-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-slate-200 bg-slate-50/90 flex items-center justify-between gap-2 text-xs text-slate-500 shrink-0">
          <div className="flex items-center gap-2 tabular-nums">
            <span>
              Total: <strong className="text-slate-900">{teachers.length}</strong> Guru
            </span>
            <span>•</span>
            <span>
              <strong className="text-emerald-700">{totalActiveSessions}</strong> Sesi Aktif
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 sm:px-5 py-2 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold rounded-xl transition-colors cursor-pointer"
          >
            Tutup Panel
          </button>
        </div>

      </div>
    </div>
  );
};