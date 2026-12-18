// Imports the fatwas taken from books (imports/extracted/*.json, made by scripts/books/extract.ts).
// Each fatwa is published with its scholar, its category, and the book and page it comes from,
// followed by the original sources the book cites. A fatwa that still shows a passage as a picture cut from the
// page (Arabic that could not be turned into text) is saved as a draft, for staff to check before publishing.
// Once staff have published a fatwa (it then has a reviewer), running this again leaves its status alone. Running it again updates the fatwas it imported
// before (matched by book and position) instead of adding them twice.
//
//   DRY_RUN=1 pnpm import:books                                   count what would change
//   pnpm import:books [book-slug ...]                             local dev database
//   CLOUDFLARE_ENV=admin NODE_ENV=production pnpm import:books    production
import config from '@payload-config'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { getPayload } from 'payload'

import { BOOKS } from './books/books'
import type { Extracted } from './books/extract'

const dryRun = process.env.DRY_RUN === '1'
const only = process.argv.slice(2).filter((a) => !a.startsWith('-'))
const dir = path.resolve(process.cwd(), 'imports/extracted')

const base = { format: '' as const, indent: 0, version: 1, direction: 'ltr' as const }
const text = (t: string, format = 0) => ({ type: 'text', text: t, format, style: '', mode: 'normal', detail: 0, version: 1 })

const payload = await getPayload({ config })

// Arabic passages (marked ‹IMG›page,dpi,x,y,w,h) are cut out of the book page as an image, exactly as
// printed, at twice screen resolution. Each is uploaded once; running again reuses it.
const CROP_DPI = 192
const cropDir = path.resolve(process.cwd(), 'imports/crops')
mkdirSync(cropDir, { recursive: true })
// Who put a source into English. Only translators the books or the user name are listed; the rest stay blank.
const translatorFor = (f: { book: string; bookTitle: string }): string | null => {
  if (/Majmoo|Permanent Committee|Lajnah/i.test(f.bookTitle)) return "Dar al-Ifta (daaralifta.com)"
  if (f.book === 'albani-asaalah') return "Isma'eel Alarcon"
  if (f.book === 'women') return 'Jamaal al-Din Zarabozo (Darussalam)'
  return null
}

async function cropImage(f: Extracted, marker: string): Promise<number | null> {
  const book = BOOKS.find((b) => b.slug === f.book)
  if (!book) return null
  const [page, dpi, x, y, w, h] = marker.split(',').map(Number)
  const k = CROP_DPI / dpi
  const pad = 4 * (dpi / 72)
  const filename = `book-${f.book}-p${page}-${x}-${y}.png`
  const found = await payload.find({ collection: 'media', where: { filename: { equals: filename } }, limit: 1, depth: 0 })
  if (found.docs[0]) return found.docs[0].id
  if (dryRun) return -1
  const out = path.join(cropDir, filename)
  execFileSync('pdftoppm', [
    '-r', String(CROP_DPI), '-f', String(page), '-l', String(page),
    '-x', String(Math.max(0, Math.round((x - pad) * k))), '-y', String(Math.max(0, Math.round((y - pad) * k))),
    '-W', String(Math.round((w + 2 * pad) * k)), '-H', String(Math.round((h + 2 * pad) * k)),
    '-png', '-singlefile', book.file, out.replace(/\.png$/, ''),
  ])
  const media = await payload.create({
    collection: 'media',
    data: { alt: `Arabic text as printed in ${f.bookTitle}, p. ${f.page}` },
    filePath: out,
    locale: 'en',
  })
  return media.id
}

