import { useEffect, useState } from 'react'
import { MoonIcon, SunIcon } from './Icons'

// Light/dark switch, remembered on this device. Used in the app bar and on the public pages.
export function useDarkMode() {
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark')
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('theme', dark ? 'dark' : 'light')
  }, [dark])
  return [dark, setDark] as const
}

export default function ThemeToggle({ className = '' }: { className?: string }) {
  const [dark, setDark] = useDarkMode()
  return (
    <button
      onClick={() => setDark(!dark)}
      className={`flex h-9 w-9 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700 dark:hover:text-white ${className}`}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={dark ? 'Light mode' : 'Dark mode'}
    >
      {dark ? <SunIcon /> : <MoonIcon />}
    </button>
  )
}
