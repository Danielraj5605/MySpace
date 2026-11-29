export function AlmanacMark({ small = false }: { small?: boolean }) {
  return (
    <svg className={small ? "almanac-mark small" : "almanac-mark"} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <circle cx="20" cy="20" r="16" stroke="currentColor" />
      <path d="M8 25c4-2 8-2 12 0s8 2 12 0M10 29c4-2 7-1 10 0s6 2 10 0" stroke="currentColor" />
      <path d="M23 9a8 8 0 1 0 5 11 8 8 0 0 1-5-11Z" fill="currentColor" />
    </svg>
  );
}

// Fixed coordinates keep the engraved plate identical on server and client.
export function Horizon() {
  const farBank = "M-16 133 Q57 92 120 111 T248 108 Q314 80 386 100 T536 87 Q649 41 746 78";
  const nearBank = "M-16 99 C74 82 90 146 170 146 S283 111 372 136 S532 175 604 139 S680 102 746 111";
  return (
    <svg className="horizon" viewBox="0 0 720 220" fill="none" aria-hidden="true">
      <defs>
        <pattern id="moon-etch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(29)">
          <path d="M0 0v4" stroke="var(--night)" strokeWidth="1.8" />
        </pattern>
        <clipPath id="moon-disc"><circle cx="455" cy="60" r="39" /></clipPath>
        <linearGradient id="plate-fade" x2="0" y2="1">
          <stop stopColor="var(--paper)" /><stop offset=".78" stopColor="var(--paper)" /><stop offset="1" stopColor="var(--night)" stopOpacity="0" />
        </linearGradient>
        <mask id="plate"><rect width="720" height="220" fill="url(#plate-fade)" /></mask>
      </defs>
      <g mask="url(#plate)">
        <g stroke="var(--muted)" opacity=".32">
          <path d="M200 145 Q401 -60 612 54" strokeDasharray="2 7" />
          <circle cx="455" cy="60" r="49" strokeDasharray="1 5" />
        </g>
        <g fill="var(--paper)">
          {[[67,42],[143,66],[220,26],[285,62],[375,22],[554,45],[617,23],[671,64]].map(([x,y]) =>
            <circle key={x} cx={x} cy={y} r="1.3" />)}
          <path d="m310 15 1.2 4.8L316 21l-4.8 1.2L310 27l-1.2-4.8L304 21l4.8-1.2Z" />
        </g>
        <circle cx="455" cy="60" r="39" fill="var(--paper)" />
        <g clipPath="url(#moon-disc)">
          <circle cx="455" cy="60" r="39" fill="url(#moon-etch)" />
          <path d="M459 19c-25 18-30 58 2 83 38-6 52-59 14-82Z" fill="var(--paper)" />
        </g>
        <path d={farBank + " V230 H-16Z"} fill="var(--ink)" />
        <g stroke="var(--muted)" opacity=".43">
          {Array.from({length: 19}, (_, i) => <path key={i} d={farBank} transform={`translate(0 ${i*3.8})`} />)}
        </g>
        <path d={nearBank + " V230 H-16Z"} fill="var(--night)" />
        <g stroke="var(--haze)">
          {Array.from({length: 24}, (_, i) => <path key={i} d={nearBank} transform={`translate(0 ${i*3.5})`} />)}
        </g>
      </g>
    </svg>
  );
}
