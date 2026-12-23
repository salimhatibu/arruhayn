// Third pass over the extracted fatwas, after refine.ts and ocr-arabic.ts (`pnpm books <book>` runs the first of these):
//
//   pnpm exec tsx scripts/books/match-arabic.ts quran              pictures of ayahs -> the ayah's text
//   pnpm exec tsx scripts/books/match-arabic.ts hadith-queries     writes imports/hadith-queries.json for sunnah.com
//   pnpm exec tsx scripts/books/match-arabic.ts hadith <file>      applies the sunnah.com matches (hadith-matches.json)
//
// Each picture's Arabic (read by OCR, so with mistakes) is compared word by word, ignoring diacritics and the
// different forms of alif, ya and ta marbuta, against the Qur'an (quran.com's plain-script edition) or the hadith
// found on sunnah.com. A picture is replaced only when nearly all of its readable words line up, in order, with
// one passage; the replacement is that passage exactly as the source gives it, with its diacritics.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { EXTRACTED, IMPORTS } from './pages'

const dir = EXTRACTED
const ocr: Record<string, string> = JSON.parse(readFileSync(path.join(IMPORTS, 'crop-ocr-ar.json'), 'utf8'))
type Fatwa = { key: string; book: string; question: string[]; answer: string[]; [k: string]: unknown }
// quran <book>: only that book.
const only = process.argv[2] === 'quran' ? process.argv[3] : undefined
const IMG = /^‹IMG›(\d+),(\d+),(\d+),(\d+),(\d+),(\d+)/

// ---------------------------------------------------------------- Arabic without its variations

export const normAr = (t: string) =>
  t
    .replace(/[ً-ٰٟۖ-ۭـ]/g, '') // diacritics, Qur'anic marks, tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
// OCR mostly misreads the dots that tell letters apart (كنتم read as كدثم): words are compared by their dotless
// skeleton, as the letters would be written without dots.
const SKELETON: Record<string, string> = { ب: 'ٮ', ت: 'ٮ', ث: 'ٮ', ن: 'ٮ', ي: 'ٮ', ج: 'ح', خ: 'ح', ذ: 'د', ز: 'ر', ش: 'س', ض: 'ص', ظ: 'ط', غ: 'ع', ق: 'ف' }
export const skeleton = (w: string) => [...w].map((c) => SKELETON[c] ?? c).join('')
const arWords = (t: string) => normAr(t).split(/[^ء-ي]+/).filter((w) => w.length >= 2).map(skeleton)

