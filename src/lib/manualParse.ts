// Turns the text of a lab manual into draft experiments. No AI: it looks for headings like
// "Experiment No. 1", then the title, objectives and the materials list under each one.
// Pure functions (no browser APIs), so they can be tested on their own.

export type DraftMaterial = { item_name: string; quantity: number; item_id: string | null }
export type DraftExperiment = {
  key: string
  number: number | null
  title: string
  description: string
  materials: DraftMaterial[]
  groups_choose_materials: boolean
  pages: string // e.g. "3–8", where it was found
}

const START =
  /^\s*(?:experiment|exp\.|activity|laboratory\s+(?:exercise|activity)|lab\s+(?:exercise|activity))\s*(?:no\.?|number|#)?\s*(\d{1,3})\b\s*[:.\-–—]?\s*(.*)$/i
const SECTION =
  /^\s*(objectives?|basic\s+information|introduction|theory|background|materials?(?:\s*(?:and|&)\s*equipments?)?|equipments?|apparatus|components|tools?(?:\s+and\s+materials)?|procedures?|discussion|conclusions?|data(?:\s+and\s+results)?|results?|questions?|observations?)\b\s*[:\-–]?\s*(.*)$/i
const MATERIAL_SECTION = /^(materials?|equipments?|apparatus|components|tools?)/i
const OBJECTIVE_SECTION = /^objectives?/i

const clean = (s: string) => s.replace(/\s+/g, ' ').trim()
const titleCase = (s: string) =>
  (s.match(/[A-Z]/g)?.length ?? 0) > 0.75 * (s.match(/[a-zA-Z]/g)?.length ?? 1)
    ? s.toLowerCase().replace(/(^|[\s(&/-])([a-z])/g, (_, p, c) => p + c.toUpperCase()).replace(/\b(Ic|Ttl|Cmos|Clc|Sop|Pos|Led|Bcd|Nand|Nor|Xor|Xnor|Dc|Ac)\b/g, (m) => m.toUpperCase())
        .replace(/\bIcs\b/g, 'ICs')
        .replace(/(?!^)\b(And|Or|Of|The|In|For|To|With|On|A|An)\b/g, (m) => m.toLowerCase())
    : s

/** Lines that repeat on most pages (running headers/footers), page numbers and form blanks are noise. */
function noiseFilter(pages: string[][]) {
  const seen = new Map<string, number>()
  for (const lines of pages) for (const l of new Set(lines.map(clean).filter(Boolean))) seen.set(l, (seen.get(l) ?? 0) + 1)
  const repeated = new Set([...seen].filter(([l, n]) => n >= Math.max(3, pages.length * 0.4) && l.length > 3).map(([l]) => l))
  return (l: string) => {
    const c = clean(l)
    return !c || repeated.has(c) || /^\d{1,3}$/.test(c) || /_{4,}/.test(c)
  }
}

/** One quantity + name per line: "1 - 7404 IC", "20 connectors", "Multitester", "2 pcs. resistor". */
export function parseMaterialLine(raw: string): DraftMaterial | null {
  let s = clean(raw).replace(/^[•●▪\-–—*]\s*/, '')
  if (!s || s.length > 90) return null
  if (/depend|implementation|designed circuit/i.test(s)) return null
  if (/^(note|see|refer)\b/i.test(s)) return null
  let quantity = 1
  // A leading 1–3 digit number is a count; "7404 IC" is a part number, not 7404 pieces.
  const m = s.match(/^(\d{1,3})(?!\d)\s*(?:pcs?\.?|pieces?|units?|sets?|x|×)?\s*[-–—.:)]?\s*(.+)$/i)
  if (m) {
    quantity = Number(m[1])
    s = m[2]
  }
  s = s.replace(/\s*[-–—]\s*$/, '').trim()
  if (!s || /^\d+$/.test(s)) return null
  return { item_name: s.slice(0, 80), quantity: Math.min(Math.max(quantity, 1), 100), item_id: null }
}

export function parseManual(pageTexts: string[]): DraftExperiment[] {
  const pages = pageTexts.map((t) => t.split(/\r?\n/))
  const isNoise = noiseFilter(pages)
  const lines: { text: string; page: number }[] = []
  pages.forEach((ls, i) => ls.forEach((text) => !isNoise(text) && lines.push({ text: clean(text), page: i + 1 })))

  // Every "Experiment N" heading. A table of contents also lists them, so keep the longest section per number.
  const starts: { at: number; number: number; rest: string }[] = []
  lines.forEach((l, i) => {
    const m = l.text.match(START)
    if (m && l.text.length < 120) starts.push({ at: i, number: Number(m[1]), rest: m[2] })
  })
  const sections = starts.map((s, k) => ({ ...s, end: k + 1 < starts.length ? starts[k + 1].at : lines.length }))
  const best = new Map<number, (typeof sections)[number]>()
  for (const s of sections) {
    const cur = best.get(s.number)
    if (!cur || s.end - s.at > cur.end - cur.at) best.set(s.number, s)
  }

  return [...best.values()]
    .filter((s) => s.end - s.at > 5) // a TOC entry is a single line
    .sort((a, b) => a.number - b.number)
    .map((s) => {
      const body = lines.slice(s.at + 1, s.end)
      // Title: the rest of the heading line, else the first line that isn't a section heading.
      let title = clean(s.rest.replace(/\.{3,}.*$/, ''))
      let i = 0
      if (!title) {
        while (i < body.length && !body[i].text) i++
        if (i < body.length && !SECTION.test(body[i].text)) title = body[i++].text
      }
      const objectives: string[] = []
      const materials: DraftMaterial[] = []
      let groupsChoose = false
      let current = ''
      for (; i < body.length; i++) {
        const t = body[i].text
        const sec = t.match(SECTION)
        if (sec && t.length < 80) {
          current = sec[1].toLowerCase()
          const after = clean(sec[2])
          if (MATERIAL_SECTION.test(current)) {
            if (/depend|implementation|design/i.test(after)) groupsChoose = true
            else if (after) {
              const m = parseMaterialLine(after)
              if (m) materials.push(m)
            }
          } else if (OBJECTIVE_SECTION.test(current) && after) objectives.push(after)
          continue
        }
        if (MATERIAL_SECTION.test(current)) {
          if (/depend|implementation|designed/i.test(t)) groupsChoose = true
          const m = parseMaterialLine(t)
          if (m && materials.length < 40) materials.push(m)
        } else if (OBJECTIVE_SECTION.test(current) && objectives.join(' ').length < 900) objectives.push(t)
      }
      const firstPage = lines[s.at].page
      const lastPage = lines[Math.max(s.at, s.end - 1)].page
      return {
        key: `exp-${s.number}`,
        number: s.number,
        title: `Experiment ${s.number}${title ? `: ${titleCase(title)}` : ''}`.slice(0, 120),
        description: objectives.length ? `Objectives:\n${objectives.join('\n').replace(/\n(?!\d+\.)/g, ' ')}` : '',
        materials,
        groups_choose_materials: groupsChoose,
        pages: firstPage === lastPage ? `${firstPage}` : `${firstPage}–${lastPage}`,
      }
    })
}

// ---- Matching materials to the lab's inventory ----

export type InventoryRef = { id: string; name: string }

// "SN74LS00N", "74LS20" and "7400" are all the same family of chip numbers: 7400, 7420…
const partNumbers = (s: string) => [
  ...[...s.matchAll(/\b(?:sn)?74[a-z]{1,3}(\d{2,3})[a-z]?\b/gi)].map((m) => `74${m[1]}`),
  ...[...s.matchAll(/\b(\d{4})[a-z]?\b/gi)].map((m) => m[1]),
]
const words = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, ' ')
      .split(' ')
      .map((w) => w.replace(/s$/, ''))
      .filter((w) => w.length > 1 && !['ic', 'the', 'and', 'of', 'for', 'wire', 'input', 'quad', 'two'].includes(w)),
  )

