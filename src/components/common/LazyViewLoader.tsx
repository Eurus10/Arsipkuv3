import React from 'react';

interface LazyViewLoaderProps {
  label?: string;
  minHeight?: string;
}

interface SchoolBookPencilLoaderProps {
  title?: string;
  subtitle?: string;
  compact?: boolean;
}

function getFriendlyLoadingSubtitle(title?: string): string {
  const normalized = (title || '').toLowerCase();
  if (normalized.includes('olah nilai') || normalized.includes('daftar nilai')) {
    return 'Merapikan buku rapor & daftar nilai...';
  }
  if (normalized.includes('analisis')) {
    return 'Menyiapkan lembar analisis soal & grafik...';
  }
  if (normalized.includes('unduhan') || normalized.includes('berkas')) {
    return 'Membuka kotak berkas analisis...';
  }
  if (normalized.includes('rapor')) {
    return 'Menyiapkan format buku rapor siswa...';
  }
  return 'Menyiapkan lembar kerja guru...';
}

export const SchoolBookPencilLoader: React.FC<SchoolBookPencilLoaderProps> = ({
  title = 'Memuat modul...',
  subtitle,
  compact = false,
}) => {
  const resolvedSubtitle = subtitle || getFriendlyLoadingSubtitle(title);

  return (
    <div
      className={`flex flex-col items-center justify-center text-center ${
        compact ? 'py-8 px-4' : ''
      }`}
      role="status"
      aria-live="polite"
    >
      {/* Cute Dancing Book & Pencil Illustration */}
      <div
        className={`relative flex items-center justify-center rounded-3xl bg-gradient-to-br from-emerald-50 via-teal-50/80 to-amber-50/70 border border-emerald-200/70 shadow-sm ${
          compact ? 'w-20 h-20 mb-3.5' : 'w-24 h-24 mb-4'
        }`}
      >
        <svg
          viewBox="0 0 96 96"
          className={compact ? 'w-16 h-16 overflow-visible' : 'w-20 h-20 overflow-visible'}
          aria-hidden="true"
        >
          {/* Soft shadow under book */}
          <ellipse cx="48" cy="79" rx="25" ry="4.5" fill="#0F766E" fillOpacity="0.12" />

          {/* Open Notebook */}
          <g className="school-loader-book">
            {/* Green outer cover */}
            <rect
              x="16"
              y="33"
              width="64"
              height="39"
              rx="6"
              fill="#059669"
              stroke="#047857"
              strokeWidth="2"
            />
            {/* Left page */}
            <path
              d="M20 35.5C20 34.4 20.9 33.5 22 33.5H45C46.7 33.5 48 34.8 48 36.5V68.5C45.5 66.8 42.3 66 38.5 66H22C20.9 66 20 65.1 20 64V35.5Z"
              fill="#FFFDF7"
              stroke="#CBD5E1"
              strokeWidth="1.5"
            />
            {/* Right page */}
            <path
              d="M76 35.5C76 34.4 75.1 33.5 74 33.5H51C49.3 33.5 48 34.8 48 36.5V68.5C50.5 66.8 53.7 66 57.5 66H74C75.1 66 76 65.1 76 64V35.5Z"
              fill="#FFFFFF"
              stroke="#CBD5E1"
              strokeWidth="1.5"
            />
            {/* Center spine */}
            <line x1="48" y1="35" x2="48" y2="68" stroke="#94A3B8" strokeWidth="1.5" />
            {/* Cute bookmark ribbon */}
            <path d="M29 66V74L32.5 71.5L36 74V66Z" fill="#F97316" />

            {/* Left page notebook lines */}
            <line x1="25" y1="42" x2="42" y2="42" stroke="#94A3B8" strokeWidth="1.8" strokeLinecap="round" />
            <line x1="25" y1="48.5" x2="40" y2="48.5" stroke="#CBD5E1" strokeWidth="1.8" strokeLinecap="round" />
            <line x1="25" y1="55" x2="42" y2="55" stroke="#CBD5E1" strokeWidth="1.8" strokeLinecap="round" />
            <line x1="25" y1="60.5" x2="36" y2="60.5" stroke="#10B981" strokeWidth="2" strokeLinecap="round" />

            {/* Right page notebook lines */}
            <line x1="54" y1="42" x2="70" y2="42" stroke="#CBD5E1" strokeWidth="1.8" strokeLinecap="round" />
            <line x1="54" y1="48.5" x2="68" y2="48.5" stroke="#CBD5E1" strokeWidth="1.8" strokeLinecap="round" />
            {/* Fresh ink line being drawn */}
            <path
              d="M54 55.5C57 53.5 60 57.5 63.5 55.2C65.5 53.9 67.5 55.5 69.5 54.8"
              fill="none"
              stroke="#0D9488"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </g>

          {/* Twinkling mini sparkle */}
          <g className="school-loader-sparkle">
            <path
              d="M76 19L77.6 22.8L81.5 24.4L77.6 26L76 29.8L74.4 26L70.5 24.4L74.4 22.8Z"
              fill="#F59E0B"
            />
          </g>

          {/* Dancing Pencil */}
          <g className="school-loader-pencil">
            <g transform="translate(52 16) rotate(32)">
              {/* Pink eraser */}
              <rect x="0" y="0" width="9" height="6.5" rx="2.5" fill="#FB7185" stroke="#E11D48" strokeWidth="1.2" />
              {/* Silver ferrule */}
              <rect x="0" y="5.5" width="9" height="4" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="1" />
              {/* Golden yellow barrel */}
              <rect x="0" y="9.5" width="9" height="22" fill="#FBBF24" stroke="#D97706" strokeWidth="1.2" />
              <line x1="3" y1="10" x2="3" y2="31" stroke="#FEF3C7" strokeWidth="1.2" />
              <line x1="6" y1="10" x2="6" y2="31" stroke="#F59E0B" strokeWidth="1" />
              {/* Wood cone */}
              <polygon points="0,31.5 9,31.5 4.5,39.5" fill="#FDE68A" stroke="#D97706" strokeWidth="1.2" strokeLinejoin="round" />
              {/* Graphite tip */}
              <polygon points="3,36.8 6,36.8 4.5,39.8" fill="#1E293B" />
            </g>
          </g>
        </svg>
      </div>

      {/* Title & friendly message */}
      <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
        {title}
      </h3>
      <p className="text-xs text-slate-500 mt-1 max-w-[260px] leading-relaxed">
        {resolvedSubtitle}
      </p>

      {/* 3 Bouncing School Dots */}
      <div className="flex items-center justify-center gap-1.5 mt-3.5" aria-hidden="true">
        <span
          className="w-2 h-2 rounded-full bg-emerald-500 school-loader-dot"
          style={{ animationDelay: '0ms' }}
        />
        <span
          className="w-2 h-2 rounded-full bg-amber-400 school-loader-dot"
          style={{ animationDelay: '160ms' }}
        />
        <span
          className="w-2 h-2 rounded-full bg-sky-500 school-loader-dot"
          style={{ animationDelay: '320ms' }}
        />
      </div>
    </div>
  );
};

export const LazyViewLoader: React.FC<LazyViewLoaderProps> = ({
  label = 'Memuat modul...',
  minHeight = 'min-h-[400px]',
}) => {
  return (
    <div
      className={`w-full ${minHeight} flex flex-col items-center justify-center p-6 sm:p-8 animate-[fadeIn_180ms_ease-out]`}
    >
      <div className="bg-white/95 border border-slate-200/90 rounded-3xl px-8 py-7 shadow-lg shadow-slate-200/60 max-w-sm w-full">
        <SchoolBookPencilLoader title={label} />
      </div>
    </div>
  );
};

export const LazyModalLoader: React.FC<{ title?: string }> = ({
  title = 'Memuat Generator...',
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-sm animate-[fadeIn_180ms_ease-out]">
      <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 max-w-sm w-full shadow-2xl">
        <SchoolBookPencilLoader title={title} />
      </div>
    </div>
  );
};
