import { animate } from 'motion'

// Springy feedback on everything you can click: a small lift on hover, a squish on press.
// One listener on the document covers every button and link, including ones added later.
// Big things (class cards, list rows) get a gentler version, sized so they move a few pixels, not a lot.
// Anything marked data-no-motion is left alone.

const TARGET = 'button, a[href], [role="button"], label[for], input[type="checkbox"], input[type="radio"], select, summary'
// How much to grow on hover and shrink on press: small buttons a lot, wide cards just a few pixels.
function amounts(el: HTMLElement) {
  const { width } = el.getBoundingClientRect()
  if (width < 360) return { hover: 1.05, press: 0.92 }
  return { hover: Math.min(1.03, 1 + 8 / width), press: Math.max(0.96, 1 - 18 / width) }
}

function target(e: Event): HTMLElement | null {
  const el = (e.target as Element | null)?.closest?.(TARGET) as HTMLElement | null
  if (!el || el.closest('[data-no-motion]')) return null
  if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return null
  return el
}

export function installMotionFx() {
  if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const fine = window.matchMedia('(hover: hover)').matches // no hover lift on touch screens
  const hovered = new WeakSet<HTMLElement>()
  const pressed = new WeakSet<HTMLElement>()
  const rest = (el: HTMLElement) => (hovered.has(el) ? amounts(el).hover : 1)

  document.addEventListener('pointerover', (e) => {
    const el = target(e)
    if (!el || !fine || hovered.has(el)) return
    hovered.add(el)
    animate(el, { scale: amounts(el).hover }, { type: 'spring', stiffness: 400, damping: 18 })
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
    animate(el, { scale: amounts(el).press }, { type: 'spring', stiffness: 1000, damping: 20 })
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
