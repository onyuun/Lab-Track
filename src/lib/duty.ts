import { useEffect, useState } from 'react'
import { supabase } from './supabase'

export type Shift = { id: string; nas_id: string; department_id: number; weekday: number; starts: string; ends: string }
export type OnDuty = { nas_id: string; name: string; ends: string }

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

// "13:30:00" -> "1:30 PM"
export function clock(t: string) {
  const [h, m] = t.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

// Who is on duty in a lab right now. Refreshes every minute.
export function useOnDuty(department?: number | null) {
  const [list, setList] = useState<OnDuty[] | null>(null)
  useEffect(() => {
    if (department == null) return
    let live = true
    const load = () => supabase.rpc('on_duty', { p_department: department }).then(({ data, error }) => live && setList(error ? [] : ((data as OnDuty[]) ?? [])))
    load()
    const t = setInterval(load, 60000)
    return () => {
      live = false
      clearInterval(t)
    }
  }, [department])
  return list
}

export function dutyText(list: OnDuty[] | null) {
  if (!list || list.length === 0) return null
  const names = list.map((x) => x.name.split(' ')[0])
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}
