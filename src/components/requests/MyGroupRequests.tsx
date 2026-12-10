import { useBackTo } from '../../lib/back'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useLive } from '../../lib/live'
import { formatWhen, personName, type MaterialRequest, type Person } from '../../lib/types'
import StatusPill from './StatusPill'

type Row = MaterialRequest & { request_items: { count: number }[] }
type Info = { groupName: string; isLeader: boolean; leader: Person | null; requests: Row[]; block: string; doneAt: string | null } | null

// On an experiment page: the student's group, its requests, and the leader's Request button.
export default function MyGroupRequests({ classId, expId, userId }: { classId: string; expId: string; userId: string }) {
  const backState = useBackTo('experiment')
  const [info, setInfo] = useState<Info | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function setDone(done: boolean) {
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc('set_experiment_done', { p_experiment: expId, p_done: done })
    setBusy(false)
    if (error) setError(error.message)
    load()
  }

  const load = useCallback(async () => {
    {
      const { data: me } = await supabase.from('group_members').select('group_id, is_leader').eq('class_id', classId).eq('student_id', userId).maybeSingle()
      if (!me) return setInfo(null)
      const [{ data: g }, { data: lead }, { data: r }, { data: block }, { data: done }] = await Promise.all([
        supabase.from('groups').select('name').eq('id', me.group_id).single(),
        supabase.from('group_members').select('student_id').eq('group_id', me.group_id).eq('is_leader', true).maybeSingle(),
        supabase
          .from('material_requests')
          .select('*, request_items(count)')
          .eq('group_id', me.group_id)
          .eq('experiment_id', expId)
          .order('created_at', { ascending: false }),
        supabase.rpc('request_block_reason', { p_experiment: expId, p_group: me.group_id }),
        supabase.from('experiment_done').select('marked_at').eq('experiment_id', expId).eq('group_id', me.group_id).maybeSingle(),
      ])
      let leader: Person | null = null
      if (lead) {
        const { data: p } = await supabase.from('profiles').select('id, full_name, email').eq('id', lead.student_id).maybeSingle()
        leader = p as Person | null
      }
      setInfo({
        groupName: g?.name ?? '',
        isLeader: me.is_leader,
        leader,
        requests: (r as Row[]) ?? [],
        block: (block as string | null) ?? '',
        doneAt: (done as { marked_at: string } | null)?.marked_at ?? null,
      })
    }
  }, [classId, expId, userId])
  useEffect(() => {
    load()
  }, [load])
  useLive(load)

  if (info === undefined) return <div className="h-20 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-700" />
  if (info === null)
    return (
      <p className="rounded-xl bg-sky-50 p-4 text-sm text-slate-600 dark:bg-slate-700 dark:text-slate-200">
        You're not in a group yet. Ask your teacher to add you, then your group leader can request these items.
      </p>
    )

  const out = info.requests.some((r) => r.status === 'released')
  const active = info.requests.some((r) => ['submitted', 'approved', 'released', 'returned'].includes(r.status))

  return (
    <div className="space-y-3">
      {info.requests.map((r) => (
        <Link
          key={r.id}
          to={`/requests/${r.id}`}
          state={backState}
          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3 hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700"
        >
          <div className="min-w-0">
            <p className="font-medium">
              {info.groupName} · {r.request_items[0]?.count ?? 0} items
            </p>
            <p className="text-xs text-slate-500">Sent {formatWhen(r.created_at)}</p>
            {r.staff_note && <p className="mt-1 truncate text-xs font-semibold text-amber-700 dark:text-amber-300">💬 NAS: {r.staff_note}</p>}
          </div>
          <StatusPill status={r.status} />
        </Link>
      ))}
      {info.doneAt ? (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-green-50 p-4 dark:bg-green-900/20">
          <p className="text-sm text-green-800 dark:text-green-200">
            <span className="font-semibold">✓ Done.</span> Your group marked this experiment done on {formatWhen(info.doneAt)}.
          </p>
          {info.isLeader && (
            <button onClick={() => setDone(false)} disabled={busy} className="btn-soft shrink-0">
              Undo
            </button>
          )}
        </div>
      ) : info.block ? (
        <p className="rounded-xl bg-slate-100 p-4 text-sm text-slate-600 dark:bg-slate-700 dark:text-slate-200">{info.block}</p>
      ) : info.isLeader ? (
        <Link
          to={`/classes/${classId}/experiments/${expId}/request`}
          className="flex w-full items-center justify-center rounded-full bg-brand px-6 py-3 font-semibold text-white hover:bg-brand-dark"
        >
          {out ? 'Request extra items' : 'Request materials'}
        </Link>
      ) : (
        info.requests.length === 0 && (
          <p className="rounded-xl bg-sky-50 p-4 text-sm text-slate-600 dark:bg-slate-700 dark:text-slate-200">
            {info.leader
              ? `${personName(info.leader)} is your group leader and will request these items at the start of the lab.`
              : "Your group doesn't have a leader yet. Ask your teacher to pick one."}
          </p>
        )
      )}
      {!info.doneAt && info.isLeader && !active && (
        <button
          onClick={() => setDone(true)}
          disabled={busy}
          className="flex w-full items-center justify-center rounded-full border-2 border-green-600 px-6 py-2.5 font-semibold text-green-700 hover:bg-green-50 dark:text-green-300 dark:hover:bg-green-900/20"
        >
          ✓ Mark as done
        </button>
      )}
      {error && <p className="text-sm text-flag">{error}</p>}
    </div>
  )
}
