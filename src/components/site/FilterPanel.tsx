'use client'

import { useState, type ReactNode } from 'react'

import { Icon } from './Icon'

// The topics and scholars beside the fatwas. On a phone they sit behind a button above the list, so
// they are the first thing to reach for and not the last thing on a very long page.
export function FilterPanel({ label, current, title, children }: { label: string; current?: string; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="filter-panel">
      <button type="button" className="filter-toggle" aria-expanded={open} aria-controls="fatwa-filters" onClick={() => setOpen(!open)}>
        <Icon name="book" size={18} />
        <span>{label}</span>
        {current ? <span className="filter-current">{current}</span> : null}
        <span className="filter-arrow" aria-hidden="true" />
      </button>
      <aside id="fatwa-filters" className="filters" aria-label={title} data-open={open} data-lenis-prevent>
        {children}
      </aside>
    </div>
  )
}
