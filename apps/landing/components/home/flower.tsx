import type { CSSProperties } from 'react';

export type FlowerKind = 'lily' | 'rose' | 'peony' | 'aster';

interface Ring {
  petals: number;
  length: number;
  width: number;
  /** Turns the ring so its petals sit between those of the ring behind it. */
  offset?: number;
  pointed?: boolean;
  /** [at the heart, at the tip] */
  color: [string, string];
}

// Outer ring first. The colours come from the bouquet in the hero photo.
const FLOWERS: Record<FlowerKind, { rings: Ring[]; lift: number; lean: number; heart?: string }> = {
  lily: {
    lift: 34,
    lean: -16,
    rings: [
      { petals: 3, length: 142, width: 44, offset: 60, pointed: true, color: ['#b9b268', '#f1e9e2'] },
      { petals: 3, length: 136, width: 56, pointed: true, color: ['#d6cf7c', '#ffffff'] },
    ],
  },
  rose: {
    lift: 0,
    lean: 10,
    rings: [
      { petals: 7, length: 136, width: 70, color: ['#4d0012', '#d20f36'] },
      { petals: 6, length: 108, width: 60, offset: 26, color: ['#4d0012', '#e32349'] },
      { petals: 5, length: 78, width: 46, color: ['#43000f', '#c70c31'] },
      { petals: 4, length: 48, width: 32, offset: 40, color: ['#2e000a', '#a30525'] },
    ],
  },
  peony: {
    lift: 48,
    lean: -8,
    rings: [
      { petals: 9, length: 134, width: 52, color: ['#b8452f', '#ffc7b0'] },
      { petals: 8, length: 110, width: 46, offset: 20, color: ['#b8452f', '#ffb69b'] },
      { petals: 7, length: 84, width: 38, color: ['#a83a28', '#ffa588'] },
      { petals: 6, length: 58, width: 30, offset: 28, color: ['#97301f', '#f88e70'] },
      { petals: 4, length: 34, width: 20, color: ['#7f2415', '#ea7757'] },
    ],
  },
  aster: {
    lift: 16,
    lean: 18,
    heart: '#f2b632',
    rings: [
      { petals: 17, length: 130, width: 15, pointed: true, color: ['#4a2f96', '#b7a2f2'] },
      { petals: 17, length: 108, width: 14, offset: 10, pointed: true, color: ['#54379f', '#d3c6fb'] },
    ],
  },
};

/** The flower's own colours for its label: plain text while it's a bud, a filled pill once it's picked. */
export const FLOWER_LABEL: Record<FlowerKind, { text: string; pill: string }> = {
  lily: { text: 'text-[#f1ebc4]', pill: 'bg-linear-to-b from-white to-[#d9d27f] text-ink' },
  rose: { text: 'text-[#ff6f8c]', pill: 'bg-linear-to-b from-[#e0183f] to-[#8c0a26] text-white' },
  peony: { text: 'text-[#ffb69b]', pill: 'bg-linear-to-b from-[#ffd0bc] to-[#f58a6b] text-ink' },
  aster: { text: 'text-[#c3b2f8]', pill: 'bg-linear-to-b from-[#ddd3fd] to-[#9f86ea] text-ink' },
};

/** One petal, growing up from 0,0. */
function petalPath({ length: l, width: w, pointed }: Ring) {
  return pointed
    ? `M0 0C${-w} ${-l * 0.38} ${-w * 0.7} ${-l * 0.78} 0 ${-l}C${w * 0.7} ${-l * 0.78} ${w} ${-l * 0.38} 0 0Z`
    : `M0 0C${-w * 0.75} ${-l * 0.22} ${-w * 1.15} ${-l * 0.92} ${-w * 0.28} ${-l}Q0 ${-l * 0.93} ${w * 0.28} ${-l}C${w * 1.15} ${-l * 0.92} ${w * 0.75} ${-l * 0.22} 0 0Z`;
}