// Paragraphs become Lexical paragraphs. A follow-up question asked inside the answer (marked ‹F›)
// is shown in bold so it reads as a new question; an Arabic passage is its image.
async function lexical(f: Extracted, paragraphs: string[]) {
  const children: Record<string, unknown>[] = []
  for (const p of paragraphs) {
    if (p.startsWith('‹IMG›')) {
      const id = await cropImage(f, p.slice(5))
      if (id) children.push({ type: 'upload', version: 3, format: '' as const, id: `${p.slice(5)}`, fields: {}, relationTo: 'media', value: id })
      continue
    }
    // An ayah, as quran.com gives it: shown right to left with its reference.
    const ayah = p.match(/^‹AYAH›([^›]+)›(.+)$/)
    if (ayah) {
      children.push({ ...base, type: 'paragraph', textFormat: 0, textStyle: '', ayah: ayah[1], children: [text(ayah[2])] })
      continue
    }
    // Arabic as printed (a hadith, a du'a): right to left, with no reference.
    if (p.startsWith('‹AR›')) {
      children.push({ ...base, type: 'paragraph', textFormat: 0, textStyle: '', ayah: '', children: [text(p.slice(4).trim())] })
      continue
    }
    children.push({
      ...base,
      type: 'paragraph',
      textFormat: 0,
      textStyle: '',
      children: [p.startsWith('‹F›') ? text(p.slice(3).trim(), 1) : text(p)],
    })
  }
  return { root: { ...base, type: 'root', children } }
}

const topicIds = new Map<string, number>()
for (const t of (await payload.find({ collection: 'topics', limit: 1000, depth: 0 })).docs) topicIds.set(t.slug, t.id)

const scholarIds = new Map<string, number>()
for (const s of (await payload.find({ collection: 'scholars', limit: 1000, depth: 0, locale: 'en' })).docs) scholarIds.set(s.name, s.id)
async function scholarId(name: string | null): Promise<number | null> {
  if (!name) return null
  const known = scholarIds.get(name)
  if (known) return known
  if (dryRun) return -1
  const created = await payload.create({ collection: 'scholars', data: { name }, locale: 'en' })
  scholarIds.set(name, created.id)
  console.log(`  + scholar ${name}`)
  return created.id
}

// Biographies from the books fill in scholar pages, unless staff have written one themselves (a
// biography this script wrote before ends with its credit line, so it is safe to replace).
const BIO_CREDIT = /\n\nFrom [^\n]*(biograph|book)[^\n]*$/i
if (!only.length || only.includes('bios')) {
  let bios: { scholar: string; bio: string }[] = []
  try {
    bios = JSON.parse(readFileSync(path.join(dir, 'bios.json'), 'utf8'))
  } catch {}
  for (const b of bios) {
    const id = await scholarId(b.scholar)
    if (!id || id < 0) continue
    const current = (await payload.findByID({ collection: 'scholars', id, locale: 'en', depth: 0 })).bio ?? ''
    if (current && !BIO_CREDIT.test(current)) {
      console.log(`  biography of ${b.scholar} left as staff wrote it`)
      continue
    }
    if (!dryRun) await payload.update({ collection: 'scholars', id, data: { bio: b.bio }, locale: 'en' })
    console.log(`  biography of ${b.scholar} ${dryRun ? 'would be ' : ''}added`)
  }
}

const files = readdirSync(dir)
  .filter((f) => f.endsWith('.json') && f !== 'bios.json')
  .filter((f) => !only.length || only.includes(f.replace(/\.json$/, '')))

