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
}

export type ClassRow = {
  id: string
  subject_code: string
  subject_name: string
  section: string
  schedule: string
  join_code: string
  faculty_id: string
  archived: boolean
  manual_path: string | null
  created_at: string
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
  groups_choose_materials: boolean
  created_at: string
}

export type Material = {
  id?: string
  experiment_id?: string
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
