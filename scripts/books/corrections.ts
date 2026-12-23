// Corrections made by hand, checked against the page: imports/corrections/<book>.json. They are applied every time the
// book is prepared, so reading it again cannot bring an old mistake back. One that no longer finds its text is reported.
import type { Extracted } from './extract'

export type Correction = { key: string; field: 'title' | 'question' | 'answer'; from: string[]; to: string[]; note?: string }

const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim()
const find = (all: string[], run: string[]) => {
  if (!run.length) return -1
  for (let i = 0; i + run.length <= all.length; i++) if (run.every((p, k) => same(p, all[i + k]))) return i
  return -1
}

export function applyCorrections(fatwas: Extracted[], corrections: Correction[]) {
  const byKey = new Map(fatwas.map((f) => [f.key, { ...f }]))
  const unused: Correction[] = []
  let applied = 0
  for (const c of corrections) {
    const f = byKey.get(c.key)
    const all = !f ? [] : c.field === 'title' ? [f.title] : f[c.field]
    // Its new text may hold the old (a paragraph added after another), so look for the new text first.
    const done = find(all, c.to) >= 0
    const at = done ? -1 : find(all, c.from)
    if (f && at >= 0) {
      const next = [...all.slice(0, at), ...c.to, ...all.slice(at + c.from.length)]
      if (c.field === 'title') f.title = next[0] ?? ''
      else f[c.field] = next
      applied++
    } else if (!f || (c.to.length && !done)) unused.push(c) // already there, or already gone: nothing to do
  }
  return { fatwas: fatwas.map((f) => byKey.get(f.key)!), applied, unused }
}
