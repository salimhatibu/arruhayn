import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { t, type Locale } from '@/i18n/dictionary'
import { formatDate } from '@/lib/format'
import { getPayloadClient } from '@/lib/payload'

// A question's private page, opened only by the long random link the asker was given. It shows
// where the question is and, once answered, links to the answer. Never indexed or cached.

type Props = { params: Promise<{ locale: Locale; id: string }> }

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return { title: t(locale).track.title, robots: { index: false, follow: false }, referrer: 'no-referrer' }
}

const STEPS = ['new', 'drafting', 'answered'] as const

export default async function TrackQuestion({ params }: Props) {
  const { locale, id } = await params
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(id)) notFound()
  const payload = await getPayloadClient()
  const found = await payload.find({
    collection: 'questions',
    where: { trackingId: { equals: id } },
    limit: 1,
    depth: 1,
    overrideAccess: true,
  })
  const q = found.docs[0]
  if (!q) notFound()
  const d = t(locale)

  // How many questions from the Ask form are still waiting and were sent earlier.
  const ahead =
    q.status === 'new' || q.status === 'drafting'
      ? (
          await payload.count({
            collection: 'questions',
            where: {
              and: [
                { status: { in: ['new', 'drafting'] } },
                { createdAt: { less_than: q.createdAt } },
                { trackingId: { exists: true } },
              ],
            },
            overrideAccess: true,
          })
        ).totalDocs
      : null
  const fatwa = typeof q.linkedFatwa === 'object' && q.linkedFatwa?.status === 'published' ? q.linkedFatwa : null
  // Answered ticks every step; otherwise the current one is marked.
  const reached = q.status === 'answered' ? STEPS.length : STEPS.indexOf(q.status as (typeof STEPS)[number])

  return (
    <div className="wrap reading">
      <p className="section-kicker">{d.ask.title}</p>
      <h1>{d.track.title}</h1>
      <section className="question-box" aria-label={d.question}>
        <p className="small muted" style={{ margin: 0 }}>
          {d.track.sentOn} {formatDate(q.createdAt, locale)}
        </p>
        <div className="prose" dir="auto">
          {q.question.split(/\n{2,}/).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      </section>

      {q.status === 'declined' ? (
        <p className="notice">{d.track.declined}</p>
      ) : (
        <ol className="track-steps" aria-label={d.track.title}>
          {STEPS.map((step, i) => (
            <li key={step} className={i < reached ? 'done' : i === reached ? 'current' : undefined} aria-current={i === reached ? 'step' : undefined}>
              {d.track.status[step]}
            </li>
          ))}
        </ol>
      )}

      {ahead !== null ? <p>{d.track.ahead(ahead)}</p> : null}
      {q.status === 'answered' ? (
        fatwa ? (
          <p>
            <Link className="btn" href={`/${locale}/fatwas/${fatwa.number}`}>
              {d.track.readAnswer}
            </Link>
          </p>
        ) : (
          <p className="notice">{d.track.answeredPrivately}</p>
        )
      ) : null}

      <p className="small muted" style={{ marginTop: '2rem' }}>
        {d.track.private}
      </p>
      <p>
        <Link href={`/${locale}/ask`}>{d.track.askAnother}</Link>
      </p>
    </div>
  )
}
