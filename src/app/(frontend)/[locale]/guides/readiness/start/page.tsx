import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { ReadinessShell } from '@/components/readiness/Shell'
import { StartForm } from '@/components/readiness/StartForm'
import type { Locale } from '@/i18n/dictionary'
import { TERMS } from '@/readiness/consent'
import { readinessContext } from '@/readiness/page-data'

type Props = { params: Promise<{ locale: Locale }> }

export const metadata: Metadata = { title: 'Terms and consent', robots: { index: false } }

export default async function ReadinessStart({ params }: Props) {
  const { locale } = await params
  const base = `/${locale}/guides/readiness`
  const ctx = await readinessContext()
  if (!ctx.open || !ctx.member) redirect(base)
  const m = ctx.member
  return (
    <ReadinessShell locale={locale}>
      <p className="label">Marriage readiness · Before you begin</p>
      <h1>Terms and consent</h1>
      <p className="muted">Please read these before the first question. Nothing is collected until you agree.</p>
      {TERMS.map((section) => (
        <section key={section.title} className="rd-terms">
          <h2 className="h-small">{section.title}</h2>
          <ul>
            {section.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </section>
      ))}
      {ctx.settings.methodology ? (
        <section className="rd-terms">
          <h2 className="h-small">Methodology</h2>
          <p style={{ whiteSpace: 'pre-line' }}>{ctx.settings.methodology}</p>
        </section>
      ) : null}
      <StartForm
        locale={locale}
        gender={(m.gender as 'female' | 'male' | null) ?? null}
        initial={{
          fullName: m.fullName ?? '',
          dateOfBirth: m.dateOfBirth ? m.dateOfBirth.slice(0, 10) : '',
          country: m.country ?? '',
          city: m.city ?? '',
        }}
      />
    </ReadinessShell>
  )
}
