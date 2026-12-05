import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { isCitEmail } from '../lib/citEmail'
import { useAuth } from '../auth/AuthProvider'
import { FlaskLogo } from '../components/Icons'

type Mode = 'sign-in' | 'sign-up'

const input =
  'w-full rounded-lg border-b-2 border-slate-200 bg-slate-100 px-4 py-3 outline-none focus:border-link dark:border-slate-600 dark:bg-slate-700'

export default function SignIn() {
  const { session } = useAuth()
  const [mode, setMode] = useState<Mode>('sign-in')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  if (session) return <Navigate to="/classes" replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setNotice('')
    if (!isCitEmail(email)) {
      setError('Please use your @cit.edu email address.')
      return
    }
    setBusy(true)
    if (mode === 'sign-in') {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) setError(error.message)
    } else {
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: fullName.trim() }, emailRedirectTo: window.location.origin },
      })
      if (error) setError(error.message)
      else setNotice('Check your @cit.edu inbox and click the confirmation link, then sign in.')
    }
    setBusy(false)
  }

  return (
    <div className="flex min-h-full flex-col bg-white px-6 dark:bg-page-dark">
      <div className="flex items-center gap-2 py-8 md:px-10">
        <FlaskLogo className="h-10 w-10" />
        <span className="font-display text-2xl font-bold text-slate-800 dark:text-white">LabTrack</span>
      </div>

      <div className="mx-auto w-full max-w-md pt-6 md:pt-12">
        <h1 className="font-display text-3xl font-bold text-slate-800 md:text-4xl dark:text-white">
          {mode === 'sign-in' ? 'Sign in to LabTrack' : 'Create your account'}
        </h1>
        <p className="mt-2 text-slate-500">Use your @cit.edu email address.</p>

        <form onSubmit={submit} className="mt-8 space-y-4">
          {mode === 'sign-up' && (
            <input className={input} placeholder="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          )}
          <input
            className={input}
            type="email"
            placeholder="name@cit.edu"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            className={input}
            type="password"
            placeholder="Password"
            autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          {error && <p className="text-sm text-flag">{error}</p>}
          {notice && <p className="rounded-lg bg-green-50 p-3 text-sm text-brand-dark dark:bg-slate-700">{notice}</p>}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-full bg-brand py-3 font-semibold text-white shadow-lg shadow-green-200 hover:bg-brand-dark disabled:opacity-60 dark:shadow-none"
          >
            {busy ? 'Please wait…' : mode === 'sign-in' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <p className="mt-8 text-center text-slate-500">
          {mode === 'sign-in' ? 'New to LabTrack?' : 'Already have an account?'}{' '}
          <button
            onClick={() => {
              setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in')
              setError('')
              setNotice('')
            }}
            className="font-semibold text-link"
          >
            {mode === 'sign-in' ? 'Create an account' : 'Sign in instead'}
          </button>
        </p>
      </div>
    </div>
  )
}
