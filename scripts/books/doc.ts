// What a fatwa looks like on the site, in a form that can be compared: the same function describes a fatwa read
// from a book and one read back from the site, so any difference between the two is a real one.
import type { Extracted } from './extract'

export type Source = { reference: string; url?: string; translator?: string }
export type Doc = { title: string; question: string; answer: string[]; scholar: string | null; topics: string[]; sources: Source[] }
export const FIELDS = ['title', 'question', 'answer', 'scholar', 'topics', 'sources'] as const
export type Field = (typeof FIELDS)[number]

// Who put a source into English. Only translators the books or the user name are listed; the rest stay blank.
export const translatorFor = (f: { book: string; bookTitle: string }): string | null => {
  if (/Majmoo|Permanent Committee|Lajnah/i.test(f.bookTitle)) return 'Dar al-Ifta (daaralifta.com)'
  if (f.book === 'albani-asaalah') return "Isma'eel Alarcon"
  if (f.book === 'women') return 'Jamaal al-Din Zarabozo (Darussalam)'
  return null
}

const plain = (p: string) => p.replace(/^‹AR›/, '').replace(/^‹AYAH›[^›]*›/, '')

export function toDoc(f: Extracted): Doc {
  // A post from a Telegram channel with no book page has only its own sources (the reference it gives, and the post's link).
  const where = f.page || f.volume ? `${f.bookTitle}${f.volume ? `, vol. ${f.volume}` : ''}${f.page ? `, p. ${f.page}` : ''}` : null
  const translator = translatorFor(f)
  return {
    title: f.title.slice(0, 300),
    question: f.question.map(plain).join('\n\n'),
    answer: f.answer.map((p) => p.replace(/^(‹(?:AR|F)›)\s*(.*?)\s*$/s, '$1$2')),
    scholar: f.scholar,
    topics: f.topics,
    sources: [
      ...(where ? [{ reference: where, ...(translator ? { translator } : {}) }] : []),
      // "Text: https://link (date)" keeps the link as the source's URL.
      ...f.sources.map((reference) => {
        const m = reference.match(/^(.*?):\s*(https?:\/\/\S+)\s*(.*)$/)
        return m ? { reference: `${m[1]} ${m[3]}`.trim().slice(0, 500), url: m[2] } : { reference: reference.slice(0, 500) }
      }),
    ],
  }
}

// ---------------------------------------------------------------- Lexical

type Node = { type?: string; ayah?: string; text?: string; format?: number | string; children?: Node[] }
const base = { format: '' as const, indent: 0, version: 1, direction: 'ltr' as const }
const text = (t: string, format = 0) => ({ type: 'text', text: t, format, style: '', mode: 'normal', detail: 0, version: 1 })

// Paragraphs become Lexical paragraphs. An ayah is shown right to left with its reference, other Arabic without one, and
// a follow-up question asked inside the answer (marked ‹F›) in bold, so it reads as a new question.
export function toLexical(answer: string[]) {
  const children = answer.map((p) => {
    const ayah = p.match(/^‹AYAH›([^›]+)›([\s\S]+)$/)
    const paragraph = { ...base, type: 'paragraph', textFormat: 0, textStyle: '' }
    if (ayah) return { ...paragraph, ayah: ayah[1], children: [text(ayah[2])] }
    if (p.startsWith('‹AR›')) return { ...paragraph, ayah: '', children: [text(p.slice(4))] }
    return { ...paragraph, children: [p.startsWith('‹F›') ? text(p.slice(3), 1) : text(p)] }
  })
  return { root: { ...base, type: 'root', children } }
}

const flat = (n: Node): string => (n.text ?? '') + (n.children ?? []).map(flat).join('')

// The other way round. Anything the importer never writes (a list, a link, part of a paragraph in bold) is marked with its
// kind, so an answer staff have formatted never looks the same as the imported one.
export function fromLexical(value: unknown): string[] {
  const root = (value as { root?: Node } | null)?.root
  return (root?.children ?? []).map((n) => {
    const t = flat(n)
    if (n.type !== 'paragraph') return `<${n.type}>${t}`
    if (n.ayah) return `‹AYAH›${n.ayah}›${t}`
    if (n.ayah === '') return `‹AR›${t}`
    const kids = n.children ?? []
    if (kids.length === 1 && kids[0].format === 1) return `‹F›${t}`
    return kids.some((c) => c.type !== 'text' || c.format) ? `<styled>${t}` : t
  })
}

// ---------------------------------------------------------------- comparing

const settled = (d: Doc, field: Field) => {
  const v = d[field]
  if (field === 'topics') return JSON.stringify([...(v as string[])].sort())
  if (field === 'answer') return JSON.stringify((v as string[]).map((p) => p.trim()))
  if (field === 'sources') return JSON.stringify((v as Source[]).map((s) => [s.reference.trim(), s.url ?? '', s.translator ?? '']))
  return typeof v === 'string' ? v.trim() : ''
}
export const changedFields = (a: Doc, b: Doc): Field[] => FIELDS.filter((f) => settled(a, f) !== settled(b, f))

// What to do with a fatwa already on the site. `base` is what was last published from here: where the site no longer
// says that, someone has edited it, and their text stays. A fatwa staff have reviewed is never changed.
export type Decision = { write: Field[]; kept: Field[]; why?: 'reviewed' | 'no record' }
export function decide(base: Doc | undefined, live: Doc, next: Doc, reviewed: boolean): Decision {
  const wanted = changedFields(live, next)
  if (!wanted.length) return { write: [], kept: [] }
  if (reviewed) return { write: [], kept: wanted, why: 'reviewed' }
  if (!base) return { write: [], kept: wanted, why: 'no record' }
  const edited = new Set(changedFields(base, live))
  return { write: wanted.filter((f) => !edited.has(f)), kept: wanted.filter((f) => edited.has(f)) }
}
