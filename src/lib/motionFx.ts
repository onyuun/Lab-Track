import { animate } from 'motion'

// Springy feedback on everything you can click: a small lift on hover, a squish on press.
// One listener on the document covers every button and link, including ones added later.
// Big things (cards, table rows) and anything marked data-no-motion are left alone.

const TARGET = 'button, a[href], [role="button"], label[for], input[type="checkbox"], input[type="radio"], select, summary'
const HOVER = 1.05
const PRESS = 0.92

function target(e: Event): HTMLElement | null {
  const el = (e.target as Element | null)?.closest?.(TARGET) as HTMLElement | null
  if (!el || el.closest('[data-no-motion]')) return null
  if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return null
  const r = el.getBoundingClientRect()
  return r.width < 360 && r.height < 120 ? el : null // a whole card scaling up looks wobbly
}

export function installMotionFx() {
  if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const fine = window.matchMedia('(hover: hover)').matches // no hover lift on touch screens
  const hovered = new WeakSet<HTMLElement>()
  const pressed = new WeakSet<HTMLElement>()
  const rest = (el: HTMLElement) => (hovered.has(el) ? HOVER : 1)

  document.addEventListener('pointerover', (e) => {
    const el = target(e)
    if (!el || !fine || hovered.has(el)) return
    hovered.add(el)
    animate(el, { scale: HOVER }, { type: 'spring', stiffness: 400, damping: 18 })
  })
  document.addEventListener('pointerout', (e) => {
    const el = target(e)
    if (!el || !hovered.has(el) || el.contains(e.relatedTarget as Node)) return
    hovered.delete(el)
    if (!pressed.has(el)) animate(el, { scale: 1 }, { type: 'spring', stiffness: 400, damping: 18 })
  })
  document.addEventListener('pointerdown', (e) => {
    const el = target(e)
    if (!el) return
    pressed.add(el)
    animate(el, { scale: PRESS }, { type: 'spring', stiffness: 1000, damping: 20 })
    const up = () => {
      pressed.delete(el)
      animate(el, { scale: rest(el) }, { type: 'spring', stiffness: 500, damping: 15 })
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  })
}
