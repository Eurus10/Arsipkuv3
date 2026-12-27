import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Send,
  Trash2,
  MessageSquare,
  ShieldCheck,
  Clock,
  Check,
  AlertCircle,
  CheckCircle2,
  Eraser,
} from 'lucide-react';
import {
  AnalysisSubmissionItem,
  SubmissionChatMessage,
} from '../../types/analysisSubmissionTypes';
import {
  sendSubmissionChatMessage,
  deleteSubmissionChatMessage,
  clearSubmissionChatMessages,
} from '../../services/analysisSubmissionService';
import { getActiveTeacherSession } from '../../services/teacherStorage';

interface AnalysisSubmissionChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  submission: AnalysisSubmissionItem | null;
  currentUserRole: 'admin' | 'guru';
  currentUserName: string;
}

/**
 * Ringkas log sistem panjang menjadi info centang singkat & rapi
 * (termasuk pesan lama yang sudah tersimpan di database).
 */
function formatCompactSystemLog(text: string): {
  label: string;
  tone: 'print' | 'approved' | 'revision' | 'neutral';
} {
  const raw = (text || '').trim();
  const lower = raw.toLowerCase();

  // Tangkap nama mapel jika ada pola "mapel X (Kelas)" atau "mapel X:"
  const mapelMatch = raw.match(/mapel\s+([^(:\n]+?)(?:\s*\(|\s*:|\.)/i);
  const mapelName = mapelMatch ? mapelMatch[1].trim() : '';

  if (
    lower.includes('selesai dicetak') ||
    lower.includes('telah dicetak') ||
    lower.includes('telah di-print') ||
    lower.includes('sudah diprint') ||
    lower.includes('dicetak fisik')
  ) {
    return {
      label: mapelName ? `${mapelName} · Sudah diprint` : 'Sudah diprint',
      tone: 'print',
    };
  }

  if (lower.includes('disetujui') || lower.includes('menyetujui')) {
    return {
      label: mapelName ? `${mapelName} · Disetujui` : 'Disetujui',
      tone: 'approved',
    };
  }

  if (lower.includes('revisi')) {
    const noteMatch = raw.match(/Catatan:\s*"([^"]+)"/i);
    if (noteMatch) {
      return {
        label: `${mapelName ? `${mapelName}: ` : ''}${noteMatch[1]}`,
        tone: 'revision',
      };
    }
    return {
      label: mapelName ? `${mapelName} · Perlu revisi` : 'Perlu revisi',
      tone: 'revision',
    };
  }

  if (lower.includes('antrean menunggu') || lower.includes('status antrean')) {
    return {
      label: mapelName ? `${mapelName} · Menunggu` : 'Menunggu dicek',
      tone: 'neutral',
    };
  }

  return { label: raw, tone: 'neutral' };
}

function getShortName(name: string): string {
  const clean = (name || '').trim();
  if (!clean) return 'Guru';
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0];
  // Pertahankan sapaan seperti "Pak Zaki" atau "Bu Ani"
  if (/^(pak|bu|bapak|ibu|ust|ust\.|ustadz|ustadzah)$/i.test(parts[0])) {
    return `${parts[0]} ${parts[1]}`;
  }
  return parts[0];
}

