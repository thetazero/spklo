const LINES = [-3, -2, -1, 0, 1, 2, 3]

/** The net from the side with the ball landing on it, for behind a page's title. */
export function Net({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 150" aria-hidden="true" className={className}>
      <g className="stroke-ball-deep" fill="none" strokeWidth="4" strokeLinecap="round">
        <path d="M14 92 v38 M226 92 v38 M62 122 v24 M178 122 v24" strokeWidth="9" />
        <clipPath id="net-rim">
          <ellipse cx="120" cy="88" rx="108" ry="42" />
        </clipPath>
        <g clipPath="url(#net-rim)" strokeWidth="2.5">
          {LINES.map((i) => (
            <path key={`down${i}`} d={`M${120 + i * 26} 44 Q${120 + i * 33} 92 ${120 + i * 38} 132`} />
          ))}
          {LINES.map((i) => (
            <path key={`across${i}`} d={`M8 ${86 + i * 12} Q120 ${98 + i * 12} 232 ${86 + i * 12}`} />
          ))}
        </g>
        <ellipse cx="120" cy="88" rx="108" ry="42" strokeWidth="8" />
      </g>
      <circle cx="150" cy="58" r="19" className="animate-bounce-in fill-white stroke-ink motion-reduce:animate-none" strokeWidth="4" />
    </svg>
  )
}
