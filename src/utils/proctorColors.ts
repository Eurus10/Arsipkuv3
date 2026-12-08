/**
 * Proctor Code Color Accent System
 * Provides unique, vibrant, and high-contrast color accents for each teacher code.
 */

export interface ProctorColorConfig {
  code: string;
  badge: string;
  badgeHover: string;
  badgeSolid: string;
  text: string;
  border: string;
  bg: string;
  dot: string;
  cardBg: string;
}

const PROCTOR_PALETTES: Array<Omit<ProctorColorConfig, 'code'>> = [
  // 0: Emerald (Green) - Code A
  {
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    badgeHover: 'hover:bg-emerald-100 hover:border-emerald-300',
    badgeSolid: 'bg-emerald-600 text-white shadow-sm',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
    bg: 'bg-emerald-50',
    dot: 'bg-emerald-500',
    cardBg: 'bg-emerald-50/70',
  },
  // 1: Sky (Light Blue) - Code B
  {
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
    badgeHover: 'hover:bg-sky-100 hover:border-sky-300',
    badgeSolid: 'bg-sky-600 text-white shadow-sm',
    text: 'text-sky-700',
    border: 'border-sky-200',
    bg: 'bg-sky-50',
    dot: 'bg-sky-500',
    cardBg: 'bg-sky-50/70',
  },
  // 2: Amber (Gold) - Code C
  {
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    badgeHover: 'hover:bg-amber-100 hover:border-amber-300',
    badgeSolid: 'bg-amber-600 text-white shadow-sm',
    text: 'text-amber-800',
    border: 'border-amber-200',
    bg: 'bg-amber-50',
    dot: 'bg-amber-500',
    cardBg: 'bg-amber-50/70',
  },
  // 3: Violet (Purple) - Code D
  {
    badge: 'bg-violet-50 text-violet-700 border-violet-200',
    badgeHover: 'hover:bg-violet-100 hover:border-violet-300',
    badgeSolid: 'bg-violet-600 text-white shadow-sm',
    text: 'text-violet-700',
    border: 'border-violet-200',
    bg: 'bg-violet-50',
    dot: 'bg-violet-500',
    cardBg: 'bg-violet-50/70',
  },
  // 4: Rose (Coral/Pink) - Code E
  {
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    badgeHover: 'hover:bg-rose-100 hover:border-rose-300',
    badgeSolid: 'bg-rose-600 text-white shadow-sm',
    text: 'text-rose-700',
    border: 'border-rose-200',
    bg: 'bg-rose-50',
    dot: 'bg-rose-500',
    cardBg: 'bg-rose-50/70',
  },
  // 5: Teal (Teal) - Code F
  {
    badge: 'bg-teal-50 text-teal-700 border-teal-200',
    badgeHover: 'hover:bg-teal-100 hover:border-teal-300',
    badgeSolid: 'bg-teal-600 text-white shadow-sm',
    text: 'text-teal-700',
    border: 'border-teal-200',
    bg: 'bg-teal-50',
    dot: 'bg-teal-500',
    cardBg: 'bg-teal-50/70',
  },
  // 6: Indigo (Indigo) - Code G
  {
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    badgeHover: 'hover:bg-indigo-100 hover:border-indigo-300',
    badgeSolid: 'bg-indigo-600 text-white shadow-sm',
    text: 'text-indigo-700',
    border: 'border-indigo-200',
    bg: 'bg-indigo-50',
    dot: 'bg-indigo-500',
    cardBg: 'bg-indigo-50/70',
  },
  // 7: Orange (Warm Orange) - Code H
  {
    badge: 'bg-orange-50 text-orange-700 border-orange-200',
    badgeHover: 'hover:bg-orange-100 hover:border-orange-300',
    badgeSolid: 'bg-orange-600 text-white shadow-sm',
    text: 'text-orange-700',
    border: 'border-orange-200',
    bg: 'bg-orange-50',
    dot: 'bg-orange-500',
    cardBg: 'bg-orange-50/70',
  },
  // 8: Fuchsia (Magenta) - Code I
  {
    badge: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200',
    badgeHover: 'hover:bg-fuchsia-100 hover:border-fuchsia-300',
    badgeSolid: 'bg-fuchsia-600 text-white shadow-sm',
    text: 'text-fuchsia-700',
    border: 'border-fuchsia-200',
    bg: 'bg-fuchsia-50',
    dot: 'bg-fuchsia-500',
    cardBg: 'bg-fuchsia-50/70',
  },
  // 9: Lime (Lime Green) - Code J
  {
    badge: 'bg-lime-50 text-lime-800 border-lime-300',
    badgeHover: 'hover:bg-lime-100 hover:border-lime-400',
    badgeSolid: 'bg-lime-600 text-white shadow-sm',
    text: 'text-lime-800',
    border: 'border-lime-300',
    bg: 'bg-lime-50',
    dot: 'bg-lime-500',
    cardBg: 'bg-lime-50/70',
  },
  // 10: Cyan (Cyan) - Code K
  {
    badge: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    badgeHover: 'hover:bg-cyan-100 hover:border-cyan-300',
    badgeSolid: 'bg-cyan-600 text-white shadow-sm',
    text: 'text-cyan-700',
    border: 'border-cyan-200',
    bg: 'bg-cyan-50',
    dot: 'bg-cyan-500',
    cardBg: 'bg-cyan-50/70',
  },
  // 11: Pink (Pink) - Code L
  {
    badge: 'bg-pink-50 text-pink-700 border-pink-200',
    badgeHover: 'hover:bg-pink-100 hover:border-pink-300',
    badgeSolid: 'bg-pink-600 text-white shadow-sm',
    text: 'text-pink-700',
    border: 'border-pink-200',
    bg: 'bg-pink-50',
    dot: 'bg-pink-500',
    cardBg: 'bg-pink-50/70',
  },
  // 12: Yellow (Warm Gold) - Code M
  {
    badge: 'bg-yellow-50 text-yellow-800 border-yellow-300',
    badgeHover: 'hover:bg-yellow-100 hover:border-yellow-400',
    badgeSolid: 'bg-yellow-500 text-slate-950 shadow-sm font-black',
    text: 'text-yellow-800',
    border: 'border-yellow-300',
    bg: 'bg-yellow-50',
    dot: 'bg-yellow-500',
    cardBg: 'bg-yellow-50/70',
  },
  // 13: Blue (Royal Blue) - Code N
  {
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    badgeHover: 'hover:bg-blue-100 hover:border-blue-300',
    badgeSolid: 'bg-blue-600 text-white shadow-sm',
    text: 'text-blue-700',
    border: 'border-blue-200',
    bg: 'bg-blue-50',
    dot: 'bg-blue-500',
    cardBg: 'bg-blue-50/70',
  },
  // 14: Purple (Deep Purple) - Code O
  {
    badge: 'bg-purple-50 text-purple-700 border-purple-200',
    badgeHover: 'hover:bg-purple-100 hover:border-purple-300',
    badgeSolid: 'bg-purple-600 text-white shadow-sm',
    text: 'text-purple-700',
    border: 'border-purple-200',
    bg: 'bg-purple-50',
    dot: 'bg-purple-500',
    cardBg: 'bg-purple-50/70',
  },
  // 15: Red (Crimson) - Code P
  {
    badge: 'bg-red-50 text-red-700 border-red-200',
    badgeHover: 'hover:bg-red-100 hover:border-red-300',
    badgeSolid: 'bg-red-600 text-white shadow-sm',
    text: 'text-red-700',
    border: 'border-red-200',
    bg: 'bg-red-50',
    dot: 'bg-red-500',
    cardBg: 'bg-red-50/70',
  },
  // 16: Green (Leaf Green) - Code Q
  {
    badge: 'bg-green-50 text-green-700 border-green-200',
    badgeHover: 'hover:bg-green-100 hover:border-green-300',
    badgeSolid: 'bg-green-600 text-white shadow-sm',
    text: 'text-green-700',
    border: 'border-green-200',
    bg: 'bg-green-50',
    dot: 'bg-green-500',
    cardBg: 'bg-green-50/70',
  },
];

