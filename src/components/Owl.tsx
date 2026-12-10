import { useEffect, useId, useRef } from 'react'

// Tracky, LabTrack's owl. Static by default (logo); with `animated` he bobs, blinks, swirls his
// test tube and lets off bubbles; with `watch` his eyes follow the pointer.

type Props = { className?: string; animated?: boolean; blink?: boolean; watch?: boolean }

export default function Owl({ className = 'h-10 w-10', animated = false, blink = animated, watch = false }: Props) {
  const id = useId().replace(/:/g, '')
  const svg = useRef<SVGSVGElement>(null)
  const pupils = useRef<SVGGElement>(null)

  // Pupils lean toward the pointer, a few units at most. Listens to both mouse and pointer moves
  // on the document (capture phase, so nothing on the page can swallow them) and eases the pupils
  // there on each animation frame through the SVG transform attribute, which always repaints,
  // whether or not the window has focus.
  useEffect(() => {
    if (!watch || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let tx = 0, ty = 0, x = 0, y = 0, frame = 0
    const tick = () => {
      x += (tx - x) * 0.25
      y += (ty - y) * 0.25
      pupils.current?.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`)
      frame = Math.abs(tx - x) + Math.abs(ty - y) > 0.02 ? requestAnimationFrame(tick) : 0
    }
    const move = (e: MouseEvent) => {
      const box = svg.current?.getBoundingClientRect()
      if (!box || !box.width) return
      const dx = e.clientX - (box.left + box.width / 2)
      const dy = e.clientY - (box.top + box.height * 0.47)
      const d = Math.hypot(dx, dy) || 1
      const k = Math.min(1, d / 300) * 5
      tx = (dx / d) * k
      ty = (dy / d) * k
      if (!frame) frame = requestAnimationFrame(tick)
    }
    const opts = { passive: true, capture: true }
    document.addEventListener('pointermove', move, opts)
    document.addEventListener('mousemove', move, opts)
    return () => {
      document.removeEventListener('pointermove', move, opts)
      document.removeEventListener('mousemove', move, opts)
      cancelAnimationFrame(frame)
    }
  }, [watch])

  const body = `owl-b-${id}`
  const wing = `owl-w-${id}`
  return (
    <svg ref={svg} viewBox="0 0 200 200" className={`${className} overflow-visible`} aria-hidden>
      <defs>
        <linearGradient id={body} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a9c7ff" />
          <stop offset="1" stopColor="#4a7ce8" />
        </linearGradient>
        <linearGradient id={wing} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5b8bee" />
          <stop offset="1" stopColor="#3a66cc" />
        </linearGradient>
      </defs>
      <g className={animated ? 'owl-bob' : undefined}>
        <path d="M54 74q-8-30 12-40l12 22M146 74q8-30-12-40l-12 22" fill={`url(#${body})`} />
        <ellipse cx="100" cy="118" rx="56" ry="64" fill={`url(#${body})`} />
        <path d="M47 104q-14 22-4 52 8 10 14-6 4-24-10-46z" fill={`url(#${wing})`} className={animated ? 'owl-flap' : undefined} />
        <ellipse cx="100" cy="142" rx="34" ry="35" fill="#e6eefe" />
        <path
          d="M85 131q7.5 5 15 0 7.5 5 15 0M85 145q7.5 5 15 0 7.5 5 15 0M89 159q5.5 4 11 0 5.5 4 11 0"
          fill="none"
          stroke="#a9c7ff"
          strokeWidth="3"
          strokeLinecap="round"
        />
        {/* Goggles */}
        <rect x="55" y="74" width="90" height="10" rx="5" fill="#334155" />
        <circle cx="78" cy="93" r="22" fill="#fff" stroke="#334155" strokeWidth="6" />
        <circle cx="122" cy="93" r="22" fill="#fff" stroke="#334155" strokeWidth="6" />
        <g ref={pupils}>
          <g className={blink ? 'owl-blink' : undefined}>
            <ellipse cx="80" cy="95" rx="6.4" ry="8" fill="#1e293b" />
            <circle cx="82.2" cy="91.8" r="2.8" fill="#fff" />
            <ellipse cx="120" cy="95" rx="6.4" ry="8" fill="#1e293b" />
            <circle cx="122.2" cy="91.8" r="2.8" fill="#fff" />
          </g>
        </g>
        <path d="M65 85l7-6M109 85l7-6" stroke="#cbd5e1" strokeWidth="4" strokeLinecap="round" />
        <path d="M93.5 111l6.5 9 6.5-9z" fill="#f59e0b" />
        <ellipse cx="63" cy="121" rx="7" ry="4" fill="#ff9fb4" opacity=".75" />
        <ellipse cx="137" cy="121" rx="7" ry="4" fill="#ff9fb4" opacity=".75" />
        {/* Test tube held in front of the right wing */}
        <g className={animated ? 'owl-swirl' : undefined}>
          <path d="M150 108q14 0 18 12 2 10-6 12-8 0-13-8-3-8 1-16z" fill={`url(#${wing})`} />
          <ellipse cx="166" cy="121" rx="5.5" ry="4.3" fill="#4a7ce8" transform="rotate(-25 166 121)" />
          <g transform="rotate(10 170 112)">
            <rect x="162" y="82" width="15" height="50" rx="7.5" fill="#fff" stroke="#334155" strokeWidth="4" />
            <path d="M164 109h11v15a5.5 5.5 0 0 1-11 0z" fill="#22c55e" />
            <circle cx="168" cy="117" r="1.6" fill="#fff" opacity=".85" />
            <rect x="159" y="78" width="21" height="7" rx="3.5" fill="#334155" />
          </g>
          {animated && (
            <>
              <circle cx="172" cy="74" r="2.6" fill="#4ade80" className="owl-bubble" />
              <circle cx="168" cy="74" r="1.8" fill="#4ade80" className="owl-bubble [animation-delay:1.1s]" />
            </>
          )}
        </g>
        <path d="M84 181h11M105 181h11" stroke="#f59e0b" strokeWidth="6" strokeLinecap="round" />
      </g>
    </svg>
  )
}
