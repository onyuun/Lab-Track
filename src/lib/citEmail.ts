/** Only CIT accounts may use LabTrack. The same rule is also enforced in the database. */
export const CIT_DOMAIN = 'cit.edu'

export function isCitEmail(email: string): boolean {
  const value = email.trim().toLowerCase()
  const at = value.lastIndexOf('@')
  return at > 0 && value.slice(at + 1) === CIT_DOMAIN
}
