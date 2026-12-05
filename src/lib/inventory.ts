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

// Items with live counts: available = total - out now - waiting at the counter.
export async function loadStock(departmentId: number): Promise<StockRow[]> {
  const [items, { data: s }] = await Promise.all([
    loadItems(departmentId),
    supabase.rpc('inventory_stock', { p_department: departmentId }),
  ])
  const counts = new Map(((s as { item_id: string; out_now: number; reserved: number; lost: number }[]) ?? []).map((x) => [x.item_id, x]))
  return items.map((i) => {
    const c = counts.get(i.id)
    const out_now = Number(c?.out_now ?? 0)
    const reserved = Number(c?.reserved ?? 0)
    return { ...i, out_now, reserved, lost: Number(c?.lost ?? 0), available: Math.max(i.total_qty - out_now - reserved, 0) }
  })
}
