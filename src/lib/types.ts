import { supabase } from './supabase'

export type Role = 'student' | 'faculty' | 'nas' | 'admin'

export type Profile = {
  id: string
  email: string
  full_name: string
  first_name: string
  last_name: string
  id_number: string
  role: Role
  requested_role: Role | null
  department_id: number | null
  program_id?: number | null
  avatar_url?: string | null
  deactivated_at?: string | null
  rules_agreed_at?: string | null
  rules_version?: number | null
}

export type ClassRow = {
  id: string
  subject_code: string
  subject_name: string
  section: string
  schedule: string
  room?: string | null
  description?: string | null // the teacher's "About this class" note
  join_code: string
  join_approval?: boolean // students need the teacher's OK after entering the code
  faculty_id: string
  archived: boolean
  archived_at?: string | null
  manual_url?: string | null
  grade_scale?: number
  manual_path: string | null
  department_id: number | null
  icon?: string | null // an emoji chosen by the teacher
  color?: string | null // a TILE_COLORS key
  created_at: string
  profiles?: { full_name: string; email: string } | null // the teacher, when joined
}

export const ROLE_LABEL: Record<Role, string> = {
  student: 'STUDENT',
  faculty: 'FACULTY',
  nas: 'NAS',
  admin: 'ADMIN',
}

export const ROLE_COLOR: Record<Role, string> = {
  student: 'bg-brand',
  faculty: 'bg-link',
  nas: 'bg-orange-400',
  admin: 'bg-violet-500',
}

export type Experiment = {
  id: string
  class_id: string
  title: string
  description: string
  notes: string
  lab_date: string | null
  manual_path: string | null
  manual_url?: string | null
  groups_choose_materials: boolean
  archived?: boolean
  close_after_date?: boolean
  created_at: string
}

export type Material = {
  id?: string
  experiment_id?: string
  item_id?: string | null
  item_name: string
  quantity: number
  position?: number
}

export function formatLabDate(d: string | null) {
  if (!d) return 'No date yet'
  // Dates are stored as YYYY-MM-DD; build them in local time so they don't shift a day.
  const [y, m, day] = d.split('-').map(Number)
  return new Date(y, m - 1, day).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

export type Person = { id: string; full_name: string; email: string; id_number?: string }

export const personName = (p?: Pick<Person, 'full_name' | 'email'> | null) => (p ? p.full_name || p.email.split('@')[0] : 'Unknown')

export type Group = { id: string; class_id: string; name: string; created_at: string }

export type GroupMember = { group_id: string; class_id: string; student_id: string; is_leader: boolean }

export type RequestStatus = 'submitted' | 'approved' | 'rejected' | 'cancelled' | 'released' | 'returned' | 'cleared' | 'flagged'

export const STATUS_LABEL: Record<RequestStatus, string> = {
  submitted: 'Waiting for NAS',
  approved: 'Approved',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  released: 'Items with group',
  returned: 'Returned, being checked',
  cleared: 'Cleared',
  flagged: 'Problem found',
}

export const STATUS_HINT: Record<RequestStatus, string> = {
  submitted: 'The NAS on duty will check the stock soon.',
  approved: 'Go to the counter. Your leader leaves their school ID with the NAS and gets the items.',
  rejected: 'The NAS could not give these items. See their note below.',
  cancelled: 'Your leader cancelled this request.',
  released: 'Take care of the items. Report anything missing or broken right away.',
  returned: 'The NAS is checking the items you returned.',
  cleared: 'Everything was returned in good condition. Your leader got their ID back.',
  flagged: 'Something was missing or damaged when returned. See the note below.',
}

export const STATUS_STYLE: Record<RequestStatus, string> = {
  submitted: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
  approved: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200',
  rejected: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-200',
  cancelled: 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300',
  released: 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200',
  returned: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200',
  cleared: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200',
  flagged: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-200',
}

export type MaterialRequest = {
  id: string
  class_id: string
  experiment_id: string
  group_id: string
  requested_by: string
  status: RequestStatus
  note: string
  staff_note: string
  id_held: string | null
  id_returned: boolean
  approved_at: string | null
  released_at: string | null
  returned_at: string | null
  checked_at: string | null
  due_at?: string | null
  code?: string
  pickup_checked_at?: string | null
  pickup_checked_by?: string | null
  created_at: string
  updated_at: string
}

export type Finding = {
  id: string
  request_id: string
  item_name: string
  problem: 'missing' | 'damaged'
  quantity: number
  charge: number | null
  note: string
  charged_to: string
  recorded_by: string
  settled: boolean
  report_id: string | null
  item_id: string | null
  sent_at: string | null
  dismissed_at: string | null
  admin_note: string
  created_at: string
}

// Every column of request_findings except charge: the amount is read through finding_charges,
// which gives NAS accounts nothing (they see only whether an item is cleared).
export const FINDING_COLUMNS =
  'id, request_id, item_name, problem, quantity, note, charged_to, recorded_by, settled, created_at, report_id, sent_at, sent_by, item_id, dismissed_at, dismissed_by, admin_note'

/** Fills in each finding's peso amount where the signed-in user may see it (never for NAS). */
export async function withCharges<T extends { id: string }>(rows: T[]): Promise<(T & { charge: number | null })[]> {
  const ids = rows.map((r) => r.id)
  const amounts = new Map<string, number>()
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await supabase.rpc('finding_charges', { p_ids: ids.slice(i, i + 200) })
    ;((data as { id: string; charge: number }[]) ?? []).forEach((x) => amounts.set(x.id, Number(x.charge)))
  }
  return rows.map((r) => ({ ...r, charge: amounts.get(r.id) ?? null }))
}

/** A finding's clearance status, in words, without any amount. */
export const clearanceLabel = (f: { sent_at: string | null; dismissed_at: string | null }) =>
  f.sent_at ? "Charged to leader's account" : f.dismissed_at ? 'Cleared, no charge' : 'Waiting for admin review'

export const peso = (n: number) => `₱${Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export const isStaff = (role?: Role) => role === 'nas' || role === 'admin'

export type RequestItem = {
  id: string
  request_id: string
  item_id: string | null
  item_name: string
  quantity: number
  is_extra: boolean
  position: number
  asset_tags?: string
}

export type IssueReport = {
  id: string
  request_id: string
  item_name: string
  kind: 'missing' | 'broken'
  details: string
  reported_by: string
  created_at: string
  resolution: 'replaced' | 'charged' | 'no_fault' | null
  resolution_note: string
  resolved_at: string | null
  timing?: 'at_pickup' | 'during_use' | null
  photo_path?: string | null
}

// Minutes after release during which a group can still say an item came broken.
export const PICKUP_WINDOW_MIN = 15
export const pickupDeadline = (r: { released_at: string | null }) =>
  r.released_at ? new Date(new Date(r.released_at).getTime() + PICKUP_WINDOW_MIN * 60000) : null

export const formatWhen = (iso: string) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

export const isOverdue = (r: { status: string; due_at?: string | null }) => r.status === 'released' && !!r.due_at && new Date(r.due_at).getTime() < Date.now()
export const timeOf = (t: string) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })

// Today in the Philippines, as YYYY-MM-DD.
export const todayPH = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' })
export const isClosed = (x: { lab_date: string | null; close_after_date?: boolean }) => !!x.close_after_date && !!x.lab_date && x.lab_date < todayPH()
