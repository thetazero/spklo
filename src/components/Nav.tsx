import { NavLink } from 'react-router-dom'

const PAGES = [
  // Two people.
  { to: '/players', label: 'Players', icon: 'M8.5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2.5 19c0-3 2.5-5 6-5s6 2 6 5M16 5.3a3 3 0 0 1 0 5.4M17.5 14.3c2.4.6 4 2.3 4 4.7' },
  // A net between two sides.
  { to: '/matches', label: 'Matches', icon: 'M3.5 6h17v12h-17zM12 3.5v17M6.5 12h2M15.5 12h2' },
  // A rating going up over time.
  { to: '/details', label: 'Details', icon: 'M4 4v16h16M7.5 15l4-4.5 3 2.5 5-6.5' },
  // Scales.
  { to: '/balanced', label: 'Balanced', icon: 'M12 4v16M8 20h8M5 7h14M5 7l-2.5 6.5a2.8 2.8 0 0 0 5 0zM19 7l-2.5 6.5a2.8 2.8 0 0 0 5 0z' },
  // Bars.
  { to: '/stats', label: 'Stats', icon: 'M5 20v-7M12 20V4M19 20v-11' },
]

/** Every page: a bar under the thumb on a phone, across the top on anything wider. */
export function Nav() {
  return (
    <nav
      aria-label="Pages"
      className="fixed inset-x-0 bottom-0 z-20 bg-ink pb-[env(safe-area-inset-bottom)] text-white md:sticky md:top-0 md:bottom-auto"
    >
      <ul className="mx-auto grid max-w-5xl grid-cols-5 md:flex md:gap-1 md:px-1">
        {PAGES.map(({ to, label, icon }) => (
          <li key={to}>
            <NavLink
              to={to}
              className="group flex h-16 flex-col items-center justify-center gap-0.5 text-xs font-semibold aria-[current=page]:text-ball md:h-14 md:flex-row md:gap-2 md:px-3 md:text-base"
            >
              <span className="grid size-9 place-items-center rounded-full group-hover:bg-white/20 group-aria-[current=page]:bg-ball group-aria-[current=page]:text-ink md:size-8">
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 md:size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d={icon} />
                </svg>
              </span>
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
