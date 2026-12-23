// Biographies from the books (imports/staged/bios.json, made by `extract.ts bios`) fill in scholar pages, unless staff
// have written one themselves: a biography this script wrote before ends with its credit line, so it is safe to replace.
//
//   DRY_RUN=1 pnpm payload run scripts/books/bios.ts
import config from '@payload-config'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { getPayload } from 'payload'

import { IMPORTS } from './pages'

const BIO_CREDIT = /\n\nFrom [^\n]*(biograph|book)[^\n]*$/i
const dryRun = process.env.DRY_RUN === '1'
const source = [path.join(IMPORTS, 'staged', 'bios.json'), path.join(IMPORTS, 'published', 'bios.json')].find((f) => existsSync(f))
if (!source) throw new Error('No biographies: run `pnpm exec tsx scripts/books/extract.ts bios` first.')
const payload = await getPayload({ config })
for (const b of JSON.parse(readFileSync(source, 'utf8')) as { scholar: string; bio: string }[]) {
  const scholar = (await payload.find({ collection: 'scholars', where: { name: { equals: b.scholar } }, locale: 'en', depth: 0, limit: 1 })).docs[0]
  const current = scholar?.bio ?? ''
  if (current === b.bio) continue
  if (current && !BIO_CREDIT.test(current)) {
    console.log(`  biography of ${b.scholar} left as staff wrote it`)
    continue
  }
  if (!dryRun) {
    if (scholar) await payload.update({ collection: 'scholars', id: scholar.id, data: { bio: b.bio }, locale: 'en' })
    else await payload.create({ collection: 'scholars', data: { name: b.scholar, bio: b.bio }, locale: 'en' })
  }
  console.log(`  biography of ${b.scholar} ${dryRun ? 'would be ' : ''}added`)
}
process.exit(0)
