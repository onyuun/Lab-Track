import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import { LAB_NAME, loadDepartments, type Department } from '../../lib/inventory'
import { personName, ROLE_COLOR, ROLE_LABEL, type Role } from '../../lib/types'

type Row = {
  id: string
  email: string
  full_name: string
  id_number: string
  role: Role
  department_id: number | null
  programs: { name: string } | null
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
  const [unverified, setUnverified] = useState(0)

  const load = useCallback(async () => {
    const { data } = await supabase.from('profiles').select('id, email, full_name, id_number, role, department_id, email_verified, programs(name)').order('full_name')
    const all = (data as unknown as (Row & { email_verified: boolean })[]) ?? []
    // Sign-ups that never entered their email code aren't real accounts yet.
    setRows(all.filter((p) => p.email_verified))
    setUnverified(all.filter((p) => !p.email_verified).length)
  }, [])

  useEffect(() => {
    load()
    loadDepartments().then(setDepts)
  }, [load])

  async function change(p: Row, role: Role, department: number | null) {
    setSaving(p.id)
    setError('')
    const { error } = await supabase.rpc('admin_set_role', { p_user: p.id, p_role: role, p_department: department })
    setSaving('')
    if (error) setError(error.message)
    load()
  }

  const q = query.trim().toLowerCase()
  const shown = (rows ?? []).filter(
    (r) => (filter === 'all' || r.role === filter) && (!q || [r.full_name, r.email, r.id_number].some((x) => x?.toLowerCase().includes(q))),
  )

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="font-display text-2xl font-bold text-slate-800 dark:text-white">People</h1>
      <p className="mb-5 text-slate-500">Everyone signs up as a student. Make teachers, NAS and admins here.</p>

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
                {rows && <span className="ml-1 opacity-70">{r.key === 'all' ? rows.length : rows.filter((x) => x.role === r.key).length}</span>}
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
      {unverified > 0 && (
        <p className="mb-3 text-sm text-slate-500">
          {unverified} sign-up{unverified > 1 ? 's haven’t' : ' hasn’t'} verified their email yet, so {unverified > 1 ? 'they’re' : 'it’s'} hidden.
        </p>
      )}

      {rows === null ? (
        <div className="h-24 animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />
      ) : shown.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center text-slate-400 shadow-sm dark:bg-card-dark">No one here.</div>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white shadow-sm dark:divide-slate-700 dark:bg-card-dark">
          {shown.map((p) => (
            <li key={p.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {personName(p)}
                  {p.id === session?.user.id && <span className="text-slate-400"> (you)</span>}
                  <span className={`ml-2 rounded-full px-2 py-0.5 align-middle text-[10px] font-bold text-white ${ROLE_COLOR[p.role]}`}>{ROLE_LABEL[p.role]}</span>
                </p>
                <p className="truncate text-sm text-slate-500">
                  {p.email}
                  {p.id_number && ` · ${p.id_number}`}
                  {p.programs?.name && ` · ${p.programs.name}`}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <select
                  className="rounded-lg bg-slate-100 px-3 py-2 text-sm dark:bg-slate-700"
                  value={p.role}
                  disabled={saving === p.id || p.id === session?.user.id}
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
                    {depts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {LAB_NAME[d.code] ?? d.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
