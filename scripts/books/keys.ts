// A fatwa's key (book:number) is its permanent identity: the site finds the fatwa to update by it. When a book is read
// again, each fatwa takes the key of the same fatwa as published before, found by its text and never by its position. A
// fatwa not seen before gets a number that was never used. When two could be the same, neither is guessed at.
import type { Extracted } from './extract'

export type Published = Extracted & { retired?: boolean }
export type Matching = {
  fatwas: Extracted[]
  added: string[] // new keys
  missing: string[] // published before, not found this time
  unsure: Map<string, string> // key given for now -> why it must be looked at
}

// Letters only, so that punctuation, diacritics and OCR marks do not count.
const letters = (t: string) => t.normalize('NFD').toLowerCase().replace(/[^a-z\u0621-\u064a]+/g, '')
const grams = (f: Extracted) => {
  const strip = (ps: string[]) => ps.map((p) => p.replace(/^‹[^›]*›(?:[\d:,-]+›)?/, '')).join(' ')
  const t = letters(`${strip(f.question).slice(0, 700)} ${strip(f.answer).slice(0, 700)}`)
  const out = new Set<string>()
  for (let i = 0; i + 4 <= t.length; i++) out.add(t.slice(i, i + 4))
  return out
}
const alike = (a: Set<string>, b: Set<string>) => {
  if (!a.size || !b.size) return 0
  const [s, l] = a.size < b.size ? [a, b] : [b, a]
  let hit = 0
  for (const g of s) if (l.has(g)) hit++
  return (2 * hit) / (a.size + b.size)
}

const SAME = 0.5
const MAYBE = 0.3

export function assignKeys(slug: string, before: Published[], next: Extracted[]): Matching {
  const old = before.filter((f) => !f.retired)
  const og = old.map(grams)
  const ng = next.map(grams)
  const pairs: { n: number; o: number; s: number; near: number }[] = []
  next.forEach((f, n) => old.forEach((e, o) => {
    const s = alike(ng[n], og[o])
    if (s < MAYBE) return
    // Between equally good matches, the one on the same page and at the same place in the book.
    const place = Math.abs(n / Math.max(1, next.length) - o / Math.max(1, old.length))
    pairs.push({ n, o, s, near: (f.page === e.page ? 0.05 : 0) - place * 0.05 })
  }))
  pairs.sort((a, b) => b.s + b.near - a.s - a.near)
  const byNew = new Map<number, number>()
  const byOld = new Map<number, number>()
  for (const p of pairs) {
    if (p.s < SAME || byNew.has(p.n) || byOld.has(p.o)) continue
    byNew.set(p.n, p.o)
    byOld.set(p.o, p.n)
  }
  let last = Math.max(0, ...before.map((f) => Number(f.key.split(':')[1].split('-')[0]) || 0))
  const added: string[] = []
  const unsure = new Map<string, string>()
  const fatwas = next.map((f, n) => {
    const o = byNew.get(n)
    if (o !== undefined) return { ...f, key: old[o].key }
    const key = `${slug}:${++last}`
    added.push(key)
    const maybe = pairs.find((p) => p.n === n && !byOld.has(p.o))
    if (maybe) unsure.set(key, `may be ${old[maybe.o].key} (${Math.round(maybe.s * 100)}% alike)`)
    return { ...f, key }
  })
  // Two published fatwas that read almost the same: when both are found again their order tells them apart. When only one
  // is, or both are in the same place, there is no telling which it is.
  for (const [n, o] of byNew) {
    const mine = pairs.find((p) => p.n === n && p.o === o)!
    const rival = pairs.find((p) => p.n === n && p.o !== o && p.s >= SAME && Math.abs(p.s - mine.s) < 0.03 && (!byOld.has(p.o) || Math.abs(p.near - mine.near) < 0.001))
    if (rival) unsure.set(old[o].key, `could also be ${old[rival.o].key}`)
  }
  return { fatwas, added, missing: old.filter((_, o) => !byOld.has(o)).map((f) => f.key), unsure }
}
