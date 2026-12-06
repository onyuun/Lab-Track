import { useEffect, useRef, type ReactNode } from 'react'
import { animate } from 'motion'

// A stack of cards seen in depth. The front card is the current one; the rest wait behind it,
// smaller, higher and blurred. Moving on sends the front card up and through to the back.
const STEP_Y = 16 // px each card sits above the one in front
const STEP_SCALE = 0.06
const SHOWN = 3 // cards visible behind the front one

function pose(depth: number) {
  const d = Math.min(depth, SHOWN + 1)
  return {
    y: -STEP_Y * d,
    scale: 1 - STEP_SCALE * d,
    opacity: depth > SHOWN ? 0 : 1 - 0.18 * d,
    filter: `blur(${depth === 0 ? 0 : 1 + d * 1.2}px)`,
    zIndex: 50 - depth,
  }
}

export default function DepthDeck({ cards, at, onNext, label }: { cards: ReactNode[]; at: number; onNext: () => void; label: (i: number) => string }) {
  const refs = useRef<(HTMLDivElement | null)[]>([])
  const prev = useRef(at)
  const n = cards.length

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const from = prev.current
    prev.current = at
    const forward = (at - from + n) % n === 1 || (at > from && at - from !== n - 1)
    refs.current.forEach((el, i) => {
      if (!el) return
      const depth = (i - at + n) % n
      const p = pose(depth)
      if (reduce || from === at) {
        Object.assign(el.style, { transform: `translateY(${p.y}px) scale(${p.scale})`, opacity: String(p.opacity), filter: p.filter, zIndex: String(p.zIndex) })
        return
      }
      if (forward && i === from) {
        // The old front card lifts up, blurs, and slides in behind the rest.
        const back = pose(depth)
        animate(
          el,
          {
            y: [0, -220, back.y],
            scale: [1, 1.04, back.scale],
            opacity: [1, 0.9, back.opacity],
            filter: ['blur(0px)', 'blur(6px)', back.filter],
            zIndex: [60, 60, back.zIndex],
          },
          { duration: 0.75, times: [0, 0.45, 1], ease: [0.32, 0.72, 0, 1] },
        )
      } else if (!forward && i === at) {
        // Going back: the card comes up from behind the deck and drops in front.
        animate(
          el,
          {
            y: [pose(SHOWN + 1).y, -220, 0],
            scale: [0.8, 1.04, 1],
            opacity: [0, 0.9, 1],
            filter: ['blur(6px)', 'blur(6px)', 'blur(0px)'],
            zIndex: [60, 60, 50],
          },
          { duration: 0.75, times: [0, 0.55, 1], ease: [0.32, 0.72, 0, 1] },
        )
      } else {
        animate(el, { y: p.y, scale: p.scale, opacity: p.opacity, filter: p.filter, zIndex: p.zIndex }, { type: 'spring', stiffness: 260, damping: 28 })
      }
    })
  }, [at, n])

  return (
    <div className="grid pt-14 [perspective:1200px]" style={{ gridTemplateAreas: '"deck"' }}>
      {cards.map((c, i) => {
        const front = i === at
        return (
          <div
            key={i}
            ref={(el) => {
              refs.current[i] = el
            }}
            data-no-motion
            role={front ? 'button' : undefined}
            tabIndex={front ? 0 : -1}
            aria-hidden={!front}
            aria-label={front ? label(i) : undefined}
            onClick={front ? onNext : undefined}
            onKeyDown={front ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onNext()) : undefined}
            className={`origin-top [grid-area:deck] [&>*]:h-full ${front ? 'cursor-pointer' : 'pointer-events-none'}`}
            style={{
              transform: `translateY(${pose((i - at + n) % n).y}px) scale(${pose((i - at + n) % n).scale})`,
              opacity: pose((i - at + n) % n).opacity,
              zIndex: pose((i - at + n) % n).zIndex,
            }}
          >
            {c}
          </div>
        )
      })}
    </div>
  )
}
