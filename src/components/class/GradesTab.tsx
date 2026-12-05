import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { downloadExcel } from '../../lib/excel'
import { loadGroups, type GroupWithPeople } from '../../lib/groups'
import type { Experiment } from '../../lib/types'
import { nameOf, type Student } from './AttendanceTab'

type Grade = {
  experiment_id: string
  student_id: string
  score: number
  remarks: string
}
type OpenFinding = {
  material_requests: { group_id: string; experiment_id: string } | null
}

const scoreInput =
  'w-20 rounded-lg border-b-2 border-slate-300 bg-slate-100 px-2 py-1.5 text-right text-slate-800 outline-none dark:text-white focus:border-link dark:border-slate-600 dark:bg-slate-700'

// Grades per experiment. The teacher can give one score to a whole group, then adjust each student.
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
  const [expId, setExpId] = useState(experiments[0]?.id ?? '')
  const [grades, setGrades] = useState<Grade[]>([])
  const [groups, setGroups] = useState<GroupWithPeople[]>([])
  const [flags, setFlags] = useState<Set<string>>(new Set())
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [scaleDraft, setScaleDraft] = useState(String(scale))
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')

  const load = useCallback(async () => {
    const [{ data: g }, gr, { data: f }] = await Promise.all([
      supabase.from('experiment_grades').select('experiment_id, student_id, score, remarks').eq('class_id', classId),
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

  useEffect(() => {
    if (!experiments.some((e) => e.id === expId)) setExpId(experiments[0]?.id ?? '')
  }, [experiments, expId])

  const byName = (a: Student, b: Student) => nameOf(a).localeCompare(nameOf(b))
  const grouped = useMemo(() => {
    const inGroup = new Set(groups.flatMap((g) => g.members.map((m) => m.student_id)))
    const list = groups.map((g) => ({
      id: g.id,
      name: g.name,
      students: g.members.map((m) => students.find((s) => s.id === m.student_id)).filter((s): s is Student => !!s),
    }))
    const rest = students.filter((s) => !inGroup.has(s.id)).sort(byName)
    if (rest.length) list.push({ id: '', name: 'Not in a group', students: rest })
    return list
  }, [groups, students])

  const gradeOf = (sid: string, eid = expId) => grades.find((g) => g.student_id === sid && g.experiment_id === eid)

  async function save(studentIds: string[], raw: string) {
    setError('')
    setSaved('')
    const value = raw.trim()
    if (value === '') {
      const { error } = await supabase.from('experiment_grades').delete().eq('experiment_id', expId).in('student_id', studentIds)
      if (error) setError(error.message)
    } else {
      const score = Number(value)
      if (!(score >= 0) || score > scale) {
        setError(`Enter a score from 0 to ${scale}.`)
        return
      }
      const { error } = await supabase.from('experiment_grades').upsert(
        studentIds.map((sid) => ({
          experiment_id: expId,
          student_id: sid,
          class_id: classId,
          score,
          remarks: gradeOf(sid)?.remarks ?? '',
        })),
      )
      if (error) setError(error.message)
      else setSaved('Saved')
    }
    setDrafts((d) => {
      const n = { ...d }
      studentIds.forEach((id) => delete n[id])
      return n
    })
    load()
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
      grouped.flatMap((g) =>
        g.students.map((s) => {
          const scores = experiments.map((e) => gradeOf(s.id, e.id)?.score ?? null)
          const done = scores.filter((x): x is number => x !== null)
          return [nameOf(s), s.email, g.name, ...scores, done.length ? Math.round((done.reduce((a, b) => a + b, 0) / done.length) * 100) / 100 : null]
        }),
      ),
    )
  }

  if (experiments.length === 0)
    return <p className="rounded-2xl bg-white p-6 text-sm text-slate-400 shadow-sm dark:bg-card-dark">Add an experiment first, then grade it here.</p>

  const exp = experiments.find((e) => e.id === expId)
  const gradedCount = students.filter((s) => gradeOf(s.id)).length

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:bg-card-dark">
        <select
          value={expId}
          onChange={(e) => setExpId(e.target.value)}
          className="min-w-0 rounded-full bg-slate-100 px-4 py-2 text-sm font-semibold dark:bg-slate-700"
          aria-label="Experiment"
        >
          {experiments.map((e, i) => (
            <option key={e.id} value={e.id}>
              {i + 1}. {e.title}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {canEdit ? (
            <label className="flex items-center gap-2 text-slate-500">
              Scored out of
              <input
                className={scoreInput}
                type="number"
                min={1}
                value={scaleDraft}
                onChange={(e) => setScaleDraft(e.target.value)}
                onBlur={() => Number(scaleDraft) !== scale && saveScale()}
              />
            </label>
          ) : (
            <span className="text-slate-500">Scored out of {scale}</span>
          )}
          <button
            onClick={exportFile}
            className="rounded-full border-2 border-slate-200 px-4 py-1.5 font-semibold text-slate-600 dark:border-slate-600 dark:text-slate-300"
          >
            Export to Excel
          </button>
        </div>
      </div>

      <p className="text-sm text-slate-500">
        {exp?.title}: {gradedCount} of {students.length} graded.
        {saved && <span className="text-brand"> {saved}.</span>}
        {canEdit && ' Give the group one score, then change any student who differs. Clear a box to remove a grade.'}
      </p>
      {error && <p className="text-sm text-flag">{error}</p>}

      {grouped.map((g) => {
        const flagged = g.id && flags.has(`${g.id}|${expId}`)
        return (
          <div key={g.id || 'none'} className="rounded-2xl bg-white p-5 shadow-sm dark:bg-card-dark">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-display font-semibold text-slate-800 dark:text-white">{g.name}</p>
                {flagged && <p className="text-sm text-amber-600">⚠ This group has a damage report for this experiment.</p>}
              </div>
              {canEdit && g.id && g.students.length > 0 && (
                <label className="flex items-center gap-2 text-sm text-slate-500">
                  Group score
                  <input
                    className={scoreInput}
                    type="number"
                    min={0}
                    max={scale}
                    inputMode="decimal"
                    placeholder="–"
                    value={drafts[`group:${g.id}`] ?? ''}
                    onChange={(e) =>
                      setDrafts({
                        ...drafts,
                        [`group:${g.id}`]: e.target.value,
                      })
                    }
                  />
                  <button
                    disabled={!drafts[`group:${g.id}`]}
                    onClick={() => {
                      save(
                        g.students.map((s) => s.id),
                        drafts[`group:${g.id}`],
                      )
                      setDrafts((d) => ({ ...d, [`group:${g.id}`]: '' }))
                    }}
                    className="rounded-full bg-brand px-4 py-1.5 font-semibold text-white disabled:opacity-40"
                  >
                    Apply to all
                  </button>
                </label>
              )}
            </div>
            <ul className="divide-y divide-slate-100 dark:divide-slate-700">
              {g.students.map((s) => {
                const cur = gradeOf(s.id)
                return (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0 truncate">{nameOf(s)}</span>
                    {canEdit ? (
                      <span className="flex items-center gap-1 text-sm text-slate-400">
                        <input
                          className={scoreInput}
                          type="number"
                          min={0}
                          max={scale}
                          inputMode="decimal"
                          aria-label={`Score for ${nameOf(s)}`}
                          value={drafts[s.id] ?? (cur ? String(cur.score) : '')}
                          onChange={(e) => setDrafts({ ...drafts, [s.id]: e.target.value })}
                          onBlur={() => s.id in drafts && drafts[s.id] !== (cur ? String(cur.score) : '') && save([s.id], drafts[s.id])}
                          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                        />
                        / {scale}
                      </span>
                    ) : (
                      <span className="font-semibold">{cur ? `${cur.score} / ${scale}` : '–'}</span>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
    </section>
  )
}
