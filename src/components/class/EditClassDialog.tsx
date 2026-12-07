import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import type { ClassRow } from '../../lib/types'
import Modal, { inputClass, primaryButton } from '../Modal'
import { FlaskTile, TILE_COLORS } from '../ClassCard'

// Lab-ish emojis to pick from; any emoji can also be typed in.
const EMOJIS = [
  '🧪',
  '⚗️',
  '🔬',
  '🧫',
  '🧬',
  '⚛️',
  '🔭',
  '🧲',
  '⚡',
  '🔌',
  '💡',
  '🔋',
  '💻',
  '🖥️',
  '🤖',
  '🛠️',
  '⚙️',
  '📐',
  '📏',
  '🧮',
  '🌡️',
  '🔥',
  '💧',
  '🌱',
  '🚀',
  '🎯',
  '📘',
  '✏️',
]

/** Teacher: rename the class, change its schedule, and give it an emoji and a colour. */
export default function EditClassDialog({ cls, onClose, onSaved }: { cls: ClassRow; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    subject_code: cls.subject_code,
    subject_name: cls.subject_name,
    section: cls.section,
    schedule: cls.schedule ?? '',
    room: cls.room ?? '',
    description: cls.description ?? '',
  })
  const [icon, setIcon] = useState(cls.icon ?? '')
  const [color, setColor] = useState(cls.color ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })

  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase
      .from('classes')
      .update({
        subject_code: form.subject_code.trim(),
        subject_name: form.subject_name.trim(),
        section: form.section.trim(),
        schedule: form.schedule.trim(),
        room: form.room.trim() || null,
        description: form.description.trim() || null,
        icon: icon.trim() || null,
        color: color || null,
      })
      .eq('id', cls.id)
    setBusy(false)
    if (error) return setError(error.message.includes('icon') ? 'Use one emoji for the icon.' : error.message)
    onSaved()
  }

  return (
    <Modal title="Edit class" onClose={onClose}>
      <form onSubmit={save} className="space-y-5">
        {/* Live preview of the class card */}
        <div className="flex h-24 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100 dark:bg-slate-700 dark:ring-0">
          <FlaskTile id={cls.id} icon={icon.trim() || null} color={color || null} size="h-full w-24" />
          <div className="flex min-w-0 flex-col justify-center px-5">
            <p className="truncate font-display font-semibold text-slate-800 dark:text-white">
              {form.subject_code} {form.subject_name}
            </p>
            <p className="truncate text-sm text-slate-500 dark:text-slate-300">
              {form.section}
              {form.room && ` · ${form.room}`}
              {form.schedule && ` · ${form.schedule}`}
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <input className={inputClass} placeholder="Subject code" value={form.subject_code} onChange={set('subject_code')} required maxLength={20} />
          <input
            className={`${inputClass} sm:col-span-2`}
            placeholder="Subject"
            value={form.subject_name}
            onChange={set('subject_name')}
            required
            maxLength={80}
          />
          <input className={inputClass} placeholder="Section" value={form.section} onChange={set('section')} required maxLength={20} />
          <input className={inputClass} placeholder="Room, e.g. NGE 205" value={form.room} onChange={set('room')} maxLength={40} />
          <input className={inputClass} placeholder="Schedule (optional)" value={form.schedule} onChange={set('schedule')} maxLength={60} />
          <textarea
            className={`${inputClass} min-h-24 sm:col-span-3`}
            placeholder="About this class (optional): what to bring, consultation hours, lab rules…"
            value={form.description}
            onChange={set('description')}
            maxLength={1000}
          />
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-slate-600 dark:text-slate-300">Icon</p>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setIcon('')}
              className={`flex h-10 w-10 items-center justify-center rounded-xl text-xs font-semibold ${!icon ? 'bg-brand text-white' : 'bg-slate-100 text-slate-500 dark:bg-slate-700'}`}
              title="The LabTrack flask"
            >
              Flask
            </button>
            {EMOJIS.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => setIcon(e)}
                aria-label={`Use ${e}`}
                className={`flex h-10 w-10 items-center justify-center rounded-xl text-xl ${icon === e ? 'bg-brand-soft ring-2 ring-brand dark:bg-slate-600' : 'bg-slate-50 hover:bg-slate-100 dark:bg-slate-700'}`}
              >
                {e}
              </button>
            ))}
          </div>
          <input
            className={`${inputClass} mt-2 !w-48`}
            placeholder="Or type any emoji"
            value={EMOJIS.includes(icon) ? '' : icon}
            onChange={(e) => setIcon([...e.target.value.trim()].slice(-2).join(''))}
            maxLength={8}
          />
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-slate-600 dark:text-slate-300">Color</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setColor('')}
              className={`h-9 rounded-full px-3 text-xs font-semibold ${!color ? 'bg-brand text-white' : 'bg-slate-100 text-slate-500 dark:bg-slate-700'}`}
            >
              Auto
            </button>
            {Object.entries(TILE_COLORS).map(([k, cl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setColor(k)}
                aria-label={k}
                title={k}
                className={`h-9 w-9 rounded-full ${cl} ${color === k ? 'ring-2 ring-brand ring-offset-2 dark:ring-offset-card-dark' : 'ring-1 ring-slate-200 dark:ring-0'}`}
              />
            ))}
          </div>
        </div>

        {error && <p className="text-sm text-flag">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-soft px-5 py-2">
            Cancel
          </button>
          <button type="submit" disabled={busy} className={primaryButton}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
