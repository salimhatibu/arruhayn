// The page to read before publishing: what would change on the site, what is held back and why.
import type { Doc, Field, Source } from './doc'
import type { Finding } from './check'

export type Item = {
  key: string
  id?: number
  number?: number
  page: string
  action: 'create' | 'update' | 'same' | 'held' | 'kept'
  write: Field[]
  kept: Field[]
  why?: string
  live?: Doc
  next: Doc
}
export type Compare = { slug: string; hash: string; items: Item[]; missing: { key: string; number?: number; title: string }[] }

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const words = (t: string) => t.match(/\S+\s*|\s+/g) ?? []

// Marks the words only one side has (longest common run of words, on the part between the common ends).
export function diffWords(a: string, b: string): [string, string] {
  const [x, y] = [words(a), words(b)]
  let s = 0
  while (s < x.length && s < y.length && x[s].trim() === y[s].trim()) s++
  let e = 0
  while (e < x.length - s && e < y.length - s && x[x.length - 1 - e].trim() === y[y.length - 1 - e].trim()) e++
  const [p, q] = [x.slice(s, x.length - e), y.slice(s, y.length - e)]
  const inX = new Array<boolean>(p.length).fill(false)
  const inY = new Array<boolean>(q.length).fill(false)
  if (p.length * q.length <= 4_000_000) {
    const t = Array.from({ length: p.length + 1 }, () => new Uint16Array(q.length + 1))
    for (let i = p.length - 1; i >= 0; i--) for (let j = q.length - 1; j >= 0; j--) t[i][j] = p[i].trim() === q[j].trim() ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1])
    for (let i = 0, j = 0; i < p.length && j < q.length; ) {
      if (p[i].trim() === q[j].trim()) {
        inX[i++] = true
        inY[j++] = true
      } else if (t[i + 1][j] >= t[i][j + 1]) i++
      else j++
    }
  }
  const mark = (all: string[], mid: string[], kept: boolean[], tag: string) =>
    esc(all.slice(0, s).join('')) + mid.map((w, i) => (kept[i] ? esc(w) : `<${tag}>${esc(w)}</${tag}>`)).join('') + esc(all.slice(all.length - e, all.length).join(''))
  return [mark(x, p, inX, 'del'), mark(y, q, inY, 'ins')]
}

const show = (d: Doc | undefined, f: Field): string => {
  if (!d) return ''
  if (f === 'answer') return d.answer.map((p) => p.replace(/^‹AYAH›([^›]+)›/, '[$1] ').replace(/^‹(?:AR|F)›/, '')).join('\n')
  if (f === 'sources') return d.sources.map((s: Source) => [s.reference, s.url, s.translator && `translated by ${s.translator}`].filter(Boolean).join(' · ')).join('\n')
  if (f === 'topics') return [...d.topics].sort().join(', ')
  return d[f] ?? ''
}

export function reportHtml(c: Compare, findings: Finding[], notes: { title: string; lines: string[] }[], sample: string[]) {
  const by = (a: Item['action']) => c.items.filter((i) => i.action === a)
  const why = (k: string) => findings.filter((f) => f.key === k).map((f) => `<li class="${f.level}"><b>${esc(f.rule)}</b> ${esc(f.detail)}</li>`).join('')
  const row = (i: Item, f: Field) => {
    const [l, r] = diffWords(show(i.live, f), show(i.next, f))
    return `<p class=f>${f}${i.kept.includes(f) ? ' (left as it is on the site)' : ''}</p><div class=r><div dir=auto>${l || '<i>nothing</i>'}</div><div dir=auto>${r || '<i>nothing</i>'}</div></div>`
  }
  const card = (i: Item) =>
    `<section id="${i.key}"><h3>${i.number ? `No. ${i.number}` : 'New'} <small>${esc(i.key)} · p. ${esc(i.page)}${i.why ? ` · ${esc(i.why)}` : ''}${sample.includes(i.key) ? ' · in the sample' : ''}</small></h3><ul>${why(i.key)}</ul>${(i.live ? [...i.write, ...i.kept] : (['title', 'question', 'answer', 'scholar', 'sources'] as Field[])).map((f) => row(i, f)).join('')}</section>`
  const part = (title: string, items: Item[]) => (items.length ? `<h2>${title} (${items.length})</h2>${items.map(card).join('')}` : '')
  const list = (title: string, lines: string[]) => (lines.length ? `<details><summary>${esc(title)} (${lines.length})</summary><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></details>` : '')
  const looks = findings.filter((f) => f.level === 'look')
  return `<!doctype html><meta charset=utf-8><title>${esc(c.slug)}: before publishing</title><style>body{font:15px/1.6 system-ui;max-width:1200px;margin:2rem auto;padding:0 1rem;color:#222;background:#fff}h2{margin-top:2.4rem;font-size:1.25rem}h3{font-size:1.05rem;margin:1.6rem 0 .2rem}small{color:#666;font-weight:400}.f{color:#555;margin:.4rem 0 .2rem;font-size:.85rem}.r{display:grid;grid-template-columns:1fr 1fr;gap:1rem}.r>div{white-space:pre-line;background:#f6f6f4;padding:.6rem .8rem;border-radius:6px;overflow-wrap:anywhere}del{background:#fbd5d0;text-decoration:none}ins{background:#cdebcf;text-decoration:none}li.hold b{color:#a4262c}li.look b{color:#7a5a00}ul{margin:.2rem 0;padding-left:1.2rem}</style>
<h1>${esc(c.slug)}</h1><p>${by('update').length} to update, ${by('create').length} new, ${by('held').length} held back, ${by('kept').length} left alone because staff changed them, ${by('same').length} already right. Left: on the site now. Right: as prepared.</p>
${list('Published before but not found this time; nothing happens to them', c.missing.map((m) => `${m.number ? `No. ${m.number}, ` : ''}${m.key}: ${m.title}`))}${notes.map((n) => list(n.title, n.lines)).join('')}${list('Worth comparing with the page', looks.map((f) => `${f.key}: ${f.rule} — ${f.detail}`))}
${part('Held back', by('held'))}${part('To update', by('update'))}${part('Changed by staff, left alone', by('kept'))}${part('New', by('create'))}`
}
