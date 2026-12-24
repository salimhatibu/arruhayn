// Takes fatwa books apart into separate fatwas: title, question, answer, scholar, the book and
// printed page they come from, and the footnotes the book gives as sources. Writes one JSON file per
// book to imports/staged/, plus a list of anything that looks wrong. `pnpm books <book>` runs this and every later step;
// alone:
//
//   pnpm exec tsx scripts/books/extract.ts                  every book in scripts/books/books.ts
//   pnpm exec tsx scripts/books/extract.ts family-deceased  one book
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { FATWA_TOPICS, type TopicSeed } from '../fatwa-topics'
import { BIOS, BOOKS, type Book } from './books'
import { EXTRACTED, IMPORTS, readPages, readStyledPages } from './pages'
import { canonicalScholar } from './scholars'

export type Extracted = {
  key: string
  book: string
  bookTitle: string
  volume?: number
  page: string
  title: string
  question: string[]
  answer: string[]
  scholar: string | null
  sources: string[]
  chapter: string
  topics: string[]
}

// exact: read from the page by hand, so its paragraphs are the printed ones; head: a fatwa's heading.
type Line = { text: string; page: string; chapter?: string; para?: boolean; exact?: boolean; head?: boolean }

// ---------------------------------------------------------------- cleaning a page

