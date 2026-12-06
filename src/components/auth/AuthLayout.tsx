import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { FlaskLogo, Wordmark } from '../Icons'
import Backdrop from '../Backdrop'
import ThemeToggle from '../ThemeToggle'

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate flex min-h-full flex-col px-6 pb-12">
      <Backdrop strong />
      <div className="flex items-center justify-between py-8 md:px-10">
        <Link to="/" className="flex items-center gap-2">
          <FlaskLogo className="h-10 w-10" />
          <Wordmark className="text-2xl" />
        </Link>
        <ThemeToggle />
      </div>
      <div className="mx-auto w-full max-w-lg animate-rise rounded-3xl bg-white/85 p-6 shadow-xl shadow-blue-100 backdrop-blur md:mt-4 md:p-10 dark:bg-card-dark/90 dark:shadow-none">
        {children}
      </div>
    </div>
  )
}

export const fieldClass =
  'w-full rounded-lg border-b-2 border-slate-200 bg-slate-100 px-4 py-3 outline-none focus:border-link dark:border-slate-600 dark:bg-slate-700'

export const bigButton =
  'w-full rounded-full bg-brand py-3 font-semibold text-white shadow-lg shadow-blue-200 hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-50 dark:shadow-none'
