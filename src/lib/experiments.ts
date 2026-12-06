// Experiments are listed in the manual's order: by the number in the title ("Experiment 3: …"),
// then unnumbered ones by lab date, then by when they were added.

type Sortable = { title: string; lab_date: string | null; created_at: string }

/** 3 for "Experiment 3: Boolean Algebra", "Exp. 3", "Activity No. 3"; null when the title has no number. */
export function experimentNumber(title: string): number | null {
  const m = title.match(/^\s*(?:experiment|exp\.?|activity|lab(?:oratory)?(?:\s+(?:exercise|activity))?)\s*(?:no\.?|#)?\s*(\d{1,3})\b/i)
  return m ? Number(m[1]) : null
}

export function sortExperiments<T extends Sortable>(list: T[]): T[] {
  const far = Number.MAX_SAFE_INTEGER
  return [...list].sort(
    (a, b) =>
      (experimentNumber(a.title) ?? far) - (experimentNumber(b.title) ?? far) ||
      (a.lab_date ?? '9999').localeCompare(b.lab_date ?? '9999') ||
      a.created_at.localeCompare(b.created_at),
  )
}
