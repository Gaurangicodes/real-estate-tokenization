import { NavLink } from 'react-router-dom'
import {
  Building2,
  Briefcase,
  ArrowLeftRight,
  TrendingUp,
  ShieldCheck,
} from 'lucide-react'

const links = [
  { name: 'Explore', path: '/', icon: Building2 },
  { name: 'Portfolio', path: '/portfolio', icon: Briefcase },
  { name: 'Market', path: '/marketplace', icon: ArrowLeftRight },
  { name: 'Income', path: '/income', icon: TrendingUp },
  { name: 'Admin', path: '/admin', icon: ShieldCheck },
]

export default function MobileNav() {
  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[#DADBD6] bg-[#F8F7F3]/95 px-1 py-1.5 backdrop-blur md:hidden"
    >
      {links.map((link) => {
        const Icon = link.icon
        return (
          <NavLink
            key={link.path}
            to={link.path}
            end={link.path === '/'}
            className={({ isActive }) =>
              `flex min-h-[44px] flex-col items-center justify-center gap-1 py-1.5 text-[11px] transition-colors ${
                isActive
                  ? 'font-semibold text-[#252B2D]'
                  : 'text-[#737A7D]'
              }`
            }
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span>{link.name}</span>
          </NavLink>
        )
      })}
    </nav>
  )
}
