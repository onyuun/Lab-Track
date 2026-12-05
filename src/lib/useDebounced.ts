import { useEffect, useState } from 'react'

// Wait until typing pauses before searching the server.
export function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

// Make text safe inside a PostgREST or() filter.
export const searchTerm = (s: string) => s.trim().replace(/[,()*%\\]/g, ' ')