/** Petal angles from -180 to 180. The ones pointing up come last, so they are drawn in front of a closed bud. */
function angles({ petals, offset = 0 }: Ring) {
  return Array.from({ length: petals }, (_, i) => ((i * 360) / petals + offset + 180) % 360 - 180).sort((a, b) => Math.abs(b) - Math.abs(a));
}

/**
 * A flower that really opens: every petal fans out from the bud by the same amount, --open (0 to 1), which
 * globals.css animates on each ring (.bud and .bloom). Drawn in code, so there is nothing to download.
 * `stem` is where the stem ends; past 560 it grows out of the bottom of the drawing.
 */
export function Flower({ kind, open, id = kind, stem = 560 }: { kind: FlowerKind; open: boolean; id?: string; stem?: number }) {
  const { rings, lift, lean, heart } = FLOWERS[kind];
  const y = 150 + lift;
  const long = stem > 560;
  const leaves = long ? [y + 190, y + 340, y + 480] : [y + 190];
  return (
    <svg viewBox="0 0 300 560" aria-hidden="true" className={`sway h-full w-auto max-w-none overflow-visible ${open ? 'bloom' : 'bud'}`}>
      <defs>
        <linearGradient id={`${id}-stem`} gradientUnits="userSpaceOnUse" x1="0" y1={y} x2="0" y2={stem}>
          <stop offset={long ? 0.6 : 0} stopColor="#5d7a45" />
          <stop offset="1" stopColor="#5d7a45" stopOpacity="0" />
        </linearGradient>
        {rings.map((r, i) => (
          <linearGradient key={i} id={`${id}-${i}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={-r.length}>
            <stop stopColor={r.color[0]} />
            <stop offset="0.85" stopColor={r.color[1]} />
          </linearGradient>
        ))}
      </defs>
      <g fill="none" stroke={`url(#${id}-stem)`} strokeWidth="5" strokeLinecap="round">
        <path d={`M150 ${y}C${150 + lean} ${y + 120} ${150 - lean} ${y + 240} ${150 + lean * 0.4} 560${long ? `S${150 + lean * 1.4} ${stem - 120} ${150 - lean} ${stem}` : ''}`} />
      </g>
      {leaves.map((at, i) => {
        const side = lean > 0 === (i % 2 === 0) ? -1 : 1;
        return <path key={at} d={`M${150 + lean * 0.3} ${at}c${side * 14} -44 ${side * 46} -66 ${side * 74} -72c${side * -6} 36 ${side * -30} 66 ${side * -74} 72Z`} fill={`url(#${id}-stem)`} />;
      })}
      <g transform={`translate(150 ${y})`}>
        <path d="M0 14C-26 4 -30 -22 -24 -44C-10 -36 -3 -24 0 -12C3 -24 10 -36 24 -44C30 -22 26 4 0 14Z" fill="#4c6638" />
        {rings.map((r, i) => (
          <g key={i} className="ring" style={{ transitionDelay: `${i * 110}ms` }} fill={`url(#${id}-${i})`} stroke={r.color[0]} strokeOpacity="0.45">
            {angles(r).map((a) => (
              <path key={a} d={petalPath(r)} className="petal" style={{ '--a': `${a}deg` } as CSSProperties} />
            ))}
          </g>
        ))}
        {kind === 'lily' && (
          <g className="ring" style={{ transitionDelay: '260ms' }}>
            {[-150, 150, -90, 90, -30, 30].map((a) => (
              <g key={a} className="petal" style={{ '--a': `${a}deg` } as CSSProperties}>
                <path d="M0 0Q5 -30 0 -60" fill="none" stroke="#c9cf8f" strokeWidth="2" />
                <ellipse cy="-62" rx="7" ry="3.5" fill="#a4431a" />
              </g>
            ))}
          </g>
        )}
        {heart && (
          <g className="ring">
            <circle r="25" fill={heart} className="heart" />
            <circle r="13" fill="#c97f14" className="heart" />
          </g>
        )}
      </g>
    </svg>
  );
}
