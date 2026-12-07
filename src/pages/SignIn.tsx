import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { isCitEmail } from '../lib/citEmail'
import { useAuth } from '../auth/AuthProvider'
import AuthLayout, { bigButton, fieldClass } from '../components/auth/AuthLayout'
import PasswordInput from '../components/auth/PasswordInput'

export default function SignIn() {
  const { session } = useAuth()
  const navigate = useNavigate()
  // signin -> forgot (ask for email) -> code (type code + new password)
  const [mode, setMode] = useState<'signin' | 'forgot' | 'code'>('signin')
  const forgot = mode !== 'signin'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const strong = newPassword.length >= 8 && /[A-Za-z]/.test(newPassword) && /\d/.test(newPassword)
  const [error, setError] = useState(() => {
    if (sessionStorage.getItem('labtrack:deactivated')) {
      sessionStorage.removeItem('labtrack:deactivated')
      return 'This account was turned off by the lab admin. Ask them if you think this is a mistake.'
    }
    return ''
  })
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  // Stay on this page while a reset is in progress: the code signs the person in first.
  if (session && mode === 'signin') return <Navigate to="/" replace />

  async function sendCode() {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim())
    if (error) setError(error.message.includes('security purposes') ? 'Please wait a minute before asking for another code.' : error.message)
    else {
      setMode('code')
      setNotice(`If ${email.trim()} has an account, we sent it a verification code.`)
    }
  }

  async function resetWithCode() {
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'recovery' })
    if (error) {
      setError('That code is wrong or has expired. Check the latest email or send a new code.')
      return
    }
    const { error: upd } = await supabase.auth.updateUser({ password: newPassword })
    if (upd) {
      setError(upd.message.includes('different') ? 'Choose a password different from your old one.' : upd.message)
      return
    }
    navigate('/', { replace: true })
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setNotice('')
    if (!isCitEmail(email)) {
      setError('Please use your @cit.edu email address.')
      return
    }
    setBusy(true)
    if (mode === 'forgot') {
      await sendCode()
    } else if (mode === 'code') {
      await resetWithCode()
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error)
        setError(
          error.message.includes('not confirmed')
            ? "Your email isn't verified yet. Go to Create an account and sign up again to get a new code."
            : error.message.toLowerCase().includes('banned')
              ? 'This account was turned off by the lab admin. Ask them if you think this is a mistake.'
              : 'Wrong email or password.',
        )
    }
    setBusy(false)
  }

  return (
    <AuthLayout>
      <h1 className="font-display text-3xl font-bold text-slate-800 md:text-4xl dark:text-white">{forgot ? 'Reset your password' : 'Welcome back'}</h1>
      <p className="mt-2 text-slate-500">
        {mode === 'forgot'
          ? "Enter your @cit.edu email and we'll send you a verification code."
          : mode === 'code'
            ? 'Type the code from your email, then choose a new password.'
            : 'Sign in with your @cit.edu email.'}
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
          readOnly={mode === 'code'}
          required
        />
        {mode === 'code' && (
          <>
            <input
              className={`${fieldClass} text-center text-2xl tracking-[0.4em]`}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="Code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 10))}
              aria-label="Verification code"
              required
            />
            <PasswordInput value={newPassword} onChange={setNewPassword} placeholder="New password" autoComplete="new-password" />
            <p className="text-xs text-slate-400">At least 8 characters, with a letter and a number.</p>
            <div className="text-right">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setError('')
                  setNotice('')
                  setBusy(true)
                  sendCode().finally(() => setBusy(false))
                }}
                className="text-sm font-semibold text-link"
              >
                Send a new code
              </button>
            </div>
          </>
        )}
        {!forgot && <PasswordInput value={password} onChange={setPassword} placeholder="Password" autoComplete="current-password" />}
        {!forgot && (
          <div className="text-right">
            <button
              type="button"
              onClick={() => {
                setMode('forgot')
                setError('')
                setNotice('')
              }}
              className="text-sm font-semibold text-link"
            >
              Forgot password?
            </button>
          </div>
        )}

        {error && <p className="text-sm text-flag">{error}</p>}
        {notice && <p className="rounded-lg bg-brand-soft p-3 text-sm text-brand-dark dark:bg-slate-700">{notice}</p>}

        <button type="submit" disabled={busy || (mode === 'code' && (code.length < 6 || !strong))} className={bigButton}>
          {busy ? 'Please wait…' : mode === 'forgot' ? 'Send code' : mode === 'code' ? 'Save new password' : 'Sign in'}
        </button>
      </form>

      <p className="mt-8 text-center text-slate-500">
        {forgot ? (
          <button
            onClick={() => {
              setMode('signin')
              setError('')
              setNotice('')
              setCode('')
              setNewPassword('')
            }}
            className="font-semibold text-link"
          >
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
