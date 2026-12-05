import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { isCitEmail } from '../lib/citEmail'
import { useAuth } from '../auth/AuthProvider'
import AuthLayout, { bigButton, fieldClass } from '../components/auth/AuthLayout'
import PasswordInput from '../components/auth/PasswordInput'
import Stepper from '../components/auth/Stepper'

type AccountType = 'student' | 'faculty' | 'nas'

const TYPES: { value: AccountType; label: string; hint: string; icon: string }[] = [
  { value: 'student', label: 'Student', hint: 'I take lab classes', icon: '🎒' },
  { value: 'faculty', label: 'Teacher', hint: 'I handle lab classes', icon: '🎓' },
  { value: 'nas', label: 'NAS', hint: 'I work in the lab', icon: '🧰' },
]

const DEPARTMENTS = [
  { code: 'CPE', name: 'Computer Engineering' },
  { code: 'CHEM', name: 'Chemistry' },
  { code: 'PHYS', name: 'Physics' },
]

function Check({ ok, children }: { ok: boolean; children: string }) {
  return (
    <li className={`flex items-center gap-2 text-sm ${ok ? 'text-brand-dark' : 'text-slate-400'}`}>
      <span aria-hidden>{ok ? '✓' : '○'}</span>
      {children}
    </li>
  )
}

