import { useLocation } from 'react-router-dom'

// "Back" that returns to the page you came from. A page that links to a detail page passes
// useBackTo('lab history') as the link's state; the detail page reads it with useBack().
export type Back = { to: string; label: string }

export function useBackTo(label: string): { back: Back } {
  const l = useLocation()
  return { back: { to: l.pathname + l.search, label } }
}

export function useBack(): Back | undefined {
  return (useLocation().state as { back?: Back } | null)?.back
}
