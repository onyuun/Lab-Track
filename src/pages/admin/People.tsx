import { useCallback, useEffect, useState } from 'react'
import Pager, { PAGE_SIZE } from '../../components/Pager'
import { searchTerm, useDebounced } from '../../lib/useDebounced'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import { loadDepartments, type Department } from '../../lib/inventory'
import EditPersonDialog, { type EditablePerson } from '../../components/admin/EditPersonDialog'
import Avatar from '../../components/Avatar'
import { personName, ROLE_COLOR, ROLE_LABEL, type Role } from '../../lib/types'

type Row = EditablePerson & {
  role: Role
  department_id: number | null
  programs: { name: string } | null
  deactivated_at?: string | null
}

const ROLES: { key: Role | 'all'; label: string }[] = [
  { key: 'all', label: 'Everyone' },
  { key: 'student', label: 'Students' },
  { key: 'faculty', label: 'Teachers' },
  { key: 'nas', label: 'NAS' },
  { key: 'admin', label: 'Admins' },
]

const ROLE_NAME: Record<Role, string> = { student: 'Student', faculty: 'Teacher', nas: 'NAS', admin: 'Admin' }

// The Admin gives people their roles here.
export default function People() {
  const { session } = useAuth()
  const [params, setParams] = useSearchParams()
  const filter = (params.get('role') as Role | null) ?? 'all'
  const [rows, setRows] = useState<Row[] | null>(null)
  const [depts, setDepts] = useState<Department[]>([])
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState('')
  const [editing, setEditing] = useState<Row | null>(null)

  const [page, setPage] = useState(0)
  const [total, setTotal] = useState(0)
  const [counts, setCounts] = useState<Record<string, number>>({})
  const term = useDebounced(searchTerm(query))

  // One page at a time, filtered and searched on the server.
  const load = useCallback(async () => {
    let q = supabase
      .from('profiles')
      .select('id, email, first_name, last_name, full_name, id_number, program_id, avatar_url, role, department_id, deactivated_at, programs(name)', {
        count: 'exact',
      })
      .eq('email_verified', true)
    if (filter !== 'all') q = q.eq('role', filter)
    if (term) q = q.or(`full_name.ilike.*${term}*,email.ilike.*${term}*,id_number.ilike.*${term}*`)
    const { data, count } = await q.order('full_name').range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1)
    setRows((data as unknown as Row[]) ?? [])
    setTotal(count ?? 0)
  }, [filter, term, page])

  const loadCounts = useCallback(async () => {
    const res = await Promise.all(
      ROLES.map(async (r) => {
        let q = supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('email_verified', true)
        if (r.key !== 'all') q = q.eq('role', r.key)
        const { count } = await q
        return [r.key, count ?? 0] as const
      }),
    )
    setCounts(Object.fromEntries(res))
  }, [])

  useEffect(() => {
    load()
  }, [load])
  useEffect(() => {
    setPage(0)
  }, [filter, term])
  useEffect(() => {
    loadCounts()
    loadDepartments().then(setDepts)
  }, [loadCounts])

  const [confirming, setConfirming] = useState('')
  async function setActive(p: Row, active: boolean) {
    setSaving(p.id)
    setError('')
    const { error } = await supabase.rpc('admin_set_active', { p_user: p.id, p_active: active })
    setSaving('')
    setConfirming('')
    if (error) setError(error.message)
    load()
  }

  async function change(p: Row, role: Role, department: number | null) {
    setSaving(p.id)
    setError('')
    const { error } = await supabase.rpc('admin_set_role', { p_user: p.id, p_role: role, p_department: department })
    setSaving('')
    if (error) setError(error.message)
    load()
    loadCounts()
  }

  const shown = rows ?? []

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="font-display text-2xl font-bold text-slate-800 dark:text-white">People</h1>
      <p className="mb-5 text-slate-500">
        Everyone signs up as a student. Make teachers, NAS and admins here, fix anyone's name, ID number or program with Edit, or turn an account off with Deactivate.
      </p>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="-mx-4 overflow-x-auto px-4">
          <div className="inline-flex rounded-full bg-white p-1 shadow-sm dark:bg-card-dark">
            {ROLES.map((r) => (
              <button
                key={r.key}
                onClick={() => setParams(r.key === 'all' ? {} : { role: r.key })}
                className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold ${filter === r.key ? 'bg-brand text-white' : 'text-slate-500'}`}
              >
                {r.label}
                {counts[r.key] != null && <span className="ml-1 opacity-70">{counts[r.key].toLocaleString()}</span>}
              </button>
            ))}
          </div>
        </div>
        <input
          className="w-full rounded-full bg-white px-5 py-2 text-sm shadow-sm outline-none sm:w-72 dark:bg-card-dark"
          placeholder="Search name, email or ID number"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {error && <p className="mb-3 text-sm text-flag">{error}</p>}

      {rows === null ? (
        <div className="h-24 animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />
      ) : shown.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center text-slate-400 shadow-sm dark:bg-card-dark">No one here.</div>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white shadow-sm dark:divide-slate-700 dark:bg-card-dark">
          {shown.map((p) => (
            <li
              key={p.id}
              className={`flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center ${p.deactivated_at ? 'bg-slate-50 dark:bg-slate-800/50' : ''}`}
            >
              <Avatar url={p.avatar_url} name={p.full_name || p.email} className="hidden h-10 w-10 shrink-0 sm:flex" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {personName(p)}
                  {p.id === session?.user.id && <span className="text-slate-400"> (you)</span>}
                  <span className={`ml-2 rounded-full px-2 py-0.5 align-middle text-[10px] font-bold text-white ${ROLE_COLOR[p.role]}`}>
                    {ROLE_LABEL[p.role]}
                  </span>
                  {p.deactivated_at && (
                    <span className="ml-2 rounded-full bg-slate-300 px-2 py-0.5 align-middle text-[10px] font-bold text-slate-700 dark:bg-slate-600 dark:text-slate-200">
                      DEACTIVATED
                    </span>
                  )}
                </p>
                <p className="truncate text-sm text-slate-500">
                  {p.email}
                  {p.id_number && ` · ${p.id_number}`}
                  {p.programs?.name && ` · ${p.programs.name}`}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <button
                  onClick={() => setEditing(p)}
                  className="rounded-lg bg-brand-soft px-3 py-2 text-sm font-semibold text-brand-dark hover:bg-brand-pastel/60 dark:bg-slate-700 dark:text-brand-pastel"
                >
                  Edit
                </button>
                <select
                  className="rounded-lg bg-slate-100 px-3 py-2 text-sm dark:bg-slate-700"
                  value={p.role}
                  disabled={saving === p.id || p.id === session?.user.id || !!p.deactivated_at}
                  onChange={(e) => change(p, e.target.value as Role, p.department_id)}
                  aria-label={`Role of ${personName(p)}`}
                >
                  {(Object.keys(ROLE_NAME) as Role[]).map((r) => (
                    <option key={r} value={r}>
                      {ROLE_NAME[r]}
                    </option>
                  ))}
                </select>
                {(p.role === 'faculty' || p.role === 'nas') && (
                  <select
                    className="rounded-lg bg-slate-100 px-3 py-2 text-sm dark:bg-slate-700"
                    value={p.department_id ?? ''}
                    disabled={saving === p.id}
                    onChange={(e) => change(p, p.role, Number(e.target.value) || null)}
                    aria-label={`Lab of ${personName(p)}`}
                  >
                    <option value="">Pick a lab</option>
                    {depts
                      .filter((d) => !d.hidden || d.id === p.department_id)
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                  </select>
                )}
                {p.id !== session?.user.id &&
                  (p.deactivated_at ? (
                    <button
                      onClick={() => setActive(p, true)}
                      disabled={saving === p.id}
                      className="rounded-lg px-3 py-2 text-sm font-semibold text-link hover:bg-brand-soft dark:hover:bg-slate-700"
                    >
                      Reactivate
                    </button>
                  ) : confirming === p.id ? (
                    <span className="flex items-center gap-2 text-sm">
                      <button onClick={() => setActive(p, false)} disabled={saving === p.id} className="rounded-lg bg-flag px-3 py-2 font-semibold text-white">
                        Deactivate
                      </button>
                      <button onClick={() => setConfirming('')} className="px-2 py-2 text-slate-500 hover:underline">
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      onClick={() => setConfirming(p.id)}
                      className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-400 hover:bg-red-50 hover:text-flag dark:hover:bg-slate-700"
                      title="They can't sign in; their history stays"
                    >
                      Deactivate
                    </button>
                  ))}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} total={total} onPage={setPage} />
      {editing && <EditPersonDialog person={editing} onClose={() => setEditing(null)} onSaved={load} />}
    </div>
  )
}
