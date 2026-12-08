import { NavLink } from 'react-router-dom'

import { mainNavItems } from '@/components/nav-items'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'

const ADVISOR_PATH = '/consultor'

export function BottomNav() {
  const isMobile = useIsMobile()
  if (!isMobile) return null

  return (
    <nav
      aria-label="Navegação principal"
      className="bg-background z-40 shrink-0 border-t pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="flex items-center justify-around px-2">
        {mainNavItems.map((item) => (
          <li key={item.to} className="flex-1">
            <NavLink
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'text-muted-foreground focus-visible:ring-ring flex min-h-14 min-w-11 flex-col items-center justify-center gap-0.5 rounded-md text-xs font-medium outline-none focus-visible:ring-2',
                  isActive && 'text-foreground',
                  item.to === ADVISOR_PATH && 'text-ink-2',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {item.to === ADVISOR_PATH ? (
                    <span
                      className={cn(
                        'from-ai-from to-ai-to flex size-10 items-center justify-center rounded-full bg-gradient-to-br text-white',
                        isActive && 'ring-ring ring-2',
                      )}
                    >
                      <item.icon className="size-5" aria-hidden />
                    </span>
                  ) : (
                    <item.icon className="size-5" aria-hidden />
                  )}
                  <span>{item.label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
