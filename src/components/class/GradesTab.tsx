import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { downloadExcel } from '../../lib/excel'
import { loadGroups, type GroupWithPeople } from '../../lib/groups'
import type { Experiment } from '../../lib/types'
import { nameOf, type Student } from './AttendanceTab'

type Grade = { experiment_id: string; student_id: string; score: number }
type OpenFinding = { material_requests: { group_id: string; experiment_id: string } | null }
type Section = { id: string; name: string; students: Student[] }

const cell =
  'w-16 rounded-lg border-b-2 border-transparent bg-slate-100 px-2 py-1.5 text-center text-slate-800 outline-none focus:border-link focus:bg-white dark:bg-slate-700 dark:text-white dark:focus:bg-slate-600'
const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null)

// Gradebook: students down the side, experiments across the top. Type in a group row to give the whole group that score.
export default function GradesTab({
  classId,
  scale,
  experiments,
  students,
  canEdit,
  fileName,
  onScale,
}: {
  classId: string
  scale: number
  experiments: Experiment[]
  students: Student[]
  canEdit: boolean
  fileName: string
  onScale: () => void
}) {
  const [grades, setGrades] = useState<Grade[]>([])
  const [groups, setGroups] = useState<GroupWithPeople[]>([])
  const [flags, setFlags] = useState<Set<string>>(new Set())
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [scaleDraft, setScaleDraft] = useState(String(scale))
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [find, setFind] = useState('')

  const load = useCallback(async () => {
    const [{ data: g }, gr, { data: f }] = await Promise.all([
      supabase.from('experiment_grades').select('experiment_id, student_id, score').eq('class_id', classId),
      loadGroups(classId),
      supabase
        .from('request_findings')
        .select('material_requests!inner(group_id, experiment_id, class_id)')
        .eq('material_requests.class_id', classId)
        .is('dismissed_at', null),
    ])
    setGrades(((g as Grade[]) ?? []).map((x) => ({ ...x, score: Number(x.score) })))
    setGroups(gr)
    setFlags(new Set(((f as unknown as OpenFinding[]) ?? []).map((x) => `${x.material_requests?.group_id}|${x.material_requests?.experiment_id}`)))
  }, [classId])

  useEffect(() => {
    load()
  }, [load])

  const sections: Section[] = useMemo(() => {
    const inGroup = new Set(groups.flatMap((g) => g.members.map((m) => m.student_id)))
    const list = groups
      .map((g) => ({
        id: g.id,
        name: g.name,
        students: g.members.map((m) => students.find((s) => s.id === m.student_id)).filter((s): s is Student => !!s),
      }))
      .filter((g) => g.students.length)
    const rest = students.filter((s) => !inGroup.has(s.id)).sort((a, b) => nameOf(a).localeCompare(nameOf(b)))
    if (rest.length) list.push({ id: '', name: 'Not in a group', students: rest })
    return list
  }, [groups, students])

  const fq = find.trim().toLowerCase()
  const shownSections = fq
    ? sections
        .map((g) => ({ ...g, students: g.name.toLowerCase().includes(fq) ? g.students : g.students.filter((s) => nameOf(s).toLowerCase().includes(fq)) }))
        .filter((g) => g.students.length)
    : sections
  const key = (sid: string, eid: string) => `${sid}|${eid}`
  const gradeMap = useMemo(() => new Map(grades.map((g) => [key(g.student_id, g.experiment_id), g.score])), [grades])
  const studentAvg = (sid: string) => avg(experiments.map((e) => gradeMap.get(key(sid, e.id))).filter((x): x is number => x !== undefined))
  const expAvg = (eid: string) => avg(students.map((s) => gradeMap.get(key(s.id, eid))).filter((x): x is number => x !== undefined))

  async function save(eid: string, sids: string[], raw: string) {
    setError('')
    setSaved(false)
    const v = raw.trim()
    if (v === '') {
      const { error } = await supabase.from('experiment_grades').delete().eq('experiment_id', eid).in('student_id', sids)
      if (error) setError(error.message)
    } else {
      const score = Number(v)
      if (!(score >= 0) || score > scale) {
        setError(`Scores go from 0 to ${scale}.`)
        return
      }
      const { error } = await supabase.from('experiment_grades').upsert(sids.map((sid) => ({ experiment_id: eid, student_id: sid, class_id: classId, score })))
      if (error) return setError(error.message)
    }
    setSaved(true)
    load()
  }

  function commit(k: string, eid: string, sids: string[], current: string) {
    const v = drafts[k]
    if (v === undefined) return
    setDrafts((d) => {
      const n = { ...d }
      delete n[k]
      return n
    })
    if (v.trim() !== current) save(eid, sids, v)
  }

  async function saveScale() {
    const v = Number(scaleDraft)
    if (!(v > 0)) return setError('The scale must be more than 0.')
    if (grades.some((g) => g.score > v)) return setError(`Some scores are above ${v}. Lower them first.`)
    const { error } = await supabase.from('classes').update({ grade_scale: v }).eq('id', classId)
    if (error) setError(error.message)
    else onScale()
  }

  function exportFile() {
    downloadExcel(
      `${fileName} grades`,
      ['Student', 'Email', 'Group', ...experiments.map((e) => e.title), `Average (out of ${scale})`],
      sections.flatMap((g) => g.students.map((s) => [nameOf(s), s.email, g.name, ...experiments.map((e) => gradeMap.get(key(s.id, e.id)) ?? null), studentAvg(s.id)])),
    )
  }

  if (experiments.length === 0)
    return <p className="rounded-2xl bg-white p-6 text-sm text-slate-400 shadow-sm dark:bg-card-dark">Add an experiment first, then grade it here.</p>

  const graded = grades.length
  const total = students.length * experiments.length

  const input = (k: string, eid: string, sids: string[], current: string, placeholder: string, label: string) => (
    <input
      className={cell}
      type="number"
      min={0}
      max={scale}
      inputMode="decimal"
      placeholder={placeholder}
      aria-label={label}
      value={drafts[k] ?? current}
      onChange={(e) => setDrafts({ ...drafts, [k]: e.target.value })}
      onBlur={() => commit(k, eid, sids, current)}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  )

  return (
    <section className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile label="Graded" value={`${graded} / ${total}`} />
        <Tile label="Class average" value={avg(grades.map((g) => g.score))?.toString() ?? '–'} sub={`out of ${scale}`} />
        <Tile label="Experiments" value={String(experiments.length)} />
        <div className="flex flex-col justify-center gap-2 rounded-2xl bg-white p-4 shadow-sm dark:bg-card-dark">
          {canEdit ? (
            <label className="flex items-center justify-between gap-2 text-sm text-slate-500">
              Scored out of
              <input className={cell} type="number" min={1} value={scaleDraft} onChange={(e) => setScaleDraft(e.target.value)} onBlur={() => Number(scaleDraft) !== scale && saveScale()} />
            </label>
          ) : (
            <p className="text-sm text-slate-500">Scored out of {scale}</p>
          )}
          <button onClick={exportFile} className="rounded-full border-2 border-slate-200 px-3 py-1 text-sm font-semibold text-slate-600 dark:border-slate-600 dark:text-slate-300">
            Export to Excel
          </button>
        </div>
      </div>

      {canEdit && (
        <p className="text-sm text-slate-500">
          Type a score and press Enter. A score in a <b>group row</b> goes to everyone in that group. Clear a box to remove a grade.
          {saved && <span className="font-semibold text-brand"> Saved.</span>}
        </p>
      )}
      {error && <p className="text-sm text-flag">{error}</p>}
      {students.length > 8 && (
        <input
          className="w-full rounded-full bg-white px-5 py-2 text-sm shadow-sm outline-none sm:w-80 dark:bg-card-dark"
          placeholder="Search a student or group"
          value={find}
          onChange={(e) => setFind(e.target.value)}
        />
      )}

      <div className="max-h-[70vh] overflow-auto rounded-2xl bg-white shadow-sm dark:bg-card-dark">
        <table className="w-full text-sm">
          <thead>
            <tr className="sticky top-0 z-20 border-b border-slate-100 bg-white text-xs text-slate-500 dark:border-slate-700 dark:bg-card-dark">
              <th className="sticky left-0 z-30 min-w-44 bg-white px-4 py-3 text-left font-semibold uppercase tracking-wide dark:bg-card-dark">Student</th>
              {experiments.map((e, i) => (
                <th key={e.id} className="min-w-24 px-2 py-3 text-center font-semibold" title={e.title}>
                  <span className="block text-slate-700 dark:text-slate-200">Exp {i + 1}</span>
                  <span className="block max-w-28 truncate font-normal">{e.title.replace(/^Exp(eriment)?\s*\d+\s*[:.-]?\s*/i, '')}</span>
                </th>
              ))}
              <th className="min-w-20 px-4 py-3 text-center font-semibold uppercase tracking-wide">Average</th>
            </tr>
          </thead>
          <tbody>
            {shownSections.map((g) => (
              <Fragment key={g.id || 'none'}>
                <tr className="bg-slate-50 dark:bg-slate-700/40">
                  <td className="sticky left-0 z-10 bg-slate-50 px-4 py-2 font-display font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-100">
                    {g.name}
                    <span className="ml-1 font-sans text-xs font-normal text-slate-400">({g.students.length})</span>
                  </td>
                  {experiments.map((e) => {
                    const flagged = g.id && flags.has(`${g.id}|${e.id}`)
                    return (
                      <td key={e.id} className="px-2 py-2 text-center">
                        <span className="inline-flex items-center gap-1">
                          {canEdit && g.id ? input(`g:${g.id}:${e.id}`, e.id, g.students.map((s) => s.id), '', 'All', `Score for all of ${g.name}, ${e.title}`) : null}
                          {flagged && (
                            <span title="This group has a damage report for this experiment" className="text-amber-500">
                              ⚠
                            </span>
                          )}
                        </span>
                      </td>
                    )
                  })}
                  <td />
                </tr>
                {g.students.map((s) => {
                  const a = studentAvg(s.id)
                  return (
                    <tr key={s.id} className="border-b border-slate-100 last:border-0 dark:border-slate-700">
                      <td className="sticky left-0 z-10 bg-white px-4 py-2 dark:bg-card-dark">
                        <span className="block max-w-44 truncate">{nameOf(s)}</span>
                      </td>
                      {experiments.map((e) => {
                        const v = gradeMap.get(key(s.id, e.id))
                        const cur = v === undefined ? '' : String(v)
                        return (
                          <td key={e.id} className="px-2 py-2 text-center">
                            {canEdit ? input(`${s.id}:${e.id}`, e.id, [s.id], cur, '–', `${nameOf(s)}, ${e.title}`) : <span className={v === undefined ? 'text-slate-300' : 'font-semibold'}>{cur || '–'}</span>}
                          </td>
                        )
                      })}
                      <td className="px-4 py-2 text-center font-display font-bold text-slate-800 dark:text-white">{a ?? '–'}</td>
                    </tr>
                  )
                })}
              </Fragment>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-slate-100 text-xs text-slate-500 dark:border-slate-700">
              <td className="sticky left-0 z-10 bg-white px-4 py-3 font-semibold uppercase tracking-wide dark:bg-card-dark">Class average</td>
              {experiments.map((e) => (
                <td key={e.id} className="px-2 py-3 text-center font-semibold">
                  {expAvg(e.id) ?? '–'}
                </td>
              ))}
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  )
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm dark:bg-card-dark">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="font-display text-2xl font-bold text-slate-800 dark:text-white">
        {value}
        {sub && <span className="ml-1 text-sm font-normal text-slate-400">{sub}</span>}
      </p>
    </div>
  )
}
