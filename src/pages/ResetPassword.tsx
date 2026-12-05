import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import AuthLayout, { bigButton } from '../components/auth/AuthLayout'
import PasswordInput from '../components/auth/PasswordInput'

// Change password for a signed-in person (also where old reset links land).
export default function ResetPassword() {
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const ok = password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) setError(error.message)
    else navigate('/classes', { replace: true })
  }

  return (
    <AuthLayout>
      <h1 className="font-display text-3xl font-bold text-slate-800 dark:text-white">Set a new password</h1>
      {!loading && !session ? (
        <p className="mt-4 text-slate-500">Please sign in first. Forgot your password? Use "Forgot password?" on the sign-in page to get a code.</p>
      ) : (
        <form onSubmit={submit} className="mt-8 space-y-4">
          <PasswordInput value={password} onChange={setPassword} placeholder="New password" autoComplete="new-password" />
          <p className="text-xs text-slate-400">At least 8 characters, with a letter and a number.</p>
          {error && <p className="text-sm text-flag">{error}</p>}
          <button type="submit" disabled={busy || !ok} className={bigButton}>
            {busy ? 'Saving…' : 'Save password'}
          </button>
        </form>
      )}
    </AuthLayout>
  )
}
