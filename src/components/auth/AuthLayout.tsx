import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { FlaskLogo } from '../Icons'

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-col bg-white px-6 pb-12 dark:bg-page-dark">
      <Link to="/sign-in" className="flex items-center gap-2 py-8 md:px-10">
        <FlaskLogo className="h-10 w-10" />
        <span className="font-display text-2xl font-bold text-slate-800 dark:text-white">LabTrack</span>
      </Link>
      <div className="mx-auto w-full max-w-lg pt-2 md:pt-8">{children}</div>
    </div>
  )
}

export const fieldClass =
  'w-full rounded-lg border-b-2 border-slate-200 bg-slate-100 px-4 py-3 outline-none focus:border-link dark:border-slate-600 dark:bg-slate-700'

export const bigButton =
  'w-full rounded-full bg-brand py-3 font-semibold text-white shadow-lg shadow-green-200 hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-50 dark:shadow-none'
