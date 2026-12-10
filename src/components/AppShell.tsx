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
  { to: '/history', label: 'History', icon: HistoryIcon },
]
// Teachers share the student menu minus History (that page is a student's own record).
const facultyNav = studentNav.filter((n) => n.to !== '/history')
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
  const nav = role === 'admin' ? adminNav : role === 'nas' ? nasNav : role === 'student' ? studentNav : facultyNav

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

      {/* Bottom bar on phones: up to 4 pages, the rest under "More". */}
      <PhoneNav nav={nav} pathname={location.pathname} />
    </div>
  )
}

type NavItem = (typeof adminNav)[number]

function PhoneNav({ nav, pathname }: { nav: NavItem[]; pathname: string }) {
  const [open, setOpen] = useState(false)
  const main = nav.length > 5 ? nav.slice(0, 4) : nav
  const extra = nav.length > 5 ? nav.slice(4) : []
  const isOn = (to: string) => (to === '/admin' ? pathname === '/admin' : pathname === to || pathname.startsWith(to + '/'))
  const extraOn = extra.some((x) => isOn(x.to))
  const tab = (active: boolean) =>
    `relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold ${active ? 'text-link' : 'text-slate-400'}`
  const dot = <span className="absolute top-0 h-1 w-8 rounded-b-full bg-link" />

  return (
    <>
      {open && (
        <div className="no-print fixed inset-0 z-30 md:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-slate-900/30 backdrop-blur-[2px]" />
          <div
            className="animate-rise absolute inset-x-3 rounded-3xl bg-white p-3 shadow-xl dark:bg-card-dark"
            style={{ bottom: 'calc(4.5rem + env(safe-area-inset-bottom))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <p className="px-2 pb-2 text-xs font-semibold tracking-wide text-slate-400 uppercase">More pages</p>
            <div className="grid grid-cols-3 gap-2">
              {extra.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setOpen(false)}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl px-2 py-3 text-center text-xs font-semibold ${
                    isOn(to) ? 'bg-brand-soft text-link dark:bg-slate-700' : 'text-slate-500 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  <Icon />
                  {label}
                </NavLink>
              ))}
            </div>
          </div>
        </div>
      )}
      <nav
        aria-label="Main"
        className="no-print fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-200 bg-white/95 backdrop-blur md:hidden dark:border-slate-700 dark:bg-card-dark/95"
        style={{ height: 'calc(4rem + env(safe-area-inset-bottom))', paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {main.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} end={to === '/admin'} to={to} onClick={() => setOpen(false)} className={({ isActive }) => tab(isActive)}>
            {({ isActive }) => (
              <>
                {isActive && dot}
                <Icon />
                <span className="max-w-full truncate px-1">{label}</span>
              </>
            )}
          </NavLink>
        ))}
        {extra.length > 0 && (
          <button type="button" onClick={() => setOpen(!open)} className={tab(open || extraOn)} aria-expanded={open}>
            {extraOn && !open && dot}
            <MoreIcon />
            <span className="max-w-full truncate px-1">More</span>
          </button>
        )}
      </nav>
    </>
  )
}

function MoreIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="currentColor" aria-hidden>
      <circle cx="5" cy="12" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="19" cy="12" r="2" />
    </svg>
  )
}
