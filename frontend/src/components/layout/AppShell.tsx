import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import {
  Building2,
  Briefcase,
  ArrowLeftRight,
  TrendingUp,
  ShieldCheck,
} from 'lucide-react'
import TopBar from './TopBar'
import MobileNav from './MobileNav'

interface AppShellProps {
  children: ReactNode
}

const navigation = [
  { name: 'Explore', path: '/', icon: Building2 },
  { name: 'Portfolio', path: '/portfolio', icon: Briefcase },
  { name: 'Marketplace', path: '/marketplace', icon: ArrowLeftRight },
  { name: 'Income', path: '/income', icon: TrendingUp },
  { name: 'Admin', path: '/admin', icon: ShieldCheck },
]

export default function AppShell({ children }: AppShellProps) {
  return (
    <div className="min-h-screen bg-[#F3F1EB] text-[#252B2D]">
      <div className="mx-auto flex min-h-screen max-w-[1600px]">
        {/* Tablet icon rail (md) + Desktop full sidebar (lg+) */}
        <aside className="hidden shrink-0 border-r border-[#DADBD6] bg-[#F8F7F3] md:flex md:w-[76px] md:flex-col lg:w-[248px]">
          <div className="border-b border-[#DADBD6] px-4 py-7 lg:px-7">
            <h1 className="text-center text-base font-semibold tracking-tight lg:text-left lg:text-xl">
              <span className="lg:hidden">
                E<span className="text-[#A58A63]">/X</span>
              </span>
              <span className="hidden lg:inline">
                ESTATE <span className="text-[#A58A63]">/ X</span>
              </span>
            </h1>
            <p className="mt-1 hidden text-[10px] tracking-[0.18em] text-[#737A7D] lg:block">
              DIGITAL PROPERTY OWNERSHIP
            </p>
          </div>

          <div className="px-2 py-8 lg:px-4">
            <p className="mb-4 hidden px-3 text-[10px] font-semibold tracking-[0.16em] text-[#929795] lg:block">
              WORKSPACE
            </p>

            <nav className="space-y-1" aria-label="Main navigation">
              {navigation.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.path === '/'}
                    title={item.name}
                    className={({ isActive }) =>
                      `flex items-center justify-center gap-3 px-3 py-3 text-sm transition-colors lg:justify-start ${
                        isActive
                          ? 'bg-[#EAE8E1] font-semibold text-[#252B2D]'
                          : 'text-[#737A7D] hover:bg-[#EEECE6] hover:text-[#252B2D]'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="hidden lg:inline">{item.name}</span>
                  </NavLink>
                )
              })}
            </nav>
          </div>

          <div className="mt-auto border-t border-[#DADBD6] p-4 lg:p-6">
            <p className="hidden text-[11px] leading-relaxed text-[#737A7D] lg:block">
              Educational prototype · Fictional assets & simulated payments only.
            </p>
            <p className="mt-2 text-center text-[10px] font-medium text-[#252B2D] lg:text-left lg:text-xs">
              v0.1.0
            </p>
          </div>
        </aside>

        {/* Main application area */}
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar />

          <main className="flex-1 px-4 py-6 pb-24 sm:px-7 md:pb-8 lg:px-10">
            {children}
          </main>
        </div>
      </div>

      <MobileNav />
    </div>
  )
}
