// Deletes every fatwa imported from the given books (by importKey prefix), so a fresh import replaces them.
//   pnpm payload run scripts/delete-imported.ts fatawa-islamiyah-1 telegram-majmoof      (CONFIRM=1 to delete)
import config from '@payload-config'
import { getPayload } from 'payload'

const books = process.argv.slice(2).filter((a) => !a.startsWith('-'))
const confirm = process.env.CONFIRM === '1'
const payload = await getPayload({ config })

for (const book of books) {
  const found = await payload.find({
    collection: 'fatwas',
    where: { importKey: { like: `${book}:` } },
    pagination: false,
    depth: 0,
    select: { importKey: true },
  })
  const docs = found.docs.filter((d) => d.importKey?.startsWith(`${book}:`))
  console.log(`${book}: ${docs.length} imported fatwas${confirm ? ', deleting' : ' (dry run)'}`)
  if (!confirm) continue
  for (const d of docs) await payload.delete({ collection: 'fatwas', id: d.id })
}
process.exit(0)
