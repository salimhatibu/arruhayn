'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'

import { t, type Locale } from '@/i18n/dictionary'
import { textDir } from '@/lib/format'

export type ShelfItem = {
  id: string
  title: string
  subtitle?: string | null
  description?: string | null
  cover?: string
  links: { href: string; label: string; primary?: boolean }[]
}

export function ClassShelf({ items, locale, label, directLinks = false }: { items: ShelfItem[]; locale: Locale; label: string; directLinks?: boolean }) {
  const [selected, setSelected] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const track = useRef<HTMLDivElement>(null)
  const drag = useRef({ startX: 0, scrollLeft: 0, active: false, moved: false })
  const L = t(locale).library
  if (!items.length) return null
  const activeIndex = Math.min(selected, items.length - 1)
  const current = items[activeIndex]
  const move = (index: number) => {
    const next = (index + items.length) % items.length
    setSelected(next)
    setExpanded(false)
    const node = track.current?.querySelector<HTMLElement>(`[data-shelf-index="${next}"]`)
    if (node && track.current) {
      track.current.scrollTo({
        left: node.offsetLeft - track.current.clientWidth / 2 + node.clientWidth / 2,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
    }
  }
  return (
    <section className="class-shelf" aria-label={label}>
      <div className="class-shelf-track" dir="ltr" ref={track}
        onPointerDown={(event) => {
          if (event.pointerType !== 'mouse' || event.button !== 0) return
          drag.current = { startX: event.clientX, scrollLeft: event.currentTarget.scrollLeft, active: true, moved: false }
        }}
        onPointerMove={(event) => {
          if (!drag.current.active) return
          const dx = event.clientX - drag.current.startX
          if (Math.abs(dx) > 5) {
            if (!drag.current.moved) event.currentTarget.setPointerCapture(event.pointerId)
            drag.current.moved = true
            event.currentTarget.scrollLeft = drag.current.scrollLeft - dx
          }
        }}
        onPointerUp={(event) => {
          if (!drag.current.active) return
          drag.current.active = false
          if (!drag.current.moved) return
          const container = event.currentTarget
          const center = container.scrollLeft + container.clientWidth / 2
          let closest = 0
          let distance = Infinity
          container.querySelectorAll<HTMLElement>('[data-shelf-index]').forEach((node, index) => {
            const delta = Math.abs(node.offsetLeft + node.offsetWidth / 2 - center)
            if (delta < distance) { distance = delta; closest = index }
          })
          move(closest)
          setTimeout(() => { drag.current.moved = false }, 0)
        }}
        onPointerCancel={() => { drag.current.active = false; drag.current.moved = false }}
        onClickCapture={(event) => {
          if (drag.current.moved) { event.preventDefault(); event.stopPropagation() }
        }}
        onKeyDown={(event) => {
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          event.preventDefault()
          event.stopPropagation()
          move(activeIndex + (event.key === 'ArrowRight' ? 1 : -1))
        }
      }}>
        {items.map((item, index) => {
          const contents = (
            <>
            <span className="shelf-spine" aria-hidden="true">
              {item.cover ? <span className="shelf-spine-image" style={{ backgroundImage: `url("${item.cover.replace(/["\\\n\r]/g, '')}")` }} /> : null}
              <span className="shelf-spine-title">{item.title}</span>
            </span>
            <span className="shelf-cover" aria-hidden="true">
              {item.cover ? <span className="shelf-image" style={{ backgroundImage: `url("${item.cover.replace(/["\\\n\r]/g, '')}")` }} /> : null}
              {!item.cover ? <><span className="shelf-ornament">✦</span><span className="shelf-cover-title" {...textDir(item.title, locale)}>{item.title}</span><span className="shelf-mark">الرُّحَين · ARRUHAYN</span></> : null}
            </span>
            </>
          )
          const className = `shelf-book${index === activeIndex ? ' is-selected' : ''}`
          const directLink = item.links.length === 1 ? item.links[0] : item.links.find((link) => link.primary)
          if (directLinks && directLink) {
            return <Link key={item.id} href={directLink.href} className={className}
              data-shelf-index={index} aria-label={`${item.title}: ${directLink.label}`}>{contents}</Link>
          }
          return <button key={item.id} type="button" className={className}
            data-shelf-index={index} aria-pressed={index === activeIndex} aria-label={item.title}
            onClick={() => {
              if (index !== activeIndex) move(index)
              else if (!directLinks) setExpanded(!expanded)
            }}>{contents}</button>
        })}
      </div>
      <div className="shelf-caption" aria-live="polite">
        <button type="button" className="shelf-arrow" aria-label={L.previous} onClick={() => move(activeIndex - 1)}>←</button>
        <div className="shelf-caption-content" key={current.id}>
          <h2 {...textDir(current.title, locale)}>{current.title}</h2>
          {current.subtitle ? <p {...textDir(current.subtitle, locale)}>{current.subtitle}</p> : null}
          {directLinks ? (
            <>
              {current.description ? <p {...textDir(current.description, locale)}>{current.description}</p> : null}
              <div className="shelf-direct-actions">{current.links.map((link) => (
                <Link className="shelf-open" key={link.href} href={link.href}>{link.label} <span aria-hidden="true">↗</span></Link>
              ))}</div>
            </>
          ) : (
            <button className="shelf-open" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
              {expanded ? L.close : L.open} <span aria-hidden="true">{expanded ? '−' : '↗'}</span>
            </button>
          )}
        </div>
        <button type="button" className="shelf-arrow" aria-label={L.next} onClick={() => move(activeIndex + 1)}>→</button>
      </div>
      {!directLinks ? <div className="shelf-details" hidden={!expanded}>
        <div className="shelf-detail-copy">
          <h3 {...textDir(current.title, locale)}>{current.title}</h3>
          {current.subtitle ? <p {...textDir(current.subtitle, locale)}>{current.subtitle}</p> : null}
          {current.description ? <p {...textDir(current.description, locale)}>{current.description}</p> : null}
          <div className="shelf-detail-actions">{current.links.map((link) => <Link className="shelf-detail-link" key={link.href} href={link.href}>{link.label} <span aria-hidden="true">→</span></Link>)}</div>
        </div>
        <div className="shelf-detail-art" aria-hidden="true">
          {current.cover ? <span className="shelf-image" style={{ backgroundImage: `url("${current.cover.replace(/["\\\n\r]/g, '')}")` }} /> : <span className="shelf-cover-title">{current.title}</span>}
        </div>
      </div> : null}
      <noscript><ul>{items.map((item) => <li key={item.id}>{item.links.map((link) => <Link key={link.href} href={link.href}>{item.title}: {link.label}</Link>)}</li>)}</ul></noscript>
    </section>
  )
}
