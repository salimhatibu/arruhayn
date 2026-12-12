// Creates or updates the fatwa categories in scripts/fatwa-topics.ts. Existing topics are matched by
// slug and moved into place, so their fatwas stay with them. Topics not in the list are left alone.
//
//   pnpm seed:topics                                            local dev database
//   CLOUDFLARE_ENV=admin NODE_ENV=production pnpm seed:topics   production
import config from '@payload-config'
import { getPayload } from 'payload'

import { FATWA_TOPICS, type TopicSeed } from './fatwa-topics'

const payload = await getPayload({ config })
let created = 0
let updated = 0

async function upsert(t: TopicSeed, parent: number | null, order: number) {
  const found = await payload.find({ collection: 'topics', where: { slug: { equals: t.slug } }, limit: 1, depth: 0 })
  const data = { slug: t.slug, name: t.en, parent, order, searchWords: t.words ?? [] }
  let id: number
  if (found.docs[0]) {
    const existing = found.docs[0]
    // Keep search words staff already added.
    data.searchWords = [...new Set([...(existing.searchWords ?? []), ...data.searchWords])]
    id = (await payload.update({ collection: 'topics', id: existing.id, data, locale: 'en' })).id
    updated++
  } else {
    id = (await payload.create({ collection: 'topics', data, locale: 'en' })).id
    created++
  }
  await payload.update({ collection: 'topics', id, data: { name: t.ar }, locale: 'ar' })
  for (const [i, child] of (t.children ?? []).entries()) await upsert(child, id, (i + 1) * 10)
}

for (const [i, t] of FATWA_TOPICS.entries()) await upsert(t, null, (i + 1) * 10)
console.log(`Topics: ${created} created, ${updated} updated.`)
process.exit(0)
