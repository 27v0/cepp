/** Abstract Cappadocia scenes in the hero's palette, one per Local topic. Pure SVG, so offline and tiny. */
const C = { sky: '#e9e5c9', peach: '#e8af8b', clay: '#cb8e6c', rust: '#966754', dusk: '#594d4c', mist: '#ddcebb' };

const SCENES: React.ReactNode[] = [
  // 0 · getting around: winding road through layered hills
  <>
    <rect width="200" height="100" fill={C.sky} />
    <circle cx="150" cy="30" r="16" fill={C.peach} />
    <path d="M0 62 Q50 40 100 58 T200 50 V100 H0Z" fill={C.clay} />
    <path d="M0 78 Q60 60 120 76 T200 70 V100 H0Z" fill={C.rust} />
    <path d="M30 100 C70 86 60 74 110 70 S170 64 200 62" stroke={C.sky} strokeWidth="3" strokeDasharray="6 5" fill="none" />
  </>,
  // 1 · apps: grid of dots like a screen, sun rising behind
  <>
    <rect width="200" height="100" fill={C.dusk} />
    <circle cx="100" cy="100" r="52" fill={C.clay} />
    <circle cx="100" cy="100" r="34" fill={C.peach} />
    {Array.from({ length: 60 }, (_, i) => (
      <circle key={i} cx={14 + (i % 12) * 16} cy={14 + Math.floor(i / 12) * 14} r="1.6" fill={C.sky} opacity={0.55} />
    ))}
  </>,
  // 2 · money: stacked discs like coins / balloons
  <>
    <rect width="200" height="100" fill={C.peach} />
    <circle cx="60" cy="46" r="26" fill={C.clay} />
    <circle cx="104" cy="58" r="20" fill={C.rust} />
    <circle cx="142" cy="38" r="14" fill={C.sky} />
    <path d="M0 86 H200 V100 H0Z" fill={C.dusk} />
    <path d="M60 72 V86 M104 78 V86 M142 52 V86" stroke={C.dusk} strokeWidth="1.5" />
  </>,
  // 3 · manners: tea-glass arches like rock-cut doorways
  <>
    <rect width="200" height="100" fill={C.clay} />
    {[20, 70, 120, 170].map((x, i) => (
      <path key={x} d={`M${x - 16} 100 V${56 - (i % 2) * 10} a16 16 0 0 1 32 0 V100Z`} fill={i % 2 ? C.rust : C.dusk} />
    ))}
    <circle cx="100" cy="22" r="9" fill={C.sky} />
  </>,
  // 4 · fall for: fairy chimneys with one warning-red cap
  <>
    <rect width="200" height="100" fill={C.mist} />
    {[
      [30, 44, C.clay], [62, 30, C.rust], [96, 50, C.clay], [130, 26, C.dusk], [166, 40, C.rust],
    ].map(([x, top, fill]) => (
      <g key={x as number}>
        <path d={`M${(x as number) - 13} 100 L${(x as number) - 6} ${(top as number) + 8} h12 L${(x as number) + 13} 100Z`} fill={fill as string} />
        <ellipse cx={x as number} cy={(top as number) + 6} rx="9" ry="6" fill={x === 130 ? '#d71921' : C.dusk} />
      </g>
    ))}
  </>,
];

export function TopicArt({ variant, className }: { variant: number; className?: string }) {
  return (
    <svg viewBox="0 0 200 100" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      {SCENES[((variant % SCENES.length) + SCENES.length) % SCENES.length]}
    </svg>
  );
}
