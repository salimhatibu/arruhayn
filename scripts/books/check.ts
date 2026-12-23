// The check every fatwa passes before it can be published. A "hold" keeps the fatwa off the site (or leaves the version
// already there alone) until the text is put right; a "look" is listed in the report for someone to compare with the page.
// It only finds faults that show in the text itself: a wrong word that is still a word needs the sample check.
import type { Extracted } from './extract'

export type Finding = { key: string; level: 'hold' | 'look'; rule: string; detail: string }
type Quran = Record<string, string>

const ARABIC = /[\u0621-\u064a]/
const clip = (t: string, at = 0) => t.slice(Math.max(0, at - 25), at + 45).replace(/\s+/g, ' ')
// Letters only. Two spellings of one word count as the same: a final ى or ا (الزنى, الزنا), and يبنؤم for يا ابن أم.
const arabicWords = (t: string) =>
  t
    .split(/\s+/)
    .filter((w) => ARABIC.test(w))
    .map((w) => w.normalize('NFC').replace(/[^\u0621-\u064a]/g, '').replace(/ى$/, 'ا'))
    .flatMap((w) => (w === 'يبنؤم' ? ['يا', 'ابن', 'أم'] : [w]))

// The words a verse reference covers ("4:43", "25:25-26", "2:3,2:4"), or null if there is no such verse.
export function verseText(ref: string, quran: Quran): string[] | null {
  const out: string[] = []
  for (const part of ref.split(',')) {
    const m = part.trim().match(/^(\d+):(\d+)(?:-(?:(\d+):)?(\d+))?$/)
    if (!m || (m[3] && m[3] !== m[1])) return null
    for (let v = Number(m[2]); v <= Number(m[4] ?? m[2]); v++) {
      const verse = quran[`${m[1]}:${v}`]
      if (!verse) return null
      out.push(...arabicWords(verse))
    }
  }
  return out
}

