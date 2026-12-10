import { Suspense, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import Avatar from './Avatar'
import Backdrop from './Backdrop'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { ROLE_COLOR, ROLE_LABEL } from '../lib/types'
import NotificationBell from './NotificationBell'
import ThemeToggle from './ThemeToggle'
import { ClipboardIcon, ClockIcon, HistoryIcon, BoxIcon, ChargesIcon, ClassesIcon, DashboardIcon, DeskIcon, PeopleIcon, FlaskLogo, Wordmark, RequestsIcon } from './Icons'

const studentNav = [
  { to: '/classes', label: 'Classes', icon: ClassesIcon },
  { to: '/requests', label: 'Requests', icon: RequestsIcon },
]
const nasNav = [
  { to: '/desk', label: 'Lab desk', icon: DeskIcon },
  { to: '/prep', label: 'Prep list', icon: ClipboardIcon },
  { to: '/inventory', label: 'Inventory', icon: BoxIcon },
  { to: '/admin/reports', label: 'Reports', icon: ChargesIcon },
  { to: '/classes', label: 'Classes', icon: ClassesIcon },
  { to: '/schedule', label: 'Schedule', icon: ClockIcon },
]
const adminNav = [
  { to: '/admin', label: 'Dashboard', icon: DashboardIcon },
  { to: '/admin/people', label: 'People', icon: PeopleIcon },
  { to: '/classes', label: 'Classes', icon: ClassesIcon },
  { to: '/inventory', label: 'Inventory', icon: BoxIcon },
  { to: '/admin/reports', label: 'Reports', icon: ChargesIcon },
  { to: '/desk', label: 'Lab desk', icon: DeskIcon },
  { to: '/prep', label: 'Prep list', icon: ClipboardIcon },
  { to: '/schedule', label: 'NAS schedule', icon: ClockIcon },
  { to: '/admin/audit', label: 'Activity log', icon: HistoryIcon },
]

export default function AppShell() {
  const { session, profile } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()
  const role = profile?.role ?? 'student'
  const email = session?.user.email ?? ''
  const nav = role === 'admin' ? adminNav : role === 'nas' ? nasNav : studentNav

  return (
    <div className="relative isolate flex h-full flex-col print:block print:h-auto">
      <Backdrop />
      <header className="no-print relative z-20 flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white/80 px-4 backdrop-blur md:px-6 dark:border-slate-700 dark:bg-card-dark/80">
        <div className="flex items-center gap-2">
          <FlaskLogo />
          <Wordmark />
        </div>
        <div className="flex items-center gap-1.5 md:gap-3">
          <span className={`mr-1 rounded-full px-3 py-0.5 text-xs font-bold text-white ${ROLE_COLOR[role]}`}>{ROLE_LABEL[role]}</span>
          <ThemeToggle />
          <NotificationBell userId={session?.user.id ?? ''} />
          <div className="relative ml-1 flex">
            <button onClick={() => setMenuOpen(!menuOpen)} className="flex rounded-full" aria-label="Account menu">
              <Avatar url={profile?.avatar_url} name={profile?.full_name || email} />
            </button>
            {menuOpen && (
              <div className="absolute top-full right-0 z-30 mt-2 w-56 rounded-xl bg-white p-2 shadow-lg dark:bg-card-dark">
                {profile?.full_name && <p className="truncate px-3 pt-2 text-sm font-semibold">{profile.full_name}</p>}
                <p className="truncate px-3 pb-2 text-sm text-slate-500">{email}</p>
                <Link
                  to="/profile"
                  onClick={() => setMenuOpen(false)}
                  className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-700"
                >
                  My profile
                </Link>
                <button
                  onClick={() => supabase.auth.signOut()}
                  className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-700"
                >
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 print:block">
        {/* Left icon rail on tablets and computers */}
        <nav
          aria-label="Main"
          className="no-print hidden w-20 shrink-0 flex-col border-r border-slate-200 bg-white pt-4 md:flex dark:border-slate-700 dark:bg-card-dark"
        >
          {nav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              end={to === '/admin'}
              to={to}
              title={label}
              className={({ isActive }) =>
                `flex h-14 items-center justify-center border-l-4 ${
                  isActive ? 'border-link bg-sky-50 text-link dark:bg-slate-700' : 'border-transparent text-slate-400 hover:text-slate-600'
                }`
              }
            >
              <Icon />
            </NavLink>
          ))}
        </nav>

        <main className="min-w-0 flex-1 overflow-y-auto px-4 py-6 pb-24 md:px-16 md:pb-8 print:overflow-visible print:p-0">
          {profile?.requested_role && profile.role === 'student' && (
            <p className="no-print mx-auto mb-6 max-w-6xl rounded-xl bg-amber-50 p-4 text-sm text-amber-800 dark:bg-slate-700 dark:text-amber-200">
              Your {profile.requested_role === 'faculty' ? 'Teacher' : 'NAS'} request is waiting for a lab admin to approve it. Until then you see the student
              pages.
            </p>
          )}
          {profile?.role === 'nas' && !profile.department_id && (
            <p className="no-print mx-auto mb-6 max-w-6xl rounded-xl bg-amber-50 p-4 text-sm text-amber-800 dark:bg-slate-700 dark:text-amber-200">
              You don't have a lab yet, so the lab desk, prep list and inventory are empty. Ask the lab admin to assign your lab on the People page.
            </p>
          )}
          <div key={location.pathname} className="animate-rise">
            <Suspense fallback={<p className="p-8 text-center text-slate-400">Loading…</p>}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>

      {/* Bottom bar on phones */}
      <nav className="no-print fixed inset-x-0 bottom-0 flex h-16 border-t border-slate-200 bg-white md:hidden dark:border-slate-700 dark:bg-card-dark">
        {nav.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            end={to === '/admin'}
            to={to}
            className={({ isActive }) => `flex flex-1 flex-col items-center justify-center gap-1 text-xs ${isActive ? 'text-link' : 'text-slate-400'}`}
          >
            <Icon />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