let created = 0
let updated = 0
let failed = 0
let drafts = 0
let skipped = 0
const upto = new Map((process.env.UPTO ?? '').split(',').filter(Boolean).map((s) => [s.split(':')[0], +s.split(':')[1]] as [string, number]))
// Only a passage still shown as a picture, or Arabic that came out garbled, keeps a fatwa as a draft.
// ONLY=<file> imports just the fatwas whose keys are listed in that file, one per line.
const onlyKeys = process.env.ONLY ? new Set(readFileSync(process.env.ONLY, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean)) : undefined
const GARBLED = /[\uFB50-\uFDF9\uFDFB-\uFEFF]{2,}|\uFFFD/
const hasPicture = (f: Extracted) => [...f.question, ...f.answer].some((p) => /‹IMG›/.test(p) || GARBLED.test(p))
for (const file of files) {
  const fatwas: Extracted[] = JSON.parse(readFileSync(path.join(dir, file), 'utf8'))
  console.log(`${file}: ${fatwas.length} fatwas`)
  const existing = new Map<string, number>()
  const reviewed = new Set<string>()
  const found = await payload.find({
    collection: 'fatwas',
    where: { importKey: { like: `${fatwas[0]?.book}:` } },
    pagination: false,
    depth: 0,
    select: { importKey: true, reviewedBy: true },
  })
  for (const d of found.docs) {
    if (d.importKey) existing.set(d.importKey, d.id)
    if (d.importKey && d.reviewedBy) reviewed.add(d.importKey)
  }

  for (const [i, f] of fatwas.entries()) {
    // A fatwa that still shows a passage as a picture is left out (not imported, not even as a draft), and so are
    // pages past a book's limit: UPTO=fatawa-islamiyah-2:298 imports that book only up to printed page 298.
    // SKIP_EXISTING=1 leaves fatwas already in the database untouched, so an interrupted run carries on where it stopped.
    if (hasPicture(f) || +f.page > (upto.get(f.book) ?? Infinity) || (process.env.SKIP_EXISTING === '1' && existing.has(f.key)) || (onlyKeys && !onlyKeys.has(f.key))) {
      skipped++
      continue
    }
    const topics = f.topics.map((slug) => {
      const id = topicIds.get(slug)
      if (!id) throw new Error(`${f.key}: no topic "${slug}" — run pnpm seed:topics first`)
      return id
    })
    // A post from a Telegram channel with no book page has only its own sources (the reference it gives, and the post's link).
    const where = f.page || f.volume ? `${f.bookTitle}${f.volume ? `, vol. ${f.volume}` : ''}${f.page ? `, p. ${f.page}` : ''}` : null
    const translator = translatorFor(f)
    const data = {
      title: f.title.slice(0, 300),
      // The question is plain text: a picture there becomes a note for staff checking the draft.
      question: f.question.map((p) => p.replace(/‹IMG›(\d+),\S*/g, '[Arabic passage, see p. $1 of the PDF]').replace(/^‹AR›/, '').replace(/^‹AYAH›[^›]*›/, '')).join('\n\n'),
      answer: (await lexical(f, f.answer)) as never,
      topics,
      scholar: await scholarId(f.scholar),
      sources: [
        ...(where ? [{ reference: where, ...(translator ? { translator } : {}) }] : []),
        // "Text: https://link (date)" keeps the link as the source's URL.
        ...f.sources.map((reference) => {
          const m = reference.match(/^(.*?):\s*(https?:\/\/\S+)\s*(.*)$/)
          return m ? { reference: `${m[1]} ${m[3]}`.trim().slice(0, 500), url: m[2] } : { reference: reference.slice(0, 500) }
        }),
      ],
      language: 'en' as const,
      importKey: f.key,
      ...(reviewed.has(f.key) ? {} : { status: hasPicture(f) ? ('draft' as const) : ('published' as const) }),
    }
    if (!reviewed.has(f.key) && hasPicture(f)) drafts++
    const id = existing.get(f.key)
    if (dryRun) {
      if (id) updated++
      else created++
      continue
    }
    try {
      if (id) {
        await payload.update({ collection: 'fatwas', id, data, locale: 'en' })
        updated++
      } else {
        await payload.create({ collection: 'fatwas', data: { ...data, status: data.status ?? 'draft' }, locale: 'en' })
        created++
      }
    } catch (err) {
      failed++
      console.error(`  ! ${f.key}: ${err instanceof Error ? err.message : err}`)
    }
    if ((i + 1) % 50 === 0) console.log(`  ${i + 1}/${fatwas.length}`)
  }
}
console.log(`${dryRun ? 'Would create' : 'Created'} ${created}, ${dryRun ? 'would update' : 'updated'} ${updated}${failed ? `, ${failed} failed` : ''}. ${skipped} left out (a picture still in the text, or past the page limit).`)
process.exit(failed ? 1 : 0)