/**
 * Get distinct styling configuration for a teacher code
 */
export function getProctorCodeColor(code: string | undefined | null): ProctorColorConfig {
  const clean = (code || '').trim().toUpperCase();
  if (!clean || clean === '—' || clean === '-') {
    return {
      code: '',
      badge: 'bg-slate-100 border-slate-200 text-slate-400 hover:border-slate-300',
      badgeHover: 'hover:border-slate-300',
      badgeSolid: 'bg-slate-200 text-slate-600',
      text: 'text-slate-500',
      border: 'border-slate-200',
      bg: 'bg-transparent',
      dot: 'bg-slate-400',
      cardBg: 'bg-slate-50',
    };
  }

  // If single letter A-Z, map directly to palette index (A->0, B->1, etc.)
  let idx = 0;
  if (/^[A-Z]$/.test(clean)) {
    idx = (clean.charCodeAt(0) - 65) % PROCTOR_PALETTES.length;
  } else {
    // Hash for multi-char codes (e.g. AA, 01, G1)
    let hash = 0;
    for (let i = 0; i < clean.length; i++) {
      hash = (hash * 31 + clean.charCodeAt(i)) % PROCTOR_PALETTES.length;
    }
    idx = Math.abs(hash);
  }

  const palette = PROCTOR_PALETTES[idx];
  return {
    code: clean,
    ...palette,
  };
}

/**
 * Clean & Restful Cell Style helper:
 * Keeps the matrix neutral white/slate by default for legibility,
 * and illuminates only the active spotlighted teacher on hover/click.
 */
export function getProctorMatrixCellStyle({
  code,
  isConflict = false,
  isSpotlight = false,
  hasActiveSpotlight = false,
}: {
  code?: string | null;
  isConflict?: boolean;
  isSpotlight?: boolean;
  hasActiveSpotlight?: boolean;
}): string {
  const clean = (code || '').trim().toUpperCase();
  const isFilled = clean && clean !== '—' && clean !== '-';

  // 1. Conflict State takes highest priority (Alert in Rose)
  if (isConflict) {
    return 'bg-rose-50 border-2 border-rose-500 text-rose-700 font-black shadow-xs';
  }

  // 2. Empty / Unassigned State
  if (!isFilled) {
    return hasActiveSpotlight
      ? 'bg-slate-50/40 border-slate-100 text-slate-300 select-none'
      : 'bg-slate-50 border border-slate-200 text-slate-400 hover:border-slate-300 select-none';
  }

  // 3. Spotlight Active State
  if (hasActiveSpotlight) {
    if (isSpotlight) {
      return 'bg-emerald-600 text-white font-black border border-emerald-700 ring-2 ring-emerald-500/30 shadow-md scale-105 z-20 transition-all';
    }
    // Dimmed out when other teacher is spotlighted
    return 'opacity-30 bg-slate-50 text-slate-400 border-slate-200 transition-all';
  }

  // 4. Default Restful Light State
  return 'bg-white text-slate-800 border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-800 font-bold transition-all shadow-2xs';
}

