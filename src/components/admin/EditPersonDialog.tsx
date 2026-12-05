import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import Modal, { inputClass, primaryButton } from '../Modal'
import Avatar from '../Avatar'
import ProgramPicker, { type Program } from '../auth/ProgramPicker'

export type EditablePerson = {
  id: string
  email: string
  first_name: string
  last_name: string
  full_name: string
  id_number: string
  program_id: number | null
  avatar_url: string | null
}

const label = 'mb-1 block text-sm font-semibold text-slate-600 dark:text-slate-300'

// The admin corrects someone's name, ID number, program or photo. Every change goes to the Activity log.
export default function EditPersonDialog({ person, onClose, onSaved }: { person: EditablePerson; onClose: () => void; onSaved: () => void }) {
  const [first, setFirst] = useState(person.first_name ?? '')
  const [last, setLast] = useState(person.last_name ?? '')
  const [idNum, setIdNum] = useState(person.id_number ?? '')
  const [program, setProgram] = useState<Program | null>(null)
  const [removePhoto, setRemovePhoto] = useState(false)
  const [locked, setLocked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    supabase.rpc('id_number_locked', { p_user: person.id }).then(({ data }) => setLocked(data === true))
    if (person.program_id)
      supabase
        .from('programs')
        .select('id, name, college, aliases')
        .eq('id', person.program_id)
        .maybeSingle()
        .then(({ data }) => setProgram(data as Program | null))
  }, [person])

  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc('admin_update_profile', {
      p_user: person.id,
      p_first: first.trim(),
      p_last: last.trim(),
      p_id_number: idNum.trim(),
      p_program: program?.id ?? null,
      p_remove_photo: removePhoto,
    })
    if (!error && removePhoto) {
      const path = person.avatar_url?.split('/avatars/')[1]
      if (path) await supabase.storage.from('avatars').remove([path])
    }
    setBusy(false)
    if (error) return setError(error.message)
    onSaved()
    onClose()
  }

  return (
    <Modal title="Edit profile" onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div className="flex items-center gap-4">
          <Avatar url={removePhoto ? null : person.avatar_url} name={person.full_name || person.email} className="h-14 w-14 text-xl" />
          <div className="min-w-0">
            <p className="truncate font-semibold">{person.full_name || person.email}</p>
            <p className="truncate text-sm text-slate-500">{person.email}</p>
            {person.avatar_url && (
              <label className="mt-1 flex items-center gap-2 text-sm text-slate-500">
                <input type="checkbox" checked={removePhoto} onChange={(e) => setRemovePhoto(e.target.checked)} />
                Remove photo
              </label>
            )}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={label} htmlFor="ep-first">
              First name
            </label>
            <input id="ep-first" className={inputClass} value={first} onChange={(e) => setFirst(e.target.value)} required maxLength={60} />
          </div>
          <div>
            <label className={label} htmlFor="ep-last">
              Last name
            </label>
            <input id="ep-last" className={inputClass} value={last} onChange={(e) => setLast(e.target.value)} required maxLength={60} />
          </div>
        </div>
        <div>
          <label className={label} htmlFor="ep-id">
            School ID number
          </label>
          <input id="ep-id" className={inputClass} value={idNum} onChange={(e) => setIdNum(e.target.value)} placeholder="24-1234-567" maxLength={20} />
          {locked && <p className="mt-1 text-xs text-orange-600">Already used for borrowing, so they can't change it themselves. Check their school ID card first.</p>}
        </div>
        <div>
          <span className={label}>Program</span>
          <ProgramPicker value={program} onChange={setProgram} />
        </div>
        <p className="text-xs text-slate-400">Email can't be changed. Role and lab are set on the People list. Changes are recorded in the Activity log.</p>
        {error && <p className="text-sm text-flag">{error}</p>}
        <div className="flex justify-end">
          <button type="submit" disabled={busy || !first.trim() || !last.trim()} className={primaryButton}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
