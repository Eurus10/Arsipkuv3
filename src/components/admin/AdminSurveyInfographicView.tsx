import React, { useMemo, useRef, useState } from 'react';
import * as htmlToImage from 'html-to-image';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import {
  Download,
  FileText,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  SurveyConfig,
  TeacherSurveyItem,
} from '../../services/teacherSurveyService';

export interface SurveyInfographicStats {
  totalActive: number;
  submittedCount: number;
  pendingCount: number;
  participationPct: number;
  overallAvg: string;
  q1Avg: string;
  q2Avg: string;
  q3Avg: string;
  q4Avg: string;
  q4Count: number;
  q5Count: number;
}

interface AdminSurveyInfographicViewProps {
  surveyConfig: SurveyConfig;
  surveys: TeacherSurveyItem[];
  stats: SurveyInfographicStats;
}

export const AdminSurveyInfographicView: React.FC<AdminSurveyInfographicViewProps> = ({
  surveyConfig,
  surveys,
  stats,
}) => {
  const posterRef = useRef<HTMLDivElement>(null);
  const [showNames, setShowNames] = useState(true);
  const [isExporting, setIsExporting] = useState<'png' | 'pdf' | null>(null);
  const [exportStatus, setExportStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const ratingQuestions = useMemo(
    () => surveyConfig.questions.filter((q) => q.type !== 'text'),
    [surveyConfig.questions]
  );
  const textQuestion = useMemo(
    () => surveyConfig.questions.find((q) => q.type === 'text'),
    [surveyConfig.questions]
  );

  const analytics = useMemo(() => {
    const starCounts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    let totalVotes = 0;
    let mobileCount = 0;
    let desktopCount = 0;
    let tabletCount = 0;

    for (const s of surveys) {
      const ratings = [s.q1Rating, s.q2Rating, s.q3Rating, s.q4Rating].filter(
        (v): v is number => typeof v === 'number' && v >= 1 && v <= 5
      );
      for (const r of ratings) {
        starCounts[r] = (starCounts[r] || 0) + 1;
        totalVotes++;
      }

      if (s.deviceType === 'mobile') mobileCount++;
      else if (s.deviceType === 'tablet') tabletCount++;
      else desktopCount++;
    }

    const totalDevices = Math.max(1, surveys.length);
    const deviceRows = [
      {
        label: 'HP / Smartphone',
        count: mobileCount,
        pct: Math.round((mobileCount / totalDevices) * 100),
        color: '#059669',
      },
      {
        label: 'Laptop / PC',
        count: desktopCount,
        pct: Math.round((desktopCount / totalDevices) * 100),
        color: '#0284C7',
      },
      {
        label: 'Tablet',
        count: tabletCount,
        pct: Math.round((tabletCount / totalDevices) * 100),
        color: '#D97706',
      },
    ];

    let dominantDeviceLabel = 'Belum ada';
    if (surveys.length > 0) {
      const sorted = [...deviceRows].sort((a, b) => b.count - a.count);
      dominantDeviceLabel = `${sorted[0].label.split(' / ')[0]} (${sorted[0].pct}%)`;
    }

    const highlights = surveys
      .map((s) => {
        const primary = (s.q5Answer || '').trim();
        const extra = (s.note || '').trim();
        const combinedText = primary || extra;
        if (!combinedText) return null;
        return {
          id: s.id,
          teacherName: s.teacherName,
          roleTitle: s.roleTitle || 'Guru',
          text: primary || extra,
          extraNote: primary && extra ? extra : '',
          rating: Number(s.averageRating || 0).toFixed(1),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return {
      starCounts,
      totalVotes,
      deviceRows,
      dominantDeviceLabel,
      highlights,
    };
  }, [surveys]);

  const getQuestionAvg = (qId: string): string => {
    if (qId === 'q1Rating') return stats.q1Avg;
    if (qId === 'q2Rating') return stats.q2Avg;
    if (qId === 'q3Rating') return stats.q3Avg;
    if (qId === 'q4Rating') return stats.q4Avg;
    return '0.0';
  };

  const renderPosterToDataUrl = async (): Promise<{
    dataUrl: string;
    width: number;
    height: number;
  }> => {
    const el = posterRef.current;
    if (!el) throw new Error('Area infografis tidak ditemukan.');

    const width = Math.max(el.scrollWidth, el.clientWidth, 920);
    const height = Math.max(el.scrollHeight, el.clientHeight, 600);

    try {
      const dataUrl = await htmlToImage.toPng(el, {
        pixelRatio: 2.2,
        backgroundColor: '#ffffff',
        cacheBust: true,
        skipFonts: true,
        fontEmbedCSS: '',
        width,
        height,
      });
      return { dataUrl, width, height };
    } catch {
      const canvas = await html2canvas(el, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        logging: false,
        width,
        height,
      });
      return {
        dataUrl: canvas.toDataURL('image/png'),
        width: canvas.width,
        height: canvas.height,
      };
    }
  };

  const handleDownloadPng = async () => {
    setIsExporting('png');
    setExportStatus(null);
    try {
      const { dataUrl } = await renderPosterToDataUrl();
      const dateStr = new Date().toISOString().slice(0, 10);
      const link = document.createElement('a');
      link.download = `infografis-survei-${surveyConfig.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${dateStr}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setExportStatus({
        type: 'success',
        message: 'Infografis PNG resolusi tinggi berhasil diunduh.',
      });
    } catch {
      setExportStatus({
        type: 'error',
        message: 'Gagal membuat file gambar PNG. Silakan coba lagi.',
      });
    } finally {
      setIsExporting(null);
    }
  };

  const handleDownloadPdf = async () => {
    setIsExporting('pdf');
    setExportStatus(null);
    try {
      const { dataUrl, width, height } = await renderPosterToDataUrl();
      const pdf = new jsPDF({
        orientation: width > height ? 'landscape' : 'portrait',
        unit: 'px',
        format: [width, height],
      });
      pdf.addImage(dataUrl, 'PNG', 0, 0, width, height);
      const dateStr = new Date().toISOString().slice(0, 10);
      pdf.save(
        `infografis-survei-${surveyConfig.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${dateStr}.pdf`
      );
      setExportStatus({
        type: 'success',
        message: 'Infografis PDF berhasil diunduh.',
      });
    } catch {
      setExportStatus({
        type: 'error',
        message: 'Gagal membuat file PDF. Silakan coba lagi.',
      });
    } finally {
      setIsExporting(null);
    }
  };

  const generatedDateLabel = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const visibleHighlights = analytics.highlights.slice(0, 10);
  const extraHighlightsCount = Math.max(
    0,
    analytics.highlights.length - visibleHighlights.length
  );

  return (
    <div className="space-y-4">
      {/* Export Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowNames((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer transition-colors whitespace-nowrap"
          >
            {showNames ? (
              <Eye className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <EyeOff className="w-3.5 h-3.5 text-slate-400" />
            )}
            <span>{showNames ? 'Tampilkan Nama Guru: Ya' : 'Tampilkan Nama Guru: Anonim'}</span>
          </button>
          <span className="text-[11px] text-slate-500">
            Pratinjau di bawah akan diunduh persis sesuai tampilan.
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isExporting !== null || surveys.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {isExporting === 'pdf' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileText className="w-3.5 h-3.5 text-rose-600" />
            )}
            <span>Download PDF</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={isExporting !== null || surveys.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {isExporting === 'png' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>Download Infografis (PNG)</span>
          </button>
        </div>
      </div>

      {exportStatus && (
        <div
          className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium flex items-center gap-2 ${
            exportStatus.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {exportStatus.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{exportStatus.message}</span>
        </div>
      )}

      {/* Responsive Preview Scroll Wrapper for Fixed-Width Crisp Infographic */}
      <div className="overflow-x-auto pb-2 rounded-2xl border border-slate-200 bg-slate-100/80 p-3 sm:p-5">
        <div
          ref={posterRef}
          id="sulingjek-infographic-poster"
          style={{
            width: '920px',
            margin: '0 auto',
            backgroundColor: '#ffffff',
            color: '#0f172a',
            borderRadius: '16px',
            border: '1px solid #e2e8f0',
            overflow: 'hidden',
            fontFamily: 'Plus Jakarta Sans, ui-sans-serif, system-ui, sans-serif',
          }}
        >
          {/* Poster Top Banner */}
          <div
            style={{
              backgroundColor: '#0f172a',
              color: '#ffffff',
              padding: '28px 34px',
              borderBottom: '4px solid #059669',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: '24px',
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    color: '#34d399',
                    textTransform: 'uppercase',
                    marginBottom: '6px',
                  }}
                >
                  Laporan Resmi Survei Guru · SDIT AL FIKRI
                </div>
                <h2
                  style={{
                    fontSize: '26px',
                    fontWeight: 800,
                    lineHeight: 1.2,
                    margin: 0,
                    color: '#ffffff',
                  }}
                >
                  Infografis Hasil {surveyConfig.title}
                </h2>
                <p
                  style={{
                    fontSize: '13px',
                    color: '#cbd5e1',
                    marginTop: '6px',
                    marginBottom: 0,
                    lineHeight: 1.5,
                    maxWidth: '620px',
                  }}
                >
                  {surveyConfig.subtitle}
                </p>
              </div>

              <div
                style={{
                  textAlign: 'right',
                  flexShrink: 0,
                  backgroundColor: '#1e293b',
                  border: '1px solid #334155',
                  borderRadius: '12px',
                  padding: '12px 16px',
                }}
              >
                <div style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 600 }}>
                  SKOR KEPUASAN RATA-RATA
                </div>
                <div
                  style={{
                    fontSize: '28px',
                    fontWeight: 800,
                    color: '#fbbf24',
                    lineHeight: 1.15,
                    marginTop: '2px',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {stats.overallAvg}{' '}
                  <span style={{ fontSize: '14px', color: '#94a3b8', fontWeight: 600 }}>
                    / 5.0
                  </span>
                </div>
                <div style={{ fontSize: '11px', color: '#cbd5e1', marginTop: '2px' }}>
                  {stats.submittedCount} responden guru
                </div>
              </div>
            </div>
          </div>

          {/* Poster Body */}
          <div style={{ padding: '26px 34px', display: 'flex', flexDirection: 'column', gap: '22px' }}>
            {/* 4 Key KPI Strip */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                gap: '14px',
              }}
            >
              <div
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '14px 16px',
                }}
              >
                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
                  Partisipasi Guru
                </div>
                <div
                  style={{
                    fontSize: '22px',
                    fontWeight: 800,
                    color: '#0f172a',
                    marginTop: '4px',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {stats.participationPct}%
                </div>
                <div style={{ fontSize: '11px', color: '#059669', fontWeight: 600, marginTop: '2px' }}>
                  {stats.submittedCount} dari {stats.totalActive} guru aktif
                </div>
              </div>

              <div
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '14px 16px',
                }}
              >
                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
                  Kepuasan Keseluruhan
                </div>
                <div
                  style={{
                    fontSize: '22px',
                    fontWeight: 800,
                    color: '#d97706',
                    marginTop: '4px',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {Math.min(100, Math.round((Number(stats.overallAvg) / 5) * 100))}%
                </div>
                <div style={{ fontSize: '11px', color: '#475569', marginTop: '2px' }}>
                  Skor {stats.overallAvg} dari skala 5.0
                </div>
              </div>

              <div
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '14px 16px',
                }}
              >
                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
                  Perangkat Utama
                </div>
                <div
                  style={{
                    fontSize: '18px',
                    fontWeight: 800,
                    color: '#0f172a',
                    marginTop: '6px',
                  }}
                >
                  {analytics.dominantDeviceLabel}
                </div>
                <div style={{ fontSize: '11px', color: '#475569', marginTop: '4px' }}>
                  Akses pengisian responden
                </div>
              </div>

              <div
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '14px 16px',
                }}
              >
                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
                  Usulan &amp; Masukan Fitur
                </div>
                <div
                  style={{
                    fontSize: '22px',
                    fontWeight: 800,
                    color: '#0f172a',
                    marginTop: '4px',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {analytics.highlights.length}
                </div>
                <div style={{ fontSize: '11px', color: '#475569', marginTop: '2px' }}>
                  Ide &amp; catatan untuk PaJek
                </div>
              </div>
            </div>

            {/* Middle Grid: Rating Breakdown + Star & Device Distribution */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1.45fr 1fr',
                gap: '18px',
                alignItems: 'stretch',
              }}
            >
              {/* Left: Skor 4 Aspek Penilaian */}
              <div
                style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '18px 20px',
                  backgroundColor: '#ffffff',
                }}
              >
                <div
                  style={{
                    fontSize: '13px',
                    fontWeight: 800,
                    color: '#0f172a',
                    marginBottom: '14px',
                  }}
                >
                  Hasil Penilaian Per Pertanyaan (Skala 1–5)
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {ratingQuestions.map((q, idx) => {
                    const avgStr = getQuestionAvg(q.id);
                    const avgNum = Number(avgStr) || 0;
                    const pct = Math.min(100, Math.round((avgNum / 5) * 100));
                    return (
                      <div key={q.id}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'baseline',
                            gap: '12px',
                            marginBottom: '4px',
                          }}
                        >
                          <div style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>
                            {idx + 1}. {q.shortLabel}
                          </div>
                          <div
                            style={{
                              fontSize: '12px',
                              fontWeight: 800,
                              color: '#b45309',
                              fontVariantNumeric: 'tabular-nums',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {avgStr} / 5 ({pct}%)
                          </div>
                        </div>
                        <div
                          style={{
                            fontSize: '11px',
                            color: '#64748b',
                            marginBottom: '6px',
                            lineHeight: 1.4,
                          }}
                        >
                          {q.question}
                        </div>
                        <div
                          style={{
                            width: '100%',
                            height: '10px',
                            borderRadius: '999px',
                            backgroundColor: '#f1f5f9',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              width: `${pct}%`,
                              height: '100%',
                              borderRadius: '999px',
                              backgroundColor:
                                pct >= 85 ? '#059669' : pct >= 70 ? '#f59e0b' : '#ef4444',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right: Distribusi Bintang & Perangkat */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {/* Distribusi Bintang */}
                <div
                  style={{
                    border: '1px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '16px 18px',
                    backgroundColor: '#ffffff',
                  }}
                >
                  <div
                    style={{
                      fontSize: '13px',
                      fontWeight: 800,
                      color: '#0f172a',
                      marginBottom: '10px',
                    }}
                  >
                    Distribusi Pilihan Bintang
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                    {[5, 4, 3, 2, 1].map((star) => {
                      const count = analytics.starCounts[star] || 0;
                      const pct =
                        analytics.totalVotes > 0
                          ? Math.round((count / analytics.totalVotes) * 100)
                          : 0;
                      return (
                        <div
                          key={star}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            fontSize: '11px',
                          }}
                        >
                          <span
                            style={{
                              width: '34px',
                              fontWeight: 700,
                              color: '#334155',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {star} ★
                          </span>
                          <div
                            style={{
                              flex: 1,
                              height: '8px',
                              borderRadius: '999px',
                              backgroundColor: '#f1f5f9',
                              overflow: 'hidden',
                            }}
                          >
                            <div
                              style={{
                                width: `${pct}%`,
                                height: '100%',
                                borderRadius: '999px',
                                backgroundColor: '#fbbf24',
                              }}
                            />
                          </div>
                          <span
                            style={{
                              width: '54px',
                              textAlign: 'right',
                              color: '#475569',
                              fontWeight: 600,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {count} ({pct}%)
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Distribusi Perangkat */}
                <div
                  style={{
                    border: '1px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '16px 18px',
                    backgroundColor: '#ffffff',
                  }}
                >
                  <div
                    style={{
                      fontSize: '13px',
                      fontWeight: 800,
                      color: '#0f172a',
                      marginBottom: '10px',
                    }}
                  >
                    Perangkat Responden
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                    {analytics.deviceRows.map((d) => (
                      <div key={d.label}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: '11px',
                            marginBottom: '4px',
                          }}
                        >
                          <span style={{ fontWeight: 600, color: '#334155' }}>
                            {d.label}
                          </span>
                          <span
                            style={{
                              fontWeight: 700,
                              color: '#0f172a',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {d.count} guru ({d.pct}%)
                          </span>
                        </div>
                        <div
                          style={{
                            width: '100%',
                            height: '7px',
                            borderRadius: '999px',
                            backgroundColor: '#f1f5f9',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              width: `${d.pct}%`,
                              height: '100%',
                              borderRadius: '999px',
                              backgroundColor: d.color,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Section: Aspirasi & Usulan Fitur untuk PaJek (Q5) */}
            <div
              style={{
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '18px 20px',
                backgroundColor: '#f8fafc',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  marginBottom: '12px',
                  gap: '12px',
                }}
              >
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                    5. {textQuestion?.shortLabel || 'Usulan Fitur PaJek'} &amp; Aspirasi Guru
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                    &ldquo;
                    {textQuestion?.question ||
                      'Kira-kira fitur apa lagi nih yang perlu PaJek tambah biar kerja makin santai?'}
                    &rdquo;
                  </div>
                </div>
                <div
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    color: '#059669',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {analytics.highlights.length} Masukan Tercatat
                </div>
              </div>

              {visibleHighlights.length === 0 ? (
                <div
                  style={{
                    padding: '20px',
                    textAlign: 'center',
                    backgroundColor: '#ffffff',
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                    color: '#64748b',
                  }}
                >
                  Belum ada usulan fitur atau catatan guru yang masuk.
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gap: '10px',
                  }}
                >
                  {visibleHighlights.map((item, idx) => (
                    <div
                      key={item.id}
                      style={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: '10px',
                        padding: '11px 13px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: '6px',
                      }}
                    >
                      <div
                        style={{
                          fontSize: '12px',
                          color: '#1e293b',
                          lineHeight: 1.45,
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        &ldquo;{item.text}&rdquo;
                      </div>
                      {item.extraNote && (
                        <div
                          style={{
                            fontSize: '11px',
                            color: '#475569',
                            lineHeight: 1.35,
                          }}
                        >
                          Catatan: {item.extraNote}
                        </div>
                      )}
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          fontSize: '10.5px',
                          color: '#64748b',
                          borderTop: '1px solid #f1f5f9',
                          paddingTop: '6px',
                        }}
                      >
                        <span style={{ fontWeight: 700, color: '#0f172a' }}>
                          {showNames
                            ? `${item.teacherName} · ${item.roleTitle}`
                            : `Responden Guru #${idx + 1}`}
                        </span>
                        <span
                          style={{
                            fontWeight: 700,
                            color: '#b45309',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          ★ {item.rating}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {extraHighlightsCount > 0 && (
                <div
                  style={{
                    marginTop: '10px',
                    fontSize: '11px',
                    color: '#475569',
                    textAlign: 'center',
                    fontWeight: 600,
                  }}
                >
                  +{extraHighlightsCount} usulan lainnya tersimpan di rekap daftar jawaban Admin
                </div>
              )}
            </div>
          </div>

          {/* Poster Footer */}
          <div
            style={{
              padding: '14px 34px',
              borderTop: '1px solid #e2e8f0',
              backgroundColor: '#f8fafc',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '11px',
              color: '#64748b',
            }}
          >
            <span>
              Dihasilkan otomatis dari Panel Admin {surveyConfig.title} · SDIT AL FIKRI
            </span>
            <span>Dicetak pada {generatedDateLabel}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
