// Compares a prepared book with the site, and publishes it. Run by pipeline.ts (pnpm books), not on its own.
import config from '@payload-config'
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { getPayload } from 'payload'

import { indexFatwa } from '@/lib/search-index'

import { changedFields, decide, fromLexical, toDoc, toLexical, type Doc, type Field } from './doc'
import type { Extracted } from './extract'
import type { Published } from './keys'
import { IMPORTS } from './pages'
import type { Compare, Item } from './report'

const slug = process.env.BOOK ?? ''
const publish = process.env.MODE === 'publish'
if (!slug) throw new Error('Run this through pnpm books.')
const file = (dir: string, end = '.json') => path.join(IMPORTS, dir, `${slug}${end}`)
const read = <T>(p: string, none: T): T => (existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as T) : none)

const staged = read<Extracted[]>(file('staged'), [])
// Each site has its own record: a test on the local site must not change what we know of the real one.
const isLive = process.env.NODE_ENV === 'production'
const records = isLive ? 'published' : 'published-local'
mkdirSync(path.join(IMPORTS, records), { recursive: true })
const record = read<Published[]>(file(records), [])
const held = new Set(read<string[]>(file('staged', '.held.json'), []))
const base = new Map(record.filter((f) => !f.retired).map((f) => [f.key, f]))

const payload = await getPayload({ config })
const topics = (await payload.find({ collection: 'topics', pagination: false, depth: 0 })).docs
const scholars = (await payload.find({ collection: 'scholars', pagination: false, depth: 0, locale: 'en' })).docs
const topicSlug = new Map(topics.map((t) => [t.id, t.slug]))
const topicId = new Map(topics.map((t) => [t.slug, t.id]))
const scholarName = new Map(scholars.map((s) => [s.id, s.name]))
const scholarId = new Map(scholars.map((s) => [s.name, s.id]))

const found = (await payload.find({ collection: 'fatwas', where: { importKey: { like: `${slug}:` } }, pagination: false, depth: 0, locale: 'en' })).docs.filter((d) => d.importKey?.startsWith(`${slug}:`))
type Live = (typeof found)[number]
const live = new Map(found.map((d) => [d.importKey!, d]))
const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number | null | undefined))
const liveDoc = (d: Live): Doc => ({
  title: d.title ?? '',
  question: d.question ?? '',
  answer: fromLexical(d.answer),
  scholar: scholarName.get(idOf(d.scholar) ?? -1) ?? null,
  topics: (d.topics ?? []).map((t) => topicSlug.get(idOf(t) ?? -1) ?? String(idOf(t))),
  sources: (d.sources ?? []).map((s) => ({ reference: s.reference ?? '', ...(s.url ? { url: s.url } : {}), ...(s.translator ? { translator: s.translator } : {}) })),
})

const items = staged.map((f): Item => {
  const next = toDoc(f)
  const d = live.get(f.key)
  const known = { key: f.key, page: f.page, next, ...(d ? { id: d.id, number: d.number ?? undefined, live: liveDoc(d) } : {}) }
  const missingTopics = f.topics.filter((t) => !topicId.has(t))
  if (missingTopics.length) return { ...known, action: 'held', write: [], kept: [], why: `no topic "${missingTopics[0]}": run pnpm seed:topics` }
  if (!d) return { ...known, action: held.has(f.key) ? 'held' : 'create', write: [], kept: [] }
  const was = base.get(f.key)
  // The local site is only for trying things out: with no record, what is there counts as ours.
  const choice = decide(was ? toDoc(was) : isLive ? undefined : known.live, known.live!, next, Boolean(d.reviewedBy))
  const why = choice.why === 'reviewed' ? 'reviewed by staff' : choice.why === 'no record' ? 'no record of what was published, so staff edits cannot be ruled out' : undefined
  const action = !choice.write.length && !choice.kept.length ? 'same' : !choice.write.length ? 'kept' : held.has(f.key) ? 'held' : 'update'
  return { ...known, action, write: choice.write, kept: choice.kept, why }
})
const here = new Set(staged.map((f) => f.key))
const retired = new Set(record.filter((f) => f.retired).map((f) => f.key))
const compare: Compare = {
  slug,
  hash: '',
  items,
  missing: found.filter((d) => !here.has(d.importKey!) && !retired.has(d.importKey!)).map((d) => ({ key: d.importKey!, number: d.number ?? undefined, title: d.title ?? '' })),
}

