import { useEffect, useRef } from 'react'

// A slowly turning globe of blue particles behind the homepage hero.
// On load the particles fly in from all over and gather into the globe.
// Move the pointer through it and the particles get pushed aside, then spring back.
// Stops drawing when off screen or in a background tab; people who ask for less motion get a still globe.

type P = { x: number; y: number; z: number; ox: number; oy: number; vx: number; vy: number; sx: number; sy: number; hue: number }

export default function ParticleField({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    let w = 0
    let h = 0
    let radius = 0

    // Points spread evenly on a sphere (Fibonacci spiral), plus a few loose ones drifting around it.
    const small = window.innerWidth < 640
    // Fewer dots on phones and slower computers so the page stays smooth.
    const weak = (navigator.hardwareConcurrency || 4) <= 4
    const N = small ? 650 : weak ? 1100 : 1700
    const pts: P[] = []
    const styles = new Map<string, string>()
    const golden = Math.PI * (3 - Math.sqrt(5))
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2
      const r = Math.sqrt(1 - y * y)
      const t = golden * i
      const loose = i % 9 === 0 ? 1 + Math.random() * 0.5 : 1
      pts.push({
        x: Math.cos(t) * r * loose,
        y: y * loose,
        z: Math.sin(t) * r * loose,
        ox: 0,
        oy: 0,
        vx: 0,
        vy: 0,
        sx: (Math.random() - 0.5) * 3, // where it flies in from, in globe radii
        sy: (Math.random() - 0.5) * 3,
        hue: 210 + Math.round(Math.random() * 6) * 5,
      })
    }

    const resize = () => {
      const box = canvas.getBoundingClientRect()
      w = box.width
      h = box.height
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      radius = small ? w * 0.72 : Math.min(w * 0.4, h * 0.56)
    }
    resize()
    window.addEventListener('resize', resize)

    // Pointer, in canvas pixels; far away when it isn't over the hero.
    const mouse = { x: -9999, y: -9999, tiltX: 0, tiltY: 0 }
    const onMove = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect()
      mouse.x = e.clientX - box.left
      mouse.y = e.clientY - box.top
    }
    const onLeave = () => {
      mouse.x = mouse.y = -9999
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('pointerleave', onLeave)

    let raf = 0
    let visible = true
    let angle = 0
    let gather = still ? 1 : 0 // 0 = scattered, 1 = globe
    const start = performance.now()

    const draw = (now: number) => {
      const dark = document.documentElement.classList.contains('dark')
      ctx.clearRect(0, 0, w, h)
      const cx = w / 2
      const cy = h / 2
      if (!still) {
        angle += 0.0025
        gather = Math.min(1, (now - start) / 1800)
        // The globe leans a little toward the pointer.
        const inside = mouse.x > -1000
        mouse.tiltX += ((inside ? (mouse.y - cy) / h : 0) * 0.5 - mouse.tiltX) * 0.04
        mouse.tiltY += ((inside ? (mouse.x - cx) / w : 0) * 0.5 - mouse.tiltY) * 0.04
      }
      const ease = 1 - Math.pow(1 - gather, 3)
      const cosA = Math.cos(angle + mouse.tiltY)
      const sinA = Math.sin(angle + mouse.tiltY)
      const cosB = Math.cos(mouse.tiltX)
      const sinB = Math.sin(mouse.tiltX)
      const pushR = small ? 90 : 160

      for (const p of pts) {
        // Turn around the vertical axis, then tip toward the pointer.
        const x1 = p.x * cosA - p.z * sinA
        const z1 = p.x * sinA + p.z * cosA
        const y1 = p.y * cosB - z1 * sinB
        const z2 = p.y * sinB + z1 * cosB
        const persp = 1 / (1.9 - z2 * 0.6)
        let px = cx + (x1 * ease + p.sx * (1 - ease)) * radius * persp * 1.3
        let py = cy + (y1 * ease + p.sy * (1 - ease)) * radius * persp * 1.3

        // The pointer pushes particles away; a spring pulls them home.
        const dx = px + p.ox - mouse.x
        const dy = py + p.oy - mouse.y
        const d2 = dx * dx + dy * dy
        if (d2 < pushR * pushR && d2 > 0.01) {
          const d = Math.sqrt(d2)
          const f = (1 - d / pushR) * 3.6
          p.vx += (dx / d) * f
          p.vy += (dy / d) * f
        }
        p.vx += -p.ox * 0.04
        p.vy += -p.oy * 0.04
        p.vx *= 0.86
        p.vy *= 0.86
        p.ox += p.vx
        p.oy += p.vy
        px += p.ox
        py += p.oy

        const front = (z2 + 1) / 2 // 0 at the back, 1 at the front
        const size = 0.8 + front * 2.2
        const light = dark ? 62 + front * 18 : 52 + (1 - front) * 22
        // Fainter behind the headline so the words stay easy to read.
        const tx = (px - cx) / (w * (small ? 0.5 : 0.3))
        const ty = (py - cy) / (h * 0.24)
        const clear = 0.3 + 0.7 * Math.min(1, tx * tx + ty * ty)
        const alpha = ((dark ? 0.3 : 0.25) + front * (dark ? 0.7 : 0.65)) * clear
        // Colours are rounded and reused, so the browser isn't building thousands of new ones every frame.
        const key = `${p.hue}|${Math.round(light / 4)}|${Math.round(alpha * 20)}`
        let style = styles.get(key)
        if (!style) {
          style = `hsla(${p.hue}, 85%, ${Math.round(light / 4) * 4}%, ${Math.round(alpha * 20) / 20})`
          styles.set(key, style)
        }
        ctx.fillStyle = style
        ctx.fillRect(px - size / 2, py - size / 2, size, size)
      }
      if (!still && visible) raf = requestAnimationFrame(draw)
    }

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && !document.hidden
      cancelAnimationFrame(raf)
      if (visible && !still) raf = requestAnimationFrame(draw)
    })
    io.observe(canvas)
    const onVis = () => {
      visible = !document.hidden
      cancelAnimationFrame(raf)
      if (visible && !still) raf = requestAnimationFrame(draw)
    }
    document.addEventListener('visibilitychange', onVis)
    raf = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerleave', onLeave)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])

  return <canvas ref={ref} aria-hidden className={`pointer-events-none ${className}`} />
}
