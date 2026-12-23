// Turns a Telegram Desktop export of a fatwa channel (Export chat history → HTML) into imports/staged/<slug>.json,
// the same shape the book extractor writes, so `pnpm books <slug>` checks and publishes it.
//
//   pnpm exec tsx scripts/books/telegram.ts "<export folder>" <slug> <channel username>
//
// Only posts with a question and an answer (Q: … A: …) that cite the book they come from are kept; the book,
// volume and page become the fatwa's source, followed by a link to the post.
import { existsSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { Book } from './books'
import { classify, titleFrom, type Extracted } from './extract'
import { IMPORTS } from './pages'
import { NOISE, isArabicLine, paragraphsOf, parseCite, readExport, tidy } from './telegram-common'

// "[Majmoo 'al-Fataawa Ibn Baaz, Vol.: 15; pg. 396]" or "[The Permanent Committee for Scholarly Research and
// Ifta': Group 1: Vol. : 26: pg. 386]"
const CITE = /^\[\s*((?:Majmoo|Majmu|Fatawa|Fataawa|The Permanent Committee|Permanent Committee)[^\]]*?)\s*\]\s*$/im

const [folder, slug, username] = process.argv.slice(2)
if (!folder || !slug || !username || !existsSync(folder)) {
  console.log('usage: telegram.ts "<export folder>" <slug> <channel username>')
  process.exit(1)
}
const book: Book = { slug, file: '', title: '', section: 'fiqh', question: /^\0/, answer: /^\0/ }
const fatwas: Extracted[] = []
const seen = new Set<string>()
let qa = 0
let uncited = 0
let dupes = 0
for (const post of readExport(folder)) {
  const text = post.text.replace(/\r/g, '')
  if (!/(^|\n)\s*(?:Q|Question)(?:\s*\d+)?\s*[:.\-–]/i.test(text) || !/\n\s*(?:A|Answer)(?:\s*\d+)?\s*[:.\-–]/i.test(text)) continue
  qa++
  const cite = text.match(CITE)
  if (!cite) {
    uncited++
    continue
  }
  const { bookTitle, volume, page, committee } = parseCite(cite[1])
  const body = text.replace(CITE, '').trim()
  // A post can hold more than one question and answer; a heading may come before the first question.
  const parts = body.split(/(?:^|\n)\s*(?=(?:Q|Question)(?:\s*\d+)?\s*[:.\-–]\s)/i)
  const heading = parts.length > 1 && !/\n\s*(?:A|Answer)(?:\s*\d+)?\s*[:.\-–]/i.test(parts[0]) ? parts.shift()!.trim() : ''
  parts.forEach((part, n) => {
    const split = part.split(/\n\s*(?:A|Answer)(?:\s*\d+)?\s*[:.\-–]\s*/i)
    if (split.length < 2) return
    const question = paragraphsOf(split[0].replace(/^\s*(?:Q|Question)(?:\s*\d+)?\s*[:.\-–]\s*/i, ''))
    // The channel's list of related posts after the answer is not part of it.
    const answer = paragraphsOf(split.slice(1).join('\n\nA: ').split(/\n\s*(?:\.{2,}|…)?\s*(?:Other|Related|More) posts?\b[\s\S]*$/i)[0])
    if (!question.length || !answer.length) return
    const sig = question.join(' ').toLowerCase().replace(/[^a-z]/g, '').slice(0, 160)
    if (seen.has(sig)) return void dupes++
    seen.add(sig)
    const headingLine = heading.split('\n').map((l) => l.trim()).find((l) => l && !NOISE.test(l) && !isArabicLine(l)) ?? ''
    const title = tidy(n === 0 && headingLine && headingLine.length <= 160 && !/question of (?:the )?Fatwa/i.test(headingLine) ? headingLine : titleFrom(question.filter((p) => !p.startsWith('‹')))).replace(/^\d{1,4}\s*[-.)]\s*/, '')
    const [d, m, y] = post.date.split(' ')[0].split('.')
    const f: Extracted = {
      key: `${slug}:${post.id}${parts.length > 1 ? `-${n + 1}` : ''}`,
      book: slug,
      bookTitle,
      volume,
      page,
      title,
      question,
      answer,
      scholar: committee || answer.some((p) => /^Chairman:/i.test(p)) ? 'The Permanent Committee' : 'Imam Ibn Baz',
      sources: [`Posted on the Telegram channel @${username}: https://t.me/${username}/${post.id}${y ? ` (${y}-${m}-${d})` : ''}`],
      chapter: '',
      topics: [],
    }
    f.topics = classify(f, book)
    fatwas.push(f)
  })
}
writeFileSync(path.join(IMPORTS, 'staged', `${slug}.json`), JSON.stringify(fatwas, null, 2))
console.log(`${qa} question-and-answer posts: ${fatwas.length} fatwas kept, ${uncited} without a book reference left out, ${dupes} repeats left out`)
