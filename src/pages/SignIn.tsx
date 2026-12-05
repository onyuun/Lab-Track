import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { isCitEmail } from '../lib/citEmail'
import { useAuth } from '../auth/AuthProvider'
import AuthLayout, { bigButton, fieldClass } from '../components/auth/AuthLayout'
import PasswordInput from '../components/auth/PasswordInput'

export default function SignIn() {
  const { session } = useAuth()
  const [forgot, setForgot] = useState(false)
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
    if (forgot) {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      })
      if (error) setError(error.message)
      else setNotice('If that email has an account, a link to set a new password is on its way.')
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error)
        setError(
          error.message.includes('not confirmed')
            ? 'Please confirm your email first. Open the email we sent you and click the link.'
            : 'Wrong email or password.',
        )
    }
    setBusy(false)
  }

  return (
    <AuthLayout>
      <h1 className="font-display text-3xl font-bold text-slate-800 md:text-4xl dark:text-white">
        {forgot ? 'Reset your password' : 'Welcome back'}
      </h1>
      <p className="mt-2 text-slate-500">
        {forgot ? "Enter your @cit.edu email and we'll send you a link." : 'Sign in with your @cit.edu email.'}
      </p>

      <form onSubmit={submit} className="mt-8 space-y-4">
        <input
          className={fieldClass}
          type="email"
          placeholder="name@cit.edu"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-label="Email address"
          required
        />
        {!forgot && <PasswordInput value={password} onChange={setPassword} placeholder="Password" autoComplete="current-password" />}
        {!forgot && (
          <div className="text-right">
            <button type="button" onClick={() => setForgot(true)} className="text-sm font-semibold text-link">
              Forgot password?
            </button>
          </div>
        )}

        {error && <p className="text-sm text-flag">{error}</p>}
        {notice && <p className="rounded-lg bg-green-50 p-3 text-sm text-brand-dark dark:bg-slate-700">{notice}</p>}

        <button type="submit" disabled={busy} className={bigButton}>
          {busy ? 'Please wait…' : forgot ? 'Send reset link' : 'Sign in'}
        </button>
      </form>

      <p className="mt-8 text-center text-slate-500">
        {forgot ? (
          <button onClick={() => setForgot(false)} className="font-semibold text-link">
            Back to sign in
          </button>
        ) : (
          <>
            New to LabTrack?{' '}
            <Link to="/sign-up" className="font-semibold text-link">
              Create an account
            </Link>
          </>
        )}
      </p>
    </AuthLayout>
  )
}
