// Fatwas from Telegram channels whose posts do not cite a book: a question and its answer, with the scholar
// named in the post itself. The post's link is the source. Writes imports/extracted/<slug>.json for `pnpm import:books`.
//
//   [SKIP_FROM=<slug>] [REF_ONLY=1] [EXCLUDE=<post ids>] pnpm exec tsx scripts/books/telegram-uncited.ts "<export folder>" <slug> <channel username> "<channel title>" [default scholar]
//
// A post is kept only when it holds a question and an answer, and the scholar who answered can be told from it
// (or the channel is one scholar's own and a default is given). The rest are listed so they can be checked by hand.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { Book } from './books'
import { classify, titleFrom, type Extracted } from './extract'
import { IMPORTS } from './pages'
import { canonicalScholar, knownScholar } from './scholars'
import { NOISE, isArabicLine, paragraphsOf, parseCite, readExport, tidy } from './telegram-common'

const [folder, slug, username, channelTitle, fallback] = process.argv.slice(2)
if (!folder || !slug || !username || !channelTitle || !existsSync(folder)) {
  console.log('usage: telegram-uncited.ts "<export folder>" <slug> <channel username> "<channel title>" [default scholar]')
  process.exit(1)
}

// A question starts with "Q:", "Question 3:", "Questioner:", "السؤال:" or follows "Shaykh X was asked:".
const Q_LINE = /^[ \t]*(?:Q|Question|Questioner|The questioner(?: says)?|السؤال)[ \t]*(?:#?\d+)?[ \t]*[:.\-–][ \t]*/im
const A_LINE = /\n[ \t]*(?:Answer(?:ed)?(?: by [^\n:]{3,90})?|Shaykh's answer|Response|Reply|الجواب|A\d?|(?:Ash-)?Sh(?:aykh|aikh|eikh)\b[^\n:]{2,90}(?=:[ \t]*\n)|(?:(?:So |And )?(?:He|The Shaykh|Shaykh|Ash-Shaykh|Imam|Imaam)\b[^\n:]{0,90}?\b(?:answered|replied|responded|said)))[ \t]*[:.\-–]+[ \t]*(?:\n\s*)?(?=\S)/i
const ASKED = /((?:Shaykh|Shaikh|Sheikh|Imam|Imaam|Al-?['‘]?Allaamah)\b[^\n]{2,90}?)\s+was asked(?:\s+the following question|\s+(?:about|regarding|concerning)\b)?\s*[:,.\-–]?\s*/i

// "Shaykh Saalih al-Fawzaan (hafidhahullah)", "#Answered_by: #shaykh_Ahmad_Al_Umaree", "Shaykh's answer: Abu Ibrahim ..."
// A closing reference such as "[Shaikh ibn Jibreen, Islamic Fatawa Regarding Women]" or "[Majmoo' al-Fataawa Ibn Baaz, vol. 9, pg. 439]".
const CLOSING_REF = /\s*\[([^\[\]\n]{6,200})\][\s.…]*(?:@\w+[\s.]*)?$/

// `around` is the heading, question and the post's last lines: names inside the answer are usually narrators.
function scholarIn(text: string, around: string): string | null {
  const ref = text.match(CLOSING_REF)?.[1]
  // A Committee fatwa lists its members after the book ("Fatawa al-Lajnah al-Daa'imah, 17/25, Shaykh Ibn Baaz, ..."): it is the Committee's.
  if (ref && /lajnah|permanent committee/i.test(ref)) return 'The Permanent Committee'
  if (ref && knownScholar(ref)) return knownScholar(ref)
  // REF_ONLY=1: in a channel whose long fatwas run over several posts, names in the text are narrators.
  if (process.env.REF_ONLY) return null
  const tag = text.match(/#?Answered_by:?\s*#?(?:shaykh_|sheikh_)?([A-Za-z_'‘’-]{3,60})/i)
  const names = [
    tag && `Shaykh ${tag[1].replace(/_/g, ' ')}`,
    around.split('\n\u0000')[0].match(ASKED)?.[1],
    text.match(/\bAnswer(?:ed)? by\s+([^\n:]{3,80})/i)?.[1],
    text.match(/Shaykh's answer:\s*([^\n.]{3,60})/i)?.[1],
    ...[...around.matchAll(/\b(?:Shaykh|Shaikh|Sheikh|Imam|Al-?['‘]?Allaamah)\b[ ,]+(?:al-?['‘]?Allaamah[ ,]+)?([A-Z‘'ʿ][^\n()\[\]:;"“”«]{2,60}?)(?=\s*(?:\(|\[|was asked|said|says|answered|replied|حفظه|رحمه|may Allaa?h|\s-\s|,|\.|:|$))/gm)].map((m) => `Shaykh ${m[1]}`),
  ].filter((x): x is string => Boolean(x))
  for (const n of names) {
    const clean = n.normalize('NFD').replace(/\p{M}/gu, '')
      .replace(/\s*\((?:may|rahim|hafi|رحمه|حفظه)[^)]*\)?/gi, '')
      .replace(/\s*(?:رحمه|حفظه)\S*.*$/, '')
      .replace(/\s*-\s*may .*$/i, '')
      .replace(/\s+(?:hafi?dh?ahu?(?:llaa?h)?|rahimahu?(?:llaa?h)?|responds|answers|says)\b.*$/i, '')
      .trim()
    const known = knownScholar(clean)
    if (known) return known
    const canon = canonicalScholar(clean.replace(/^Imaam\b/i, 'Imam'))
    // A name, not a word that happens to follow "Shaykh" ("Shaykh said", "Shaykh's").
    if (canon && /^(?:Shaykh|Imam|The) (?:ibn |al-|abu |abul )?[A-Z‘'ʿ][\w‘'ʿ-]+(?: [\w‘'ʿ-]+){0,6}$/i.test(canon) && !/^Shaykh (?:The|He|His|And|Of|Is|Was|In|Our|This|Shaykh|Al-?Islam)\b/i.test(canon))
      return canon
  }
  return null
}

const book: Book = { slug, file: '', title: '', section: 'fiqh', question: /^\0/, answer: /^\0/ }
const fatwas: Extracted[] = []
const unplaced: string[] = []
const seen = new Set<string>()
let candidates = 0

// SKIP_FROM=<slug>: leave out posts already taken from this channel by telegram.ts (those citing a book).
const already = new Set<number>()
if (process.env.SKIP_FROM) {
  const done = JSON.parse(readFileSync(path.join(IMPORTS, 'extracted', `${process.env.SKIP_FROM}.json`), 'utf8')) as Extracted[]
  for (const f of done) {
    already.add(Number(f.key.split(':')[1].split('-')[0]))
    seen.add(f.question.join(' ').toLowerCase().replace(/[^a-z]/g, '').slice(0, 160))
  }
}

// EXCLUDE=1,2,3: posts read and left out by hand (a story about a scholar, or a fatwa wrapped in the channel's own comments).
const excluded = new Set((process.env.EXCLUDE ?? '').split(',').filter(Boolean).map(Number))

for (const post of readExport(folder)) {
  if (already.has(post.id) || excluded.has(post.id)) continue
  const text = post.text.replace(/\r/g, '').replace(/[\u00a0\u202f\u2009]/g, ' ')
  let head = ''
  let q = ''
  let a = ''
  let mark = ''
  const qm = text.match(Q_LINE)
  const asked = text.match(ASKED)
  if (qm && qm.index !== undefined) {
    head = text.slice(0, qm.index)
    const rest = text.slice(qm.index + qm[0].length)
    const am = rest.match(A_LINE)
    if (!am || am.index === undefined) continue
    q = rest.slice(0, am.index)
    a = rest.slice(am.index + am[0].length)
    mark = am[0]
  } else if (asked && asked.index !== undefined) {
    head = text.slice(0, asked.index)
    const rest = text.slice(asked.index + asked[0].length)
    const am = rest.match(A_LINE)
    if (!am || am.index === undefined) continue
    q = rest.slice(0, am.index)
    a = rest.slice(am.index + am[0].length)
    mark = `${asked[0]}\n${am[0]}`
  } else continue
  candidates++
  const question = paragraphsOf(q)
  // The channel's links, hashtags and lists of related posts after the answer are not part of it.
  // "Source:" followed by a link on the next line: the link is the source, not part of the answer.
  const srcLink = a.match(/\n[ \t]*Source:?[ \t]*\n?[ \t]*(https?:\/\/(?!t\.me\/)\S+)/i)
  if (srcLink?.index !== undefined) a = a.slice(0, srcLink.index)
  const ref = srcLink?.[1] ?? a.match(CLOSING_REF)?.[1]?.replace(/^(?:End quote from|Source:)\s*/i, '')
  if (ref && !srcLink) a = a.replace(CLOSING_REF, '')
  let answer = paragraphsOf(a.split(/\n\s*(?:\.{2,}|…)?\s*(?:Other|Related|More) posts?\b[\s\S]*$/i)[0]).filter((p) => !/^(?:#\S+\s*)+$/.test(p))
  // The channel's sign-offs at the end: "Source:" with its link removed, "Related benefit ⤵️", join banners.
  while (answer.length > 1 && /^(?:Source:?|(?:Related|Additional) benefits?\W*|.*Click to Join.*|[━┏┓┗┛彡▶️◀\s]+)$/i.test(answer.at(-1)!)) answer.pop()
  if (!question.length || !answer.length) continue
  // A story told about a scholar ("was asked about an issue, and he said: ...") rather than a question put to him.
  if (/\b(?:he|she) said\b/i.test(question[0]) && !/\?/.test(question.join(' '))) continue
  // A fatwa cut off here and carried on in the next post is not taken whole, so it is left out.
  if (!ref && !/\b(?:and others|etc)\W*$/i.test(answer.at(-1)!) && /(?:continued(?: below| in (?:the )?next)?|to be continued)\W*$|(?:\.{3}|…)\s*$/i.test(answer.at(-1)!)) {
    unplaced.push(`${post.id}: (continues in another post)`)
    continue
  }
  const scholar = scholarIn(text, `${head}\n${q}\n${mark}\n${a.slice(0, 200)}\n\u0000${text.slice(-300)}`) ?? (fallback || null)
  const headingLine =
    head
      .split('\n')
      .map((l) => l.trim().replace(/^#\S*\s*/, ''))
      .find((l) => l.length > 8 && !NOISE.test(l) && !isArabicLine(l) && !/^(?:بســ|Bismillah|Shaykh|Shaikh|Question\s*#?\d*\W*$|Answered_by)/i.test(l) && !/\bAnswer\b|:$/i.test(l)) ?? ''
  const title = tidy(headingLine && headingLine.length <= 160 ? headingLine : titleFrom(question.filter((p) => !p.startsWith('‹'))))
  if (!scholar) {
    unplaced.push(`${post.id}: ${title.slice(0, 90)}`)
    continue
  }
  const sig = question.join(' ').toLowerCase().replace(/[^a-z]/g, '').slice(0, 160)
  if (seen.has(sig)) continue
  seen.add(sig)
  const [d, m, y] = post.date.split(' ')[0].split('.')
  const cited = ref && /\b(?:Vol|pg|pp|Page|Part)\b/i.test(ref) && /Majmoo|Majmu|Permanent Committee/i.test(ref) && !/Nu?oo?r/i.test(ref) ? parseCite(ref) : null
  const f: Extracted = {
    key: `${slug}:${post.id}`,
    book: slug,
    bookTitle: cited?.bookTitle ?? channelTitle,
    volume: cited?.volume,
    title,
    question,
    answer,
    scholar,
    page: cited?.page ?? '',
    sources: [...(ref ? [tidy(ref)] : []), `Posted on the Telegram channel @${username}: https://t.me/${username}/${post.id}${y ? ` (${y}-${m}-${d})` : ''}`],
    chapter: '',
    topics: [],
  }
  f.topics = classify(f, book)
  fatwas.push(f)
}
writeFileSync(path.join(IMPORTS, 'extracted', `${slug}.json`), JSON.stringify(fatwas, null, 2))
const by: Record<string, number> = {}
for (const f of fatwas) by[f.scholar!] = (by[f.scholar!] ?? 0) + 1
console.log(`${candidates} question-and-answer posts: ${fatwas.length} kept. Scholars: ${JSON.stringify(by)}`)
if (unplaced.length) console.log(`${unplaced.length} with no scholar named, left out:\n  ${unplaced.join('\n  ')}`)
