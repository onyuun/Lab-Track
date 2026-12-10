import { supabase } from './supabase'

export type LabColor = 'blue' | 'teal' | 'violet' | 'amber' | 'rose' | 'green' | 'slate'
export type Department = { id: number; code: string; name: string; color: LabColor; hidden: boolean }

// Card colors the admin can pick for a lab.
export const LAB_COLORS: Record<LabColor, string> = {
  blue: 'from-sky-300 to-blue-500',
  teal: 'from-teal-300 to-cyan-500',
  violet: 'from-indigo-300 to-violet-500',
  amber: 'from-amber-300 to-orange-500',
  rose: 'from-pink-300 to-rose-500',
  green: 'from-lime-300 to-emerald-500',
  slate: 'from-slate-400 to-slate-600',
}

export type InventoryItem = {
  id: string
  department_id: number
  name: string
  kind: 'equipment' | 'component'
  unit: string
  total_qty: number
  asset_tags: string
  notes: string
  low_stock_at: number
}

export type StockRow = InventoryItem & { out_now: number; reserved: number; lost: number; available: number }

// Labs are set up by the admin. Pickers pass inUse to leave out hidden labs.
export async function loadDepartments(opts: { inUse?: boolean } = {}): Promise<Department[]> {
  let q = supabase.from('departments').select('id, code, name, color, hidden')
  if (opts.inUse) q = q.eq('hidden', false)
  const { data, error } = await q.order('name')
  if (error) {
    // Before the labs update is run in the database: plain list, no colors or hiding.
    const { data: old } = await supabase.from('departments').select('id, code, name').order('id')
    const color: Record<string, LabColor> = { CPE: 'blue', CHEM: 'teal', PHYS: 'violet' }
    return ((old as Department[]) ?? []).map((d) => ({ ...d, color: color[d.code] ?? 'slate', hidden: false }))
  }
  return (data as Department[]) ?? []
}

// A NAS works only in their own lab, so their lab pickers list just that one. Everyone else sees every lab.
export function labsFor<T extends { id: number }>(labs: T[], profile?: { role: string; department_id: number | null } | null): T[] {
  if (profile?.role !== 'nas') return labs
  return labs.filter((d) => d.id === profile.department_id)
}

export async function loadItems(departmentId: number | null): Promise<InventoryItem[]> {
  let q = supabase.from('inventory_items').select('*').order('kind').order('name')
  if (departmentId) q = q.eq('department_id', departmentId)
  const { data } = await q
  return (data as InventoryItem[]) ?? []
}

// Live counts for the given items: available = total - out now - waiting at the counter.
export async function withStock(items: InventoryItem[]): Promise<StockRow[]> {
  if (!items.length) return []
  const { data } = await supabase.rpc('inventory_stock_ids', { p_ids: items.map((i) => i.id) })
  const counts = new Map(((data as { item_id: string; out_now: number; reserved: number; lost: number }[]) ?? []).map((x) => [x.item_id, x]))
  return items.map((i) => {
    const c = counts.get(i.id)
    const out_now = Number(c?.out_now ?? 0)
    const reserved = Number(c?.reserved ?? 0)
    return { ...i, out_now, reserved, lost: Number(c?.lost ?? 0), available: Math.max(i.total_qty - out_now - reserved, 0) }
  })
}

export type LabSummary = { department_id: number; items: number; equipment: number; components: number; not_set: number; out_now: number }

export async function loadLabSummary(): Promise<LabSummary[]> {
  const { data } = await supabase.rpc('lab_summary')
  return ((data as LabSummary[]) ?? []).map((r) => ({
    department_id: Number(r.department_id),
    items: Number(r.items),
    equipment: Number(r.equipment),
    components: Number(r.components),
    not_set: Number(r.not_set),
    out_now: Number(r.out_now),
  }))
}

export type LowStock = { item_id: string; department_id: number; name: string; unit: string; total_qty: number; available: number; low_stock_at: number }

// Items at or below their alert level (all labs, or one).
export async function loadLowStock(departmentId?: number): Promise<LowStock[]> {
  const { data } = await supabase.rpc('low_stock_items', departmentId ? { p_department: departmentId } : {})
  return ((data as LowStock[]) ?? []).map((r) => ({ ...r, department_id: Number(r.department_id), available: Number(r.available) }))
}

export const isLow = (r: StockRow) => r.low_stock_at > 0 && r.total_qty > 0 && r.available <= r.low_stock_at
