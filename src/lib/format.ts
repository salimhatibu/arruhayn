import type { Locale } from '@/i18n/dictionary'

const intlLocale = (locale: Locale) => (locale === 'ar' ? 'ar-EG' : 'en-GB')

export function formatDate(value: string | Date | null | undefined, locale: Locale): string {
  if (!value) return ''
  return new Intl.DateTimeFormat(intlLocale(locale), { day: 'numeric', month: 'long', year: 'numeric' }).format(
    new Date(value),
  )
}

export function formatDateTime(value: string | Date | null | undefined, locale: Locale, timeZone?: string): string {
  if (!value) return ''
  return new Intl.DateTimeFormat(intlLocale(locale), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
    timeZoneName: 'short',
  }).format(new Date(value))
}

export function formatNumber(n: number, locale: Locale): string {
  return n.toLocaleString(intlLocale(locale), { useGrouping: false })
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds) return ''
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = Math.floor(seconds % 60)
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}

export const href = (locale: Locale, path = '') => `/${locale}${path}`

// Content that has no Arabic translation yet comes back in English on Arabic pages. Marking it
// as English left-to-right text keeps its punctuation and typography right.
export function textDir(text: string | null | undefined, locale: Locale): { dir: 'ltr' | 'auto'; lang?: 'en' } {
  return locale === 'ar' && text && !/[؀-ۿ]/.test(text) ? { dir: 'ltr', lang: 'en' } : { dir: 'auto' }
}

// Links from stored content (rich text, fatwa sources) only go to web, email, or phone
// addresses, or within the site. Anything else, such as javascript: URLs, becomes inert.
export function safeHref(url: string | null | undefined): string | undefined {
  const value = (url ?? '').trim()
  if (!value) return undefined
  if (/^(https?:|mailto:|tel:)/i.test(value) || /^[/#?]/.test(value)) return value
  return undefined
}

// The name shown for a class or recording: the speaker typed in for it, or else the staff member
// it belongs to.
export function speakerName(doc: { speaker?: string | null; teacher?: number | { name?: string | null } | null }): string | undefined {
  if (doc.speaker?.trim()) return doc.speaker.trim()
  return typeof doc.teacher === 'object' && doc.teacher?.name ? doc.teacher.name : undefined
}

// Titles typed entirely in capitals are hard to read and shout. This shows them as an ordinary
// title and leaves every other title exactly as it was written.
const SMALL_WORDS = new Set(['a', 'al', 'an', 'and', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'the', 'to', 'wal', 'with'])
export function calmTitle(title: string): string {
  if (/\p{Ll}/u.test(title) || title.split(/\s+/).filter((word) => /\p{Lu}{2}/u.test(word)).length < 3) return title
  let first = true
  return title.toLowerCase().replace(/\p{L}[\p{L}\p{M}'’ʿʾ‘]*/gu, (word) => {
    const keep = !first && SMALL_WORDS.has(word)
    first = false
    return keep ? word : word[0].toUpperCase() + word.slice(1)
  })
}

// Many fatwas are titled with their own question. Printing it again underneath tells nobody
// anything, so these show the start of the answer.
export function repeatsTitle(title: string, question: string): boolean {
  const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
  const [a, b] = [plain(title), plain(question)]
  return a.length > 0 && (b.startsWith(a) || (a.startsWith(b) && b.length > 0))
}
