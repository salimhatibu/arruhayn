// Prepares a book for the site, in one command, and publishes it only when told to:
//
//   pnpm books dawah                 read the book, check it, and write a report of what would change (nothing is published)
//   pnpm books dawah --no-extract    the same from the text already published, plus imports/corrections/dawah.json
//   pnpm books dawah --publish       publish exactly what the last report showed
//
// These use the local site. For the real one, put CLOUDFLARE_ENV=admin NODE_ENV=production in front.
//
// Folders (all in imports/, which is not in git):
//   staged/       the book being prepared, its report (<book>.html) and its sample (<book>.sample.json)
//   published/    each book as last published from here; how staff edits are recognised, and where keys come from
//   published-local/  the same for the local site
//   corrections/  corrections made by hand, and (<book>.accepted.json) findings a person has settled from the page
//
// Publishing needs the sample: 5% of what would change (at least 20), picked at random, each compared with the printed page.
// Put "ok" beside each one that matches its page word for word. One mistake means the cause is fixed and the book prepared again.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { BOOKS } from './books'
import { checkBook, setAside, type Accepted, type Finding } from './check'
import { applyCorrections, type Correction } from './corrections'
import type { Extracted } from './extract'
import { assignKeys, type Published } from './keys'
import { EXTRACTED, IMPORTS } from './pages'
import { reportHtml, type Compare } from './report'

const [slug, ...flags] = process.argv.slice(2)
const publish = flags.includes('--publish')
const noExtract = flags.includes('--no-extract')
const stop = (why: string): never => {
  console.error(why)
  process.exit(1)
}
if (!slug || slug.startsWith('-') || flags.some((f) => !['--publish', '--no-extract'].includes(f))) stop('Usage: pnpm books <book> [--no-extract | --publish]')

const file = (dir: string, end = '.json') => path.join(IMPORTS, dir, `${slug}${end}`)
const load = <T>(p: string, none: T): T => (existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as T) : none)
const save = (p: string, v: unknown) => writeFileSync(p, JSON.stringify(v, null, 1))
const hashOf = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16)
const site = process.env.NODE_ENV === 'production' ? 'the live site' : 'the local site'
const run = (what: string, cmd: string, args: string[], env: Record<string, string> = {}, after = 'Nothing was published.') => {
  console.log(`\n— ${what}`)
  const r = spawnSync(cmd, args, { stdio: 'inherit', env: { ...process.env, ...env } })
  if (r.status !== 0) stop(`Stopped: "${what}" failed. ${after}`)
}
const payloadRun = (mode: 'compare' | 'publish') =>
  run(`${mode === 'compare' ? 'Comparing with' : 'Publishing to'} ${site}`, 'pnpm', ['exec', 'payload', 'run', 'scripts/books/publish.ts'], { BOOK: slug, MODE: mode, NODE_OPTIONS: '--no-deprecation' }, mode === 'publish' ? 'Prepare the book again to see what was saved and what is left.' : undefined)

for (const d of ['staged', 'published', 'corrections']) mkdirSync(path.join(IMPORTS, d), { recursive: true })
type Sample = { hash: string; site: string; check: { key: string; page: string; title: string; result: string }[] }

// The fatwas to compare with their pages. The same text always gives the same ones, so preparing it again cannot pick
// easier pages, and a list made for other changes is never accepted.
const sampleOf = (compare: Compare, hash: string) => {
  const changing = compare.items.filter((i) => i.action === 'create' || i.action === 'update')
  const size = Math.min(changing.length, Math.max(20, Math.ceil(changing.length * 0.05)))
  return [...changing].sort((a, b) => (hashOf([hash, a.key]) < hashOf([hash, b.key]) ? -1 : 1)).slice(0, size)
}

if (publish) {
  const staged = load<Extracted[] | null>(file('staged'), null)
  const sample = load<Sample | null>(file('staged', '.sample.json'), null)
  if (!staged || !sample) stop('Prepare the book first, without --publish.')
  if (sample!.hash !== hashOf(staged) || sample!.site !== site) stop('The text has changed since the last report, or the report was for another site. Prepare the book again.')
  const due = sampleOf(load<Compare>(file('staged', '.compare.json'), { slug, hash: '', items: [], missing: [] }), sample!.hash).map((i) => i.key)
  if (!due.length) stop('Nothing to publish.')
  if (due.join() !== sample!.check.map((s) => s.key).join()) stop('The sample does not match what would change. Prepare the book again.')
  const open = sample!.check.filter((s) => s.result.trim().toLowerCase() !== 'ok')
  if (open.length) stop(`The sample is not finished: ${open.length} of ${sample!.check.length} are not marked "ok" in ${path.relative(process.cwd(), file('staged', '.sample.json'))}.`)
  payloadRun('publish')
  process.exit(0)
}

// ---------------------------------------------------------------- read

const before = load<Published[]>(file('published'), [])
const book = BOOKS.find((b) => b.slug === slug)
const notes: { title: string; lines: string[] }[] = []
const findings: Finding[] = []
if (EXTRACTED !== path.join(IMPORTS, 'staged')) stop('BOOKS_DIR must not be set.')
let fatwas: Extracted[]

