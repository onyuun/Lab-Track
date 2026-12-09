import { useEffect, useRef, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import Avatar from '../components/Avatar'
import ProgramPicker, { type Program } from '../components/auth/ProgramPicker'
import { inputClass, primaryButton } from '../components/Modal'
import { RulesList } from '../components/rules/LabRules'
import { ROLE_LABEL } from '../lib/types'
import { loadDepartments, type Department } from '../lib/inventory'

const card = 'rounded-2xl bg-white p-6 shadow-sm dark:bg-card-dark'
const label = 'mb-1 block text-sm font-semibold text-slate-600 dark:text-slate-300'

// Square-crops a picture and shrinks it to 256 px, so photos stay small.
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file)
  const side = Math.min(img.width, img.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  canvas.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256)
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('Could not read that picture.'))), 'image/jpeg', 0.85))
}

// Your own profile: photo, name and program. For display only.
export default function Profile() {
  const { session, profile, refreshProfile } = useAuth()
  const file = useRef<HTMLInputElement>(null)
  const [first, setFirst] = useState(profile?.first_name ?? '')
  const [last, setLast] = useState(profile?.last_name ?? '')
  const [program, setProgram] = useState<Program | null>(null)
  const [idNum, setIdNum] = useState(profile?.id_number ?? '')
  const [locked, setLocked] = useState(false)
  const [depts, setDepts] = useState<Department[]>([])
  const [busy, setBusy] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setFirst(profile?.first_name ?? '')
    setLast(profile?.last_name ?? '')
    setIdNum(profile?.id_number ?? '')
    if (profile) supabase.rpc('id_number_locked', { p_user: profile.id }).then(({ data }) => setLocked(data === true))
    if (profile?.program_id)
      supabase
        .from('programs')
        .select('id, name, college, aliases')
        .eq('id', profile.program_id)
        .maybeSingle()
        .then(({ data }) => setProgram(data as Program | null))
  }, [profile])

  useEffect(() => {
    loadDepartments().then(setDepts)
  }, [])

  if (!profile || !session) return null
  // Compare with what's saved, so the button only asks to save when something changed.
  const dirty =
    first.trim() !== (profile.first_name ?? '') ||
    last.trim() !== (profile.last_name ?? '') ||
    (program?.id ?? null) !== (profile.program_id ?? null) ||
    (!locked && idNum.trim() !== (profile.id_number ?? ''))
  const uid = session.user.id
  const lab = depts.find((d) => d.id === profile.department_id)

  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const changes: Record<string, unknown> = { first_name: first.trim(), last_name: last.trim(), program_id: program?.id ?? null }
    if (!locked && idNum.trim() !== (profile?.id_number ?? '')) changes.id_number = idNum.trim()
    const { error } = await supabase.from('profiles').update(changes).eq('id', uid)
    setBusy(false)
    if (error) return setError(error.message)
    await refreshProfile()
    setSaved(true)
  }

  async function upload(f: File) {
    setPhotoBusy(true)
    setError('')
    try {
      if (!f.type.startsWith('image/')) throw new Error('Choose a picture (JPG or PNG).')
      const blob = await shrink(f)
      const path = `${uid}/photo-${Date.now()}.jpg`
      const { error: up } = await supabase.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg' })
      if (up) throw up
      const url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl
      const { error: upd } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', uid)
      if (upd) throw upd
      await removeOld(profile?.avatar_url)
      refreshProfile()
    } catch (e) {
      setError((e as Error).message)
    }
    setPhotoBusy(false)
  }

  async function removeOld(url?: string | null) {
    const path = url?.split('/avatars/')[1]
    if (path) await supabase.storage.from('avatars').remove([path])
  }

  async function removePhoto() {
    setPhotoBusy(true)
    await supabase.from('profiles').update({ avatar_url: null }).eq('id', uid)
    await removeOld(profile?.avatar_url)
    setPhotoBusy(false)
    refreshProfile()
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="font-display text-2xl font-bold text-slate-800 dark:text-white">My profile</h1>

      <section className={`${card} flex flex-col items-center gap-5 sm:flex-row`}>
        <Avatar url={profile.avatar_url} name={profile.full_name || profile.email} className="h-24 w-24 text-3xl" />
        <div className="text-center sm:text-left">
          <p className="font-display text-xl font-bold text-slate-800 dark:text-white">{profile.full_name || profile.email}</p>
          <p className="text-sm text-slate-500">{profile.email}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
            <button onClick={() => file.current?.click()} disabled={photoBusy} className="rounded-full bg-brand px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50">
              {photoBusy ? 'Saving…' : profile.avatar_url ? 'Change photo' : 'Add photo'}
            </button>
            {profile.avatar_url && (
              <button onClick={removePhoto} disabled={photoBusy} className="rounded-full px-4 py-1.5 text-sm font-semibold text-slate-500 hover:text-flag">
                Remove
              </button>
            )}
          </div>
          <input
            ref={file}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) upload(f)
              e.target.value = ''
            }}
          />
        </div>
      </section>

      <form onSubmit={save} className={`${card} space-y-4`}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={label} htmlFor="first">
              First name
            </label>
            <input id="first" className={inputClass} value={first} onChange={(e) => setFirst(e.target.value)} required maxLength={60} />
          </div>
          <div>
            <label className={label} htmlFor="last">
              Last name
            </label>
            <input id="last" className={inputClass} value={last} onChange={(e) => setLast(e.target.value)} required maxLength={60} />
          </div>
        </div>
        {profile.role === 'student' && (
          <div>
            <span className={label}>Program</span>
            <ProgramPicker value={program} onChange={setProgram} />
          </div>
        )}
        <div>
          <label className={label} htmlFor="idnum">
            School ID number
          </label>
          {locked ? (
            <p className="rounded-lg bg-slate-100 px-4 py-3 font-semibold dark:bg-slate-700">
              {profile.id_number || '–'} <span className="ml-1 text-xs font-normal text-slate-500">🔒 Locked</span>
            </p>
          ) : (
            <input id="idnum" className={inputClass} value={idNum} onChange={(e) => setIdNum(e.target.value)} placeholder="24-1234-567" maxLength={20} />
          )}
          <p className="mt-1 text-xs text-slate-400">
            {locked
              ? 'The lab has already used this ID for borrowing, so only the lab admin can change it now.'
              : 'The NAS checks this against your school ID card when you borrow items. Fix it now if it\'s wrong: it locks after your first borrow.'}
          </p>
        </div>
        <dl className="grid gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2 dark:bg-slate-700/40">
          <div>
            <dt className="text-slate-500">Role</dt>
            <dd className="font-semibold">{ROLE_LABEL[profile.role]}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Lab</dt>
            <dd className="font-semibold">{lab ? lab.name : '–'}</dd>
          </div>
        </dl>
        <p className="text-xs text-slate-400">Your role and lab are set by the lab admin.</p>
        {error && <p className="text-sm text-flag">{error}</p>}
        <div className="flex items-center justify-end gap-3">
          <button
            type="submit"
            disabled={busy || !dirty || !first.trim() || !last.trim()}
            className={!dirty && saved && !busy ? 'rounded-full bg-emerald-500 px-10 py-3 font-semibold text-white' : primaryButton}
          >
            {busy ? 'Saving…' : !dirty && saved ? '✓ Saved' : 'Save changes'}
          </button>
        </div>
      </form>

      {profile.role === 'student' && profile.rules_agreed_at !== undefined && (
        <section className={card}>
          <h2 className="font-display font-semibold text-slate-800 dark:text-white">Lab rules</h2>
          <p className="mb-3 text-sm text-slate-500">
            {profile.rules_agreed_at
              ? `You agreed to the lab rules on ${new Date(profile.rules_agreed_at).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}.`
              : "You'll be asked to agree to these before your group's first request."}
          </p>
          <details>
            <summary className="cursor-pointer text-sm font-semibold text-link">Read the rules</summary>
            <div className="mt-4">
              <RulesList />
            </div>
          </details>
        </section>
      )}
    </div>
  )
}