/** Best inventory item for a material name, or null when nothing is close enough. */
export function matchItem(name: string, inventory: InventoryRef[]): InventoryRef | null {
  const exact = inventory.find((i) => i.name.toLowerCase() === name.toLowerCase())
  if (exact) return exact
  // Part numbers decide for chips: "SN74LS00N (7400)" is the "7400 IC".
  const nums = partNumbers(name)
  if (nums.length) {
    const hit = inventory.find((i) => partNumbers(i.name).some((n) => nums.includes(n)))
    if (hit) return hit
    if (/\bic\b|ttl|cmos/i.test(name)) return null
  }
  const a = words(name)
  let best: InventoryRef | null = null
  let score = 0
  for (const item of inventory) {
    const b = words(item.name)
    if (!a.size || !b.size) continue
    const shared = [...a].filter((w) => b.has(w)).length
    const s = shared / Math.min(a.size, b.size)
    if (s > score) {
      score = s
      best = item
    }
  }
  return score >= 0.99 || (score >= 0.5 && best !== null && words(best.name).size <= 3) ? best : null
}

export function matchAll(drafts: DraftExperiment[], inventory: InventoryRef[]): DraftExperiment[] {
  return drafts.map((d) => ({
    ...d,
    materials: d.materials.map((m) => {
      const hit = matchItem(m.item_name, inventory)
      return hit ? { ...m, item_id: hit.id, item_name: hit.name } : m
    }),
  }))
}

