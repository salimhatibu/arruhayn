import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { MmStartForm } from '@/components/matchmaking/MmStartForm'
import { ReadinessShell } from '@/components/readiness/Shell'
import type { Locale } from '@/i18n/dictionary'
import { consentsFor, MM_TERMS } from '@/matchmaking/bank'
import { matchmakingContext } from '@/matchmaking/page-data'

type Props = { params: Promise<{ locale: Locale }> }

export const metadata: Metadata = { title: 'Matchmaking terms and consent', robots: { index: false } }

export default async function MatchmakingStart({ params }: Props) {
  const { locale } = await params
  const base = `/${locale}/guides/matchmaking`
  const ctx = await matchmakingContext()
  if (!ctx.open || !ctx.member || !ctx.passed) redirect(base)
  const gender = ctx.gender ?? 'female'
  return (
    <ReadinessShell locale={locale}>
      <p className="label">Matchmaking · Before you begin</p>
      <h1>Terms and consent</h1>
      <p className="muted">Please read these first. Nothing is collected until you agree.</p>
      {MM_TERMS.map((section) => (
        <section key={section.title} className="rd-terms">
          <h2 className="h-small">{section.title}</h2>
          <ul>
            {section.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </section>
      ))}
      <MmStartForm home={base} consents={consentsFor(gender).map(({ key, label }) => ({ key, label }))} />
    </ReadinessShell>
  )
}
