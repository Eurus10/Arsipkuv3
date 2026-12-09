import React, { useState, useEffect } from 'react';
import {
  Star,
  X,
  Send,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  MessageSquarePlus,
} from 'lucide-react';
import { TeacherUser } from '../types';
import {
  DEFAULT_SURVEY_CONFIG,
  subscribeToSurveyConfig,
  submitTeacherSurvey,
  SurveyConfig,
  TeacherSurveyItem,
} from '../services/teacherSurveyService';

interface TeacherSurveyModalProps {
  isOpen: boolean;
  teacher: TeacherUser | null;
  onClose: () => void;
  onSubmitted: (survey: TeacherSurveyItem) => void;
  onSwitchAccount?: () => void;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Kurang',
  2: 'Lumayan',
  3: 'Cukup Oke',
  4: 'Mantap',
  5: 'Top Banget',
};

export const TeacherSurveyModal: React.FC<TeacherSurveyModalProps> = ({
  isOpen,
  teacher,
  onClose,
  onSubmitted,
  onSwitchAccount,
}) => {
  const [ratings, setRatings] = useState<{
    q1Rating: number;
    q2Rating: number;
    q3Rating: number;
    q4Rating: number;
  }>({
    q1Rating: 0,
    q2Rating: 0,
    q3Rating: 0,
    q4Rating: 0,
  });
  const [q5Answer, setQ5Answer] = useState('');
  const [surveyConfig, setSurveyConfig] = useState<SurveyConfig>(
    DEFAULT_SURVEY_CONFIG
  );
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const unsubscribe = subscribeToSurveyConfig((cfg) => {
      setSurveyConfig(cfg);
    });
    return () => unsubscribe();
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setRatings({ q1Rating: 0, q2Rating: 0, q3Rating: 0, q4Rating: 0 });
      setQ5Answer('');
      setNote('');
      setError(null);
      setIsSuccess(false);
      setIsSubmitting(false);
    }
  }, [isOpen, teacher?.id]);

  if (!isOpen || !teacher) return null;

  const ratingQuestions = surveyConfig.questions.filter((q) => q.type !== 'text');
  const hasTextQuestion = surveyConfig.questions.some((q) => q.type === 'text');

  const answeredRatingsCount = ratingQuestions.filter((q) => {
    const val = ratings[q.id as keyof typeof ratings] || 0;
    return val >= 1;
  }).length;
  const isTextAnswered = !hasTextQuestion || q5Answer.trim().length > 0;
  const totalQuestions = surveyConfig.questions.length;
  const answeredCount = answeredRatingsCount + (hasTextQuestion && q5Answer.trim().length > 0 ? 1 : 0);

  const isMandatory = surveyConfig.isMandatory !== false;

  const isComplete =
    answeredRatingsCount === ratingQuestions.length && isTextAnswered;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isComplete) {
      setError(
        'Dikit lagi nih! Lengkapi dulu 4 bintang & 1 usulan fitur buat PaJek, abis itu langsung bebas keliling semua menu.'
      );
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const saved = await submitTeacherSurvey({
        teacher,
        q1Rating: ratings.q1Rating,
        q2Rating: ratings.q2Rating,
        q3Rating: ratings.q3Rating,
        q4Rating: ratings.q4Rating,
        q5Answer,
        note,
      });
      setIsSuccess(true);
      setTimeout(() => {
        onSubmitted(saved);
      }, 1100);
    } catch (err: any) {
      setError(
        err?.message?.includes('Missing or insufficient permissions')
          ? 'Gagal menyimpan survei karena izin database belum aktif. Hubungi Administrator.'
          : 'Gagal mengirim survei. Periksa koneksi internet Anda lalu coba lagi.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5 bg-slate-900/50 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="teacher-survey-title"
    >
      <div className="relative w-full max-w-xl max-h-[92vh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden animate-scale-up">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="teacher-survey-title"
                className="font-heading text-base sm:text-lg font-bold text-slate-900 leading-snug tracking-tight"
              >
                {surveyConfig.title}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                {surveyConfig.subtitle}
              </p>
            </div>
          </div>

          {!isSuccess && !isMandatory && (
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              title="Tutup sementara"
              aria-label="Tutup survei sementara"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Body */}
        {isSuccess ? (
          <div className="p-8 sm:p-10 text-center flex flex-col items-center justify-center">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mb-4">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h3 className="font-heading text-lg font-bold text-slate-900">
              Sip, Mantap! Terima Kasih, {teacher.name}!
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-1.5 max-w-sm leading-relaxed">
              Pintu semua menu sudah terbuka lebar. Terima kasih sudah ikut jaga semangat PaJek, selamat melanjutkan aktivitas!
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
            {isMandatory && (
              <div className="px-3.5 py-2.5 rounded-xl bg-amber-50/80 border border-amber-200 text-amber-950 text-xs leading-relaxed">
                <strong>Eits, mau ke mana nih?</strong> Sebelum lanjut buka menu lain, bantuin PaJek isi 5 pertanyaan santai dulu ya! Cuma 20 detik kok, setelah dikirim semua pintu menu langsung kebuka lebar &amp; nggak bakal ditanyain lagi.
              </div>
            )}

            {/* Active Teacher Identity + Progress */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50/60 border border-emerald-200/80">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-white border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                    {teacher.name}
                  </p>
                  <p className="text-[11px] text-emerald-800 truncate">
                    {teacher.roleTitle || 'Guru SDIT AL FIKRI'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0 ml-auto">
                {onSwitchAccount && (
                  <button
                    type="button"
                    onClick={onSwitchAccount}
                    disabled={isSubmitting}
                    className="text-[11px] font-semibold text-slate-600 hover:text-emerald-700 underline underline-offset-2 cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    Bukan Anda? Ganti Akun
                  </button>
                )}
                <span className="text-[11px] font-semibold text-emerald-800 shrink-0 tabular-nums">
                  {answeredCount}/{totalQuestions} terjawab
                </span>
              </div>
            </div>

            {/* 5 Casual Questions */}
            <div className="space-y-3">
              {surveyConfig.questions.map((item, idx) => {
                if (item.type === 'text') {
                  const filledText = q5Answer.trim().length > 0;
                  return (
                    <div
                      key={item.id}
                      className={`rounded-xl border p-3.5 transition-colors ${
                        filledText
                          ? 'border-emerald-200 bg-emerald-50/20'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <p className="text-xs sm:text-sm font-semibold text-slate-800 leading-snug">
                          <span className="text-emerald-700 mr-1 tabular-nums">
                            {idx + 1}.
                          </span>
                          {item.question}
                        </p>
                        <MessageSquarePlus className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                      </div>
                      <textarea
                        rows={3}
                        maxLength={1000}
                        value={q5Answer}
                        onChange={(e) => {
                          setQ5Answer(e.target.value);
                          setError(null);
                        }}
                        placeholder={
                          item.placeholder ||
                          'Tulis santai aja di sini, ide fitur atau masukan bebas...'
                        }
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600 transition-colors resize-none"
                      />
                      <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                        <span>Wajib diisi singkat biar PaJek makin tahu kebutuhan guru.</span>
                        <span className="tabular-nums">{q5Answer.length}/1000</span>
                      </div>
                    </div>
                  );
                }

                const ratingKey = item.id as keyof typeof ratings;
                const currentVal = ratings[ratingKey] || 0;
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      currentVal > 0
                        ? 'border-emerald-200 bg-emerald-50/20'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-2.5">
                      <p className="text-xs sm:text-sm font-semibold text-slate-800 leading-snug">
                        <span className="text-emerald-700 mr-1 tabular-nums">
                          {idx + 1}.
                        </span>
                        {item.question}
                      </p>
                      {currentVal > 0 && (
                        <span className="text-[11px] font-semibold text-amber-700 shrink-0 whitespace-nowrap">
                          {RATING_LABELS[currentVal]}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                      {[1, 2, 3, 4, 5].map((star) => {
                        const selected = currentVal === star;
                        const filled = currentVal >= star;
                        return (
                          <button
                            key={star}
                            type="button"
                            onClick={() => {
                              setRatings((prev) => ({
                                ...prev,
                                [ratingKey]: star,
                              }));
                              setError(null);
                            }}
                            className={`min-h-[44px] rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                              selected
                                ? 'bg-amber-50 border-amber-400 text-amber-800 shadow-2xs'
                                : filled
                                ? 'bg-amber-50/40 border-amber-200 text-amber-700 hover:border-amber-300'
                                : 'bg-slate-50/80 border-slate-200 text-slate-500 hover:bg-white hover:border-slate-300 hover:text-slate-700'
                            }`}
                            aria-label={`${item.shortLabel}: ${star} bintang (${RATING_LABELS[star]})`}
                          >
                            <Star
                              className={`w-4 h-4 transition-transform ${
                                filled
                                  ? 'fill-amber-400 text-amber-500'
                                  : 'text-slate-300'
                              }`}
                            />
                            <span className="text-[11px] font-bold tabular-nums leading-none">
                              {star}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Optional Extra Note Field */}
            <div>
              <label
                htmlFor="teacher-survey-note"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Salam atau Catatan Tambahan buat PaJek (Opsional)
              </label>
              <textarea
                id="teacher-survey-note"
                rows={2}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Boleh kosong kalau sudah cukup di pertanyaan 5..."
                className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600 transition-colors resize-none"
              />
              <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                <span>Isi 1x berlaku untuk HP &amp; Laptop Anda.</span>
                <span className="tabular-nums">{note.length}/1000</span>
              </div>
            </div>

            {/* Error Banner */}
            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2 leading-relaxed">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Footer Actions */}
            <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              {isMandatory ? (
                <p className="text-[11px] text-slate-500 italic flex-1 min-w-[180px] leading-snug">
                  Maaf ya, tombol &ldquo;Isi Nanti&rdquo;-nya lagi dipinjem PaJek dulu. Isi bentar yuk biar makin berkah!
                </p>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSubmitting}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-medium text-slate-600 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Isi Nanti
                </button>
              )}
              <button
                type="submit"
                disabled={isSubmitting || !isComplete}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ml-auto whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isSubmitting ? 'Mengirim...' : 'Kirim & Buka Akses'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

