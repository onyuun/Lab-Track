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
