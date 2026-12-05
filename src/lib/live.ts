import { useEffect, useRef } from 'react'

// Pages reload their data on their own, so nobody has to refresh the site:
// right away when a new notification arrives, when the tab comes back into view, and every few seconds while it's open.
const EVENT = 'labtrack:update'

export function announceUpdate() {
  window.dispatchEvent(new Event(EVENT))
}

export function useLive(load: () => unknown, everyMs = 15000) {
  const fn = useRef(load)
  fn.current = load
  useEffect(() => {
    const run = () => {
      if (document.visibilityState === 'visible') fn.current()
    }
    const t = window.setInterval(run, everyMs)
    window.addEventListener(EVENT, run)
    window.addEventListener('focus', run)
    document.addEventListener('visibilitychange', run)
    return () => {
      window.clearInterval(t)
      window.removeEventListener(EVENT, run)
      window.removeEventListener('focus', run)
      document.removeEventListener('visibilitychange', run)
    }
  }, [everyMs])
}
