import { isLocale } from '@/i18n/dictionary'
import { excerpt } from '@/lib/lexical'
import { getPayloadClient } from '@/lib/payload'
import { search } from '@/lib/search-index'
import { json } from '@/lib/staff'

// Published fatwas that match a question while it is being written, so the asker can find an
// existing answer before sending. Read-only, and only ever returns published fatwas.
export async function GET(request: Request) {
  const url = new URL(request.url)
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 300)
  const locale = isLocale(url.searchParams.get('locale') ?? '') ? (url.searchParams.get('locale') as 'en' | 'ar') : 'en'
  if (q.length < 12) return json({ fatwas: [] })
  const payload = await getPayloadClient()
  const hits = await search(payload, q, locale, { type: 'fatwa', limit: 5, loose: true }).catch((): never[] => [])
  if (!hits.length) return json({ fatwas: [] })
  const found = await payload.find({
    collection: 'fatwas',
    locale,
    where: { and: [{ id: { in: hits.map((h) => h.id) } }, { status: { equals: 'published' } }] },
    limit: 5,
    depth: 0,
  })
  const byId = new Map(found.docs.map((f) => [f.id, f]))
  const fatwas = hits
    .map((h) => byId.get(h.id))
    .filter((f): f is NonNullable<typeof f> => Boolean(f))
    .map((f) => ({ number: f.number, title: f.title, question: excerpt(f.question, 140) }))
  return Response.json({ fatwas }, { headers: { 'cache-control': 'public, max-age=300' } })
}
