import { experimentNumber } from './experiments'

// Search for request lists, kept predictable:
// - a number ("3") finds Experiment 3, not everything that has a 3 in it
// - a 6-character code ("E91F94" or "#E91F94") finds that request
// - words find experiment names, class, group or item names by the start of a word ("logic", "74", "jump")
export function matchesRequest(
  query: string,
  r: { title?: string | null; classLabel?: string; group?: string | null; code?: string | null; items?: string[] },
): boolean {
  const q = query.trim().replace(/^#/, '').toLowerCase()
  if (!q) return true
  const code = (r.code ?? '').toLowerCase()
  if (code && q === code) return true
  if (/^\d+$/.test(q)) return experimentNumber(r.title ?? '') === Number(q)
  const words = [r.title, r.classLabel, r.group, ...(r.items ?? [])]
    .join(' ')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
  return q
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .every((w) => words.some((x) => x.startsWith(w)) || (w.length >= 3 && code.startsWith(w)))
}
