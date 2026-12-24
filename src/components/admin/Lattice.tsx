'use client'

import { type CSSProperties, useEffect, useRef } from 'react'

// The whole collection as one field of nuqtas, laid point to point the way they tile in tilework.
// Each stands for the same number of fatwas; the inked ones are published. They are pressed in from
// one corner when the desk opens, and swell a little under the pointer.

const PITCH = 24
const ROWS = 9
const SHAPE = 'M.6-10.6 10.6-.6-.5 10.6-10.6.8Z'

export function Lattice({ filled, total, each }: { filled: number; total: number; each: number }) {
  const svg = useRef<SVGSVGElement>(null)
  const cols = Math.ceil(total / ROWS)
  const width = cols * PITCH + PITCH / 2
  const height = ((ROWS + 1) * PITCH) / 2
  const at = (i: number) => {
    const row = i % ROWS
    return { x: Math.floor(i / ROWS) * PITCH + PITCH / 2 + (row % 2 ? PITCH / 2 : 0), y: ((row + 1) * PITCH) / 2 }
  }

  useEffect(() => {
    const el = svg.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce), (hover: none)').matches) return
    const marks = [...el.querySelectorAll('path')]
    let frame = 0
    const press = (px: number, py: number) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        marks.forEach((m, i) => {
          const row = i % ROWS
          const dx = Math.floor(i / ROWS) * PITCH + PITCH / 2 + (row % 2 ? PITCH / 2 : 0) - px
          const dy = ((row + 1) * PITCH) / 2 - py
          const near = Math.max(0, 1 - Math.hypot(dx, dy) / 74)
          m.style.setProperty('--near', near.toFixed(2))
        })
      })
    }
    const move = (e: PointerEvent) => {
      const box = el.getBoundingClientRect()
      const scale = width / box.width
      press((e.clientX - box.left) * scale, (e.clientY - box.top) * scale)
    }
    const leave = () => press(-999, -999)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    return () => {
      cancelAnimationFrame(frame)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
    }
  }, [width])

  return (
    <svg ref={svg} className="lattice" viewBox={`0 0 ${width} ${height}`} aria-hidden="true" data-each={each}>
      {Array.from({ length: total }, (_, i) => {
        const { x, y } = at(i)
        return (
          <g key={i} transform={`translate(${x} ${y})`}>
            <path d={SHAPE} data-inked={i < filled || undefined} style={{ '--d': `${Math.round((x + y * 1.4) * 1.5)}ms` } as CSSProperties} />
          </g>
        )
      })}
    </svg>
  )
}