// Text rules: what must never appear in a fatwa, and why.
const HOLD: [string, RegExp][] = [
  ['code', /[⟦⟧⟪⟫‹›]|@@|(?:%[0-9A-F]{2}){2}/],
  ['unreadable character', /\uFFFD|[\uFB50-\uFDF9\uFDFB-\uFEFE]{2}|[\uE000-\uF8FF]/],
  ['unclear word', /\[(?:unclear|\?+)\]/i],
  // ﷺ read as a symbol: "the Prophet 3% said", "Allah's Messenger #".
  ['misread ﷺ', /\b(?:Prophet|Messenger(?: of All[aâ]+h)?|All[aâ]+h[’'‘]s Messenger|Muhammad) (?:\([#%*§£€¢©®]|\(?(?:[#%&$*§£€¢©®°~^=<>|{}\\]|\d+[%#$&*§£€¢©®°]|[a-z]{0,2}[§£€¢©®°#%$&*]+[a-z\d]*)\)?)(?=[\s,.:;]|$)/],
  // Arabic, or a decorated letter, read as Latin letters: symbols inside or between scraps of words.
['scrambled text', /[A-Za-z][#$§£€¢©®~^=<>\\{}][A-Za-z]|(?:^|\s)[§£€¢®~^\\]\S{0,2}(?=\s|$)|(?:(?:^|\s)(?=\S{1,6}(?:\s|$))(?=\S*[*#$§£€¢©®~^=<>\\{}+_%])\S+){2}/],
  // A transliterated final h read as b (‘umrab, Soorab, kbutbab), or h as b at the start (bajj, bis).
  ['h read as b', /(?<![\w’'‘])(?:['‘’]?umrab|[a-z]*oorab|[a-z]*oorabs|aayab|khutbab|kbutbab|kbutbah|sal+a+b|zaka+b|talbiyab|jama+['’‘]?ab|jumu?['’‘]ab|shari+['’‘]?ab|sunnab|fidyab|ka['’‘]bab|['‘’]?arafab|iqaamab|['‘’]?iddab|['‘’]?aqeedab|allaab|alaybi|alayb[ie]|bajj|jibaad|mubammad|rabmab|shaykb)(?!\w)/i],
]
const LOOK: [string, RegExp][] = [
  ['joined words', /(?<![\w’'‘-])(?:ina|ofa|isa|toa|ona|fora|ifa|froma|witha|andthe|ofthe|inthe|tothe|isthe|onthe|forthe|ifthe|tobe|canbe|itis|donot|isnot|itnot)(?!\w)/],
  ['stray mark', /[a-z][.,]?["’”][*°®]|[*°®][”"’]|(?<=[a-z.,”"])[°®]|(?:^|\s)[_~](?=\s|$)/],
  ['bullet read as e', /(?:^|[.,;:] )e (?=[A-Zit])/],
  ['book reference inside the text', /[a-z,] \d{1,3} (?:Fata+wa|Saheeh|The Noble|Reported by|Narrated by|Recorded by|Al-Bukh)[a-z -]*/],
]

const wordsOnly = (p: string) => p.replace(/^‹(?:AR|F)›/, '').replace(/^‹AYAH›[^›]+›/, '')

export function checkFatwa(f: Extracted, quran: Quran): Finding[] {
  const out: Finding[] = []
  const add = (level: Finding['level'], rule: string, detail = '') => {
    if (!out.some((x) => x.rule === rule && x.level === level)) out.push({ key: f.key, level, rule, detail })
  }
  const paragraphs = [...f.question, ...f.answer]
  if (!f.title.trim()) add('hold', 'no title')
  if (!f.question.join('').trim()) add('hold', 'no question')
  if (!f.answer.join('').trim()) add('hold', 'no answer')
  if (!f.scholar) add('hold', 'no scholar')
  if (!f.page && !f.sources.length) add('hold', 'no page or source')
  if (!f.topics.length) add('hold', 'no topic')

  for (const raw of [f.title, ...paragraphs, ...f.sources]) {
    if (raw.startsWith('‹IMG›')) {
      add('hold', 'picture in place of text', clip(raw))
      continue
    }
    const p = raw === f.title ? raw : wordsOnly(raw)
    if (!p.trim()) add('hold', 'empty paragraph')
    for (const [rule, re] of HOLD) {
      const m = p.match(re)
      if (m) add('hold', rule, clip(p, m.index))
    }
    for (const [rule, re] of LOOK) {
      const m = p.match(re)
      if (m) add('look', rule, clip(p, m.index))
    }
  }

  for (const [i, p] of paragraphs.entries()) {
    const ayah = p.match(/^‹AYAH›([^›]+)›([\s\S]*)$/)
    if (ayah) {
      const verse = verseText(ayah[1], quran)
      const said = arabicWords(ayah[2])
      if (!verse) add('hold', 'no such verse', ayah[1])
      else if (!said.length || !` ${verse.join(' ')} `.includes(` ${said.join(' ')} `)) add('hold', 'verse differs from the Qur’an', `${ayah[1]} ${ayah[2].slice(0, 60)}`)
    } else if (/^‹AR›/.test(p) && !ARABIC.test(p)) add('hold', 'Arabic with no Arabic letters', clip(p))
    // Arabic much shorter than the quotation after it, as when only its last line was read.
    const next = paragraphs[i + 1]
    const quote = next?.match(/^[“"«{(][^”"»}]+[”"»}]/)?.[0]
    if (/^‹A(?:YAH|R)›/.test(p) && quote) {
      const ar = arabicWords(p).length
      const en = quote.split(/\s+/).length
      if (en >= 12 && ar * 4 < en) add('look', 'Arabic looks too short for its translation', `${ar} Arabic, ${en} English words: ${clip(quote)}`)
    }
  }
  // A sentence that stops and picks up in the next paragraph: a line, a note or a page break came between.
  for (const part of [f.question, f.answer])
    for (let i = 0; i + 1 < part.length; i++)
      if (/[a-z,]$/.test(part[i].trim()) && /^[a-z]/.test(part[i + 1]) && !part[i].startsWith('‹')) add('look', 'sentence broken between paragraphs', `${part[i].slice(-35)} / ${part[i + 1].slice(0, 35)}`)
  const last = f.answer.at(-1)?.trim() ?? ''
  // The members of a committee, or a translator's name, close an answer without a full stop.
  if (last && !last.startsWith('‹') && /[a-z,]$/.test(last) && last.length > 80 && !/(?:Member|Chairman|President|Translat\w+|Telegram|Twitter|Source|Fata+wa)\b[^.]*$/i.test(last)) add('look', 'answer stops mid-sentence', last.slice(-60))
  if (f.answer.join(' ').length > 20000) add('look', 'very long answer', `${f.answer.join(' ').length} characters`)
  return out
}

// Something the check stops at that a person has compared with the page and found printed that way
// (imports/corrections/<book>.accepted.json). It counts for that exact finding only: if the text changes, it is stopped again.
export type Accepted = { key: string; rule: string; detail: string; note: string }
export function setAside(findings: Finding[], accepted: Accepted[]) {
  const ok = (f: Finding) => accepted.some((a) => a.key === f.key && a.rule === f.rule && a.detail === f.detail)
  return { findings: findings.filter((f) => !ok(f)), used: accepted.filter((a) => findings.some((f) => f.key === a.key && f.rule === a.rule && f.detail === a.detail)) }
}

// Faults that only show when the fatwas are seen together: the same question and answer printed twice.
export function checkTogether(fatwas: Extracted[]): Finding[] {
  const out: Finding[] = []
  const keys = new Set<string>()
  const seen = new Map<string, string>()
  for (const f of fatwas) {
    if (keys.has(f.key)) out.push({ key: f.key, level: 'hold', rule: 'key used twice', detail: f.title })
    keys.add(f.key)
    const body = `${f.question.join(' ')} ${f.answer.join(' ')}`.toLowerCase().replace(/[^a-z\u0621-\u064a]+/g, '')
    if (body.length < 80) continue
    const twin = seen.get(body)
    if (twin) out.push({ key: f.key, level: 'hold', rule: 'same as another fatwa', detail: twin })
    else seen.set(body, f.key)
  }
  return out
}

export const checkBook = (fatwas: Extracted[], quran: Quran) => [...fatwas.flatMap((f) => checkFatwa(f, quran)), ...checkTogether(fatwas)]
