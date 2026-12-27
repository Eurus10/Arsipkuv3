import React, { useState, useEffect, useMemo } from 'react';
import {
  Bell,
  Printer,
  AlertCircle,
  MessageSquare,
  CheckCircle2,
  Megaphone,
  ArrowRight,
  X,
  Clock,
  Sparkles,
  ExternalLink,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  CheckCheck,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { TeacherUser, NavTab } from '../../types';
import { TeacherNotificationItem } from '../../types/teacherNotificationTypes';
import {
  subscribeToTeacherNotifications,
  markTeacherNotificationRead,
  markAllTeacherNotificationsRead,
  deleteTeacherNotification,
  isSyntheticNotificationId,
} from '../../services/teacherNotificationService';
import { AnalysisSubmissionItem } from '../../types/analysisSubmissionTypes';
import {
  subscribeToAnalysisSubmissions,
  getLocalAnalysisSubmissions,
} from '../../services/analysisSubmissionService';
import { AnalysisSubmissionChatModal } from '../analysis/AnalysisSubmissionChatModal';

const DISMISSED_STORAGE_KEY = 'sdit_dismissed_notifications_v1';
const CLEARED_STORAGE_KEY = 'sdit_cleared_notifications_v1';

function getDismissedIds(): string[] {
  try {
    const raw = localStorage.getItem(DISMISSED_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    return [];
  }
}

function saveDismissedId(id: string): void {
  try {
    const current = getDismissedIds();
    if (!current.includes(id)) {
      const updated = [id, ...current].slice(0, 150);
      localStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify(updated));
    }
  } catch (err) {
    console.error('Failed to save dismissed notification id:', err);
  }
}

function getClearedIds(): string[] {
  try {
    const raw = localStorage.getItem(CLEARED_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    return [];
  }
}

function saveClearedId(id: string): void {
  try {
    const current = getClearedIds();
    if (!current.includes(id)) {
      const updated = [id, ...current].slice(0, 200);
      localStorage.setItem(CLEARED_STORAGE_KEY, JSON.stringify(updated));
    }
  } catch (err) {
    console.error('Failed to save cleared notification id:', err);
  }
}

function saveAllClearedIds(ids: string[]): void {
  try {
    const current = getClearedIds();
    const set = new Set([...ids, ...current]);
    const updated = Array.from(set).slice(0, 300);
    localStorage.setItem(CLEARED_STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {
    console.error('Failed to save all cleared notification ids:', err);
  }
}

function resetClearedIds(): void {
  try {
    localStorage.removeItem(CLEARED_STORAGE_KEY);
  } catch (err) {
    console.error('Failed to reset cleared notifications:', err);
  }
}

interface TeacherDashboardNotificationBannerProps {
  activeTeacher: TeacherUser | null;
  isAdmin?: boolean;
  onNavigate: (tab: NavTab) => void;
  onOpenRaporSts?: () => void;
}

/**
 * Custom hook to aggregate notifications from BOTH:
 * 1. teacher_notifications collection (broadcasts, direct announcements)
 * 2. analysis_submissions collection (real-time revision notes, admin chat messages, and print completions)
 */
function useUnifiedTeacherNotifications(
  activeTeacher: TeacherUser | null,
  isAdmin: boolean = false
) {
  const [explicitNotifs, setExplicitNotifs] = useState<TeacherNotificationItem[]>([]);
  const [allSubmissions, setAllSubmissions] = useState<AnalysisSubmissionItem[]>(() =>
    getLocalAnalysisSubmissions()
  );
  const [dismissedIds, setDismissedIds] = useState<string[]>(() => getDismissedIds());
  const [clearedIds, setClearedIds] = useState<string[]>(() => getClearedIds());

  // 1. Subscribe to teacher_notifications collection
  useEffect(() => {
    const unsubscribe = subscribeToTeacherNotifications(
      activeTeacher?.id,
      activeTeacher?.name,
      (items) => {
        setExplicitNotifs(items);
      }
    );
    return () => unsubscribe();
  }, [activeTeacher?.id, activeTeacher?.name]);

  // 2. Subscribe to analysis_submissions collection (Real-time live sync)
  useEffect(() => {
    const unsubscribe = subscribeToAnalysisSubmissions((items) => {
      setAllSubmissions(items);
    });
    return () => unsubscribe();
  }, []);

  // 3. Synthesize derived notifications from analysis submissions
  const derivedSubNotifs = useMemo<TeacherNotificationItem[]>(() => {
    if (!activeTeacher && !isAdmin) return [];

    const teacherNameClean = (activeTeacher?.name || '').trim().toLowerCase();
    const teacherIdClean = (activeTeacher?.id || '').trim().toLowerCase();

    // Filter submissions belonging to this teacher
    const teacherSubs = allSubmissions.filter((sub) => {
      if (isAdmin) return false; // Admin has different inbox
      if (teacherIdClean && sub.teacherId && sub.teacherId.toLowerCase() === teacherIdClean) {
        return true;
      }
      if (teacherNameClean && sub.teacherName) {
        const subName = sub.teacherName.toLowerCase();
        if (subName.includes(teacherNameClean) || teacherNameClean.includes(subName)) {
          return true;
        }
      }
      return false;
    });

    const results: TeacherNotificationItem[] = [];

    teacherSubs.forEach((sub) => {
      const formattedTime = sub.updatedAt || sub.submittedAt || new Date().toISOString();

      // A. REVISION ALERT: Status berkas 'revisi'
      if (sub.status === 'revisi') {
        results.push({
          id: `sub-rev-${sub.id}`,
          title: `⚠️ Catatan Revisi: ${sub.subjectName} (${sub.className})`,
          message:
            sub.adminNote && sub.adminNote.trim()
              ? `Catatan Pak Zaki: "${sub.adminNote.trim()}"`
              : 'Pak Zaki meminta revisi untuk lembar analisis ini. Silakan periksa kembali kelengkapan skor.',
          type: 'revision',
          submissionId: sub.id,
          subjectName: sub.subjectName,
          className: sub.className,
          createdAt: formattedTime,
          linkAction: 'discussion',
        });
      }

      // B. INDIVIDUAL SUBJECT STATUS ALERTS (Revisi atau Print per Mapel)
      if (sub.subjectStatuses) {
        Object.entries(sub.subjectStatuses).forEach(([sName, sStat]) => {
          if (sStat.status === 'revisi' && sub.status !== 'revisi') {
            results.push({
              id: `sub-rev-mapel-${sub.id}-${sName}`,
              title: `⚠️ Revisi Mapel ${sName} (${sub.className})`,
              message:
                sStat.revisionNote && sStat.revisionNote.trim()
                  ? `Catatan Pak Zaki: "${sStat.revisionNote.trim()}"`
                  : `Pak Zaki meminta revisi khusus untuk mapel ${sName}.`,
              type: 'revision',
              submissionId: sub.id,
              subjectName: sName,
              className: sub.className,
              createdAt: sStat.lastSubmittedAt || formattedTime,
              linkAction: 'discussion',
            });
          } else if (sStat.status === 'telah_diprint') {
            results.push({
              id: `sub-prt-mapel-${sub.id}-${sName}`,
              title: `✓ ${sName} (${sub.className})`,
              message: 'Sudah diprint.',
              type: 'print',
              submissionId: sub.id,
              subjectName: sName,
              className: sub.className,
              createdAt: sStat.printedAt || formattedTime,
              linkAction: 'analysis',
            });
          }
        });
      }

      // C. RECENT CHAT MESSAGES FROM ADMIN (Pak Zaki)
      if (sub.messages && sub.messages.length > 0) {
        // Find latest admin non-system message
        const adminMsgs = sub.messages.filter(
          (m) => m.senderRole === 'admin' && !m.isSystem && m.text.trim()
        );
        if (adminMsgs.length > 0) {
          const latestAdminMsg = adminMsgs[adminMsgs.length - 1];
          results.push({
            id: `sub-msg-${sub.id}-${latestAdminMsg.id}`,
            title: `Pesan · ${sub.subjectName} (${sub.className})`,
            message: latestAdminMsg.text,
            type: 'chat',
            submissionId: sub.id,
            subjectName: sub.subjectName,
            className: sub.className,
            adminSenderName: latestAdminMsg.senderName,
            createdAt: new Date(latestAdminMsg.timestamp).toISOString(),
            linkAction: 'discussion',
          });
        }
      }

      // D. OVERALL PRINTED ALERT (Jika seluruh sesi telah dicetak dan bukan per-mapel)
      if (sub.status === 'telah_diprint' && (!sub.subjectStatuses || Object.keys(sub.subjectStatuses).length <= 1)) {
        results.push({
          id: `sub-prt-${sub.id}`,
          title: `✓ ${sub.subjectName} (${sub.className})`,
          message: 'Sudah diprint.',
          type: 'print',
          submissionId: sub.id,
          subjectName: sub.subjectName,
          className: sub.className,
          createdAt: formattedTime,
          linkAction: 'analysis',
        });
      }

      // E. APPROVED ALERT
      if (sub.status === 'disetujui') {
        results.push({
          id: `sub-app-${sub.id}`,
          title: `✓ ${sub.subjectName} (${sub.className})`,
          message: 'Disetujui.',
          type: 'approved',
          submissionId: sub.id,
          subjectName: sub.subjectName,
          className: sub.className,
          createdAt: formattedTime,
          linkAction: 'analysis',
        });
      }
    });

    return results;
  }, [allSubmissions, activeTeacher, isAdmin]);

  // Combine both sources, remove duplicates, filter out cleared ones, and apply read / dismissed flags
  const combinedNotifications = useMemo<TeacherNotificationItem[]>(() => {
    const map = new Map<string, TeacherNotificationItem>();

    // Add derived notifications first
    derivedSubNotifs.forEach((n) => {
      if (clearedIds.includes(n.id)) return; // Filtered out because cleared
      map.set(n.id, {
        ...n,
        isRead: dismissedIds.includes(n.id),
      });
    });

    // Add explicit notifications (overriding or supplementing)
    explicitNotifs.forEach((n) => {
      if (clearedIds.includes(n.id)) return; // Filtered out because cleared
      map.set(n.id, {
        ...n,
        isRead: n.isRead || dismissedIds.includes(n.id),
      });
    });

    return Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [derivedSubNotifs, explicitNotifs, dismissedIds, clearedIds]);

  const dismissNotification = (id: string) => {
    saveDismissedId(id);
    setDismissedIds((prev) => (prev.includes(id) ? prev : [id, ...prev]));
    if (!isSyntheticNotificationId(id)) {
      void markTeacherNotificationRead(id);
    }
  };

  const dismissAll = () => {
    combinedNotifications.forEach((n) => saveDismissedId(n.id));
    setDismissedIds(combinedNotifications.map((n) => n.id));
    void markAllTeacherNotificationsRead(activeTeacher?.id, activeTeacher?.name);
  };

  const clearNotification = (id: string) => {
    saveClearedId(id);
    setClearedIds((prev) => (prev.includes(id) ? prev : [id, ...prev]));
    if (!isSyntheticNotificationId(id)) {
      deleteTeacherNotification(id).catch(() => {});
    }
  };

  const clearAll = () => {
    const ids = combinedNotifications.map((n) => n.id);
    saveAllClearedIds(ids);
    setClearedIds((prev) => {
      const set = new Set([...ids, ...prev]);
      return Array.from(set);
    });
    explicitNotifs.forEach((n) => {
      if (!isSyntheticNotificationId(n.id)) {
        deleteTeacherNotification(n.id).catch(() => {});
      }
    });
  };

  const resetCleared = () => {
    resetClearedIds();
    setClearedIds([]);
  };

  return {
    notifications: combinedNotifications,
    dismissNotification,
    dismissAll,
    clearNotification,
    clearAll,
    resetCleared,
    clearedCount: clearedIds.length,
  };
}

export const TeacherDashboardNotificationBanner: React.FC<
  TeacherDashboardNotificationBannerProps
> = ({ activeTeacher, isAdmin = false, onNavigate, onOpenRaporSts }) => {
  const { notifications, dismissNotification, clearNotification } = useUnifiedTeacherNotifications(
    activeTeacher,
    isAdmin
  );

  const [activeChatSubmission, setActiveChatSubmission] =
    useState<AnalysisSubmissionItem | null>(null);
  const [isChatModalOpen, setIsChatModalOpen] = useState<boolean>(false);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);

  // Find the top unread, high-priority notification to show as prominent banner
  const unreadNotifications = useMemo(() => {
    return notifications.filter((n) => !n.isRead);
  }, [notifications]);

  const topNotification = useMemo(() => {
    if (unreadNotifications.length === 0) return null;
    return unreadNotifications[0];
  }, [unreadNotifications]);

  if (!topNotification) return null;

  const handleActionClick = (notif: TeacherNotificationItem) => {
    dismissNotification(notif.id);

    if (notif.linkAction === 'discussion' && notif.submissionId) {
      const allSubs = getLocalAnalysisSubmissions();
      const foundSub = allSubs.find((s) => s.id === notif.submissionId);
      if (foundSub) {
        setActiveChatSubmission(foundSub);
        setIsChatModalOpen(true);
        return;
      }
    }

    if (notif.linkAction === 'rapor') {
      if (onOpenRaporSts) onOpenRaporSts();
      else onNavigate('rapor_sts');
      return;
    }

    // Default: navigate to soal / analisis
    onNavigate('soal');
  };

  const handleDismiss = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    dismissNotification(id);
  };

  // Determine styling based on notification type
  const isPrint = topNotification.type === 'print';
  const isRevision = topNotification.type === 'revision';
  const isChat = topNotification.type === 'chat';
  const isApproved = topNotification.type === 'approved';
  const isAnnouncement = topNotification.type === 'announcement';

  const cardBorderClass = isRevision
    ? 'border-rose-200 bg-rose-50/40 text-slate-800 shadow-xs'
    : isPrint
    ? 'border-cyan-200 bg-cyan-50/40 text-slate-800 shadow-xs'
    : isChat
    ? 'border-indigo-200 bg-indigo-50/40 text-slate-800 shadow-xs'
    : isApproved
    ? 'border-emerald-200 bg-emerald-50/40 text-slate-800 shadow-xs'
    : 'border-amber-200 bg-amber-50/40 text-slate-800 shadow-xs';

  const iconBgClass = isRevision
    ? 'bg-rose-100 text-rose-700 border-rose-200'
    : isPrint
    ? 'bg-cyan-100 text-cyan-700 border-cyan-200'
    : isChat
    ? 'bg-indigo-100 text-indigo-700 border-indigo-200'
    : isApproved
    ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
    : 'bg-amber-100 text-amber-700 border-amber-200';

  const labelText = isRevision
    ? 'Revisi'
    : isPrint
    ? 'Dicetak'
    : isChat
    ? 'Pesan Baru'
    : isApproved
    ? 'Disetujui'
    : 'Info';

  const actionText =
    topNotification.linkAction === 'discussion'
      ? 'Balas'
      : topNotification.linkAction === 'rapor'
      ? 'Rapor'
      : 'Buka';

  const badgeClass = isRevision
    ? 'bg-rose-100 text-rose-800 border-rose-200'
    : isPrint
    ? 'bg-cyan-100 text-cyan-800 border-cyan-200'
    : isChat
    ? 'bg-indigo-100 text-indigo-800 border-indigo-200'
    : isApproved
    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
    : 'bg-amber-100 text-amber-800 border-amber-200';

  const actionBtnClass = isRevision
    ? 'bg-rose-600 hover:bg-rose-700 text-white'
    : isPrint
    ? 'bg-cyan-600 hover:bg-cyan-700 text-white'
    : isChat
    ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
    : 'bg-emerald-600 hover:bg-emerald-700 text-white';

  return (
    <>
      <div
        className={`mb-4 px-3 py-2.5 sm:px-4 sm:py-3 rounded-2xl border transition-all animate-[fadeIn_200ms_ease-out] ${cardBorderClass}`}
      >
        <div className="flex items-start gap-2.5 sm:gap-3">
          {/* Compact static icon */}
          <div
            className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${iconBgClass}`}
          >
            {isRevision && <AlertCircle className="w-4 h-4" />}
            {isPrint && <Printer className="w-4 h-4" />}
            {isChat && <MessageSquare className="w-4 h-4" />}
            {isApproved && <CheckCircle2 className="w-4 h-4" />}
            {isAnnouncement && <Megaphone className="w-4 h-4" />}
          </div>

          {/* Main compact text area (tap to expand full message) */}
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="flex-1 min-w-0 text-left cursor-pointer"
          >
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border leading-none ${badgeClass}`}
              >
                {labelText}
              </span>
              {unreadNotifications.length > 1 && (
                <span className="text-[10px] font-semibold text-slate-500 tabular-nums">
                  +{unreadNotifications.length - 1} lainnya
                </span>
              )}
              <span className="text-[10px] text-slate-400">
                {new Date(topNotification.createdAt).toLocaleDateString('id-ID', {
                  day: 'numeric',
                  month: 'short',
                })}
              </span>
            </div>

            <h4 className="text-xs font-bold text-slate-900 leading-snug truncate mt-1">
              {topNotification.title}
            </h4>

            <p
              className={`text-[11px] text-slate-600 leading-relaxed mt-0.5 ${
                isExpanded ? 'whitespace-pre-line break-words' : 'line-clamp-1'
              }`}
            >
              {topNotification.message}
            </p>
          </button>

          {/* Compact right action controls */}
          <div className="flex items-center gap-1 shrink-0 self-start mt-0.5">
            <button
              type="button"
              onClick={() => handleActionClick(topNotification)}
              className={`h-7 px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 shadow-2xs transition-colors cursor-pointer whitespace-nowrap ${actionBtnClass}`}
            >
              <span>{actionText}</span>
              <ArrowRight className="w-3 h-3 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              className="w-7 h-7 rounded-lg bg-white/80 hover:bg-white text-slate-400 hover:text-slate-700 border border-slate-200/80 flex items-center justify-center cursor-pointer transition-colors"
              title={isExpanded ? 'Ringkas pesan' : 'Baca pesan lengkap'}
            >
              {isExpanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={(e) => handleDismiss(topNotification.id, e)}
              className="w-7 h-7 rounded-lg bg-white/80 hover:bg-white text-slate-400 hover:text-slate-700 border border-slate-200/80 flex items-center justify-center cursor-pointer transition-colors"
              title="Tutup & tandai dibaca"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Optional footer row only when expanded */}
        {isExpanded && (
          <div className="mt-2.5 pt-2 border-t border-slate-200/70 flex items-center justify-between gap-2 pl-10">
            <span className="text-[10px] text-slate-400">
              {new Date(topNotification.createdAt).toLocaleDateString('id-ID', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                clearNotification(topNotification.id);
              }}
              className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>Hapus dari beranda</span>
            </button>
          </div>
        )}
      </div>

      {/* Direct Chat Modal */}
      {isChatModalOpen && activeChatSubmission && (
        <AnalysisSubmissionChatModal
          isOpen={isChatModalOpen}
          onClose={() => {
            setIsChatModalOpen(false);
            setActiveChatSubmission(null);
          }}
          submission={activeChatSubmission}
          currentUserRole={isAdmin ? 'admin' : 'guru'}
          currentUserName={
            activeTeacher?.name || (isAdmin ? 'Pak Zaki (Admin)' : 'Guru')
          }
        />
      )}
    </>
  );
};

/**
 * Header Notification Bell Component
 * FIXED: Uses fixed overlay viewport positioning so it is NEVER clipped by parent containers or mobile edges!
 */
interface TeacherNotificationBellProps {
  activeTeacher: TeacherUser | null;
  isAdmin?: boolean;
  onNavigate: (tab: NavTab) => void;
  onOpenRaporSts?: () => void;
}

export const TeacherNotificationBell: React.FC<TeacherNotificationBellProps> = ({
  activeTeacher,
  isAdmin = false,
  onNavigate,
  onOpenRaporSts,
}) => {
  const {
    notifications,
    dismissNotification,
    dismissAll,
    clearNotification,
    clearAll,
    resetCleared,
    clearedCount,
  } = useUnifiedTeacherNotifications(activeTeacher, isAdmin);

  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [activeChatSubmission, setActiveChatSubmission] =
    useState<AnalysisSubmissionItem | null>(null);
  const [isChatModalOpen, setIsChatModalOpen] = useState<boolean>(false);

  const unreadCount = useMemo(() => {
    return notifications.filter((n) => !n.isRead).length;
  }, [notifications]);

  const handleItemClick = (notif: TeacherNotificationItem) => {
    dismissNotification(notif.id);
    setIsOpen(false);

    if (notif.linkAction === 'discussion' && notif.submissionId) {
      const allSubs = getLocalAnalysisSubmissions();
      const foundSub = allSubs.find((s) => s.id === notif.submissionId);
      if (foundSub) {
        setActiveChatSubmission(foundSub);
        setIsChatModalOpen(true);
        return;
      }
    }

    if (notif.linkAction === 'rapor') {
      if (onOpenRaporSts) onOpenRaporSts();
      else onNavigate('rapor_sts');
      return;
    }

    onNavigate('soal');
  };

  return (
    <>
      <button
        type="button"
        id="btn-teacher-notification-bell"
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 hover:text-slate-900 transition-all cursor-pointer shadow-2xs shrink-0"
        title="Pemberitahuan Setoran & Pesan Rapor"
      >
        <Bell className="w-4 h-4 text-slate-600" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white font-bold text-[10px] flex items-center justify-center border-2 border-white shadow-xs tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Floating Notification Panel: FIXED Positioned to prevent ANY cut-off or clipping */}
      {isOpen && (
        <div className="fixed inset-0 z-[100] pointer-events-none animate-[fadeIn_150ms_ease-out]">
          {/* Backdrop for closing */}
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px] pointer-events-auto"
            onClick={() => setIsOpen(false)}
          />

          {/* Floating Dropdown Drawer Container */}
          <div className="fixed inset-x-3 top-14 sm:inset-x-auto sm:right-6 sm:top-16 sm:w-[400px] bg-white border border-slate-200 rounded-2xl sm:rounded-3xl p-4 shadow-2xl text-slate-800 space-y-3 pointer-events-auto flex flex-col max-h-[calc(100dvh-4.5rem)] sm:max-h-[82vh] overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Pemberitahuan Guru
                  </h4>
                  {unreadCount > 0 ? (
                    <span className="text-[10px] font-bold text-rose-600">
                      {unreadCount} pesan belum dibaca
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-500">
                      Semua pesan telah dibaca
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={dismissAll}
                    className="text-[11px] text-emerald-700 hover:text-emerald-800 font-bold flex items-center gap-1 cursor-pointer transition-colors px-2 py-1 rounded-lg hover:bg-emerald-50"
                    title="Tandai semua sebagai sudah dibaca"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Tandai Dibaca</span>
                  </button>
                )}

                {notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAll}
                    className="text-[11px] text-rose-600 hover:text-rose-700 font-bold flex items-center gap-1 cursor-pointer transition-colors px-2 py-1 rounded-lg hover:bg-rose-50"
                    title="Bersihkan semua notifikasi dari daftar"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Bersihkan Semua</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer transition-all"
                  title="Tutup"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 custom-scrollbar min-h-0">
              {notifications.length === 0 ? (
                <div className="p-8 text-center text-slate-500 space-y-3">
                  <div className="w-10 h-10 rounded-2xl bg-slate-50 border border-slate-200 text-slate-400 flex items-center justify-center mx-auto">
                    <CheckCheck className="w-5 h-5 text-emerald-600" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-slate-800">Pemberitahuan Bersih</p>
                    <p className="text-[11px] text-slate-500 leading-relaxed max-w-xs mx-auto">
                      Tidak ada pemberitahuan aktif. Catatan revisi atau pesan baru dari Pak Zaki akan otomatis tampil di sini.
                    </p>
                  </div>
                  {clearedCount > 0 && (
                    <button
                      type="button"
                      onClick={resetCleared}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[11px] font-bold text-emerald-700 hover:text-emerald-800 transition-colors cursor-pointer mt-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Pulihkan Notifikasi Sebelumnya ({clearedCount})</span>
                    </button>
                  )}
                </div>
              ) : (
                notifications.map((n) => {
                  const isPrint = n.type === 'print';
                  const isRevision = n.type === 'revision';
                  const isChat = n.type === 'chat';
                  const isApproved = n.type === 'approved';

                  const badgeBg = isRevision
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : isPrint
                    ? 'bg-cyan-50 text-cyan-700 border-cyan-200'
                    : isChat
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                    : isApproved
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200';

                  const badgeLabel = isRevision
                    ? 'Revisi'
                    : isPrint
                    ? 'Dicetak'
                    : isChat
                    ? 'Pesan Diskusi'
                    : isApproved
                    ? 'Disetujui'
                    : 'Pengumuman';

                  return (
                    <div
                      key={n.id}
                      onClick={() => handleItemClick(n)}
                      className={`p-3.5 rounded-2xl border transition-all cursor-pointer space-y-2 ${
                        !n.isRead
                          ? 'bg-emerald-50/30 border-emerald-300 hover:border-emerald-400 shadow-xs'
                          : 'bg-slate-50 border-slate-200 hover:border-slate-300 opacity-90'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm">
                            {isRevision ? '⚠️' : isPrint ? '🖨️' : isChat ? '💬' : isApproved ? '✓' : '📢'}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border ${badgeBg}`}>
                            {badgeLabel}
                          </span>
                          {!n.isRead && (
                            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-[10px] text-slate-500 font-medium">
                            {new Date(n.createdAt).toLocaleDateString('id-ID', {
                              day: 'numeric',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              clearNotification(n.id);
                            }}
                            className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer"
                            title="Bersihkan notifikasi ini dari daftar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Title: No truncation, full wrapping */}
                      <h5 className="text-xs font-bold text-slate-900 leading-snug break-words">
                        {n.title}
                      </h5>

                      {/* Message Content: Full display, no line-clamp, whitespace preserved */}
                      <p className="text-[11.5px] text-slate-600 leading-relaxed break-words whitespace-pre-line bg-white p-2.5 rounded-xl border border-slate-200">
                        {n.message}
                      </p>

                      {/* Action pill / indicator */}
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[10px] font-bold text-emerald-700 flex items-center gap-1 hover:underline">
                          {n.linkAction === 'discussion'
                            ? 'Buka & Balas Diskusi'
                            : n.linkAction === 'rapor'
                            ? 'Buka E-Rapor STS'
                            : 'Buka Analisis Soal'}
                          <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                        {!n.isRead && (
                          <span className="text-[11px] text-slate-500 italic">
                            Klik untuk membuka
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Direct Chat Modal */}
      {isChatModalOpen && activeChatSubmission && (
        <AnalysisSubmissionChatModal
          isOpen={isChatModalOpen}
          onClose={() => {
            setIsChatModalOpen(false);
            setActiveChatSubmission(null);
          }}
          submission={activeChatSubmission}
          currentUserRole={isAdmin ? 'admin' : 'guru'}
          currentUserName={
            activeTeacher?.name || (isAdmin ? 'Pak Zaki (Admin)' : 'Guru')
          }
        />
      )}
    </>
  );
};
