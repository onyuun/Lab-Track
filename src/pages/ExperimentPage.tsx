import { useBack } from '../lib/back'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { openPdf, prepareManual } from '../lib/manuals'
import MyGroupRequests from '../components/requests/MyGroupRequests'
import { formatLabDate, type Experiment, type Material } from '../lib/types'

const card = 'rounded-2xl bg-white p-6 shadow-sm dark:bg-card-dark'

export default function ExperimentPage() {
  const cameFrom = useBack()
  const { id: classId = '', expId = '' } = useParams()
  const { session, profile } = useAuth()
  const [exp, setExp] = useState<Experiment | null | undefined>(undefined)
  const [materials, setMaterials] = useState<Material[]>([])
  const [isOwner, setIsOwner] = useState(false)

  useEffect(() => {
    Promise.all([
      supabase.from('experiments').select('*').eq('id', expId).maybeSingle(),
      supabase.from('experiment_materials').select('*').eq('experiment_id', expId).order('position'),
      supabase.from('classes').select('faculty_id').eq('id', classId).maybeSingle(),
    ]).then(([{ data: e }, { data: m }, { data: c }]) => {
      setExp(e as Experiment | null)
      prepareManual((e as Experiment | null)?.manual_path)
      setMaterials((m as Material[]) ?? [])
      setIsOwner(c?.faculty_id === session?.user.id)
    })
  }, [expId, classId, session])

  if (exp === undefined) return <div className="mx-auto h-40 max-w-3xl animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />
  if (exp === null)
    return (
      <div className="mx-auto max-w-3xl">
        <p className="text-slate-500">This experiment doesn't exist or was removed.</p>
        <Link to={`/classes/${classId}`} className="mt-4 inline-block font-semibold text-link">
          Back to class
        </Link>
      </div>
    )

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link to={cameFrom?.to ?? `/classes/${classId}`} className="text-sm font-semibold text-link">
        ← Back to {cameFrom?.label ?? 'class'}
      </Link>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-800 md:text-3xl dark:text-white">{exp.title}</h1>
          <p className="text-slate-500">{formatLabDate(exp.lab_date)}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          {exp.manual_url && (
            <a href={exp.manual_url} target="_blank" rel="noreferrer" className="rounded-full border-2 border-brand px-5 py-2 text-sm font-semibold text-brand hover:bg-brand-soft dark:hover:bg-slate-700">
              Open manual
            </a>
          )}
          {exp.manual_path && (
            <button onClick={() => openPdf(exp.manual_path!)} className="rounded-full border-2 border-brand px-5 py-2 text-sm font-semibold text-brand hover:bg-brand-soft dark:hover:bg-slate-700">
              Open PDF
            </button>
          )}
          {isOwner && (
            <Link to={`/classes/${classId}/experiments/${expId}/edit`} className="rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-dark">
              Edit
            </Link>
          )}
        </div>
      </div>

      {exp.description && (
        <section className={card}>
          <h2 className="mb-2 font-display font-semibold text-slate-800 dark:text-white">About this experiment</h2>
          <p className="whitespace-pre-line text-slate-600 dark:text-slate-300">{exp.description}</p>
        </section>
      )}

      <section className={card}>
        <h2 className="mb-3 font-display font-semibold text-slate-800 dark:text-white">Materials per group</h2>
        {exp.groups_choose_materials && (
          <p className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
            Parts depend on your group's design. Start with the basics below, then add the ICs your circuit needs.
          </p>
        )}
        {materials.length === 0 ? (
          <p className="text-sm text-slate-400">No materials listed.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-700">
            {materials.map((m) => (
              <li key={m.id} className="flex justify-between py-2">
                <span>{m.item_name}</span>
                <span className="font-semibold text-slate-500">× {m.quantity}</span>
              </li>
            ))}
          </ul>
        )}
        {!isOwner && session && profile?.role === 'student' && (
          <div className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-700">
            <h3 className="mb-3 font-semibold text-slate-700 dark:text-slate-200">Your group's requests</h3>
            <MyGroupRequests classId={classId} expId={expId} userId={session.user.id} />
          </div>
        )}
      </section>

      {exp.notes && (
        <section className={card}>
          <h2 className="mb-2 font-display font-semibold text-slate-800 dark:text-white">Notes</h2>
          <p className="whitespace-pre-line text-slate-600 dark:text-slate-300">{exp.notes}</p>
        </section>
      )}
    </div>
  )
}
