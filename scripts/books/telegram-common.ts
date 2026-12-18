// Reading a Telegram Desktop export (Export chat history → HTML) and turning a post's text into paragraphs.
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

export type Post = { id: number; date: string; text: string }

export const unescape = (s: string) =>
  s
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')

// A JSON export (result.json): the "Fatawa Boxes" channel, whose posts read "📩Question📩 … 📨Answered by📨 🎙Ash-Shaykh X ((حفظه الله)) …".
// The channel's own markers are turned into the plain "Question:" / "Answered by X:" form the parser understands.
function readJsonExport(file: string): Post[] {
  const d = JSON.parse(readFileSync(file, 'utf8')) as { messages: { id: number; type: string; date: string; text: unknown }[] }
  const posts: Post[] = []
  for (const m of d.messages) {
    if (m.type !== 'message') continue
    let text = Array.isArray(m.text) ? m.text.map((p) => (typeof p === 'string' ? p : ((p as { text?: string }).text ?? ''))).join('') : String(m.text ?? '')
    if (!text.trim()) continue
    text = text
      .replace(/[📩📨🎙📝▫️⤵️]/gu, '')
      .replace(/^[ \t]*Questions?[ \t]*$/gim, 'Question:')
      .replace(
        /Answered by[ \t]*:?[ \t]*\n+\s*((?:Ash-)?Sh[a-z]{1,3}kh[\s\S]{3,140}?)\s*\(+\s*\(?\s*(?:حفظه|حظه|رحمه)[^)\n]*\)+/i,
        (_m, name: string) => `Answered by ${name.replace(/\s+/g, ' ').trim()}:\n`,
      )
    const [y, mo, dd] = m.date.slice(0, 10).split('-')
    posts.push({ id: m.id, date: `${dd}.${mo}.${y}`, text: text.trim() })
  }
  return posts
}

export function readExport(folder: string): Post[] {
  if (folder.endsWith('.json')) return readJsonExport(folder)
  const files = readdirSync(folder)
    .filter((f) => /^messages\d*\.html$/.test(f))
    .sort((a, b) => Number(a.match(/\d+/)?.[0] ?? 1) - Number(b.match(/\d+/)?.[0] ?? 1))
  const posts: Post[] = []
  for (const f of files) {
    const html = readFileSync(path.join(folder, f), 'utf8')
    for (const m of html.matchAll(/<div class="message default clearfix(?: joined)?" id="message(-?\d+)">([\s\S]*?)(?=<div class="message (?:default|service)|$)/g)) {
      const text = m[2].match(/<div class="text">([\s\S]*?)<\/div>/)?.[1]
      const date = m[2].match(/class="pull_right date details" title="([^"]+)"/)?.[1] ?? ''
      if (text) posts.push({ id: Number(m[1]), date, text: unescape(text).trim() })
    }
  }
  return posts
}

export const ARABIC = /[؀-ۿ]/g
export const isArabicLine = (l: string) => (l.match(ARABIC)?.length ?? 0) > l.replace(/\s/g, '').length * 0.6
export const tidy = (s: string) =>
  s
    .replace(/\s*[({)]?\s*صل(?:ى|ي) الله عليه و\s?سل?م?\s*[)}]?/g, ' ﷺ')
    .replace(/[ \t]+/g, ' ')
    .trim()
// Channel housekeeping, not part of the fatwa.
export const NOISE = /^(?:@\w+|https?:\/\/\S+|t\.me\/\S+|Please forward.*|Join.*|Share.*|Subscribe.*|-+|_+|\.+)$/i

export function paragraphsOf(block: string): string[] {
  return block
    .split(/\n\s*\n/)
    .map((p) => p.split('\n').map((l) => l.trim()).filter((l) => l && !NOISE.test(l)))
    .filter((p) => p.length)
    .flatMap((lines) => {
      // Arabic lines stand as their own paragraphs, shown right to left.
      const out: string[] = []
      let en: string[] = []
      for (const l of lines) {
        if (isArabicLine(l)) {
          if (en.length) out.push(tidy(en.join(' '))), (en = [])
          out.push(`‹AR›${l.trim()}`)
        } else en.push(l)
      }
      if (en.length) out.push(tidy(en.join(' ')))
      return out
    })
}


// "Majmoo 'al-Fataawa Ibn Baaz, Vol.: 15; pg. 396" or "The Permanent Committee for Scholarly Research and Ifta': Group 1: Vol. : 26: pg. 386"
export function parseCite(c: string) {
  const vol = c.match(/Vol\.?\s*:?\s*(\d+)/i)?.[1]
  const page = c.match(/\b(?:pg|pp|p)\.?\s*:?\s*(\d+(?:\s*[-–]\s*\d+)?)/i)?.[1]?.replace(/\s*[-–]\s*/, '–')
  const group = c.match(/Group\s*:?\s*(\d+)/i)?.[1]
  const committee = /Permanent Committee/i.test(c)
  const bookTitle = committee
    ? `Fatawa of the Permanent Committee for Scholarly Research and Ifta'${group ? `, Group ${group}` : ''}`
    : /Ibn Baa?z/i.test(c)
      ? "Majmoo' al-Fataawa of Imam Ibn Baz"
      : c.replace(/,?\s*Vol[\s\S]*$/i, '').trim()
  return { bookTitle, volume: vol ? Number(vol) : undefined, page: page ?? '', committee }
}
