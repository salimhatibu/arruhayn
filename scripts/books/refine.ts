// Second pass over the extracted fatwas (imports/staged/*.json). `pnpm books <book>` runs it after extract.ts; alone:
//
//   pnpm exec tsx scripts/books/refine.ts            all books
//   pnpm exec tsx scripts/books/refine.ts traveler   some books
//
// 1. Every cut-out picture is read again at a higher resolution. A line that the first OCR could not read with
//    confidence but that is English after all goes back into the text, closing the gap it left.
// 2. A picture of an ayah becomes the ayah's own text from quran.com, when the English that follows it
//    identifies the verse and quotes all of it (a picture of part of a verse stays a picture).
// 3. OCR misreadings are put right: the salutation after the Prophet's name becomes ﷺ, words split or joined
//    by the scan are mended, and common letter confusions (rn/m, l/I, b/h) are corrected where the result is a
//    known word and the misread form is not.
//
// It rewrites the JSON files in place and is safe to run again.
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import { BOOKS } from './books'
import { EXTRACTED, IMPORTS } from './pages'

const run = promisify(execFile)
const dir = EXTRACTED
const only = process.argv.slice(2)
const files = readdirSync(dir).filter((f) => f.endsWith('.json') && /^[a-z0-9-]+\.json$/.test(f) && f !== 'bios.json' && (!only.length || only.includes(f.replace(/\.json$/, ''))))

type Fatwa = { key: string; book: string; title: string; question: string[]; answer: string[]; sources: string[]; [k: string]: unknown }
const IMG = /‹IMG›(\d+),(\d+),(\d+),(\d+),(\d+),(\d+)(?:,\d+)?/

// ---------------------------------------------------------------- 1. read the pictures again

const cropCacheFile = path.join(IMPORTS, 'crop-ocr.json')
type CropRead = { text: string; conf: number; words: number }
const cropCache: Record<string, CropRead> = existsSync(cropCacheFile) ? JSON.parse(readFileSync(cropCacheFile, 'utf8')) : {}
const tmp = path.join(IMPORTS, 'crops', 'reread')
mkdirSync(tmp, { recursive: true })

async function readCrop(book: string, marker: string): Promise<CropRead> {
  const key = `${book}|${marker}`
  if (cropCache[key]) return cropCache[key]
  const file = BOOKS.find((b) => b.slug === book)?.file
  const m = marker.match(IMG)
  if (!file || !m) return { text: '', conf: 0, words: 0 }
  const [page, dpi, x, y, w, h] = m.slice(1).map(Number)
  const R = 400
  const k = R / dpi
  const pad = 3 * (dpi / 72)
  const out = path.join(tmp, `${book}-${page}-${x}-${y}`)
  await run('pdftoppm', ['-r', String(R), '-f', String(page), '-l', String(page),
    '-x', String(Math.max(0, Math.round((x - pad) * k))), '-y', String(Math.max(0, Math.round((y - pad) * k))),
    '-W', String(Math.round((w + 2 * pad) * k)), '-H', String(Math.round((h + 2 * pad) * k)),
    '-gray', '-png', '-singlefile', file, out])
  const { stdout } = await run('tesseract', [`${out}.png`, '-', '-l', 'eng', '--psm', '6', 'tsv'], { maxBuffer: 1 << 24 })
  const words = stdout.split('\n').slice(1).map((l) => l.split('\t')).filter((c) => c.length >= 12 && c[11].trim() && Number(c[10]) >= 0)
  const text = words.map((c) => c[11]).join(' ').replace(/\s+/g, ' ').trim()
  const conf = words.length ? words.reduce((s, c) => s + Number(c[10]) * c[11].length, 0) / words.reduce((s, c) => s + c[11].length, 0) : 0
  return (cropCache[key] = { text, conf, words: words.length })
}