// Two words are the same if they differ by at most one letter in four (OCR misreads a dot or a letter).
function similar(a: string, b: string) {
  if (a === b) return true
  const n = Math.max(a.length, b.length)
  if (n < 3) return false
  const d = lev(a, b)
  return d <= Math.floor(n / 4) || (n >= 6 && d <= 2)
}
function lev(a: string, b: string) {
  const v = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let prev = v[0]
    v[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = v[j]
      v[j] = Math.min(v[j] + 1, v[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return v[b.length]
}

// The best in-order alignment of the picture's words with a run of the source's words (both normalised): a local
// alignment (Smith–Waterman) that rewards matching words and tolerates misread, missing or extra words.
// Returns the run [start, end] in the source and how many of the picture's words it accounts for.
export function align(pic: string[], src: string[], anchors?: number[]) {
  const windows: [number, number][] = anchors
    ? anchors.map((a) => [Math.max(0, a - 8), Math.min(src.length, a + pic.length * 2 + 8)] as [number, number])
    : [[0, src.length]]
  let best: { start: number; end: number; hits: number; score: number } | null = null
  for (const [lo, hi] of windows) {
    const m = hi - lo
    // score, hits and start of the best alignment ending at (i, j)
    let prev = Array.from({ length: m + 1 }, () => ({ s: 0, h: 0, st: -1 }))
    for (let i = 1; i <= pic.length; i++) {
      const cur = [{ s: 0, h: 0, st: -1 }]
      for (let j = 1; j <= m; j++) {
        const same = similar(pic[i - 1], src[lo + j - 1])
        const diag = prev[j - 1]
        const cands = [
          { s: 0, h: 0, st: -1 },
          { s: diag.s + (same ? 2 : -1), h: diag.h + (same ? 1 : 0), st: diag.st < 0 ? lo + j - 1 : diag.st },
          { s: prev[j].s - 1, h: prev[j].h, st: prev[j].st }, // an extra word in the picture
          { s: cur[j - 1].s - 1, h: cur[j - 1].h, st: cur[j - 1].st }, // a word the picture lacks
        ]
        const c = cands.reduce((x, y) => (y.s > x.s ? y : x))
        cur.push(c)
        if (c.s > 0 && same && (!best || c.s > best.score)) best = { start: c.st, end: lo + j - 1, hits: c.h, score: c.s }
      }
      prev = cur
    }
  }
  return best && { start: best.start, end: best.end, hits: best.hits }
}

// Words of the picture worth matching: OCR of decorative borders gives short fragments and digits.
const readable = (marker: string, book: string) => {
  const m = marker.match(IMG)
  if (!m) return []
  const file = `${book}-${m[1]}-${m[3]}-${m[4]}.png`
  return arWords(ocr[file] ?? '')
}

function forEachPicture(fn: (f: Fatwa, field: 'question' | 'answer', i: number, words: string[]) => void) {
  const files = readdirSync(dir).filter((f) => /^[a-z0-9-]+\.json$/.test(f) && f !== 'bios.json' && (!only || f === `${only}.json`))
  const all = new Map<string, Fatwa[]>()
  for (const file of files) {
    const fatwas = JSON.parse(readFileSync(path.join(dir, file), 'utf8')) as Fatwa[]
    all.set(file, fatwas)
    for (const f of fatwas)
      for (const field of ['question', 'answer'] as const)
        f[field].forEach((p, i) => {
          if (IMG.test(p.trim())) fn(f, field, i, readable(p.trim(), f.book))
        })
  }
  return () => {
    for (const [file, fatwas] of all) writeFileSync(path.join(dir, file), JSON.stringify(fatwas, null, 2))
  }
}

// ---------------------------------------------------------------- the Qur'an

// quran.com's word-by-word English, to see how much of a verse the book's translation beside a picture quotes.
const glossFile = path.join(IMPORTS, 'quran-words.json')
const glossCache: Record<string, { ar: string; en: string }[]> = existsSync(glossFile) ? JSON.parse(readFileSync(glossFile, 'utf8')) : {}
async function glosses(key: string) {
  if (!glossCache[key]) {
    const r = (await (await fetch(`https://api.quran.com/api/v4/verses/by_key/${key}?words=true&word_fields=text_imlaei&language=en`)).json()) as {
      verse: { words: { char_type_name: string; text_imlaei: string; translation: { text: string } }[] }
    }
    glossCache[key] = r.verse.words.filter((w) => w.char_type_name === 'word').map((w) => ({ ar: w.text_imlaei, en: w.translation.text }))
  }
  return glossCache[key]
}
const IRREGULAR: Record<string, string> = { sent: 'send', gave: 'give', forbade: 'forbid', took: 'take', made: 'make', came: 'come', said: 'say', knew: 'know', brought: 'bring', found: 'find' }
const VARIANTS: Record<string, string> = { allaah: 'allah', whatsoever: 'whatever', verily: 'indeed', truly: 'indeed', surely: 'indeed', ye: 'you', thee: 'you', thou: 'you', thy: 'your', satan: 'shaitan', shaytaan: 'shaitan', salaah: 'prayer', salah: 'prayer' }
const enToks = (t: string) =>
  new Set(
    (t.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().match(/[a-z]{2,}/g) ?? [])
      .map((w) => VARIANTS[w] ?? w)
      .filter((w) => !['the', 'and', 'of', 'a', 'an', 'to', 'is', 'it', 'be', 'in', 'on', 'for', 'that', 'who', 'those', 'he', 'his', 'him', 'they', 'them', 'you', 'your', 'we', 'i'].includes(w))
      .map((w) => IRREGULAR[w] ?? (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w)),
  )

async function quran() {
  const verses: Record<string, string> = JSON.parse(readFileSync(path.join(IMPORTS, 'quran-imlaei.json'), 'utf8'))
  // Every word of the Qur'an in order: its verse, its place in the verse, its printed (diacritised) form.
  const words: { n: string; orig: string; key: string; wi: number }[] = []
  const at = new Map<string, number>() // "key|wi" -> index in words
  for (const [key, text] of Object.entries(verses))
    text.split(/\s+/).filter((w) => /[\u0621-\u064A]/.test(w)).forEach((orig, wi) => { // pause marks (ۚ) are separate tokens
      at.set(`${key}|${wi}`, words.length)
      words.push({ n: arWords(orig).join(''), orig, key, wi })
    })
  const norm = words.map((w) => w.n)
  const index = new Map<string, number[]>()
  for (let i = 0; i + 1 < norm.length; i++) {
    if (norm[i].length < 2 || norm[i + 1].length < 2) continue
    const k = `${norm[i]} ${norm[i + 1]}`
    const list = index.get(k)
    if (list) list.push(i)
    else index.set(k, [i])
  }
  // All of the Qur'an as one string of dotless letters, each letter knowing its word, and an index of 4-letter runs.
  let letters = ''
  const charWord: number[] = []
  norm.forEach((w, wi) => {
    letters += w
    for (let k = 0; k < w.length; k++) charWord.push(wi)
  })
  const grams = new Map<string, number[]>()
  for (let k = 0; k + 4 <= letters.length; k++) {
    const g = letters.slice(k, k + 4)
    const list = grams.get(g)
    if (list) list.push(k)
    else grams.set(g, [k])
  }
  const charMatch = (P: string) => {
    if (P.length < 14) return null
    // Vote for the offset at which the picture's letters line up with the Qur'an's.
    const votes = new Map<number, number>()
    for (let k = 0; k + 4 <= P.length; k++) {
      const list = grams.get(P.slice(k, k + 4))
      if (!list || list.length > 300) continue
      for (const p of list) {
        const d = Math.floor((p - k) / 16)
        votes.set(d, (votes.get(d) ?? 0) + 1)
      }
    }
    const top = [...votes].sort((x, y) => y[1] - x[1]).slice(0, 3).filter(([, v]) => v >= 3)
    let best: { start: number; end: number; hits: number; score: number; pFrom: number; pTo: number } | null = null
    for (const [d] of top) {
      const lo = Math.max(0, d * 16 - 40)
      const S = letters.slice(lo, Math.min(letters.length, d * 16 + P.length + 56))
      // Local alignment of letters.
      let prev = Array.from({ length: S.length + 1 }, () => ({ s: 0, h: 0, st: -1, ps: -1 }))
      for (let i = 1; i <= P.length; i++) {
        const cur = [{ s: 0, h: 0, st: -1, ps: -1 }]
        for (let j = 1; j <= S.length; j++) {
          const same = P[i - 1] === S[j - 1]
          const dg = prev[j - 1]
          const opts = [
            { s: 0, h: 0, st: -1, ps: -1 },
            { s: dg.s + (same ? 2 : -2), h: dg.h + (same ? 1 : 0), st: dg.st < 0 ? j - 1 : dg.st, ps: dg.ps < 0 ? i - 1 : dg.ps },
            { s: prev[j].s - 2, h: prev[j].h, st: prev[j].st, ps: prev[j].ps },
            { s: cur[j - 1].s - 2, h: cur[j - 1].h, st: cur[j - 1].st, ps: cur[j - 1].ps },
          ]
          const c = opts.reduce((x, y) => (y.s > x.s ? y : x))
          cur.push(c)
          if (same && c.s > 0 && (!best || c.s > best.score)) best = { start: lo + c.st, end: lo + j - 1, hits: c.h, score: c.s, pFrom: c.ps, pTo: i - 1 }
        }
        prev = cur
      }
    }
    if (!best) return null
    const srcLen = best.end - best.start + 1
    // At least 14 letters agree, they make up most of the picture's text and nearly all of the passage.
    if (best.hits < 14 || best.hits / P.length < 0.55 || best.hits / srcLen < 0.8) return null
    return best
  }
  const found: { f: Fatwa; field: 'question' | 'answer'; i: number; start: number; end: number; letters: number }[] = []
  let looked = 0
  const save = forEachPicture((f, field, i, pic) => {
    if (pic.length < 3) return
    looked++
    // Word by word first; if that fails, letter by letter without spaces (the OCR often runs words together).
    const anchors = new Set<number>()
    for (let k = 0; k + 1 < pic.length; k++) for (const p of index.get(`${pic[k]} ${pic[k + 1]}`) ?? []) if (anchors.size < 400) anchors.add(Math.max(0, p - k))
    let a = anchors.size ? align(pic, norm, [...anchors]) : null
    if (!a || a.hits < 3 || a.hits / pic.length < 0.6 || a.hits / (a.end - a.start + 1) < 0.75) {
      const c = charMatch(pic.join(''))
      if (!c) return
      a = { start: charWord[c.start], end: charWord[c.end], hits: -c.hits }
    }
    found.push({ f, field, i, start: a.start, end: a.end, letters: a.hits < 0 ? -a.hits : 0 })
  })
  let widened = 0
  const rejected: string[] = []
  for (const m of found) {
    // The OCR may have missed the first or last words of the picture. The book's English quotation beside it
    // says how much was quoted: the run of words whose glosses cover it, if it overlaps, widens the span.
    const after = m.f[m.field][m.i + 1] ?? ''
    const quote = after.match(/^\s*[^A-Za-z]{0,4}[“"{«(<€]\s*(?:\.\.\.|…)?([^”"}»>]{8,900}?)(?:\.\.\.|…)?\s*[”"}»>)]/)?.[1]
    if (quote) {
      const q = enToks(quote)
      const k0 = words[m.start].key, k1 = words[m.end].key
      const [ch, v0] = k0.split(':').map(Number)
      const v1 = Number(k1.split(':')[1])
      const seq: { idx: number; en: Set<string> }[] = []
      for (let v = Math.max(1, v0 - 1); v <= v1 + 1; v++) {
        const key = `${ch}:${v}`
        if (!verses[key]) continue
        const g = await glosses(key)
        if (g.length !== verses[key].split(/\s+/).filter((w) => /[\u0621-\u064A]/.test(w)).length) continue // word counts differ: cannot map glosses safely
        g.forEach((w, wi) => seq.push({ idx: at.get(`${key}|${wi}`)!, en: enToks(w.en) }))
      }
      let best: { s: number; e: number; f: number; r: number; p: number } | null = null
      for (let s = 0; s < seq.length; s++) {
        const seen = new Set<string>()
        for (let e = s; e < seq.length && e - s < 120; e++) {
          for (const t of seq[e].en) seen.add(t)
          const hit = [...q].filter((t) => seen.has(t)).length
          const r = hit / (q.size || 1), p = [...seen].filter((t) => q.has(t)).length / (seen.size || 1)
          const f1 = (2 * r * p) / (r + p || 1)
          if (!best || f1 > best.f) best = { s, e, f: f1, r, p }
        }
      }
      if (best && best.r >= 0.7 && best.p >= 0.6) {
        const gs = seq[best.s].idx, ge = seq[best.e].idx
        if (gs <= m.end + 1 && ge >= m.start - 1) {
          const ns = Math.min(m.start, gs), ne = Math.max(m.end, ge)
          if (ns !== m.start || ne !== m.end) widened++
          m.start = ns
          m.end = ne
        }
      }
    }
    // A word or two of the neighbouring verse at either edge is the OCR straying into the next line: drop it.
    const count = (k: string) => words.slice(m.start, m.end + 1).filter((w) => w.key === k).length
    while (m.start < m.end && words[m.start].key !== words[m.end].key && count(words[m.start].key) <= 2) m.start++
    while (m.end > m.start && words[m.start].key !== words[m.end].key && count(words[m.end].key) <= 2) m.end--
    // The English beside the picture must agree: enough of the span's word-by-word meanings appear in it.
    const near = enToks([m.f[m.field][m.i - 1]?.slice(-300) ?? '', ...m.f[m.field].slice(m.i + 1, m.i + 3)].join(' ').slice(0, 1000))
    const spanTok = new Set<string>()
    for (const k of new Set(words.slice(m.start, m.end + 1).map((w) => w.key))) {
      const g = await glosses(k)
      const n = verses[k].split(/\s+/).filter((w) => /[\u0621-\u064A]/.test(w)).length
      const ws = words.slice(m.start, m.end + 1).filter((w) => w.key === k)
      for (const w of g.length === n ? ws.map((x) => g[x.wi]) : g) for (const t of enToks(w.en)) spanTok.add(t)
    }
    const cov = spanTok.size ? [...spanTok].filter((t) => near.has(t)).length / spanTok.size : 0
    const english = near.size >= 6
    // A long run of matching letters is proof enough (the English beside it is often commentary, not a
    // translation); a shorter one must also agree with the English.
    if (m.letters > 0 && m.letters < 30 && !(english && cov >= 0.3)) {
      rejected.push(`${words[m.start].key} L${m.letters} cov ${cov.toFixed(2)} | ${words.slice(m.start, m.end + 1).map((w) => w.orig).join(' ').slice(0, 50)} | ${[...near].slice(0, 12).join(' ')}`)
      continue
    }
    const run = words.slice(m.start, m.end + 1)
    const keys = [...new Set(run.map((w) => w.key))]
    const ref = keys.length === 1 ? keys[0] : `${keys[0]}-${keys[keys.length - 1].split(':')[1]}`
    m.f[m.field][m.i] = `‹AYAH›${ref}›${run.map((w) => w.orig).join(' ')}`
  }
  writeFileSync(glossFile, JSON.stringify(glossCache))
  save()
  if (process.env.DEBUG) console.log(rejected.join('\n'))
  console.log(`Qur'an: ${found.length - rejected.length} of ${looked} readable pictures are now the ayah's text (${widened} widened by the English beside them)`)
}

// ---------------------------------------------------------------- hadith via sunnah.com

function hadithQueries() {
  // q: the picture's words as read (for sunnah.com's search); w: their dotless skeletons (for the alignment).
  const out: { id: string; q: string; w: string[] }[] = []
  forEachPicture((f, field, i, pic) => {
    if (pic.length < 4) return
    const m = f[field][i].trim().match(IMG)!
    const raw = normAr(ocr[`${f.book}-${m[1]}-${m[3]}-${m[4]}.png`] ?? '').split(/[^\u0621-\u064A]+/).filter((w) => w.length >= 3)
    out.push({ id: `${f.key}|${field}|${i}`, q: raw.slice(0, 10).join(' '), w: pic })
  })
  writeFileSync(path.join(IMPORTS, 'hadith-queries.json'), JSON.stringify(out))
  console.log(`${out.length} pictures to look up on sunnah.com`)
}

function hadithApply(file: string) {
  type Match = { id: string; ref: string; url: string; text: string; hits: number; n: number; len: number }
  const matches = new Map((JSON.parse(readFileSync(file, 'utf8')) as Match[]).map((m) => [m.id, m]))
  let replaced = 0
  const save = forEachPicture((f, field, i) => {
    const m = matches.get(`${f.key}|${field}|${i}`)
    if (!m || m.hits < 4 || m.hits / m.n < 0.6 || m.hits / m.len < 0.75) return
    f[field][i] = `‹HADITH›${m.ref}›${m.url}›${m.text}`
    replaced++
  })
  save()
  console.log(`Hadith: ${replaced} pictures are now the hadith's text from sunnah.com`)
}

const [mode, arg] = process.argv.slice(2)
if (mode === 'quran') await quran()
else if (mode === 'hadith-queries') hadithQueries()
else if (mode === 'hadith') hadithApply(arg)
else console.log('usage: match-arabic.ts quran | hadith-queries | hadith <matches.json>')