if (noExtract) {
  if (!before.length) stop(`Nothing published from ${slug} yet.`)
  fatwas = before.filter((f) => !f.retired)
} else if (book) {
  run('Reading the book', 'pnpm', ['exec', 'tsx', 'scripts/books/extract.ts', slug])
  // A book read page by page is taken as it was read. OCR text is repaired, and every repair is listed in the report.
  const transcribed = path.join(IMPORTS, 'transcribed', path.basename(book.file, '.pdf'))
  const byEye = existsSync(transcribed) && readdirSync(transcribed).some((f) => f.endsWith('.txt'))
  if (!byEye) run('Repairing OCR mistakes', 'pnpm', ['exec', 'tsx', 'scripts/books/refine.ts', slug])
  if (readFileSync(file('staged'), 'utf8').includes('‹IMG›')) {
    run('Reading Arabic pictures', 'pnpm', ['exec', 'tsx', 'scripts/books/ocr-arabic.ts'])
    run('Matching verses', 'pnpm', ['exec', 'tsx', 'scripts/books/match-arabic.ts', 'quran', slug])
  }
  fatwas = load<Extracted[]>(file('staged'), [])
  const place = new Map(fatwas.map((f, i) => [f.key, i]))
  const m = assignKeys(slug, before, fatwas)
  fatwas = m.fatwas
  // The reader's own notes name fatwas by position: they are given the permanent key.
  const problems = readFileSync(file('staged', '.problems.txt'), 'utf8').split('\n').filter(Boolean)
  notes.push({ title: 'Noted while reading', lines: problems.map((l) => l.replace(/^\S+?:\d+/, (k) => fatwas[place.get(k) ?? -1]?.key ?? k)) })
  const edits = byEye ? [] : load<{ key: string; from: string; to: string }[]>(file('staged', '.edits.json'), [])
  notes.push({ title: 'Changed by the automatic OCR repair', lines: edits.map((e) => `${fatwas[place.get(e.key) ?? -1]?.key ?? e.key}: ${e.from} → ${e.to}`) })
  findings.push(...[...m.unsure].map(([key, why]): Finding => ({ key, level: 'hold', rule: 'not sure which fatwa this is', detail: why })))
} else {
  // Telegram channels are read by their own scripts, which write to staged/; a post's number is its key.
  if (!existsSync(file('staged'))) stop(`No book called ${slug}. For a Telegram channel, run its script first, or use --no-extract.`)
  fatwas = load<Extracted[]>(file('staged'), [])
}

// ---------------------------------------------------------------- correct and check

const corrected = applyCorrections(fatwas, load<Correction[]>(file('corrections'), []))
fatwas = corrected.fatwas
notes.unshift({ title: 'Corrections that no longer find their text', lines: corrected.unused.map((c) => `${c.key} ${c.field}: ${c.from.join(' ').slice(0, 90)}`) })
console.log(`\n${corrected.applied} corrections applied, ${corrected.unused.length} not found`)
const checked = setAside(checkBook(fatwas, load<Record<string, string>>(path.join(IMPORTS, 'quran-imlaei.json'), {})), load<Accepted[]>(file('corrections', '.accepted.json'), []))
findings.push(...checked.findings)
notes.push({ title: 'Stopped by the check, but printed that way in the book', lines: checked.used.map((a) => `${a.key}: ${a.rule} — ${a.note}`) })
save(file('staged'), fatwas)
save(file('staged', '.held.json'), [...new Set(findings.filter((f) => f.level === 'hold').map((f) => f.key))])

// ---------------------------------------------------------------- compare and report

payloadRun('compare')
const compare = load<Compare | null>(file('staged', '.compare.json'), null)
if (!compare) throw new Error('No comparison was written.')
const hash = hashOf(fatwas)
const chosen = sampleOf(compare, hash)
// Marks already made stay, as long as the text is the same.
const old = load<Sample | null>(file('staged', '.sample.json'), null)
const marks = new Map(old?.hash === hash ? old.check.map((c) => [c.key, c.result]) : [])
save(file('staged', '.sample.json'), { hash, site, check: chosen.map((i) => ({ key: i.key, page: i.page, title: i.next.title, result: marks.get(i.key) ?? '' })) } satisfies Sample)
writeFileSync(file('staged', '.html'), reportHtml(compare, findings, notes, chosen.map((i) => i.key)))

const count = (a: string) => compare.items.filter((i) => i.action === a).length
console.log(`
${slug}, compared with ${site}: ${count('update')} to update, ${count('create')} new, ${count('held')} held back, ${count('kept')} left alone (staff changed them), ${count('same')} already right, ${compare.missing.length} not found this time.
Report: ${path.relative(process.cwd(), file('staged', '.html'))}
${chosen.length ? `To publish: compare the ${chosen.length} fatwas in ${path.relative(process.cwd(), file('staged', '.sample.json'))} with their pages, mark each "ok", then run it again with --publish.` : 'Nothing to publish.'}`)
