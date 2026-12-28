import React from 'react';

interface Props {
  name: string;
  fabric?: string;
  sku?: string;
  palette?: string;
  pattern?: string;
  className?: string;
}

const PALETTES: Record<string, { bg: string; accent: string; ink: string; border: string }> = {
  maroon: { bg: '#5B212A', accent: '#D6B978', ink: '#FFFDF7', border: '#8E414C' },
  blush: { bg: '#F4DFDE', accent: '#B48854', ink: '#5D2A31', border: '#E3C2C1' },
  emerald: { bg: '#154738', accent: '#D6B978', ink: '#F7F4EC', border: '#2E6C58' },
  indigo: { bg: '#22335A', accent: '#DFD6C3', ink: '#FAF8F3', border: '#3E5484' },
  royal: { bg: '#1B3A7A', accent: '#D8C9A3', ink: '#FAF8F3', border: '#355AA5' },
  turmeric: { bg: '#DFB654', accent: '#6C3D18', ink: '#3B230B', border: '#C99B34' },
  rosewine: { bg: '#7A3548', accent: '#E5CFA0', ink: '#FFFDF7', border: '#9D5267' },
  lavender: { bg: '#E3DAF0', accent: '#755B98', ink: '#3D2B54', border: '#CBBDE0' },
  plum: { bg: '#4E1F3A', accent: '#D6B978', ink: '#FFFDF7', border: '#75375A' },
  sage: { bg: '#DDE3D5', accent: '#5D6E51', ink: '#2F3A28', border: '#C0CBB3' },
  dustyblue: { bg: '#D6E0EB', accent: '#48607D', ink: '#24364C', border: '#BAC9D9' },
  terracotta: { bg: '#A55143', accent: '#E9CFA0', ink: '#FFFDF7', border: '#C06D5E' },
};

/**
 * Bespoke woven Indian textile lookbook visual used cleanly for curated swatch cards
 * and as a resilient zero-broken-image fallback.
 */
export const TextileCardVisual: React.FC<Props> = ({
  name,
  fabric,
  sku,
  palette = 'maroon',
  pattern = 'zari',
  className = '',
}) => {
  const c = PALETTES[palette] || PALETTES.maroon;
  const patternId = `weave-${palette}-${pattern}`;

  return (
    <div
      className={`relative w-full h-full overflow-hidden flex flex-col justify-between p-5 select-none ${className}`}
      style={{ backgroundColor: c.bg, color: c.ink }}
    >
      <svg
        className="absolute inset-0 w-full h-full opacity-25 pointer-events-none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          {pattern === 'block' || pattern === 'ikat' ? (
            <pattern id={patternId} width="36" height="36" patternUnits="userSpaceOnUse">
              <path d="M18 4L28 18L18 32L8 18Z" fill="none" stroke={c.accent} strokeWidth="1.2" />
              <circle cx="18" cy="18" r="2.2" fill={c.accent} />
            </pattern>
          ) : pattern === 'floral' ? (
            <pattern id={patternId} width="48" height="48" patternUnits="userSpaceOnUse">
              <circle cx="24" cy="24" r="7" fill="none" stroke={c.accent} strokeWidth="1.1" />
              <circle cx="24" cy="12" r="3" fill={c.accent} opacity="0.6" />
              <circle cx="24" cy="36" r="3" fill={c.accent} opacity="0.6" />
              <circle cx="12" cy="24" r="3" fill={c.accent} opacity="0.6" />
              <circle cx="36" cy="24" r="3" fill={c.accent} opacity="0.6" />
            </pattern>
          ) : pattern === 'pleat' ? (
            <pattern id={patternId} width="24" height="48" patternUnits="userSpaceOnUse">
              <path d="M6 0V48M18 0V48" stroke={c.accent} strokeWidth="1" opacity="0.7" />
              <path d="M0 12H24M0 36H24" stroke={c.accent} strokeWidth="0.6" opacity="0.4" />
            </pattern>
          ) : (
            <pattern id={patternId} width="44" height="44" patternUnits="userSpaceOnUse">
              <path d="M22 6C28 12 32 16 22 30C12 16 16 12 22 6Z" fill="none" stroke={c.accent} strokeWidth="1.2" />
              <circle cx="22" cy="18" r="2" fill={c.accent} />
              <path d="M0 44H44" stroke={c.accent} strokeWidth="0.7" opacity="0.6" />
            </pattern>
          )}
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>

      {/* Subtle gold woven selvedge border */}
      <div
        className="relative z-10 flex items-center justify-between text-[11px] tracking-[0.14em] uppercase opacity-80"
      >
        <span>{sku || 'CURATED'}</span>
        <span>{fabric || 'Atelier'}</span>
      </div>

      <div
        className="relative z-10 my-auto py-4 border-y"
        style={{ borderColor: `${c.accent}55` }}
      >
        <p className="font-serif text-xl sm:text-2xl leading-snug tracking-tight">
          {name}
        </p>
      </div>

      <div className="relative z-10 flex items-center justify-between text-[11px] opacity-75">
        <span>Handpicked Textile</span>
        <span style={{ color: c.accent }}>◆</span>
      </div>
    </div>
  );
};