const ARABIC = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/
// Lines from a broken Quran font come out as runs of accented Latin letters.
const isJunk = (line: string) => {
  const letters = line.match(/\p{L}/gu) ?? []
  if (!letters.length) return !/\d/.test(line) && line.trim().length > 0 && !/^[*•.\-–—_ ]+$/.test(line.trim()) ? true : false
  const odd = letters.filter((c) => !/[A-Za-z'’‘ʿʾ]/.test(c)).length
  if (odd / letters.length > 0.25) return true
  // OCR of Arabic script as English: many one- and two-letter fragments, few real words.
  const words = line.trim().split(/\s+/)
  const real = words
    .map((w) => w.replace(/^[[("“‘']+|[\]),.;:!?"”’']+$/g, ''))
    .filter((w) => /^[A-Za-z'’‘ʿʾ-]{2,}$/.test(w) && /[aeiouy]/i.test(w)).length
  return words.length >= 4 && real / words.length < 0.35
}

// A page transcribed from the scan: "HEADER: running header | page number", paragraphs separated by blank
// lines, Arabic passages as ⟪ar⟫…⟪/ar⟫ (or ⟪ar 24:2⟫ for an identified ayah), then "FOOTNOTES:" and "[n] text".
// Arabic passages travel through the extractor like pictures (‹A›), carrying their text instead of a box.
// An ayah written from the page is replaced by quran.com's text of the same words, so it is exact.
let QURAN: Record<string, string> | null = null
const arKey = (t: string) =>
  t
    .replace(/[ً-ٰٟۖ-ۭـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^ء-ي ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
export const ayahWarnings: string[] = []
function exactAyah(key: string, written: string): string {
  QURAN ??= JSON.parse(readFileSync(path.join(IMPORTS, 'quran-imlaei.json'), 'utf8')) as Record<string, string>
  const [ch, range] = key.split(':')
  const [from, to = from] = range.split('-').map(Number)
  const words: string[] = []
  for (let v = from; v <= to; v++) words.push(...(QURAN[`${ch}:${v}`] ?? '').split(/\s+/).filter((w) => /[ء-ي]/.test(w)))
  // A page read by hand writes "*" when the book prints the whole of the verses.
  if (written.trim() === '*' && words.length) return words.join(' ')
  const norm = words.map(arKey)
  const mine = arKey(written).split(' ')
  // The written words must be a run of the verse's words (a quote may be part of a verse).
  for (let i = 0; i + mine.length <= norm.length; i++)
    if (mine.every((w, k) => w === norm[i + k])) return words.slice(i, i + mine.length).join(' ')
  ayahWarnings.push(`${key}: written text does not match quran.com — kept as written`)
  return written
}

function readTranscribed(raw: string, pdfPage: number, book: Book): { lines: string[]; label: string; notes: Map<number, string>; chapter?: string; exact?: boolean; pdf?: number } {
  const [head, ...rest] = raw.replace(/\r/g, '').split('\n')
  const [headText, num] = head.replace(/^HEADER:\s*/, '').split(/\s*\|\s*/)
  let chapter: string | undefined
  const hm = book.headerChapter && headText ? `${headText} ${num ?? ''}`.trim().match(book.headerChapter) : null
  if (hm) chapter = hm.slice(1).filter(Boolean).join(' ').trim()
  // "CHAPTER: name" opens a chapter on a page whose running header does not name it.
  const opens = rest.join('\n').match(/^\s*CHAPTER:\s*(.+)$/m)
  if (opens) {
    chapter = opens[1].trim()
    rest.splice(rest.findIndex((l) => l.startsWith('CHAPTER:')), 1)
  }
  const label = /^\d+$/.test(num ?? '') ? num! : String(pdfPage - (book.pageOffset ?? 0))
  const text = rest.join('\n')
  const [body, foot = ''] = text.split(/^FOOTNOTES:\s*$/m)
  const notes = new Map<number, string>()
  let current = -1
  for (const l of foot.split('\n').map((x) => x.trim()).filter(Boolean)) {
    const m = l.match(/^\[?(\d{1,3})[\])]?\s+(.*)$/)
    if (m) notes.set((current = Number(m[1])), m[2])
    else if (current >= 0) notes.set(current, `${notes.get(current)} ${l}`)
  }
  const lines: string[] = []
  const tagged = body.replace(/\[(\d{1,2})\]/g, (_, n: string) => `⟨fn:pdf${pdfPage}:${n}⟩`)
  const paras = tagged.split(/\n\s*\n/).map((x) => x.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean)
  for (const [i, para] of paras.entries()) {
    const ar = para.match(/^⟪ar(?:\s+([\d:\-]+))?⟫\s*([\s\S]*?)\s*⟪\/ar⟫$/)
    if (ar) lines.push(`‹A›T:${ar[1] ?? ''}:${encodeURIComponent(ar[1] ? exactAyah(ar[1], ar[2]) : ar[2])}`)
    // "CONT: " marks a paragraph carried over from the previous page.
    else if (para.startsWith('CONT: ')) lines.push(para.slice(6))
    // The lines just above a question are its heading.
    else if (/^Q:/.test(paras[i + 1] ?? '') && !/^(Q|A):/.test(para) && para.length < 200 && !/[a-z)]\.$/.test(para) && !/^[«{⟪(]/.test(para)) lines.push(`‹H›${para}`)
    else lines.push(`‹P›${para}`)
  }
  return { lines, label, notes, chapter, exact: true, pdf: pdfPage }
}

function cleanPage(raw: string, pdfPage: number, book: Book): { lines: string[]; label: string; notes: Map<number, string>; chapter?: string; exact?: boolean; pdf?: number } {
  if (raw.startsWith('HEADER:')) return readTranscribed(raw, pdfPage, book)
  let lines = raw
    .split('\n')
    .flatMap((l) => {
      const box = l.match(/⟦[^⟧]*⟧$/)?.[0] ?? ''
      const m = book.splitLine && l.slice(0, l.length - box.length).match(book.splitLine)
      return m ? [m[1] + box, m[2] + box] : [l]
    })
    .map((l) =>
      l
        .replace(/[\u200E\u200F\u202A-\u202E]/g, '') // direction marks around English in Arabic books
        .replace(/\s+/g, ' ')
        .trim()
        // ...which can also move a sentence's final "?" to the front of the line.
        .replace(/^([?.!])(?=\S)(.*[^?.!])$/, '$2$1'),
    )
    // Where a paragraph starts, from the gap above the line (books that need it).
    .map((l, i, all) => {
      if (!(book.implicitQuestions || book.signedBlocks) || i === 0) return l
      const box = (x: string) => x.match(/⟦([^⟧]*)⟧$/)?.[1]?.split(',').map(Number)
      const [, , , y, , h] = box(l) ?? []
      const [, , , py, , ph] = box(all[i - 1]) ?? []
      return y !== undefined && py !== undefined && y - (py + ph) > Math.max(h, ph) * 0.9 ? `‹P›${l}` : l
    })
    // Lines that can't be read as English text (Arabic, or a Quran font that comes out garbled) are
    // kept as their place on the page, to be shown as an image of the original.
    .map((l) => {
      let box = l.match(/⟦([^⟧]*)⟧$/)?.[1]
      const para = l.startsWith('‹P›') ? '‹P›' : ''
      let text = l.replace(/⟦[^⟧]*⟧$/, '').replace(/^‹P›/, '').trim()
      // A leading speck counts only where it is this book's question or answer mark.
      if (text.startsWith('‹s›')) {
        const kept = text.slice(3)
        const marks = [book.question, book.answer, book.questionIcon, book.answerIcon].filter((x): x is RegExp => Boolean(x))
        text = marks.some((re) => re.test(kept)) ? kept : kept.replace(/^\S+\s*/, '')
      }
      const plainText = text.replace(/^‹[QHN]›/, '').replace(/ﷺ/g, '')
      const conf = Number((box ?? '').split(',')[6] ?? 100)
      const unreadable = (book.dropArabic !== false && ARABIC.test(plainText)) || isJunk(plainText) || (conf < 45 && !book.question.test(plainText) && !book.answer.test(plainText) && !/^[\d\s\-–—]+$/.test(plainText))
      // OCR: margin marks read as lone symbols between words ("perform-= ing", "so ‘SS@ that").
      if (book.ocr)
        text = text
          // Icons read as letters with a backslash ("“g\\,", "*y\\,"); real text has no backslashes.
          .replace(/(^|\s)[^\sA-Za-z]{0,2}[A-Za-z@©]{0,2}\\+[)}\]|\\_]{0,4}[,.]?(?=\s|$)/g, '$1')
          .replace(/\\[*"'!’”]{1,3}(?=\s|$)/g, '')
          // Margin numbers between words, also at a line's end or start.
          .replace(/(?<=[a-z]) [#]?\d{2,3}, (?=[a-z‘'“(])/g, ' ')
          .replace(/(?<=[a-z]) [#]?\d{2,3},$/, '')
          .replace(/^[#]?\d{2,3}, (?=[a-z])/, '')
          .trim()
      if (book.ocr) text = text.replace(/(?<=[a-z,]) \d{3}[,.] (?=[a-z])/g, ' ').replace(/(?<=\s)<=\)?,?\s/g, '').replace(/^(?:[#@*¥§|]+[,.)]*)\s+(?=\S)/, '').replace(/(?<=\S)\s+(?:[=#@*¥§|\\]+[,.\\)]*|[‘'"]?[A-Z]{0,2}[@#\\][\\),.]*)(?=\s)/g, ' ').replace(/(?<=\w)-=\s+/g, '-')
      if (!unreadable) return para + (book.symbols ?? []).reduce((t, [re, to]) => t.replace(re, to), text.replace(/^([‹][QHN][›])?[~_|•©®]+\s*/, '$1'))
      // Specks and ornaments read as a letter or two are dropped; real passages are wider.
      const [p, dpi, x, y, w, h] = (box ?? '').split(',').map(Number)
      box = box && `${p},${dpi},${x},${y},${w},${h}`
      return box && plainText.replace(/[\s\p{P}]/gu, '').length >= 2 && w >= dpi * 0.6 ? `‹A›${box}` : ''
    })
  // Neighbouring unreadable lines become one image.
  for (let i = lines.length - 1; i > 0; i--) {
    if (/^‹A›\d/.test(lines[i]) && /^‹A›\d/.test(lines[i - 1])) {
      const [p, dpi, x1, y1, w1, h1] = lines[i - 1].slice(3).split(',').map(Number)
      const [, , x2, y2, w2, h2] = lines[i].slice(3).split(',').map(Number)
      const x = Math.min(x1, x2)
      const y = Math.min(y1, y2)
      lines.splice(i - 1, 2, `‹A›${p},${dpi},${x},${y},${Math.max(x1 + w1, x2 + w2) - x},${Math.max(y1 + h1, y2 + h2) - y}`)
    }
  }
  const bare = (l: string) => l.replace(/^‹[QHNP]›/, '')
  let pageChapter: string | undefined
  if (book.headerChapter)
    lines = lines.filter((l, i) => {
      const m = i < 3 ? bare(l).match(book.headerChapter!) : null
      if (m) pageChapter = m.slice(1).filter(Boolean).join(' ').replace(/[\s.:|_\-—]+$/, '').trim()
      return !m
    })
  lines = lines.filter((l) => l && !book.header?.some((h) => h.test(bare(l))))
  // The printed page number: a line holding only a number, at the top or bottom.
  let label = ''
  const num = (l: string | undefined) => (l === undefined ? undefined : bare(l))?.match(/^[-–—(\[]?\s*(\d{1,4})\s*[-–—)\]]?$/)?.[1]
  for (const i of [lines.length - 1, 0, lines.length - 2, 1]) {
    const n = num(lines[i])
    if (n) {
      label = n
      lines.splice(i, 1)
      break
    }
  }
  if (!label) label = String(pdfPage - (book.pageOffset ?? 0))
  // Some books print a footnote's number on its own line, above its text.
  for (let i = lines.length - 2; i > 0; i--) if (/^\d{1,3}$/.test(lines[i])) lines.splice(i, 2, `${lines[i]} ${lines[i + 1]}`)

  if (book.styled) {
    const notes = new Map<number, string>()
    let current = 0
    const body: string[] = []
    for (const l of lines) {
      if (!l.startsWith('‹N›')) {
        body.push(l)
        continue
      }
      const text = l.slice(3)
      const m = text.match(/^(\d{1,3})\s*(.*)$/)
      if (m) {
        current = Number(m[1])
        notes.set(current, m[2])
      } else if (current) notes.set(current, `${notes.get(current) ?? ''} ${text}`.trim())
    }
    return { lines: body.filter((l) => l !== '‹H›X' && l !== '‹Q›X'), label, notes, chapter: pageChapter }
  }

  if (book.looseFootnotes) {
    // OCR loses the small raised numbers in the text, so footnotes are found by where they sit: a
    // run of numbered lines at the foot of the page, numbers going up.
    const notes = new Map<number, string>()
    const mark = book.noteMark ?? /^(\d{1,3})\s+(\S.*)$/
    // OCR reads a raised 1 as "!" or "'".
    const markNum = (x: string) => (/^\d+$/.test(x) ? Number(x) : 1)
    let start = -1
    // Upwards from the foot of the page; a long stretch of unnumbered lines is body text again.
    for (let i = lines.length - 1, gap = 0; i >= Math.floor(lines.length / 3) && gap <= 5; i--) {
      const m = bare(lines[i]).match(mark)
      if (m && !bare(lines[i]).startsWith('‹')) (start = i), (gap = 0)
      else gap++
    }
    if (start > 0) {
      let current = -1
      for (const l of lines.slice(start)) {
        const m = bare(l).match(mark)
        if (m && markNum(m[1]) > current) {
          current = markNum(m[1])
          notes.set(current, m[2])
        } else if (current >= 0 && !bare(l).startsWith('‹')) notes.set(current, `${notes.get(current)} ${bare(l)}`)
      }
      lines = lines.slice(0, start)
    }
    for (const [k, v] of notes) notes.set(k, v.replace(/‹A›\S+/g, '').trim())
    return { lines, label, notes, chapter: pageChapter }
  }

  // Footnotes sit at the bottom of the page: "18 Compiled Legal verdicts of Ibn 'Uthaimeen, ...".
  // They start at the first numbered line whose number is referred to above it.
  const notes = new Map<number, string>()
  const body = lines.join('\n')
  for (let i = 1; i < lines.length; i++) {
    const m = lines[i].match(/^(\d{1,3})\s*[.)]?\s+(\S.*)$/)
    if (!m) continue
    const n = Number(m[1])
    const above = lines.slice(0, i).join('\n')
    if (!new RegExp(`(\\(${n}\\)|[a-z.,;:'"”)](${n})(\\s|$))`).test(above)) continue
    let current = n
    notes.set(n, m[2])
    for (const l of lines.slice(i + 1)) {
      const next = l.match(/^(\d{1,3})\s*[.)]?\s+(\S.*)$/)
      if (next && Number(next[1]) > current) {
        current = Number(next[1])
        notes.set(current, next[2])
      } else notes.set(current, `${notes.get(current)} ${l}`)
    }
    lines = lines.slice(0, i)
    break
  }
  void body
  return { lines, label, notes, chapter: pageChapter }
}

// ---------------------------------------------------------------- joining lines into paragraphs

function paragraphs(lines: string[]): string[] {
  if (!lines.length) return []
  const lengths = lines.map((l) => l.length).sort((a, b) => a - b)
  const width = lengths[Math.floor(lengths.length * 0.75)] || 60
  const out: string[] = []
  let cur = ''
  for (let line of lines) {
    // A line from a page read by hand carries over (\u0002) or starts a paragraph (\u0001); its breaks are exact.
    const exact = /^[\u0001\u0002]/.test(line)
    if (line.startsWith('\u0002')) line = line.slice(1)
    if (line.startsWith('\u0001')) {
      if (cur) out.push(cur)
      cur = ''
      line = line.slice(1)
    }
    if (line.startsWith('‹A›')) {
      // An image of the original (Arabic) stands as its own paragraph.
      if (cur) out.push(cur)
      cur = ''
      const t = line.match(/^‹A›T:([\d:\-]*):(.*)$/)
      out.push(t ? (t[1] ? `‹AYAH›${t[1]}›${decodeURIComponent(t[2])}` : `‹AR›${decodeURIComponent(t[2])}`) : `‹IMG›${line.slice(3)}`)
      continue
    }
    if (line.startsWith('‹F›')) {
      // A follow-up question asked part way through the answer.
      if (cur && !cur.startsWith('‹F›')) {
        out.push(cur)
        cur = ''
      }
      if (cur.startsWith('‹F›')) cur += ' ' + line.slice(3)
      else cur = line
      if (/\?$/.test(line)) {
        out.push(cur)
        cur = ''
      }
      continue
    }
    if (cur.startsWith('‹F›')) {
      out.push(cur)
      cur = ''
    }
    if (!cur) cur = line
    else if (cur.endsWith('-') && /^[a-z]/.test(line) && /[a-z]-$/.test(cur)) cur = cur.slice(0, -1) + line
    else if (cur.endsWith('-')) cur += line
    else cur += ' ' + line
    // A short line that ends a sentence ends the paragraph.
    if (!exact && /[.?!:"”’)\]]$/.test(line) && line.length < width * 0.8) {
      out.push(cur)
      cur = ''
    }
  }
  if (cur) out.push(cur)
  return out.map((p) => (/^‹(IMG|AYAH|AR)›/.test(p) ? p : tidy(p))).filter(Boolean)
}

// A bold question inside an answer that carries on from it: "But what if...", "Does this include...".
const FOLLOW_UP = /^(but|and|so|also|then|what if|what about|does this|do these|is this|is that|if (so|that|this)|in that case|even if|however|suppose)\b/i

const tidy = (s: string) =>
  s
    .replace(/[\u0001\u0002]/g, '')
    .replace(/\s+/g, ' ')
    // Arabic honorifics printed with a symbol font come out as private-use characters or as
    // nothing at all: "the prophet ()". After the Prophet's name it is ﷺ; elsewhere it is dropped.
    .replace(/\b((?:prophet|messenger)(?: of allaa?h)?|muhammad)\s*\(\s*[\uE000-\uF8FF\u200B-\u200F]*\s*\)/gi, '$1 ﷺ')
    .replace(/\(\s*[\uE000-\uF8FF\u200B-\u200F]*\s*\)/g, '')
    .replace(/[\uE000-\uF8FF]/g, '')
    // Honorifics such as (radiyallaahu 'anhaa) printed with a symbol font: "(&>)".
    .replace(/\(\s*[&%#>@*^~$!]{1,4}\s*\)/g, '')
    .replace(/\s(?:4®|®|4\$)(?=[\s,.;:]|$)/g, '') // OCR of the radiyallaahu 'anhu symbol
    .replace(/\b(Companions|wives) A\b/g, '$1')
    .replace(/\bA1-/g, 'Al-')
    .replace(/ﷺ(?=[A-Za-z])/g, 'ﷺ ')
    .replace(/\s+([,.;:?!])/g, '$1')
    .replace(/\s*\(\d{1,3}\)/g, '') // footnote markers; the notes themselves become sources
    .trim()

// ---------------------------------------------------------------- topics

type Leaf = { slug: string; words: RegExp[] }

// Transliterations vary (Zakaat-ul-Fitr, zakat al-fitr; Qur'aan, Quran), so text and topic words are
// both reduced to a plain form before matching.
export const plain = (s: string) =>
  ` ${s}`
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’‘ʿʾ`]/g, '')
    .replace(/[-–—/]/g, ' ')
    .replace(/\b(ul|al|ar|as|ad|an|at|az|ash|ath|adh|us|ush)\s/g, ' ')
    .replace(/aa+/g, 'a')
    .replace(/ee+/g, 'i')
    .replace(/oo+/g, 'u')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .concat(' ')

// Words too common in fatwas to say what one is about.
const STOP = new Set(['the', 'of', 'rulings', 'when', 'other', 'prophets', 'prophet', 'allah', 'muslim', 'muslims', 'people', 'scholars', 'women', 'woman', 'men', 'man', 'faith', 'religion', 'islam', 'books', 'life', 'daily life', 'dealing',
  // Words a topic's name shares with everyday speech ("if Allah wills", "a period of time").
  'wills', 'will', 'period', 'conditions', 'names', 'obligation', 'pillars', 'times', 'work'])

const leavesUnder = (slug: string): Leaf[] => {
  const find = (list: TopicSeed[]): TopicSeed | undefined => {
    for (const t of list) {
      if (t.slug === slug) return t
      const f = find(t.children ?? [])
      if (f) return f
    }
  }
  const root = find(FATWA_TOPICS)
  if (!root) throw new Error(`Unknown topic ${slug}`)
  const out: Leaf[] = []
  const walk = (t: TopicSeed) => {
    const inBrackets = t.en.match(/\((.*?)\)/)?.[1]
    const terms = [t.en.replace(/\(.*?\)/g, ''), ...(inBrackets ? [inBrackets] : []), ...(t.words ?? [])]
      .flatMap((x) => x.split(/,| and /))
      .map((x) => plain(x).trim())
      .filter((x) => x.length > 2 && !STOP.has(x))
    out.push({ slug: t.slug, words: [...new Set(terms)].map((w) => new RegExp(` ${w.replace(/s$/, '')}s? `)) })
    t.children?.forEach(walk)
  }
  walk(root)
  return out
}

// The broad sections (Fiqh, Prayer...) are only chosen as a fallback, never by keyword.
const ALL_LEAVES = FATWA_TOPICS.flatMap((t) => leavesUnder(t.slug))
const NOT_LEAVES = new Set<string>()
const markParents = (list: TopicSeed[]) =>
  list.forEach((t) => {
    if (t.children?.length) {
      NOT_LEAVES.add(t.slug)
      markParents(t.children)
    }
  })
markParents(FATWA_TOPICS)

export function classify(f: Pick<Extracted, 'title' | 'question' | 'answer' | 'chapter'>, book: Book): string[] {
  for (const [re, slugs] of book.chapterTopics ?? []) if (re.test(f.chapter)) return slugs
  for (const [re, slugs] of book.rules ?? []) if (re.test(`${f.title}\n${f.question.join('\n')}`)) return slugs
  const sections = book.chapterSections?.find(([re]) => re.test(f.chapter))?.[1] ?? [book.section]
  // Every topic is scored on its words: three points for each match in the title or question, and
  // up to two for matches in the answer. Topics in the book's (or chapter's) own categories get a head start, so a fatwa only
  // moves elsewhere when its subject clearly belongs there.
  // A whole main section (all of Fiqh) is too broad to give anything a head start.
  const home = new Set(sections.flatMap(leavesUnder).filter((_, __, all) => all.length <= 40).map((l) => l.slug))
  const head = plain(`${f.title} ${f.question.join(' ')}`)
  const body = plain(f.answer.join(' '))
  let best: { slug: string; score: number } | null = null
  for (const leaf of ALL_LEAVES) {
    if (sections.includes(leaf.slug) || NOT_LEAVES.has(leaf.slug)) continue
    // The answer can only add a little: it mentions many things in passing.
    const inHead = leaf.words.filter((w) => w.test(head)).length
    const inBody = leaf.words.filter((w) => w.test(body)).length
    // One passing word in the answer alone says little.
    let score = inHead === 0 && inBody < 2 ? 0 : inHead * 3 + Math.min(inBody, 2)
    if (score && home.has(leaf.slug)) score += 3
    // A tie goes to the chapter's own topics.
    if (score > (best?.score ?? 0) || (score && score === best?.score && home.has(leaf.slug) && !home.has(best.slug))) best = { slug: leaf.slug, score }
  }
  const threshold = best && home.has(best.slug) ? 3 : 4
  return [best && best.score >= threshold ? best.slug : sections[0]]
}

// ---------------------------------------------------------------- splitting into fatwas

export const titleFrom = (question: string[]) => {
  // Opening pleasantries and "The Committee reviewed a request..." are not the question either.
  const paras = [...question]
  while (paras.length > 1 && /^(?:all praise|praise (?:be )?(?:is )?(?:due )?(?:to|for)|in the name of|the permanent committee\b.{0,300}?\b(?:reviewed|received|studied)\b)/i.test(paras[0].replace(/^[\u0001\u0002]/, ''))) paras.shift()
  const q = paras
    .join(' ')
    .replace(/^(o |our )?(eminent|noble|respected|dear|honourable|honorable)( (shaykh|shaikh|sheikh))?[!,.:]?\s*/i, '')
    // A letter's salutation ("To the noble Shaykh X, may peace be upon you:") is not the question.
    .replace(/^To the (?:noble|eminent|esteemed|respected|honou?rable)\b[^:?]*?(?::|\.(?=\s))\s*/i, '')
    .replace(/^[^\p{L}\p{N}"“'‘(]+/u, '')
  const first = q.match(/^.{20,140}?[?.](?=\s|$)/)?.[0] ?? q
  return (first.length > 140 ? first.slice(0, first.lastIndexOf(' ', 130)) + '…' : first).replace(/^\p{Ll}/u, (c) => c.toUpperCase())
}

export async function extractBook(book: Book): Promise<{ fatwas: Extracted[]; problems: string[] }> {
  const { pages } = book.styled
    ? { pages: readStyledPages(book.file, book.styled) }
    : await readPages(book.file, book.slug, {
        ocr: book.ocr,
        onProgress: (d, t) => {
          if (d % 25 === 0 || d === t) process.stdout.write(`\r  OCR ${book.slug}: ${d}/${t} pages`)
        },
      })
  const lines: Line[] = []
  const notes = new Map<string, string>() // "page:n" -> footnote
  const from = book.pages?.[0] ?? 1
  const to = Math.min(book.pages?.[1] ?? pages.length, pages.length)
  const cleaned = Array.from({ length: to - from + 1 }, (_, i) => cleanPage(pages[from + i - 1] ?? '', from + i, book))
  // A misread page number is put right from the gap between printed and PDF page numbers on most pages.
  // Pages read by hand carry their printed number, so they set the gap when there are enough of them, and keep their own.
  const gaps = new Map<number, number>()
  const byHand = cleaned.filter((c) => c.exact).length >= 5
  cleaned.forEach((c, i) => {
    if (!byHand || c.exact) gaps.set(from + i - Number(c.label), (gaps.get(from + i - Number(c.label)) ?? 0) + 1)
  })
  const gap = [...gaps].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0
  cleaned.forEach((c, i) => {
    if (!c.exact && from + i - Number(c.label) !== gap) c.label = String(from + i - gap)
  })
  if (book.headerChapter) {
    const counts = new Map<string, number>()
    for (const c of cleaned) if (c.chapter) counts.set(c.chapter, (counts.get(c.chapter) ?? 0) + 1)
    const names = [...counts].filter(([, n]) => n >= 2).sort((a, b) => b[0].length - a[0].length).map(([k]) => k)
    let carry: string | undefined
    for (const c of cleaned) {
      // OCR noise after the name ("Marriage oe"), and pages where the header was missed.
      if (c.chapter) c.chapter = names.filter((k) => c.chapter!.startsWith(k)).sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0))[0] ?? c.chapter
      c.chapter = carry = c.chapter ?? carry
    }
  }
  const exactPages = new Set<string>()
  for (const page of cleaned) {
    if (page.exact) exactPages.add(page.label)
    if (page.exact) for (const [n, text] of page.notes) notes.set(`pdf${page.pdf}:${n}`, text)
    // Footnotes read from the page itself are reliable even where OCR'd ones are not.
    if (book.notesAreSources !== false || page.exact) for (const [n, text] of page.notes) notes.set(`${page.label}:${n}`, text)
    for (const text of page.lines)
      lines.push({ text: text.replace(/^‹[PH]›/, ''), page: page.label, chapter: page.chapter, para: /^‹[PH]›/.test(text), exact: page.exact, head: text.startsWith('‹H›') })
  }

  const toc = new Map<string, string>()
  if (book.toc) {
    for (let p = book.toc.pages[0]; p <= book.toc.pages[1]; p++) {
      for (const l of (pages[p - 1] ?? '').split('\n')) {
        const m = l.trim().match(book.toc.line)
        if (m) toc.set(m[1], tidy(m[2].replace(/[.…]+\s*\d*$/, '')))
      }
    }
  }

  const fatwas: Extracted[] = []
  const problems: string[] = []
  // Fatwas with no heading of their own continue the exchange before them.
  const followUps = new Set<Extracted>()
  // Unsigned verdicts on read pages: one of a series of headed questions that is signed once, at the end.
  const seriesParts = new Set<Extracted>()
  let chapter = book.defaultChapter ?? ''
  let chapterNext = false
  let pendingHeading: string[] = []
  let pendingLines: Line[] = []
  let cur: { start: Line; q: string[]; a: string[]; aParas: number[]; aLines: Line[]; scholar: string | null; refs: Set<string>; found: string[]; pages: Set<string>; heading: string; mode: 'q' | 'a' } | null = null

  let last: Extracted | null = null
  const finish = () => {
    if (!cur) return
    const asked = paragraphs(cur.q)
    const question = asked.filter((p) => !p.startsWith('‹IMG›'))
    // A question is plain text, so Arabic shown as an image in it goes at the top of the answer.
    let answer = [...asked.filter((p) => p.startsWith('‹IMG›')), ...paragraphs(cur.a)]
    let scholar = cur.scholar || null
    // A closing signature on its own line, such as "Shaikh Ibn Baz".
    if (!scholar && book.signature && answer.length) {
      const m = answer.at(-1)!.match(book.signature)
      if (m) {
        scholar = m[1]
        answer = answer.slice(0, -1)
      }
    }
    let refs = [...cur.refs]
    if (book.looseFootnotes) {
      // A page's footnotes go to the fatwas on it: those whose number shows up in the fatwa's text
      // if any do, otherwise all of them.
      const raw = [...cur.q, ...cur.a].join(' ')
      const onPages = [...notes.keys()].filter((k) => cur!.pages.has(k.split(':')[0]))
      const cited = onPages.filter((k) => new RegExp(`[A-Za-z.,;:?!'"”»}\\])][\\[(]?${k.split(':')[1]}(?![\\d/])`).test(raw))
      refs = cited.length ? cited : onPages
    }
    // Footnote marks from read pages name their page, so they pick exactly their notes.
    const marked = [...new Set([...[...cur.q, ...cur.a].join(' ').matchAll(/⟨fn:([^:⟩]+):(\d+)⟩/g)].map((m) => `${m[1]}:${m[2]}`))]
    if (marked.length || cur.pages.size && [...cur.pages].every((pg) => exactPages.has(pg))) refs = marked
    const sources = [...cur.found, ...refs.map((r) => notes.get(r)).filter((x): x is string => Boolean(x)).map(tidy)]
    // With no name given, a source from the Committee's own collection says who answered.
    scholar ??= sources.some((x) => /lu?ja?nah? ?(ad-?|al-?)?da+'?imah|lujnati|permanent committee/i.test(x)) ? 'The Permanent Committee' : null
    // ...and so does a source that is one scholar's own collection.
    scholar ??= sources.some((x) => /qawl al-?mufee?d|manaa?r al-?isl|majmu.{0,3}ath-?thamee?n|liqaa.{0,3}al-?baa?b|sharh al-?mumti|fataa?wa arkaa?n al-?isl/i.test(x)) ? 'Shaykh Ibn ʿUthaymin' : null
    scholar ??= book.chapterScholars?.find(([re]) => re.test(chapter))?.[1] ?? null
    // An unsigned verdict read by hand that says it is the Committee's own reply.
    scholar ??= [...cur.pages].every((pg) => exactPages.has(pg)) && /\bThe (?:Permanent )?Committee (?:for (?:Scholarly|Scientific) Research|replied)/.test(question.join(' ')) ? 'The Permanent Committee' : null
    // A decision of the Fiqh Academy, signed by its members rather than in its name.
    scholar ??= [...cur.pages].every((pg) => exactPages.has(pg)) && /\bFiqh Academy\b/.test(question.join(' ')) ? 'The Islamic Fiqh Academy' : null
    // An unsigned essay read by hand that names its writer at the top ("By His Eminence ...", "From ... bin Baz to ...").
    scholar ??= [...cur.pages].every((pg) => exactPages.has(pg)) ? answer.slice(0, 2).join(' ').match(/(?:By [Hh]is Eminence,?|From)\s+((?:Ash-Shaykh\s+)?['‘]?Abdul-['‘]?Aziz bin (?:['‘]?Abdullah bin )?Baz)/)?.[1] ?? null : null
    // "Shaikh X was asked concerning..."
    // ...or "His Eminence, Ash-Shaykh X was asked:".
    scholar ??= question[0]?.match(/^(?:Q:\s*)?(?:His Eminence,?\s+)?((?:Ash-)?Sh[a-z]{2,4}kh [^,]{3,60}?) was asked/)?.[1] ?? null
    scholar = canonicalScholar(scholar ?? book.scholar ?? null)
    if (book.inlineSource) {
      const re = new RegExp(book.inlineSource.source, 'g')
      answer = answer
        .map((p) => p.replace(re, (_, src: string) => (sources.unshift(src.replace(/\s+/g, ' ').trim()), '')).trim())
        .filter(Boolean)
    }
    // A heading that leads into something ("the following are the fataawaa...:") is not a title.
    // ...then are numbered within the fatwa, in the order of its sources.
    const kept = refs.filter((r) => notes.get(r))
    const renumber = (p: string) => p.replace(/⟨fn:([^:⟩]+):(\d+)⟩/g, (_, pg: string, n: string) => (kept.includes(`${pg}:${n}`) ? `[${cur!.found.length + kept.indexOf(`${pg}:${n}`) + 1}]` : ''))
    question.splice(0, question.length, ...question.map(renumber))
    answer = answer.map(renumber)
    const title = ((!/:\s*$/.test(cur.heading) && cur.heading) || titleFrom(question.filter((p) => !p.startsWith('‹')))).replace(/⟨fn:[^⟩]*⟩/g, '').replace(/⟦[^⟧]*⟧/g, '').replace(/[.…\s]{3,}$/, '').trim()
    const f: Extracted = {
      key: `${book.slug}:${fatwas.length + 1}`,
      book: book.slug,
      bookTitle: book.title,
      volume: book.volume,
      page: cur.start.page,
      title,
      question,
      answer,
      scholar,
      sources,
      chapter: cur.start.chapter ?? chapter,
      topics: [],
    }
    f.topics = classify(f, book)
    if (!question.length) problems.push(`${f.key} p.${f.page}: no question`)
    else if (!answer.length) problems.push(`${f.key} p.${f.page}: no answer — ${title}`)
    else if (answer.join(' ').length < 60) problems.push(`${f.key} p.${f.page}: very short answer — ${title}`)
    else if (answer.join(' ').length > 20000) problems.push(`${f.key} p.${f.page}: very long answer (${answer.join(' ').length} chars) — ${title}`)
    if (question.length && answer.length) {
      if (!cur.heading) followUps.add(f)
      if (!f.scholar && [...cur.pages].every((pg) => exactPages.has(pg))) seriesParts.add(f)
      fatwas.push(f)
      last = f
    }
    cur = null
  }

  // Contents titles, to recognise each fatwa's heading in the text.
  const norm = (t: string) => t.toLowerCase().replace(/[^a-z]/g, '')
  const titles: string[] = []
  if (book.contentsPages) {
    let pending = ''
    for (let p = book.contentsPages[0]; p <= book.contentsPages[1]; p++)
      for (const raw of (pages[p - 1] ?? '').split('\n')) {
        const t = raw.replace(/⟦[^⟧]*⟧$/, '').replace(/^‹[sP]›\S*\s*/, '').trim()
        if (!t || /^contents|fatawa islamiyah/i.test(t)) continue
        const m = t.match(/^(.*?)[\s.…·:_\-—'"]*\d{1,3}\s*$/)
        if (m) {
          const title = norm(`${pending} ${m[1].replace(/[.…·\s]{3,}.*$/, '')}`)
          if (title.length >= 8) titles.push(title)
          pending = ''
        } else pending = `${pending} ${t.replace(/[.…·\s]{3,}.*$/, '')}`.slice(-200)
      }
  }
  const titleSet = new Set(titles)
  // A line that begins (or is) a contents title.
  const startsTitle = (t: string) => {
    const n = norm(t)
    if (n.length < 8) return false
    if (titleSet.has(n)) return true
    return titles.some((x) => (x.startsWith(n) && n.length >= Math.min(20, x.length * 0.5)) || (n.startsWith(x) && x.length >= 15))
  }

  if (book.signedBlocks) {
    // Everything since the last signature is one fatwa: heading lines, then the question (up to the
    // first paragraph ending in "?"), then the answer, closed by the scholar's name.
    let block: Line[] = []
    const sentenceEnd = /[.?!:;”"’)\]]$/
    let carried: Line[] = []
    for (const line of lines) {
      if (carried.length) {
        block.push(...carried)
        carried = []
      }
      const text = line.text
      if (chapterNext) {
        chapterNext = false
        chapter = text
        continue
      }
      if (book.chapter?.test(text)) {
        chapter = text.replace(book.chapter, '$1').trim()
        chapterNext = !chapter
        block = []
        continue
      }
      let by = book.attribution ? text.match(book.attribution) : null
      // On pages read by hand a heading also ends the fatwa before it, for those printed with no signature.
      // ...and so does a question with no heading of its own, once the block already holds an answer.
      const bareQuestion = line.exact && line.para && /^Q:\s/.test(text) && block.some((l) => l.exact && l.para && /^A:\s/.test(l.text))
      if (!by && ((line.head && block.some((l) => l.head) && !block.at(-1)!.head) || bareQuestion)) {
        // A title already read for the fatwa that follows (a bare question after an unsigned answer) goes with it.
        const tail: Line[] = []
        while (bareQuestion && block.length > 1 && block.at(-1)!.head) tail.unshift(block.pop()!)
        carried = [...tail, line]
        by = Object.assign([''], { index: 0, input: '' }) as RegExpMatchArray
      }
      if (!by) {
        block.push(line)
        continue
      }
      // Where the question starts: at the printed question icon if it survived OCR, otherwise after
      // the heading (short leading paragraphs that are not sentences).
      if (block.length < 2) {
        block = []
        continue
      }
      // The heading from the contents, where found: the question follows it.
      let headLines: Line[] = []
      let qs = -1
      let marked = block.length - 1
      while (marked >= 0 && !block[marked].head) marked--
      if (marked >= 0) {
        let h = marked
        while (h > 0 && block[h - 1].head) h--
        headLines = block.slice(h, marked + 1)
        qs = marked + 1
      } else if (titles.length) {
        let h = -1
        for (let k = block.length - 3; k >= 0; k--)
          if (startsTitle(block[k].text)) {
            h = k
            break
          }
        if (h >= 0) {
          let k = h + 1
          // A wrapped title continues while the joined lines still match.
          while (k < block.length - 2 && k - h < 3 && startsTitle(block.slice(h, k + 1).map((l) => l.text).join(' ')) && !(book.questionIcon?.test(block[k].text))) k++
          headLines = block.slice(h, k)
          qs = k
        }
      }
      if (qs < 0) qs = book.questionIcon ? block.findIndex((l) => book.questionIcon!.test(l.text)) : -1
      if (headLines.length) {
        // found above
      } else if (qs >= 0) {
        for (let k = qs - 1; k >= Math.max(0, qs - 3) && !block[k].text.match(sentenceEnd) && !block[k].text.startsWith('‹A›'); k--) headLines.unshift(block[k])
      } else {
        const paras: Line[][] = []
        for (const l of block) {
          if (l.para || !paras.length || l.text.startsWith('‹A›') || paras.at(-1)!.at(-1)!.text.startsWith('‹A›')) paras.push([l])
          else paras.at(-1)!.push(l)
        }
        const isHead = (p: Line[], k: number) => k < paras.length - 1 && p.length <= 3 && !p.at(-1)!.text.match(sentenceEnd) && !p[0].text.startsWith('‹A›')
        // Text left over from before the first heading (an introduction, a page's tail) is skipped.
        let i = paras.findIndex(isHead)
        if (i < 0) i = 0
        while (i < paras.length - 1 && isHead(paras[i], i)) headLines.push(...paras[i++])
        qs = block.indexOf(paras[i][0])
      }
      if (headLines.length && book.questionIcon) {
        const last = headLines.at(-1)!
        const m = last.text.match(new RegExp(`\\s(${book.questionIcon.source.replace(/^\^/, '')})`))
        if (m?.index) {
          headLines = [...headLines.slice(0, -1), { ...last, text: last.text.slice(0, m.index) }]
          block.splice(qs, 0, { ...last, text: last.text.slice(m.index + 1), para: false })
        }
      }
      const lines = block.map((l, k) => (k === qs && book.questionIcon ? l.text.replace(book.questionIcon, '') : l.text))
      const qPara = (() => {
        let k = qs
        while (k < Math.min(block.length - 1, qs + 30) && !block[k + 1].para) k++
        return k
      })()
      // Where the question ends: at the answer icon (it can sit part-way along a line), else at the
      // last "?" in the question's paragraph, else at the paragraph's end.
      let cut: { line: number; at: number; skip: number } | null = null
      if (book.answerIcon)
        for (let k = qs; k < Math.min(block.length, qs + 30) && !cut; k++) {
          const m = book.answerIcon.exec(lines[k])
          if (m && !(k === qs && m.index === 0)) cut = { line: k, at: m.index, skip: m[0].length }
        }
      // A line ending in "?" (not running on into a lower-case word) ends the question.
      if (!cut)
        for (let k = qs; k <= Math.min(qPara, qs + 10) && !cut; k++)
          if (/\?["”’)\]]*$/.test(lines[k]) && !/^[a-z]/.test(lines[k + 1] ?? '')) cut = { line: k, at: lines[k].length, skip: 0 }
      if (!cut)
        for (let k = qPara; k >= qs && !cut; k--) {
          const at = lines[k].lastIndexOf('?')
          if (at >= 0) {
            const close = lines[k].slice(at + 1).match(/^["”’)\]]*/)![0].length
            cut = { line: k, at: at + 1 + close, skip: 0 }
          }
        }
      if (!cut) cut = { line: qPara, at: lines[qPara].length, skip: 0 }
      // Paragraphs read by hand start where the page starts them (a mark that paragraphs() acts on).
      const brk = (k: number) => (block[k].exact ? (block[k].para ? '\u0001' : '\u0002') : '')
      const q = [...lines.slice(qs, cut.line).map((t, i) => (i ? brk(qs + i) : '') + t), (cut.line > qs ? brk(cut.line) : '') + lines[cut.line].slice(0, cut.at)].map((t) => t.trim()).filter((t) => t.replace(/[\u0001\u0002]/, ''))
      const aText = [lines[cut.line].slice(cut.at + cut.skip), ...lines.slice(cut.line + 1).map((t, i) => brk(cut!.line + 1 + i) + t)].map((t) => t.trim()).filter((t) => t.replace(/[\u0001\u0002]/, ''))
      // Read pages mark the later questions of a numbered set "FQ:" and their answers "FA:".
      for (const [i, t] of aText.entries()) aText[i] = t.replace(/^([\u0001\u0002]?)FQ:\s*/, '$1‹F›').replace(/^([\u0001\u0002]?)FA:\s*/, '$1')
      const used = block.slice(qs)
      block = []
      if (!q.length || !aText.length) continue
      // A stray answer icon left at the start of the answer.
      if (!used[cut.line - qs]?.exact) aText[0] = aText[0].replace(/^(?:[^A-Za-z‘'“"(\[]{1,3}|o?ny|[a-z]{1,2}[).,]?|[A-Z]\s?[).,]|\d)\s+(?=[A-Z‘'“"])/, '')
      cur = {
        start: used[0], q, a: aText,
        aParas: [], aLines: [], scholar: (by.slice(1).find(Boolean) ?? '').trim(), refs: new Set(), found: [] as string[],
        pages: new Set<string>(used.map((l) => l.page)), heading: tidy(headLines.map((l) => l.text).join(' ')).replace(/^\d{1,4}\s*(?:[.)]|\s[-—–])\s+/, ''), mode: 'a',
      }
      if (by.groups?.src) cur.found.push(tidy(by.groups.src))
      finish()
    }
  }

  for (const line of book.signedBlocks ? [] : lines) {
    if (book.styled) {
      // Books marked by font: bold lines are the question, larger lines are titles.
      const tag = line.text.slice(0, 3)
      const text = /^‹[QHN]›/.test(line.text) ? line.text.slice(3) : line.text
      if (book.chapter?.test(text)) {
        finish()
        chapter = text.replace(book.chapter, '$1').trim() || text
        pendingHeading = []
        pendingLines = []
        continue
      }
      if (tag === '‹H›') {
        // Decorative title fonts sometimes come out as nonsense; those titles are skipped.
        if (isJunk(text) || /[\\/^&#<>{}|~]|\d[A-Za-z]|[A-Za-z]\d/.test(text)) continue
        if (cur?.mode === 'q') cur.heading = tidy(`${cur.heading} ${text}`)
        else {
          finish()
          pendingHeading.push(text)
        }
        continue
      }
      if (tag === '‹Q›') {
        if (cur?.mode === 'q') cur.q.push(text)
        else if (cur && FOLLOW_UP.test(text)) cur.a.push(`‹F›${text}`)
        else if (cur && cur.a.at(-1)?.startsWith('‹F›') && !/[?.]$/.test(cur.a.at(-1)!)) cur.a.push(`‹F›${text}`)
        else {
          finish()
          cur = { start: line, q: [text], a: [], scholar: null, aParas: [], aLines: [], refs: new Set(), found: [] as string[], pages: new Set<string>(), heading: tidy(pendingHeading.join(' ')), mode: 'q' }
          pendingHeading = []
          pendingLines = []
        }
        continue
      }
      if (!cur && pendingHeading.join(' ').trim().endsWith('?')) {
        // A title that is itself the question, answered straight after.
        const heading = tidy(pendingHeading.join(' '))
        cur = { start: line, q: [heading], a: [], scholar: null, aParas: [], aLines: [], refs: new Set(), found: [] as string[], pages: new Set<string>(), heading, mode: 'a' }
        pendingHeading = []
        pendingLines = []
      }
      if (!cur) {
        if (!text.startsWith('‹A›')) pendingHeading = []
        continue
      }
      // The end of a question can be set in another font ("...in Saheeh Muslim?"): while the question
      // stops mid-sentence, the next line still belongs to it.
      if (cur.mode === 'q' && !text.startsWith('‹A›') && (!/[?.!:"”)]$/.test(cur.q.at(-1) ?? '') || (text.length < 40 && /\?$/.test(text)))) {
        cur.q.push(text)
        continue
      }
      if (cur.mode === 'q') cur.mode = 'a'
      if (!text.startsWith('‹A›'))
        for (const n of text.matchAll(/(?<=[a-z.,;:'"”)])(\d{1,3})(?=[\s,.;:]|$)/g)) cur.refs.add(`${line.page}:${n[1]}`)
      if (line.para) cur.aParas.push(cur.a.length)
      cur.aLines[cur.a.length] = line
      cur.a.push(text)
      continue
    }
    const text = line.text
    cur?.pages.add(line.page)
    if (chapterNext) {
      chapterNext = false
      chapter = chapter ? `${chapter.replace(/-$/, '')}${chapter.endsWith('-') ? '' : ' '}${text}` : text
      continue
    }
    if (book.stop?.test(text)) {
      finish()
      pendingHeading = []
      pendingLines = []
      continue
    }
    if (book.chapter?.test(text)) {
      finish()
      chapter = text.replace(book.chapter, '$1').trim()
      chapterNext = !chapter || /[,\-]$/.test(chapter)
      pendingHeading = []
      pendingLines = []
      continue
    }
    if (cur?.mode === 'a' && book.breakAt?.test(text)) {
      finish()
      pendingHeading = [text]
      pendingLines = []
      continue
    }
    const q = text.match(book.question)
    if (q) {
      // Where every fatwa has the same scholar nothing closes an answer before the next question, so the
      // next fatwa's heading is still at the end of the answer: take back the lines that make a contents title.
      if (cur?.mode === 'a' && book.trailingHeadings && !pendingHeading.length) {
        // A heading looks like one: short lines in title case (or capitals) with no closing full stop,
        // after an answer line that finished its sentence.
        const looksLikeHeading = (t: string) => {
          if (t.startsWith('‹') || t.length > 110 || /[.,;:”"’)\]»*®]$/.test(t)) return false
          const words = t.split(/\s+/).filter((w) => /^[A-Za-z‘'(]/.test(w) && w.replace(/\W/g, '').length >= 4)
          if (/^And\b|\b(?:success|best|a+meen)$/i.test(t)) return false // the closing words of an answer
          return words.length > 0 && words.filter((w) => /^[‘'(]?[A-Z]/.test(w)).length / words.length >= 0.5
        }
        for (let k = Math.min(3, cur.a.length - 1); k >= 1; k--) {
          const tail = cur.a.slice(-k)
          const before = cur.a[cur.a.length - k - 1]
          if (!tail.every(looksLikeHeading) || !/(?:[.!?”"’)\]»®\d]|‹IMG›\S*)$/.test(before)) continue
          pendingHeading = tail
          cur.a.splice(-k)
          cur.aLines.splice(cur.a.length)
          cur.aParas = cur.aParas.filter((i) => i < cur!.a.length)
          break
        }
      }
      finish()
      const heading = book.headings === false ? '' : tidy(pendingHeading.join(' ')).replace(/^\d{1,4}\s*(?:[.)]|\s[-—–])\s+/, '')
      const fromToc = q[1] ? toc.get(q[1]) : undefined
      cur = { start: line, q: [text.slice(q[0].length).trim()].filter(Boolean), a: [], scholar: null, aParas: [], aLines: [], refs: new Set(), found: [] as string[], pages: new Set<string>(), heading: fromToc ?? (heading.length <= 160 ? heading : ''), mode: 'q' }
      pendingHeading = []
      pendingLines = []
      continue
    }
    if (!cur) {
      // The scholar's name can follow an answer that already closed.
      const lateSource = book.sourceLine ? text.match(book.sourceLine) : null
      if (lateSource && last && !pendingHeading.length) {
        last.sources.unshift(tidy(lateSource[1]))
        continue
      }
      const late = book.attribution ? text.match(book.attribution) : null
      if (late && last && !pendingHeading.length) {
        last.scholar = canonicalScholar(late.slice(1).find(Boolean) ?? null)
        if (late.groups?.src && !last.sources.includes(tidy(late.groups.src))) last.sources.unshift(tidy(late.groups.src))
        for (const n of text.matchAll(/\((\d{1,3})\)/g)) {
          const note = notes.get(`${line.page}:${n[1]}`)
          if (note && !last.sources.includes(tidy(note))) last.sources.push(tidy(note))
        }
        continue
      }
      if (book.implicitQuestions && book.answer.test(text) && pendingLines.length) {
        // An answer with no marked question before it: the question is the last paragraph read.
        const at = pendingLines.map((l, i) => (l.para ? i : -1)).filter((i) => i >= 0).at(-1) ?? 0
        const asked = pendingLines.slice(at)
        cur = { start: asked[0], q: asked.map((l) => l.text), a: [], aParas: [], aLines: [], scholar: null, refs: new Set(), found: [] as string[], pages: new Set<string>([asked[0].page, line.page]), heading: '', mode: 'q' }
        pendingHeading = []
        pendingLines = []
        pendingLines = []
      } else {
        // Text between fatwas: a heading for the next one (short lines), or other material to skip.
        if (text.startsWith('‹A›')) continue
        pendingHeading.push(text)
        pendingLines = [...pendingLines, line].slice(-12)
        if (pendingHeading.join(' ').length > 200) pendingHeading = pendingHeading.slice(-2)
        continue
      }
    }
    const a = text.match(book.answer)
    if (a && book.implicitQuestions && cur.mode === 'a') {
      // The question had no mark of its own: it is the last paragraph before this answer.
      const at = cur.aParas.filter((i) => i > 0).at(-1)
      if (at !== undefined) {
        const asked = cur.a.slice(at)
        const startLine = cur.aLines[at] ?? line
        cur.a = cur.a.slice(0, at)
        finish()
        cur = { start: startLine, q: asked, a: [], aParas: [], aLines: [], scholar: null, refs: new Set(), found: [] as string[], pages: new Set<string>([startLine.page, line.page]), heading: '', mode: 'q' }
      }
    }
    if (a && cur!.mode === 'q') {
      cur = cur!
      cur.mode = 'a'
      let rest = text.slice(a[0].length).trim()
      const who = book.answerScholar ? rest.match(book.answerScholar) : null
      if (who) {
        cur.scholar = who[1]
        rest = rest.slice(who[0].length).trim()
      }
      if (rest) cur.a.push(rest)
      continue
    }
    // The original source closes the answer, even when the scholar's name was left out.
    const src = book.sourceLine && cur.mode === 'a' ? text.match(book.sourceLine) : null
    if (src) {
      cur.found.push(tidy(src[1]))
      finish()
      continue
    }
    const by = book.attribution ? text.match(book.attribution) : null
    if (by && cur.mode === 'a') {
      cur.scholar = (by.slice(1).find(Boolean) ?? '').trim()
      // A source given with the name, as in "(Shaikh Ibn Baaz — Al-Muslimoon, 54)".
      if (by.groups?.src) cur.found.push(tidy(by.groups.src))
      for (const n of text.matchAll(/\((\d{1,3})\)/g)) cur.refs.add(`${line.page}:${n[1]}`)
      finish()
      continue
    }
    if (!text.startsWith('‹A›'))
      for (const n of text.matchAll(/\((\d{1,3})\)|(?<=[a-z.,;:'"”)])(\d{1,3})(?=\s|$)/g)) cur.refs.add(`${line.page}:${n[1] ?? n[2]}`)
    ;(cur.mode === 'q' ? cur.q : cur.a).push(text)
    if (cur.mode === 'a' && book.endOfAnswer?.[0].test(text)) {
      cur.scholar ??= book.endOfAnswer[1]
      finish()
    }
  }
  finish()
  // A null scholar marks a piece the book leaves unsigned: it must not borrow the next signature.
  const unsigned = new Set<Extracted>()
  for (const f of fatwas)
    for (const [re, who] of book.headingScholars ?? [])
      if (!f.scholar && re.test(f.title)) who === null ? unsigned.add(f) : (f.scholar = who)
  // In a run of follow-up questions the scholar signs once, after the last answer.
  for (let i = fatwas.length - 2; i >= 0; i--)
    if (!fatwas[i].scholar && !unsigned.has(fatwas[i]) && (followUps.has(fatwas[i + 1]) || (seriesParts.has(fatwas[i]) && fatwas[i + 1].chapter === fatwas[i].chapter))) fatwas[i].scholar = fatwas[i + 1].scholar
  // Pictures read by hand (imports/manual-images.json: "slug|‹IMG›marker" -> "⟪ar S:V⟫…⟪/ar⟫", "⟪ar⟫…⟪/ar⟫", plain text, or "-" to drop).
  const manualFile = path.join(IMPORTS, 'manual-images.json')
  if (existsSync(manualFile)) {
    const manual = JSON.parse(readFileSync(manualFile, 'utf8')) as Record<string, string>
    const part = (v: string) => {
      const ar = v.match(/^⟪ar(?:\s+([\d:\-]+))?⟫\s*([\s\S]*?)\s*⟪\/ar⟫$/)
      if (ar) return ar[1] ? `‹AYAH›${ar[1]}›${ar[2].trim() === '*' ? '*' : ar[2]}` : `‹AR›${ar[2]}`
      return v
    }
    const fix = (p: string) => {
      const v = manual[`${book.slug}|${p.trim()}`]
      if (v === undefined || !p.trim().startsWith('‹IMG›')) return [p]
      return v === '-' ? [] : v.split('\n\n').map(part)
    }
    // A verse printed in strips comes as several pictures: merge neighbours of the same verse into one run of its words.
    const words = (key: string) => {
      QURAN ??= JSON.parse(readFileSync(path.join(IMPORTS, 'quran-imlaei.json'), 'utf8')) as Record<string, string>
      const [ch, range] = key.split(':')
      const [from, to = from] = range.split('-').map(Number)
      const out: string[] = []
      for (let v = from; v <= to; v++) out.push(...(QURAN[`${ch}:${v}`] ?? '').split(/\s+/).filter((w) => /[ء-ي]/.test(w)))
      return out
    }
    const span = (key: string, written: string): [number, number] | null => {
      const all = words(key)
      if (written === '*') return [0, all.length]
      const norm = all.map(arKey)
      const mine = arKey(written).split(' ')
      for (let i = 0; i + mine.length <= norm.length; i++) if (mine.every((w, k) => w === norm[i + k])) return [i, i + mine.length]
      return null
    }
    const settle = (ps: string[]) => {
      const out: string[] = []
      for (const p of ps) {
        const m = p.match(/^‹AYAH›([\d:\-]+)›([\s\S]*)$/)
        const prev = out.at(-1)?.match(/^‹AYAH›([\d:\-]+)›([\s\S]*)$/)
        if (m && prev && prev[1] === m[1]) {
          const x = span(m[1], prev[2]), y = span(m[1], m[2])
          if (x && y) {
            out[out.length - 1] = `‹AYAH›${m[1]}›${exactAyah(m[1], '*') && words(m[1]).slice(Math.min(x[0], y[0]), Math.max(x[1], y[1])).join(' ')}`
            continue
          }
        }
        out.push(p)
      }
      return out.map((p) => {
        const m = p.match(/^‹AYAH›([\d:\-]+)›([\s\S]*)$/)
        return m ? `‹AYAH›${m[1]}›${exactAyah(m[1], m[2])}` : p
      })
    }
    for (const f of fatwas) {
      f.question = settle(f.question.flatMap(fix))
      f.answer = settle(f.answer.flatMap(fix))
    }
  }
  for (const f of fatwas) if (!f.scholar) problems.push(`${f.key} p.${f.page}: no scholar — ${f.title}`)
  return { fatwas, problems }
}

// ---------------------------------------------------------------- biographies

export async function extractBios() {
  const out: { scholar: string; bio: string }[] = []
  for (const bio of BIOS) {
    const book = BOOKS.find((b) => b.slug === bio.book)
    if (!book) throw new Error(`No book ${bio.book}`)
    const { pages } = await readPages(book.file, book.slug, { ocr: book.ocr })
    const lines: string[] = []
    let on = false
    for (let p = bio.pages[0]; p <= bio.pages[1]; p++) {
      for (const l of cleanPage(pages[p - 1] ?? '', p, book).lines) {
        if (bio.start.test(l)) on = true
        else if (bio.end?.test(l)) on = false
        // Translators are credited by the line at the foot of each biography, not inside its text.
        else if (on && !bio.drop?.test(l) && !/^Translated by /.test(l)) lines.push(l)
      }
    }
    // Bullet points start new paragraphs.
    const joined: string[] = []
    for (const l of lines) {
      if (/^[•●▪]\s*/.test(l) || !joined.length) joined.push(l.replace(/^[•●▪]\s*/, ''))
      else joined[joined.length - 1] += `\n${l}`
    }
    const text = joined
      .flatMap((p) => paragraphs(p.split('\n').filter(Boolean)))
      .map((p) => p.replace(/(?<=[a-z.,;:'"”)])\d{1,2}(?=\s|$)/g, ''))
      // OCR'd footnote marks after a word ("Zaahid\"°", "Faqeeh,’®"), stray underscores, and 27" for 27th.
      .map((p) => p.replace(/(?<=[A-Za-z][,.]?)["’*]{1,2}[°®’”?](?=[\s,.]|$)/g, '').replace(/\s_\s/g, ' ').replace(/(?<=\w)--(?=\w)/g, '-').replace(/\b(\d{1,2})"(?= of )/g, '$1th'))
      // A biography is plain text, so Arabic that could only be shown as a picture is left out.
      .map((p) => p.replace(/‹IMG›\S*/g, '').replace(/\s{2,}/g, ' ').trim())
      .filter((p) => p && !/^(k[ae]k|kkk|eae|\*+)$/.test(p.trim()))
      .filter(Boolean)
    out.push({ scholar: bio.scholar, bio: [...text, bio.credit].join('\n\n') })
  }
  return out
}

// ---------------------------------------------------------------- command line

if (process.argv[1]?.endsWith('extract.ts')) {
  const only = process.argv.slice(2)
  const out = EXTRACTED
  mkdirSync(out, { recursive: true })
  if (!only.length || only.includes('bios')) {
    const bios = await extractBios()
    writeFileSync(path.join(out, 'bios.json'), JSON.stringify(bios, null, 1))
    console.log(`bios: ${bios.map((b) => `${b.scholar} (${b.bio.length} chars)`).join(', ')}`)
  }
  for (const book of BOOKS.filter((b) => !only.length || only.includes(b.slug))) {
    const { fatwas, problems } = await extractBook(book)
    writeFileSync(path.join(out, `${book.slug}.json`), JSON.stringify(fatwas, null, 1))
    writeFileSync(path.join(out, `${book.slug}.problems.txt`), problems.join('\n') + '\n')
    const scholars = new Map<string, number>()
    for (const f of fatwas) scholars.set(f.scholar ?? '(none)', (scholars.get(f.scholar ?? '(none)') ?? 0) + 1)
    if (ayahWarnings.length) console.log(`\n${ayahWarnings.splice(0).join('\n')}`)
    console.log(`\n${book.slug}: ${fatwas.length} fatwas, ${problems.length} to check. Scholars: ${[...scholars].map(([s, n]) => `${s} ${n}`).join(', ')}`)
  }
}