export const AnalysisSubmissionChatModal: React.FC<AnalysisSubmissionChatModalProps> = ({
  isOpen,
  onClose,
  submission,
  currentUserRole,
  currentUserName,
}) => {
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const messages: SubmissionChatMessage[] = submission?.messages || [];

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        scrollToBottom();
      }, 80);
    } else {
      setPendingDeleteId(null);
      setShowClearConfirm(false);
    }
  }, [isOpen, messages.length]);

  if (!isOpen || !submission) return null;

  const handleSend = async (textToSend?: string) => {
    const text = (textToSend !== undefined ? textToSend : inputText).trim();
    if (!text || isSending) return;

    setIsSending(true);
    try {
      const activeTeacher = getActiveTeacherSession();
      const resolvedSenderName =
        currentUserRole === 'admin'
          ? 'Pak Zaki'
          : activeTeacher?.name || currentUserName || submission.teacherName || 'Guru';

      await sendSubmissionChatMessage(submission.id, {
        senderName: resolvedSenderName,
        senderRole: currentUserRole,
        text,
      });
      setInputText('');
      setTimeout(scrollToBottom, 50);
    } catch (err) {
      console.error('Failed to send message:', err);
    } finally {
      setIsSending(false);
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    if (pendingDeleteId !== msgId) {
      setPendingDeleteId(msgId);
      return;
    }
    setPendingDeleteId(null);
    await deleteSubmissionChatMessage(submission.id, msgId);
  };

  const handleClearHistory = async () => {
    await clearSubmissionChatMessages(submission.id);
    setShowClearConfirm(false);
  };

  // Balasan cepat yang singkat & santai
  const adminQuickReplies = [
    '✓ Sudah diprint',
    'Cek lagi nilainya ya',
    '✓ Sudah sesuai',
    'Terima kasih',
  ];

  const guruQuickReplies = [
    'Sudah diperbaiki',
    'Siap, terima kasih',
    'Data sudah lengkap',
    'Mohon arahannya',
  ];

  const quickReplies = currentUserRole === 'admin' ? adminQuickReplies : guruQuickReplies;

  // Status badge tema terang & ringkas
  const statusConfig = {
    telah_diprint: {
      label: 'Diprint',
      bg: 'bg-teal-50 text-teal-700 border-teal-200',
      icon: Check,
    },
    disetujui: {
      label: 'Disetujui',
      bg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      icon: CheckCircle2,
    },
    revisi: {
      label: 'Revisi',
      bg: 'bg-rose-50 text-rose-700 border-rose-200',
      icon: AlertCircle,
    },
    menunggu: {
      label: 'Menunggu',
      bg: 'bg-amber-50 text-amber-700 border-amber-200',
      icon: Clock,
    },
  }[submission.status] || {
    label: submission.status,
    bg: 'bg-slate-100 text-slate-600 border-slate-200',
    icon: Clock,
  };

  const StatusIcon = statusConfig.icon;

  const formatTime = (timestamp: number) =>
    new Date(timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

  const formatDate = (timestamp: number) =>
    new Date(timestamp).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });

  const activeTeacher = getActiveTeacherSession();
  const isAuthorized =
    currentUserRole === 'admin' ||
    !activeTeacher ||
    !submission.teacherId ||
    activeTeacher.id === submission.teacherId ||
    (submission.teacherName &&
      (activeTeacher.name.toLowerCase().includes(submission.teacherName.toLowerCase()) ||
        submission.teacherName.toLowerCase().includes(activeTeacher.name.toLowerCase())));

  if (!isAuthorized) {
    return (
      <div
        className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-[fadeIn_150ms_ease-out]"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl p-5 text-center space-y-3 shadow-2xl font-sans text-slate-800">
          <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-900">Obrolan Privat</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Khusus antara <strong className="text-slate-800">Pak Zaki</strong> dan{' '}
              <strong className="text-emerald-700">{submission.teacherName}</strong>.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-full h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex flex-col sm:items-center sm:justify-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-none sm:backdrop-blur-xs animate-[fadeIn_150ms_ease-out]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg bg-white border-0 sm:border sm:border-slate-200/90 rounded-none sm:rounded-2xl shadow-2xl flex flex-col h-[100dvh] sm:h-[82dvh] sm:max-h-[600px] overflow-hidden font-sans text-slate-800">
        {/* RINGKAS HEADER PROFIL */}
        <div className="px-3.5 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] sm:px-4 sm:py-3 bg-white border-b border-slate-200/80 flex items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-200/80 flex items-center justify-center text-indigo-600 shrink-0">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <h3 className="text-xs sm:text-[13px] font-bold text-slate-900 truncate">
                  {submission.subjectName}
                </h3>
                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 font-semibold shrink-0 leading-none">
                  {submission.className}
                </span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-md font-semibold border inline-flex items-center gap-0.5 shrink-0 leading-none ${statusConfig.bg}`}
                >
                  <StatusIcon className="w-2.5 h-2.5" />
                  {statusConfig.label}
                </span>
              </div>
              <p className="text-[10.5px] text-slate-500 truncate mt-0.5">
                {getShortName(submission.teacherName)} · {submission.schoolYear}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {currentUserRole === 'admin' && messages.length > 0 && (
              <button
                type="button"
                onClick={() => setShowClearConfirm(true)}
                className="w-8 h-8 rounded-lg bg-slate-50 hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-slate-200 flex items-center justify-center transition-colors cursor-pointer"
                title="Bersihkan riwayat chat"
              >
                <Eraser className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-500 hover:text-slate-800 border border-slate-200 flex items-center justify-center transition-colors cursor-pointer"
              title="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Konfirmasi hapus semua (Admin) */}
        {showClearConfirm && (
          <div className="px-3.5 py-2 bg-rose-50 border-b border-rose-200 flex items-center justify-between gap-2 text-[11px] text-rose-800 shrink-0">
            <span className="truncate font-medium">Hapus semua pesan ini?</span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleClearHistory}
                className="px-2 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
              >
                Hapus
              </button>
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="px-2 py-1 rounded-md bg-white border border-rose-200 text-slate-700 cursor-pointer"
              >
                Batal
              </button>
            </div>
          </div>
        )}

        {/* DAFTAR PESAN */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5 sm:px-4 sm:py-3 space-y-2 overscroll-contain bg-slate-50/70">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400 space-y-1.5">
              <MessageSquare className="w-7 h-7 text-slate-300" />
              <p className="text-xs font-semibold text-slate-600">Belum ada pesan</p>
              <p className="text-[11px] text-slate-400">
                Ketik pesan atau pilih balasan cepat di bawah.
              </p>
            </div>
          ) : (
            messages.map((msg, index) => {
              const prevMsg = index > 0 ? messages[index - 1] : null;
              const currentDateLabel = formatDate(msg.timestamp);
              const prevDateLabel = prevMsg ? formatDate(prevMsg.timestamp) : null;
              const showDateDivider = currentDateLabel !== prevDateLabel;

              // 1. LOG SISTEM -> RINGKAS (CENTANG SAJA UNTUK PRINT/SETUJU)
              if (msg.isSystem || msg.senderRole === 'system') {
                const info = formatCompactSystemLog(msg.text);
                const pillClass =
                  info.tone === 'print'
                    ? 'bg-teal-50 text-teal-800 border-teal-200/90'
                    : info.tone === 'approved'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200/90'
                    : info.tone === 'revision'
                    ? 'bg-amber-50 text-amber-800 border-amber-200/90'
                    : 'bg-white text-slate-600 border-slate-200';

                return (
                  <React.Fragment key={msg.id || index}>
                    {showDateDivider && (
                      <div className="flex justify-center pt-1 pb-0.5">
                        <span className="px-2 py-0.5 rounded-full bg-slate-200/70 text-[10px] font-medium text-slate-500">
                          {currentDateLabel}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-center py-0.5">
                      <div
                        className={`max-w-[90%] px-2.5 py-1 rounded-full border text-[11px] font-medium inline-flex items-center gap-1.5 ${pillClass}`}
                      >
                        {(info.tone === 'print' || info.tone === 'approved') && (
                          <Check className="w-3 h-3 shrink-0 stroke-[2.5]" />
                        )}
                        {info.tone === 'revision' && (
                          <AlertCircle className="w-3 h-3 shrink-0" />
                        )}
                        <span className="truncate">{info.label}</span>
                        <span className="text-[10px] opacity-60 tabular-nums shrink-0">
                          {formatTime(msg.timestamp)}
                        </span>
                      </div>
                    </div>
                  </React.Fragment>
                );
              }

              // 2. PESAN GURU / ADMIN RINGKAS (tanpa avatar berulang)
              const isAdminMsg = msg.senderRole === 'admin';
              const isMyMsg =
                (currentUserRole === 'admin' && isAdminMsg) ||
                (currentUserRole === 'guru' && !isAdminMsg);
              const showSenderLabel =
                !isMyMsg &&
                (!prevMsg ||
                  prevMsg.isSystem ||
                  prevMsg.senderRole !== msg.senderRole ||
                  showDateDivider);

              return (
                <React.Fragment key={msg.id || index}>
                  {showDateDivider && (
                    <div className="flex justify-center pt-1 pb-0.5">
                      <span className="px-2 py-0.5 rounded-full bg-slate-200/70 text-[10px] font-medium text-slate-500">
                        {currentDateLabel}
                      </span>
                    </div>
                  )}

                  <div
                    className={`flex flex-col ${
                      isMyMsg ? 'items-end' : 'items-start'
                    } group`}
                  >
                    {showSenderLabel && (
                      <span className="text-[10px] font-semibold text-slate-500 mb-0.5 px-1">
                        {isAdminMsg ? 'Pak Zaki' : getShortName(msg.senderName)}
                      </span>
                    )}

                    <div
                      className={`max-w-[82%] sm:max-w-[76%] px-3 py-1.5 sm:py-2 rounded-2xl text-xs leading-relaxed break-words shadow-2xs ${
                        isMyMsg
                          ? isAdminMsg
                            ? 'bg-emerald-600 text-white rounded-br-sm'
                            : 'bg-indigo-600 text-white rounded-br-sm'
                          : 'bg-white text-slate-800 rounded-bl-sm border border-slate-200'
                      }`}
                    >
                      <span className="whitespace-pre-wrap">{msg.text}</span>
                      <span
                        className={`ml-2 inline-block text-[9.5px] tabular-nums align-bottom ${
                          isMyMsg ? 'text-white/75' : 'text-slate-400'
                        }`}
                      >
                        {formatTime(msg.timestamp)}
                      </span>
                    </div>

                    {(isMyMsg || currentUserRole === 'admin') && (
                      <button
                        type="button"
                        onClick={() => handleDeleteMessage(msg.id)}
                        onBlur={() => {
                          if (pendingDeleteId === msg.id) setPendingDeleteId(null);
                        }}
                        className={`${
                          pendingDeleteId === msg.id
                            ? 'opacity-100 text-rose-600'
                            : 'opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-600'
                        } text-[10px] mt-0.5 px-1 inline-flex items-center gap-0.5 transition-opacity cursor-pointer`}
                        title={
                          pendingDeleteId === msg.id ? 'Klik lagi untuk hapus' : 'Hapus pesan'
                        }
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                        <span>{pendingDeleteId === msg.id ? 'Yakin?' : 'Hapus'}</span>
                      </button>
                    )}
                  </div>
                </React.Fragment>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* BALASAN CEPAT RINGKAS */}
        <div className="px-3 py-1.5 bg-white border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {quickReplies.map((reply, i) => (
            <button
              key={i}
              type="button"
              onClick={() => handleSend(reply)}
              className="px-2.5 py-1 rounded-full bg-slate-50 hover:bg-slate-100 active:scale-95 text-[11px] font-medium text-slate-600 border border-slate-200 shrink-0 transition-all cursor-pointer"
            >
              {reply}
            </button>
          ))}
        </div>

        {/* INPUT PESAN RINGKAS */}
        <div className="p-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] bg-white border-t border-slate-200/80 shrink-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Tulis pesan..."
              className="flex-1 h-9 sm:h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white text-xs text-slate-900 placeholder:text-slate-400 outline-none transition-all"
            />
            <button
              type="submit"
              disabled={!inputText.trim() || isSending}
              className="h-9 sm:h-10 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all shrink-0"
              aria-label="Kirim pesan"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Kirim</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
