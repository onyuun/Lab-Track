import { supabase } from './supabase'
import type { Group, GroupMember, Person } from './types'

export type GroupWithPeople = Group & { members: (GroupMember & { person: Person | undefined })[] }

// All groups of a class with their members' names.
export async function loadGroups(classId: string): Promise<GroupWithPeople[]> {
  const [{ data: g }, { data: m }] = await Promise.all([
    supabase.from('groups').select('*').eq('class_id', classId).order('created_at'),
    supabase.from('group_members').select('*').eq('class_id', classId),
  ])
  const members = (m as GroupMember[]) ?? []
  const ids = [...new Set(members.map((x) => x.student_id))]
  const { data: p } = ids.length
    ? await supabase.from('profiles').select('id, full_name, email').in('id', ids)
    : { data: [] as Person[] }
  const people = new Map(((p as Person[]) ?? []).map((x) => [x.id, x]))
  return ((g as Group[]) ?? []).map((group) => ({
    ...group,
    members: members
      .filter((x) => x.group_id === group.id)
      .map((x) => ({ ...x, person: people.get(x.student_id) }))
      .sort((a, b) => Number(b.is_leader) - Number(a.is_leader)),
  }))
}
