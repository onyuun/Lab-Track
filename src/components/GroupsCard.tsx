import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { loadGroups, type GroupWithPeople } from '../lib/groups'
import { personName, type Person } from '../lib/types'
import Modal, { inputClass, primaryButton } from './Modal'

const card = 'rounded-2xl bg-white p-6 shadow-sm dark:bg-card-dark'

function LeaderBadge() {
  return <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">Leader</span>
}

// Teacher: make groups and pick leaders. Student: see their own group.
export default function GroupsCard({
  classId,
  isOwner,
  students,
  userId,
  readOnly = false,
}: {
  classId: string
  isOwner: boolean
  students: Person[]
  userId: string
  readOnly?: boolean // admin and NAS look but don't change
}) {
  const [groups, setGroups] = useState<GroupWithPeople[] | null>(null)
  const [editing, setEditing] = useState<GroupWithPeople | 'new' | null>(null)

  const load = useCallback(() => loadGroups(classId).then(setGroups), [classId])
  useEffect(() => {
    load()
  }, [load])

  if (!groups) return <div className={`${card} h-24 animate-pulse`} />

  if (!isOwner && !readOnly) {
    const mine = groups.find((g) => g.members.some((m) => m.student_id === userId))
    return (
      <section className={card}>
        <h2 className="font-display text-lg font-semibold text-slate-800 dark:text-white">Your group</h2>
        {!mine ? (
          <p className="mt-2 text-sm text-slate-500">Your teacher hasn't put you in a group yet.</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-slate-500">{mine.name}</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {mine.members.map((m) => (
                <li key={m.student_id} className="rounded-full bg-slate-100 px-3 py-1.5 text-sm dark:bg-slate-700">
                  {personName(m.person)}
                  {m.student_id === userId && <span className="text-slate-400"> (you)</span>}
                  {m.is_leader && <LeaderBadge />}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    )
  }

  const grouped = new Set(groups.flatMap((g) => g.members.map((m) => m.student_id)))
  const ungrouped = students.filter((s) => !grouped.has(s.id))

  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-lg font-semibold text-slate-800 dark:text-white">
          Groups <span className="text-slate-400">({groups.length})</span>
        </h2>
        {ungrouped.length > 0 && groups.length > 0 && (
          <span className="text-sm text-slate-500">{ungrouped.length} without a group</span>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {groups.map((g) => (
          <button key={g.id} onClick={() => !readOnly && setEditing(g)} className={`${card} text-left ${readOnly ? 'cursor-default' : 'transition hover:shadow-md'}`}>
            <p className="font-display font-semibold text-slate-800 dark:text-white">{g.name}</p>
            {g.members.length === 0 ? (
              <p className="mt-2 text-sm text-slate-400">No members yet</p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm text-slate-600 dark:text-slate-300">
                {g.members.map((m) => (
                  <li key={m.student_id}>
                    {personName(m.person)}
                    {m.is_leader && <LeaderBadge />}
                  </li>
                ))}
              </ul>
            )}
            {!g.members.some((m) => m.is_leader) && g.members.length > 0 && (
              <p className="mt-2 text-xs font-semibold text-flag">Pick a leader</p>
            )}
          </button>
        ))}
        {readOnly && groups.length === 0 && <p className="text-sm text-slate-400">No groups yet.</p>}
        {!readOnly && <button
          onClick={() => setEditing('new')}
          disabled={students.length === 0}
          className="flex min-h-28 items-center justify-center rounded-2xl border-4 border-dashed border-slate-300 font-display text-lg font-semibold text-slate-400 hover:border-slate-400 hover:text-slate-500 disabled:opacity-50 dark:border-slate-600"
        >
          {students.length === 0 ? 'Students join first' : '+ New group'}
        </button>}
      </div>

      {editing && (
        <GroupEditor
          classId={classId}
          group={editing === 'new' ? null : editing}
          defaultName={`Group ${groups.length + 1}`}
          choices={[...(editing === 'new' ? [] : editing.members.map((m) => m.person).filter((p): p is Person => !!p)), ...ungrouped]}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            load()
          }}
        />
      )}
    </section>
  )
}

function GroupEditor({
  classId,
  group,
  defaultName,
  choices,
  onClose,
  onSaved,
}: {
  classId: string
  group: GroupWithPeople | null
  defaultName: string
  choices: Person[]
  onClose: () => void
  onSaved: () => void
}) {
  const [name, setName] = useState(group?.name ?? defaultName)
  const [picked, setPicked] = useState<Set<string>>(new Set(group?.members.map((m) => m.student_id) ?? []))
  const [leader, setLeader] = useState<string>(group?.members.find((m) => m.is_leader)?.student_id ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [find, setFind] = useState('')
  const q = find.trim().toLowerCase()
  const listed = choices.filter((s) => picked.has(s.id) || !q || personName(s).toLowerCase().includes(q) || s.email.toLowerCase().includes(q))

  function toggle(id: string) {
    const next = new Set(picked)
    if (next.has(id)) {
      next.delete(id)
      if (leader === id) setLeader('')
    } else next.add(id)
    setPicked(next)
  }

  async function save() {
    setBusy(true)
    setError('')
    try {
      let groupId = group?.id
      if (!groupId) {
        const { data, error } = await supabase.from('groups').insert({ class_id: classId, name: name.trim() }).select('id').single()
        if (error) throw error
        groupId = data.id
      } else {
        const { error } = await supabase.from('groups').update({ name: name.trim() }).eq('id', groupId)
        if (error) throw error
      }
      // Change only what changed, so members who stay keep their place (and their group's history).
      const before = group?.members ?? []
      const removed = before.filter((m) => !picked.has(m.student_id)).map((m) => m.student_id)
      const added = [...picked].filter((id) => !before.some((m) => m.student_id === id))
      const oldLeader = before.find((m) => m.is_leader)?.student_id ?? ''
      // 1. Remove first: if the leader can't leave yet (a request in progress), nothing else changes.
      if (removed.length) {
        const { error } = await supabase.from('group_members').delete().eq('group_id', groupId).in('student_id', removed)
        if (error) throw error
      }
      // 2. A new leader: the old one steps down first (one leader per group).
      if (oldLeader && oldLeader !== leader && !removed.includes(oldLeader)) {
        const { error } = await supabase.from('group_members').update({ is_leader: false }).eq('group_id', groupId).eq('student_id', oldLeader)
        if (error) throw error
      }
      if (added.length) {
        const { error } = await supabase
          .from('group_members')
          .insert(added.map((id) => ({ group_id: groupId, class_id: classId, student_id: id, is_leader: id === leader })))
        if (error) throw error
      }
      if (leader && leader !== oldLeader && !added.includes(leader)) {
        const { error } = await supabase.from('group_members').update({ is_leader: true }).eq('group_id', groupId).eq('student_id', leader)
        if (error) throw error
      }
      onSaved()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  async function remove() {
    if (!group || !confirm(`Delete ${group.name}? A group that has borrowed anything can't be deleted; rename it or move its members instead.`)) return
    setBusy(true)
    const { error } = await supabase.from('groups').delete().eq('id', group.id)
    if (error) {
      setError(error.message)
      setBusy(false)
    } else onSaved()
  }

  return (
    <Modal title={group ? 'Edit group' : 'New group'} onClose={onClose}>
      <label className="mb-1 block text-sm font-semibold text-slate-600 dark:text-slate-300" htmlFor="gname">
        Group name
      </label>
      <input id="gname" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />

      <p className="mt-6 text-sm font-semibold text-slate-600 dark:text-slate-300">Members</p>
      <p className="mb-2 text-sm text-slate-500">Tick the students, then tap the star to pick the leader. The leader requests materials and leaves their ID with the NAS.</p>
      {choices.length === 0 ? (
        <p className="text-sm text-slate-400">Every student already has a group.</p>
      ) : (
        <>
        {choices.length > 6 && (
          <input className={`${inputClass} mb-2`} placeholder="Search students" value={find} onChange={(e) => setFind(e.target.value)} />
        )}
        <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-slate-700 dark:border-slate-600">
          {listed.map((s) => (
            <li key={s.id} className="flex items-center gap-3 px-4 py-3">
              <input type="checkbox" className="h-5 w-5 accent-brand" checked={picked.has(s.id)} onChange={() => toggle(s.id)} aria-label={`Add ${personName(s)}`} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{personName(s)}</p>
                <p className="truncate text-xs text-slate-500">{s.email}</p>
              </div>
              <button
                type="button"
                disabled={!picked.has(s.id)}
                onClick={() => setLeader(s.id)}
                className={`rounded-full px-3 py-1 text-sm font-semibold disabled:opacity-30 ${
                  leader === s.id ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200' : 'text-slate-400 hover:text-amber-600'
                }`}
                aria-label={`Make ${personName(s)} the leader`}
              >
                {leader === s.id ? '★ Leader' : '☆'}
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-1 text-xs text-slate-400">{picked.size} picked</p>
        </>
      )}

      {error && <p className="mt-4 text-sm text-flag">{error}</p>}
      {picked.size > 0 && !leader && <p className="mt-4 text-sm text-amber-700 dark:text-amber-300">No leader yet. The group can't request materials until you pick one.</p>}

      <div className="mt-8 flex items-center justify-between gap-4">
        {group ? (
          <button onClick={remove} disabled={busy} className="text-sm font-semibold text-flag">
            Delete group
          </button>
        ) : (
          <span />
        )}
        <button onClick={save} disabled={busy || !name.trim()} className={primaryButton}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </Modal>
  )
}
