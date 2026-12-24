import { NavLink } from 'react-router-dom'

const PAGES = [
  // Two people.
  { to: '/players', label: 'Players', icon: 'M8.5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2.5 19c0-3 2.5-5 6-5s6 2 6 5M16 5.3a3 3 0 0 1 0 5.4M17.5 14.3c2.4.6 4 2.3 4 4.7' },
  // A list.
  { to: '/matches', label: 'Matches', icon: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01' },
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
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-page pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:bottom-auto md:border-t-0 md:border-b"
    >
      <ul className="mx-auto grid max-w-4xl grid-cols-5 md:flex md:gap-6 md:px-4">
        {PAGES.map(({ to, label, icon }) => (
          <li key={to}>
            <NavLink
              to={to}
              className="flex h-14 flex-col items-center justify-center gap-1 text-xs font-medium text-muted hover:text-fg aria-[current=page]:text-accent md:flex-row md:gap-2 md:text-sm"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 md:size-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <path d={icon} />
              </svg>
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
