import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useDebounced } from '../lib/useDebounced'
import type { InventoryItem } from '../lib/inventory'

// Search the lab's inventory (on the server, so it works with thousands of items) and pick one.
// Teachers can type anything not listed as "Other"; students requesting items can only pick listed ones.
export default function ItemPicker({
  departmentId,
  value,
  onChange,
  label,
  placeholder = 'Search items, e.g. 7408',
  allowOther = true,
}: {
  departmentId: number | null
  value: { item_id: string | null; item_name: string }
  onChange: (v: { item_id: string | null; item_name: string }) => void
  label: string
  placeholder?: string
  allowOther?: boolean
}) {
  const [query, setQuery] = useState(value.item_name)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => setQuery(value.item_name), [value.item_name])
  useEffect(() => {
    const close = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const [matches, setMatches] = useState<InventoryItem[]>([])
  const term = useDebounced(query.trim(), 200)
  useEffect(() => {
    if (!open) return
    let req = supabase.from('inventory_items').select('*').order('name').limit(8)
    if (departmentId) req = req.eq('department_id', departmentId)
    if (term) req = req.ilike('name', `%${term.replace(/[%_\\]/g, '')}%`)
    let live = true
    req.then(({ data }) => live && setMatches((data as InventoryItem[]) ?? []))
    return () => {
      live = false
    }
  }, [term, open, departmentId])

  const q = query.trim().toLowerCase()
  const exact = matches.some((i) => i.name.toLowerCase() === q)
  const options: { item: InventoryItem | null; text: string }[] = [
    ...matches.map((i) => ({ item: i, text: i.name })),
    ...(q && !exact && allowOther ? [{ item: null, text: query.trim() }] : []),
  ]

  function pick(o: (typeof options)[number]) {
    onChange({ item_id: o.item?.id ?? null, item_name: o.item?.name ?? o.text })
    setQuery(o.item?.name ?? o.text)
    setOpen(false)
  }

  return (
    <div ref={box} className="relative min-w-0 flex-1">
      <input
        className="w-full rounded-lg border-b-2 border-slate-300 bg-slate-100 px-4 py-3 outline-none focus:border-link dark:border-slate-600 dark:bg-slate-700"
        placeholder={placeholder}
        value={query}
        aria-label={label}
        role="combobox"
        aria-expanded={open}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
          setActive(0)
          // Typing clears the link until something is picked.
          onChange({ item_id: null, item_name: e.target.value })
        }}
        onKeyDown={(e) => {
          if (!open || options.length === 0) return
          if (e.key === 'ArrowDown') (e.preventDefault(), setActive((active + 1) % options.length))
          else if (e.key === 'ArrowUp') (e.preventDefault(), setActive((active - 1 + options.length) % options.length))
          else if (e.key === 'Enter') (e.preventDefault(), pick(options[active]))
          else if (e.key === 'Escape') setOpen(false)
        }}
      />
      {value.item_id && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs font-semibold text-brand">✓</span>}
      {open && !allowOther && term && options.length === 0 && (
        <p className="absolute z-30 mt-1 w-full rounded-xl bg-white px-4 py-3 text-sm text-slate-500 shadow-lg ring-1 ring-black/5 dark:bg-slate-700 dark:text-slate-300">
          The lab doesn't have “{query.trim()}”. Check the spelling or ask the NAS.
        </p>
      )}
      {open && options.length > 0 && (
        <ul className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-xl bg-white py-1 shadow-lg ring-1 ring-black/5 dark:bg-slate-700" role="listbox">
          {options.map((o, i) => (
            <li key={o.item?.id ?? 'other'}>
              <button
                type="button"
                onMouseDown={(e) => (e.preventDefault(), pick(o))}
                className={`flex w-full items-center justify-between gap-2 px-4 py-2 text-left text-sm ${i === active ? 'bg-sky-50 dark:bg-slate-600' : ''}`}
              >
                {o.item ? (
                  <>
                    <span className="truncate">{o.item.name}</span>
                    <span className="shrink-0 text-xs text-slate-400">{o.item.kind === 'equipment' ? 'Equipment' : 'Component'}</span>
                  </>
                ) : (
                  <span className="text-slate-500">
                    Other: “<b>{o.text}</b>” (not in the inventory)
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