// ---- "Paste from AI": the prompt and reading the answer back ----

export const AI_PROMPT = `Read the attached lab manual and list every experiment in it.
Answer with JSON only (no other text), in exactly this shape:
{"experiments":[{"title":"Experiment 1: Title","objectives":"short summary of the objectives","materials":[{"name":"7404 IC","quantity":1}],"groups_choose_materials":false}]}
Rules:
- One entry per experiment, in order.
- "materials" = what ONE group needs to borrow from the lab (equipment, ICs, components, wires). Leave out paper, pens and the manual.
- If the manual says materials depend on the group's design, set "groups_choose_materials" to true and list only the fixed items.
- Use whole numbers for quantity (1 if not stated).`

/** Reads what a chatbot answered. Accepts the JSON alone or inside a ```json block. */
export function parseAiAnswer(text: string): DraftExperiment[] {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('No JSON found. Copy the whole answer from the chatbot.')
  let data: unknown
  try {
    data = JSON.parse(text.slice(start, end + 1))
  } catch {
    throw new Error('The answer isn’t valid JSON. Ask the chatbot to "answer with JSON only" and paste again.')
  }
  const list = (data as { experiments?: unknown }).experiments
  if (!Array.isArray(list) || !list.length) throw new Error('The answer has no "experiments" list.')
  return list.slice(0, 60).map((raw, i) => {
    const e = raw as Record<string, unknown>
    const mats = Array.isArray(e.materials) ? (e.materials as Record<string, unknown>[]) : []
    return {
      key: `ai-${i}`,
      number: i + 1,
      title: clean(String(e.title ?? `Experiment ${i + 1}`)).slice(0, 120),
      description: e.objectives ? `Objectives:\n${clean(String(e.objectives))}`.slice(0, 1500) : '',
      materials: mats
        .map((m) => ({
          item_name: clean(String(m.name ?? m.item_name ?? '')).slice(0, 80),
          quantity: Math.min(Math.max(Math.round(Number(m.quantity) || 1), 1), 100),
          item_id: null,
        }))
        .filter((m) => m.item_name)
        .slice(0, 40),
      groups_choose_materials: e.groups_choose_materials === true,
      pages: '',
    }
  })
}