// Known words: a system word list, plus every word the fatwas themselves use often (transliterated terms).
const DICT = new Set(readFileSync('/usr/share/dict/words', 'utf8').split('\n').map((w) => w.toLowerCase()))
const corpus = new Map<string, number>()
const published = path.join(IMPORTS, 'published')
const allBooks = readdirSync(published).filter((f) => /^[a-z0-9-]+\.json$/.test(f) && f !== 'bios.json')
for (const f of allBooks)
  for (const fw of JSON.parse(readFileSync(path.join(published, f), 'utf8')) as Fatwa[])
    for (const w of [...fw.question, ...fw.answer].join(' ').toLowerCase().match(/[a-z’'‘-]+/g) ?? []) corpus.set(w, (corpus.get(w) ?? 0) + 1)
const bigrams = new Map<string, number>()
for (const f of allBooks)
  for (const fw of JSON.parse(readFileSync(path.join(published, f), 'utf8')) as Fatwa[]) {
    const ws = [...fw.question, ...fw.answer].join(' ').toLowerCase().match(/[a-z]+/g) ?? []
    for (let i = 1; i < ws.length; i++) bigrams.set(`${ws[i - 1]} ${ws[i]}`, (bigrams.get(`${ws[i - 1]} ${ws[i]}`) ?? 0) + 1)
  }
const bare = (w: string) => w.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '').replace(/['’‘]s$/, '')
const known = (w: string) => {
  const b = bare(w)
  return !!b && (DICT.has(b) || (corpus.get(b) ?? 0) >= 4 || b.split('-').every((p) => DICT.has(p) || (corpus.get(p) ?? 0) >= 4))
}

// English, read well: confident, and nearly all of it real words.
const isEnglish = (r: CropRead) => {
  const tokens = r.text.split(' ').filter((t) => /[A-Za-z]{2,}/.test(t))
  if (!tokens.length || r.conf < 72) return false
  const good = tokens.filter(known).length
  return good / tokens.length >= 0.8 && tokens.length >= Math.max(1, r.text.split(' ').length * 0.6)
}

// ---------------------------------------------------------------- 2. the Qur'an

type Verse = { key: string; ar: string; en: string; tokens: Set<string> }
const quranFile = path.join(IMPORTS, 'quran.json')
async function loadQuran(): Promise<Verse[]> {
  if (!existsSync(quranFile)) {
    const all: { key: string; ar: string; en: string }[] = []
    for (let ch = 1; ch <= 114; ch++) {
      const ar = (await (await fetch(`https://api.quran.com/api/v4/quran/verses/uthmani?chapter_number=${ch}`)).json()) as { verses: { verse_key: string; text_uthmani: string }[] }
      // Hilali & Khan, the translation these books quote, used only to recognise which verse is quoted.
      const en = (await (await fetch(`https://api.quran.com/api/v4/quran/translations/203?chapter_number=${ch}`)).json()) as { translations: { text: string }[] }
      ar.verses.forEach((v, i) => all.push({ key: v.verse_key, ar: v.text_uthmani, en: (en.translations[i]?.text ?? '').replace(/<[^>]+>/g, '') }))
      process.stdout.write(`\r  quran.com: chapter ${ch}/114`)
    }
    writeFileSync(quranFile, JSON.stringify(all))
    console.log()
  }
  return (JSON.parse(readFileSync(quranFile, 'utf8')) as { key: string; ar: string; en: string }[]).map((v) => ({ ...v, tokens: toks(v.en) }))
}
const STOPW = new Set('the and of to a in is that he it for they you them his not who be are with was this but have as will from by on or their we those which allah one'.split(' '))
// Spellings differ between the books, quran.com's translation and its word glosses: Allaah/Allâh/Allah,
// whatsoever/whatever, verily/indeed...
const VARIANTS: Record<string, string> = { allaah: 'allah', whatsoever: 'whatever', verily: 'indeed', truly: 'indeed', surely: 'indeed', ye: 'you', thee: 'you', thou: 'you', thy: 'your', lord: 'lord', shaytaan: 'shaitan', shaytan: 'shaitan', satan: 'shaitan', salaah: 'salah', salat: 'salah', prayer: 'salah', punishment: 'penalty', torment: 'penalty' }
export const plainLower = (t: string) => t.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const norm1 = (w: string) => VARIANTS[w] ?? w
function toks(t: string) {
  return new Set((plainLower(t).replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').match(/[a-z]{3,}/g) ?? []).map(norm1).filter((w) => !STOPW.has(w)))
}

// ---------------------------------------------------------------- 3. OCR misreadings

// The salutation printed after the Prophet's name comes out of OCR as a short run of noise: "#8", "#¢", "2§",
// "(^j^2uij^>)", "yt", "U.t"... After "Prophet", "Messenger (of Allah)" or "Muhammad" (as whole words, followed by a
// space), such a run is ﷺ. Real words, footnote numbers, dashes ("the Prophet - sallAllaahu alayhi wa sallam -") and
// a spelled-out "(peace be upon him)" are left as they are.
const NOISE_WORDS = new Set(['yt', 'yz', 'xg', 'ys', 'jt', 'ft', 'st', 'u.t', 'ylis', 'sy', 'ts'])
const isNoise = (j: string) => {
  const core = j.replace(/^\(|\)$/g, '').replace(/[.,;:]$/, '')
  if (!core || /^[-–—=~_*.]+$/.test(core) || /^\d{1,3}$/.test(core) || /[A-Za-z]{3,}/.test(core)) return false
  if (/[#¢€£%§&@^{}<>|\\/©®™°±¥$]/.test(core) || /\d/.test(core)) return true
  return NOISE_WORDS.has(core.toLowerCase())
}
const PROPHET = /\b(Prophet|Messenger(?: of All[a]+h)?|Muhammad|Rasool(?:ullaah)?|Rasul(?:ullah)?)\b( +|\s*\(\s*)(\S{1,14}?)(\)?)(?=[\s,.;:)"“”’!?]|$)/g
const fixSalutation = (t: string) =>
  t
    .replace(PROPHET, (all, who: string, gap: string, junk: string, close: string) => {
      const paren = gap.includes('(')
      if (paren && !close) return all
      const trail = !paren && /[.,;:]$/.test(junk) ? junk.slice(-1) : ''
      const j = trail ? junk.slice(0, -1) : junk
      if (!isNoise(j)) return all
      return `${who} ﷺ${trail}`
    })
    .replace(/ﷺ\s*ﷺ/g, 'ﷺ')

// Words the scan split ("Mus lim") or joined ("ofthe", "froma"), and confusions of single letters ("dishelievers",
// "‘umrab"). Capitalised words and words with ‘ ’ (names, transliterated Arabic) are only mended by the explicit
// list; short words only by it, too, since a one-letter change there turns one real word into another.
const MISREAD: Record<string, string> = {
  bim: 'him', bis: 'his', ber: 'her', sbe: 'she', bave: 'have', tbe: 'the', tbat: 'that', tbis: 'this', tbey: 'they', tbem: 'them', tbeir: 'their',
  wbo: 'who', wben: 'when', wbat: 'what', wbich: 'which', wbere: 'where', trom: 'from', otber: 'other', eacb: 'each', mucb: 'much', sucb: 'such', tbere: 'there',
  Tbn: 'Ibn', AI: 'Al', ofa: 'of a', ina: 'in a', toa: 'to a', isa: 'is a', froma: 'from a', fora: 'for a', witha: 'with a', asa: 'as a', bea: 'be a',
}
const CONFUSIONS: [RegExp, string][] = [[/rn/g, 'm'], [/l/g, 'i'], [/1/g, 'l'], [/0/g, 'o'], [/b/g, 'h'], [/cl/g, 'd'], [/li/g, 'h'], [/vv/g, 'w'], [/c/g, 'e'], [/ii/g, 'u'], [/f/g, 't'], [/tn/g, 'm'], [/rn/g, 'm']]
const freq = (w: string) => (corpus.get(w.toLowerCase()) ?? 0) + (DICT.has(w.toLowerCase()) ? 50 : 0)
const TWO = new Set('of in to is as at by on be an he we me my us it no so do if or up am go'.split(' '))
const PREP_A = new Set('of in to is as at by on be for from with into such what'.split(' '))
function mendWords(text: string): string {
  const parts = text.split(/(\s+)/)
  for (let i = 0; i < parts.length; i++) {
    const tok = parts[i]
    const m = tok.match(/^([“"‘'(\[{]*)([A-Za-z][A-Za-z’'‘-]*[A-Za-z]|[A-Za-z])([”"’'.,;:!?)\]}]*)$/)
    if (!m) continue
    const [, pre, word, post] = m
    if (MISREAD[word]) {
      parts[i] = pre + MISREAD[word] + post
      continue
    }
    // Transliterated Arabic: "‘umrab", "mabram", "kbutbah" — the scan reads h as b.
    if (/b/.test(word) && !known(word)) {
      const tries = [word.replace(/b(?=$|[’'s]$)/, 'h'), word.replace(/^([^b]*?)([ksdg])b/, '$1$2h')]
      tries.push(tries[0].replace(/^([^b]*?)([ksdg])b/, '$1$2h'))
      const h = tries.find((t) => t !== word && known(t) && (corpus.get(bare(t)) ?? 0) >= 4)
      if (h) {
        parts[i] = pre + h + post
        continue
      }
    }
    if (/^[A-Z]/.test(word) || /[’'‘]/.test(word) || known(word) || /^(breastfe|manmade|womankind)/i.test(word)) continue
    const lower = word.toLowerCase()
    let best: [string, number] | null = null
    // Joined: two known words, each a real word of two letters or more, or a preposition and "a".
    for (let k = 2; k <= word.length - 1; k++) {
      const a = lower.slice(0, k), b = lower.slice(k)
      const okA = a.length >= 3 ? DICT.has(a) : TWO.has(a)
      const okB = b === 'a' ? PREP_A.has(a) : b.length >= 3 ? DICT.has(b) : TWO.has(b)
      if (!okA || !okB) continue
      // The two words must be seen together elsewhere in the books ("of the", not "fat was" for "fatwas").
      const s = bigrams.get(`${a} ${b}`) ?? 0
      if (s >= 3 && (corpus.get(lower) ?? 0) <= 2 && (!best || s > best[1])) best = [`${word.slice(0, k)} ${word.slice(k)}`, s]
    }
    // Split: this word and the next make one known word ("retum ing").
    const next = parts[i + 2]?.match(/^([a-z]+)([”"’'.,;:!?)\]}]*)$/)
    if (!best && next && !known(next[1]) && word.length + next[1].length >= 5) {
      const joined = word + next[1]
      if (DICT.has(joined.toLowerCase()) && freq(joined) > 55) {
        parts[i] = pre + joined + next[2]
        parts[i + 1] = ''
        parts[i + 2] = ''
        continue
      }
    }
    // One confused letter, in words long enough that the change is not to another real word.
    if (!best && word.length >= 5)
      for (const [from, to] of CONFUSIONS)
        for (const at of word.matchAll(from)) {
          const cand = word.slice(0, at.index) + to + word.slice(at.index! + at[0].length)
          if (DICT.has(cand.toLowerCase()) && freq(cand) > 55 && (!best || freq(cand) > best[1])) best = [cand, freq(cand)]
        }
    if (best) parts[i] = pre + best[0] + post
  }
  return parts.join('')
}

const FIXES: [RegExp, string][] = [
  // A line's position marker that leaked into the text ("the⟦144,300,…⟧. night"), and contents-page dot leaders.
  [/(\w)-\s*⟦[^⟧]*⟧\.?\s*(?=[a-z])/g, '$1'],
  [/\s*⟦[^⟧]*⟧\.?/g, ''],
  [/\s*[.…·]{4,}\s*$/g, ''],
  [/\s*[.…·]{4,}(?=\s*[A-Z“"(])/g, '…'],
  [/\bA[Il]-(?=[A-Z])/g, 'Al-'], // "AI-Mukarramah"
  [/\s+([,.;:!?])(?=\s|$)/g, '$1'], // a space before punctuation
  [/ {2,}/g, ' '],
]
// A word broken at a line end ("breast- feeding"), but not a dash between words ("Allaah- they met").
const joinBroken = (t: string) =>
  t.replace(/\b([a-z]+)- ([a-z]+)\b/g, (all, a: string, b: string) => (DICT.has(a + b) && !(DICT.has(a) && DICT.has(b)) ? a + b : all))
const tidyText = (t: string) => FIXES.reduce((s, [re, to]) => s.replace(re, to), fixSalutation(mendWords(joinBroken(t))))
// A line read back from a picture can start or end with specks of noise ("Ut]", "pl").
const trimNoise = (t: string) => {
  const w = t.split(' ')
  const noise = (x: string) => x.replace(/[^A-Za-z]/g, '').length <= 3 && !known(x) && !TWO.has(x.toLowerCase()) && !/^[a-z]$/i.test(x.replace(/\W/g, ''))
  while (w.length && noise(w[w.length - 1])) w.pop()
  while (w.length && noise(w[0])) w.shift()
  return w.join(' ')
}

// ---------------------------------------------------------------- the pass

const stats = { english: 0, quran: 0, salutation: 0, kept: 0, header: 0 }

// Every change this pass makes to the words, so that it can be read in the report (some are wrong: they are guesses).
const edits: { key: string; book: string; from: string; to: string }[] = []
const tidyLogged = (f: Fatwa, t: string) => {
  const now = tidyText(t)
  if (now === t) return now
  const [a, b] = [t.split(' '), now.split(' ')]
  let s = 0
  while (s < a.length && s < b.length && a[s] === b[s]) s++
  let e = 0
  while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++
  edits.push({ key: f.key, book: f.book, from: a.slice(s, a.length - e).join(' ').slice(0, 200), to: b.slice(s, b.length - e).join(' ').slice(0, 200) })
  return now
}

async function refineFatwa(f: Fatwa, quran: Verse[]) {
  for (const field of ['question', 'answer'] as const) {
    const paras = f[field]
    const out: string[] = []
    for (let i = 0; i < paras.length; i++) {
      const p = paras[i]
      const m = p.trim().match(new RegExp(`^${IMG.source}$`))
      if (!m) {
        out.push(p.startsWith('‹') ? p : tidyLogged(f, p))
        continue
      }
      const [, , dpi, , y, w] = m.map(Number)
      // A running header or page number cut out at the top of the page.
      if (y < dpi * 0.75) {
        const r = await readCrop(f.book, p)
        if (isEnglish(r) || r.words <= 6) { stats.header++; continue }
      }
      const r = await readCrop(f.book, p)
      if (isEnglish(r)) {
        stats.english++
        // The line belongs to the paragraph it interrupted.
        const text = tidyText(trimNoise(r.text))
        if (!text) continue
        if (out.length && !/[.!?:”"’)]$/.test(out[out.length - 1]) && !out[out.length - 1].startsWith('‹')) out[out.length - 1] += ` ${text}`
        else out.push(text)
        continue
      }
      // A lone salutation glyph after the Prophet's name.
      if (w / dpi < 0.9 && out.length && /\b(Prophet|Messenger(?: of All[a]+h)?|Muhammad)\s*$/.test(out[out.length - 1])) {
        out[out.length - 1] += ' ﷺ'
        stats.salutation++
        continue
      }
      const ayah = await identifyVerses(paras.slice(i + 1, i + 3).join(' '), f.sources, quran)
      if (ayah) {
        stats.quran++
        out.push(`‹AYAH›${ayah.keys}›${ayah.ar}`)
        continue
      }
      stats.kept++
      out.push(p)
    }
    // Join a paragraph broken by a line that has now come back.
    f[field] = out
  }
}

// Word-by-word data from quran.com, to find the Arabic words a partial quotation covers.
type Word = { ar: string; en: Set<string> }
const wordsFile = path.join(IMPORTS, 'quran-words.json')
const wordsCache: Record<string, { ar: string; en: string }[]> = existsSync(wordsFile) ? JSON.parse(readFileSync(wordsFile, 'utf8')) : {}
async function verseWords(key: string): Promise<Word[]> {
  if (!wordsCache[key]) {
    const r = (await (await fetch(`https://api.quran.com/api/v4/verses/by_key/${key}?words=true&word_fields=text_uthmani&language=en`)).json()) as {
      verse: { words: { char_type_name: string; text_uthmani: string; translation: { text: string } }[] }
    }
    wordsCache[key] = r.verse.words.filter((w) => w.char_type_name === 'word').map((w) => ({ ar: w.text_uthmani, en: w.translation.text }))
    writeFileSync(wordsFile, JSON.stringify(wordsCache))
  }
  return wordsCache[key].map((w) => ({ ar: w.ar, en: toksLoose(w.en) }))
}
// Word glosses are short ("We sent down"): keep every word, and reduce endings so "sent"/"send" and "waters"/"water" meet.
const IRREGULAR: Record<string, string> = { sent: 'send', gave: 'give', forbade: 'forbid', took: 'take', made: 'make', came: 'come', went: 'go', said: 'say', knew: 'know', brought: 'bring', found: 'find' }
const stem = (w: string) => IRREGULAR[w] ?? (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w)
function toksLoose(t: string) {
  return new Set((plainLower(t).match(/[a-z]{2,}/g) ?? []).map(norm1).filter((w) => !['the', 'and', 'of', 'a', 'an', 'to', 'is', 'it', 'be'].includes(w)).map(stem))
}

// The English that follows a picture of an ayah: its quoted translation and, usually, a reference.
// Returns the verse keys and the Arabic, or null when the verse or the quoted part cannot be told for certain.
async function identifyVerses(after: string, sources: string[], quran: Verse[]): Promise<{ keys: string; ar: string } | null> {
  const quote = after.match(/^\s*[“"{«(]\s*(?:\.\.\.|…)?([^”"}»]{12,900}?)(?:\.\.\.|…)?\s*[”"}»]/)?.[1]
  if (!quote) return null
  const q = toks(quote)
  if (q.size < 3) return null
  const refRe = /\b(\d{1,3})\s*[:.]\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\b/
  const ref = after.slice(0, quote.length + 160).match(refRe)
  const score = (vs: Verse[]) => {
    const t = new Set(vs.flatMap((v) => [...v.tokens]))
    const hit = [...t].filter((w) => q.has(w)).length
    return { recall: t.size ? hit / t.size : 0, precision: hit / q.size }
  }
  let cand: Verse[] | null = null
  if (ref) {
    const [ch, from, to] = [Number(ref[1]), Number(ref[2]), Number(ref[3] ?? ref[2])]
    if (ch >= 1 && ch <= 114 && to >= from && to - from < 10) {
      const vs = quran.filter((v) => { const [c, a] = v.key.split(':').map(Number); return c === ch && a >= from && a <= to })
      if (vs.length === to - from + 1 && score(vs).precision >= 0.6) cand = vs
    }
  }
  if (!cand) {
    // No reference: the one verse that contains nearly every word of the quote, clearly ahead of the next best.
    const ranked = quran.map((v) => ({ v, s: score([v]) })).sort((a, b) => b.s.precision - a.s.precision || b.s.recall - a.s.recall)
    const [a, b] = ranked
    if (a && q.size >= 4 && a.s.precision >= 0.85 && (!b || a.s.precision - b.s.precision >= 0.15)) cand = [a.v]
  }
  if (!cand) return null
  const s = score(cand)
  if (s.recall >= 0.8 && s.precision >= 0.75) return { keys: cand.map((v) => v.key).join(','), ar: cand.map((v) => v.ar).join(' ') }
  // Part of one verse: the run of Arabic words whose glosses cover the quote.
  if (cand.length !== 1) return null
  const words = await verseWords(cand[0].key)
  const ql = toksLoose(quote)
  let best: { i: number; j: number; f: number; r: number; p: number } | null = null
  for (let i = 0; i < words.length; i++) {
    const seen = new Set<string>()
    for (let j = i; j < words.length; j++) {
      for (const t of words[j].en) seen.add(t)
      const hit = [...ql].filter((t) => seen.has(t)).length
      const r = hit / ql.size
      const p = [...seen].filter((t) => ql.has(t)).length / seen.size
      const f = (2 * r * p) / (r + p || 1)
      if (!best || f > best.f) best = { i, j, f, r, p }
    }
  }
  if (!best || best.r < (ref ? 0.65 : 0.75) || best.p < 0.6) return null
  return { keys: cand[0].key, ar: words.slice(best.i, best.j + 1).map((w) => w.ar).join(' ') }
}

const quran = await loadQuran()
let n = 0
const queue: Fatwa[] = []
const byFile = new Map<string, Fatwa[]>()
for (const file of files) {
  const fatwas = JSON.parse(readFileSync(path.join(dir, file), 'utf8')) as Fatwa[]
  byFile.set(file, fatwas)
  queue.push(...fatwas)
}
// Read the pictures in parallel first, then refine.
const markers = queue.flatMap((f) => [...f.question, ...f.answer].filter((p) => IMG.test(p.trim()) && p.trim().startsWith('‹IMG›')).map((p) => [f.book, p.trim()] as const))
let done = 0
await Promise.all(Array.from({ length: 10 }, async (): Promise<void> => {
  while (markers.length) {
    const [book, marker] = markers.pop()!
    await readCrop(book, marker).catch((): null => null)
    if (++done % 200 === 0) {
      process.stdout.write(`\r  pictures read: ${done}`)
      writeFileSync(cropCacheFile, JSON.stringify(cropCache))
    }
  }
}))
writeFileSync(cropCacheFile, JSON.stringify(cropCache))
console.log()
for (const [file, fatwas] of byFile) {
  for (const f of fatwas) {
    await refineFatwa(f, quran)
    f.title = tidyLogged(f, f.title)
    n++
  }
  writeFileSync(path.join(dir, file), JSON.stringify(fatwas, null, 2))
  writeFileSync(path.join(dir, file.replace(/json$/, 'edits.json')), JSON.stringify(edits.filter((e) => e.book === fatwas[0]?.book), null, 1))
}
console.log(`${n} fatwas: ${stats.english} lines back as text, ${stats.quran} ayahs as text, ${stats.salutation} ﷺ from pictures, ${stats.header} headers dropped, ${stats.kept} pictures kept`)
