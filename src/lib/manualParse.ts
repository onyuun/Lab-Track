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
  /^\s*(objectives?|basic\s+information|introduction|theory|background|materials?(?:\s*(?:and|&)\s*equipments?)?|equipments?|apparatus(?:\s*(?:and|&)\s*materials)?|components|reagents?|chemicals?|supplies|tools?(?:\s+and\s+materials)?|procedures?|discussion|conclusions?|data(?:\s+and\s+results)?|results?|questions?|observations?)\b(?:\s*[:\-–]\s*(.*)|\s*$)/i
const MATERIAL_SECTION = /^(materials?|equipments?|apparatus|components|reagents?|chemicals?|supplies|tools?)/i
const OBJECTIVE_SECTION = /^objectives?/i

const clean = (s: string) => s.replace(/\s+/g, ' ').trim()
const titleCase = (s: string) =>
  (s.match(/[A-Z]/g)?.length ?? 0) > 0.75 * (s.match(/[a-zA-Z]/g)?.length ?? 1)
    ? s
        .toLowerCase()
        .replace(/(^|[\s(&/-])([a-z])/g, (_, p, c) => p + c.toUpperCase())
        .replace(/\b(Ic|Ttl|Cmos|Clc|Sop|Pos|Led|Bcd|Nand|Nor|Xor|Xnor|Dc|Ac)\b/g, (m) => m.toUpperCase())
        .replace(/\bIcs\b/g, 'ICs')
        .replace(/\bPh\b/g, 'pH')
        .replace(/(?!^)\b(And|Or|Of|The|In|For|To|With|On|A|An)\b/g, (m) => m.toLowerCase())
    : s

/** Lines that repeat on most pages (running headers/footers), page numbers and form blanks are noise. */
function noiseFilter(pages: string[][]) {
  const seen = new Map<string, number>()
  for (const lines of pages) {
    // Running headers and footers sit at the top or bottom of a page; a material listed in every experiment doesn't.
    const ls = lines.map(clean).filter(Boolean)
    for (const l of new Set([...ls.slice(0, 3), ...ls.slice(-3)])) seen.set(l, (seen.get(l) ?? 0) + 1)
  }
  // A heading at the top of a page ("Objectives:") is never noise.
  const repeated = new Set(
    [...seen].filter(([l, n]) => n >= Math.max(3, pages.length * 0.4) && l.length > 3 && !(SECTION.test(l) && l.length < 40)).map(([l]) => l),
  )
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
  // "0.5 g of salt" and "100 mL beaker" are amounts, not counts.
  const amount = /^\d+(?:\.\d+)?\s*(?:g|mg|kg|ml|l|cm|mm|m|%|m\b|n\b|drops?|dash)\b/i.test(s)
  const m = amount ? null : s.match(/^(\d{1,3})(?![\d.]\d)\s*(?:pcs?\.?|pieces?|units?|sets?|x|×)?\s*[-–—.:)]?\s*(.+)$/i)
  if (m) {
    quantity = Number(m[1])
    s = m[2].replace(/^of\s+/i, '') // "1 piece of metal sample"
  }
  s = s.replace(/\s*[-–—]\s*$/, '').trim()
  if (!s || /^\d+$/.test(s)) return null
  return { item_name: s.slice(0, 80), quantity: Math.min(Math.max(quantity, 1), 100), item_id: null }
}

// Words that mean the materials list is over: the data sheet, a table or the procedure has started.
const LIST_END = /\b(name|group|section|date|score|signature|table|figure|data\s*sheet|procedure|steps?|record|observe|result|answer|question)\b/i

/** True when a line inside a materials list is clearly not a material any more. */
export function endsList(t: string) {
  const letters = t.match(/[a-zA-Z]/g)?.length ?? 0
  const upper = t.match(/[A-Z]/g)?.length ?? 0
  const wordCount = t.split(' ').length
  if (LIST_END.test(t)) return true
  if (t.length > 60) return true // a sentence, not an item
  if (/[.?!]$/.test(t) && wordCount > 4) return true
  if (wordCount >= 3 && letters > 8 && upper > 0.8 * letters) return true // an ALL-CAPS title
  if (/^(transfer|pour|add|heat|place|weigh|mix|stir|filter|let|set|get|measure|record|obtain|observe)\b/i.test(t)) return true
  return false
}

/** "…1.0 g of" + "sand" — the second line finishes the first. */
function isContinuation(prev: string, t: string) {
  return /^(and|or|of|with|in|to)\b/i.test(t) || /\b(of|and|or|with|a|an|the|g|mL)$/i.test(prev) || /[,(-]$/.test(prev)
}

/** One line can hold several materials: "0.5 g of table salt, 0.5 g of naphthalene and a dash of food coloring". */
export function splitMaterials(text: string): DraftMaterial[] {
  const t = clean(text).replace(/^(a\s+)?mixture\s+(of|containing)\s+/i, '')
  // Commas split lists only when they aren't inside numbers ("1,000").
  const parts = /,(?!\d)/.test(t) ? t.split(/,(?!\d)|\s+and\s+(?=a\s|an\s|\d)/i) : [t]
  return parts
    .map((p) => p.replace(/^\s*and\s+/i, ''))
    .map(parseMaterialLine)
    .filter((m): m is DraftMaterial => !!m && m.item_name.length >= 2)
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
      let pending = ''
      const flush = () => {
        if (pending)
          for (const m of splitMaterials(pending)) {
            // The same item listed twice ("Bunsen burner" in some manuals) becomes one line.
            const dup = materials.find((x) => x.item_name.toLowerCase() === m.item_name.toLowerCase())
            if (dup) dup.quantity = Math.max(dup.quantity, m.quantity)
            else if (materials.length < 40) materials.push(m)
          }
        pending = ''
      }
      for (; i < body.length; i++) {
        const t = body[i].text
        const sec = t.match(SECTION)
        if (sec && (t.length < 80 || MATERIAL_SECTION.test(sec[1]))) {
          current = sec[1].toLowerCase()
          const after = clean(sec[2] ?? '')
          flush()
          if (MATERIAL_SECTION.test(current)) {
            if (/depend|implementation|design/i.test(after)) groupsChoose = true
            else if (after) pending = after
          } else if (OBJECTIVE_SECTION.test(current) && after) objectives.push(after)
          continue
        }
        if (MATERIAL_SECTION.test(current)) {
          if (/depend|implementation|designed/i.test(t)) groupsChoose = true
          // A wrapped line ("…1.0 g of" / "sand and a dash of food coloring") continues the one before it.
          if (pending && isContinuation(pending, t)) {
            pending = `${pending} ${t}`
            continue
          }
          flush()
          if (endsList(t)) {
            current = ''
            continue
          }
          pending = t
        } else if (OBJECTIVE_SECTION.test(current) && objectives.join(' ').length < 900) objectives.push(t)
      }
      flush()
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