if (!publish) {
  writeFileSync(file('staged', '.compare.json'), JSON.stringify(compare))
  process.exit(0)
}

// Only what the report showed is written: if the site has changed since, publishing stops before it starts.
const shown = read<Compare | null>(file('staged', '.compare.json'), null)
const plan = (c: Compare) => JSON.stringify(c.items.map((i) => [i.key, i.action, i.write]))
if (!shown || plan(shown) !== plan(compare)) {
  console.error('The site has changed since the report. Prepare the book again and read the new report.')
  process.exit(1)
}

// Two publishes at once could give two fatwas one number, and overload the database (each save scans the search index).
const lock = path.join(IMPORTS, 'staged', '.publishing')
try {
  closeSync(openSync(lock, 'wx'))
} catch {
  console.error(`Another publish is running. If it is not, delete ${lock}.`)
  process.exit(1)
}

const prepared = new Map(staged.map((f) => [f.key, f]))
const recordOf = new Map(record.map((f) => [f.key, f]))
const saveRecord = () => writeFileSync(file(records), JSON.stringify([...recordOf.values()], null, 1))
async function values(next: Doc, fields: Field[]) {
  const data: Record<string, unknown> = {}
  for (const f of fields) {
    if (f === 'answer') data.answer = toLexical(next.answer)
    else if (f === 'topics') data.topics = next.topics.map((t) => topicId.get(t))
    else if (f === 'scholar') {
      let id = next.scholar ? scholarId.get(next.scholar) : null
      if (next.scholar && !id) {
        id = (await payload.create({ collection: 'scholars', data: { name: next.scholar }, locale: 'en' })).id
        scholarId.set(next.scholar, id)
        console.log(`  + scholar ${next.scholar}`)
      }
      data.scholar = id
    } else data[f] = next[f]
  }
  return data
}

let updated = 0
let created = 0
let failed = 0
try {
  for (const i of items) {
    const f = prepared.get(i.key)!
    if (i.action === 'same') {
      // Already right on the site but not in the record: an earlier run was cut off after saving it. Finish what it left.
      const was = recordOf.get(i.key)
      if (!was || changedFields(toDoc(was), i.next).length) {
        await indexFatwa(payload, i.id!)
        recordOf.set(i.key, f)
        saveRecord()
      }
      continue
    }
    if (i.action !== 'create' && i.action !== 'update') continue
    try {
      if (i.action === 'update') {
        await payload.update({ collection: 'fatwas', id: i.id!, data: (await values(i.next, i.write)) as never, locale: 'en' })
        updated++
      } else {
        const data = { ...(await values(i.next, ['title', 'question', 'answer', 'scholar', 'topics', 'sources'])), language: 'en', importKey: i.key, status: 'published' }
        await payload.create({ collection: 'fatwas', data: data as never, locale: 'en' })
        created++
      }
      // What staff changed keeps its old record, so it is still recognised as theirs next time.
      const was = recordOf.get(i.key)
      const now = { ...f }
      for (const k of was ? i.kept : []) {
        if (k === 'sources') Object.assign(now, { sources: was!.sources, page: was!.page, volume: was!.volume, bookTitle: was!.bookTitle })
        else Object.assign(now, { [k]: was![k] })
      }
      recordOf.set(i.key, now)
      saveRecord()
    } catch (err) {
      failed++
      console.error(`  ! ${i.key}: ${err instanceof Error ? err.message.slice(0, 300) : err}`)
      // The first failure is likely to be every failure (this happened when the database and the code did not match).
      if (failed >= 3 && !updated && !created) break
    }
  }
} finally {
  rmSync(lock, { force: true })
}
console.log(`Updated ${updated}, created ${created}, ${failed} failed.`)
process.exit(failed ? 1 : 0)
