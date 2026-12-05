import { supabase } from './supabase'

export type Department = { id: number; code: string; name: string }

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

export const LAB_NAME: Record<string, string> = { CPE: 'CPE Lab', CHEM: 'Chemistry Lab', PHYS: 'Physics Lab' }

export async function loadDepartments(): Promise<Department[]> {
  const { data } = await supabase.from('departments').select('id, code, name').order('id')
  return (data as Department[]) ?? []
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