export default function SignUp() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const [step, setStep] = useState(1)

  // Step 1
  const [email, setEmail] = useState('')
  const [emailTouched, setEmailTouched] = useState(false)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')

  // Step 2
  const [type, setType] = useState<AccountType>('student')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [idNumber, setIdNumber] = useState('')
  const [department, setDepartment] = useState('CPE')

  // Step 3 and 4
  const [code, setCode] = useState('')
  const [classCode, setClassCode] = useState('')
  const [cooldown, setCooldown] = useState(0)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown(cooldown - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  // Someone already signed in (or who clicked the email link) skips sign-up.
  if (session && step < 4) return <Navigate to="/classes" replace />

  const cleanEmail = email.trim().toLowerCase()
  const emailOk = isCitEmail(cleanEmail)
  const pw = {
    length: password.length >= 8,
    letter: /[A-Za-z]/.test(password),
    number: /\d/.test(password),
  }
  const pwOk = pw.length && pw.letter && pw.number
  const matches = confirm.length > 0 && confirm === password

  function next(e: FormEvent) {
    e.preventDefault()
    if (emailOk && pwOk && matches) setStep(2)
  }

  async function createAccount(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/classes`,
        data: {
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          id_number: idNumber.trim(),
          department,
          requested_role: type === 'student' ? null : type,
        },
      },
    })
    setBusy(false)
    if (error) {
      setError(error.message.includes('Database error') ? 'Only @cit.edu email addresses can sign up.' : error.message)
      return
    }
    // Supabase hides whether an email is taken; an empty identity list means it is.
    if (data.user && data.user.identities?.length === 0) {
      setError('That email already has a LabTrack account. Sign in instead.')
      return
    }
    setCooldown(60)
    setStep(3)
  }

  async function verify(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.verifyOtp({ email: cleanEmail, token: code.trim(), type: 'email' })
    setBusy(false)
    if (error) setError('That code is wrong or expired. Check the latest email, or resend it.')
    else setStep(4)
  }

  async function resend() {
    setError('')
    setInfo('')
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: cleanEmail,
      options: { emailRedirectTo: `${window.location.origin}/classes` },
    })
    if (error) setError(error.message)
    else {
      setInfo('We sent a new email.')
      setCooldown(60)
    }
  }

  async function joinNow(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { data, error } = await supabase.rpc('join_class', { p_code: classCode })
    setBusy(false)
    if (error) setError(error.message)
    else navigate(`/classes/${data}`, { replace: true })
  }

  return (
    <AuthLayout>
      <Stepper step={step} />

      {step === 1 && (
        <form onSubmit={next} className="space-y-4">
          <h1 className="font-display text-3xl font-bold text-slate-800 dark:text-white">Create your account</h1>
          <p className="text-slate-500">Use your @cit.edu email. It's how your teacher and the lab will know you.</p>

          <div>
            <input
              className={`${fieldClass} ${emailTouched && !emailOk ? 'border-flag focus:border-flag' : ''}`}
              type="email"
              placeholder="name@cit.edu"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => setEmailTouched(true)}
              aria-label="Email address"
              autoFocus
              required
            />
            {emailTouched && email && !emailOk && (
              <p className="mt-1 text-sm text-flag">LabTrack only accepts @cit.edu email addresses.</p>
            )}
          </div>
          <PasswordInput value={password} onChange={setPassword} placeholder="Password" autoComplete="new-password" />
          <PasswordInput
            value={confirm}
            onChange={setConfirm}
            placeholder="Confirm password"
            autoComplete="new-password"
            invalid={confirm.length > 0 && !matches}
          />
          <ul className="grid grid-cols-2 gap-1 pt-1">
            <Check ok={pw.length}>At least 8 characters</Check>
            <Check ok={pw.letter}>A letter</Check>
            <Check ok={pw.number}>A number</Check>
            <Check ok={matches}>Passwords match</Check>
          </ul>

          <button type="submit" disabled={!(emailOk && pwOk && matches)} className={`${bigButton} mt-4`}>
            Next
          </button>
        </form>
      )}

      {step === 2 && (
        <form onSubmit={createAccount} className="space-y-4">
          <h1 className="font-display text-3xl font-bold text-slate-800 dark:text-white">Tell us about you</h1>

          <fieldset className="grid grid-cols-3 gap-3">
            <legend className="sr-only">Account type</legend>
            {TYPES.map((t) => (
              <label
                key={t.value}
                className={`flex cursor-pointer flex-col items-center gap-1 rounded-2xl border-2 px-2 py-4 text-center transition ${
                  type === t.value
                    ? 'border-brand bg-green-50 text-brand-dark dark:bg-slate-700'
                    : 'border-slate-200 text-slate-500 hover:border-slate-300 dark:border-slate-600'
                }`}
              >
                <input type="radio" name="type" value={t.value} checked={type === t.value} onChange={() => setType(t.value)} className="sr-only" />
                <span className="text-2xl" aria-hidden>
                  {t.icon}
                </span>
                <span className="font-display font-semibold">{t.label}</span>
                <span className="text-xs text-slate-400">{t.hint}</span>
              </label>
            ))}
          </fieldset>
          {type !== 'student' && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-slate-700 dark:text-amber-200">
              A lab admin approves {type === 'faculty' ? 'Teacher' : 'NAS'} accounts. Until then you can sign in, but you'll only see
              the student pages.
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <input className={fieldClass} placeholder="First name" autoComplete="given-name" value={firstName} onChange={(e) => setFirstName(e.target.value)} aria-label="First name" required />
            <input className={fieldClass} placeholder="Last name" autoComplete="family-name" value={lastName} onChange={(e) => setLastName(e.target.value)} aria-label="Last name" required />
            <input
              className={fieldClass}
              placeholder={type === 'faculty' ? 'Employee ID (optional)' : 'School ID number'}
              value={idNumber}
              onChange={(e) => setIdNumber(e.target.value)}
              aria-label="ID number"
              required={type !== 'faculty'}
            />
            <select className={fieldClass} value={department} onChange={(e) => setDepartment(e.target.value)} aria-label="Department">
              {DEPARTMENTS.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          {type !== 'faculty' && (
            <p className="text-xs text-slate-400">Your ID number is what the NAS checks when you borrow lab items.</p>
          )}

          {error && <p className="text-sm text-flag">{error}</p>}
          <div className="flex gap-3 pt-4">
            <button type="button" onClick={() => setStep(1)} className="w-1/3 rounded-full border-2 border-slate-200 py-3 font-semibold text-slate-500 hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700">
              Back
            </button>
            <button type="submit" disabled={busy} className={bigButton}>
              {busy ? 'Creating account…' : 'Create account'}
            </button>
          </div>
        </form>
      )}

      {step === 3 && (
        <form onSubmit={verify} className="space-y-4">
          <h1 className="font-display text-3xl font-bold text-slate-800 dark:text-white">Check your email</h1>
          <p className="text-slate-500">
            We sent an email to <strong className="text-slate-700 dark:text-white">{cleanEmail}</strong>. Type the code from it below, or
            just click the link inside.
          </p>
          <input
            className={`${fieldClass} text-center font-display text-2xl tracking-[0.5em]`}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="••••••"
            maxLength={8}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            aria-label="Verification code"
            autoFocus
          />
          {error && <p className="text-sm text-flag">{error}</p>}
          {info && <p className="text-sm text-brand-dark">{info}</p>}
          <button type="submit" disabled={busy || code.length < 6} className={bigButton}>
            {busy ? 'Checking…' : 'Verify'}
          </button>
          <div className="flex justify-between text-sm">
            <button type="button" onClick={() => setStep(1)} className="font-semibold text-link">
              Wrong email?
            </button>
            <button type="button" onClick={resend} disabled={cooldown > 0} className="font-semibold text-link disabled:text-slate-400">
              {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend email'}
            </button>
          </div>
          <p className="text-xs text-slate-400">Can't find it? Check your Junk or Spam folder.</p>
        </form>
      )}

      {step === 4 && (
        <div className="space-y-4">
          <h1 className="font-display text-3xl font-bold text-slate-800 dark:text-white">You're all set, {firstName.trim() || 'there'}!</h1>
          {type === 'student' ? (
            <form onSubmit={joinNow} className="space-y-4">
              <p className="text-slate-500">Have a class code from your teacher? Join your class now.</p>
              <input
                className={`${fieldClass} text-center font-display text-2xl tracking-[0.4em] uppercase`}
                placeholder="CLASS CODE"
                maxLength={6}
                value={classCode}
                onChange={(e) => setClassCode(e.target.value)}
                aria-label="Class code"
              />
              {error && <p className="text-sm text-flag">{error}</p>}
              <button type="submit" disabled={busy || classCode.trim().length < 6} className={bigButton}>
                {busy ? 'Joining…' : 'Join class'}
              </button>
            </form>
          ) : (
            <p className="text-slate-500">
              Your {type === 'faculty' ? 'Teacher' : 'NAS'} request was sent to the lab admin. You'll get full access once it's approved.
            </p>
          )}
          <button
            onClick={() => navigate('/classes', { replace: true })}
            className={type === 'student' ? 'w-full py-2 font-semibold text-link' : bigButton}
          >
            {type === 'student' ? 'Skip for now' : 'Go to LabTrack'}
          </button>
        </div>
      )}

      {step < 3 && (
        <p className="mt-8 text-center text-slate-500">
          Already have an account?{' '}
          <Link to="/sign-in" className="font-semibold text-link">
            Sign in instead
          </Link>
        </p>
      )}
    </AuthLayout>
  )
}
