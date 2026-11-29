import type { Metadata } from 'next'
import Link from 'next/link'

import { AccountActions } from '@/components/readiness/Actions'
import { AuthPanel } from '@/components/readiness/AuthPanel'
import { ReadinessShell } from '@/components/readiness/Shell'
import { t, type Locale } from '@/i18n/dictionary'
import { emailConfigured } from '@/lib/email'
import { turnstileSiteKey } from '@/lib/turnstile'
import { itemsFor, MODULES } from '@/readiness/bank'
import { readinessContext } from '@/readiness/page-data'
import { isUnlocked } from '@/readiness/rules'

type Props = { params: Promise<{ locale: Locale }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return { title: t(locale).guides.readinessTitle, robots: { index: true } }
}

const STATUS_TEXT: Record<string, string> = {
  started: 'Not started yet',
  'in-progress': 'In progress',
  'awaiting-review': 'All modules submitted. The facilitator is reviewing your answers.',
  'awaiting-decision': 'Reviewed. The facilitator will now make the final decision.',
  passed: 'Passed. You are prepared for marriage, and may now join matchmaking.',
  'not-yet': 'Not yet. Your report has a learning plan and your retake date.',
}

export default async function ReadinessHome({ params }: Props) {
  const { locale } = await params
  const ctx = await readinessContext()
  const base = `/${locale}/guides/readiness`

  const intro = (
    <>
      <p className="label">Guides · Marriage readiness</p>
      <h1>Are you ready for marriage?</h1>
      <p className="lede">
        A private programme in ten modules, for men and women, based on the Project Ruhayn stages and a library of books on
        marriage. You answer, the answers are corrected with their evidence, and a facilitator reviews your reflections. At the
        end you get a readiness report.
      </p>
    </>
  )

  if (!ctx.open) {
    return (
      <ReadinessShell locale={locale}>
        {intro}
        <p className="notice">The programme is being prepared and is not open yet. Please check back soon, in shaa Allah.</p>
      </ReadinessShell>
    )
  }

  if (!ctx.member) {
    return (
      <ReadinessShell locale={locale}>
        {intro}
        <ul className="rd-points">
          <li>About 3 to 5 hours in total. You can save and come back at any time.</li>
          <li>Each module opens when the one before it is submitted and its corrections are read.</li>
          <li>Questions that need reflection have a minimum number of words. Length earns no extra marks; honesty and detail do.</li>
          <li>Only you and the facilitators ever see your answers.</li>
          <li>Passing the programme is required before joining matchmaking, which opens later.</li>
        </ul>
        <AuthPanel locale={locale} siteKey={turnstileSiteKey()} canReset={emailConfigured()} />
      </ReadinessShell>
    )
  }

  if (!ctx.started) {
    return (
      <ReadinessShell locale={locale}>
        {intro}
        <p className="notice">
          Assalamu alaykum, {ctx.member.displayName}. Before the first question, please read and accept the terms.
        </p>
        <p style={{ marginTop: '1rem' }}>
          <Link className="btn" href={`${base}/start`}>
            Read the terms and begin
          </Link>
        </p>
        <div style={{ marginTop: '2rem' }}>
          <AccountActions home={base} />
        </div>
      </ReadinessShell>
    )
  }

  const done = MODULES.filter((m) => ctx.states[m.id] && ctx.states[m.id].status !== 'draft' && ctx.states[m.id].acknowledged).length
  const status = ctx.member.status ?? 'started'
  return (
    <ReadinessShell locale={locale}>
      <p className="label">Guides · Marriage readiness</p>
      <h1>Your readiness programme</h1>
      <p className="muted">
        {ctx.member.displayName} · {ctx.gender === 'female' ? 'Women’s questions' : 'Men’s questions'}
      </p>
      <div className="rd-overview">
        <div className="rd-overview-num">
          <strong>{done}</strong>
          <span>of {MODULES.length} modules done</span>
        </div>
        <div className="rd-overview-bar">
          <div className="rd-progress" role="progressbar" aria-valuemin={0} aria-valuemax={MODULES.length} aria-valuenow={done} aria-label="Modules done">
            <span style={{ width: `${(done / MODULES.length) * 100}%` }} />
          </div>
          <p className="muted small">{STATUS_TEXT[status]}</p>
        </div>
      </div>

      <ol className="rd-modules">
        {MODULES.map((m, i) => {
          const s = ctx.states[m.id]
          const unlocked = isUnlocked(m.id, ctx.states)
          const state = !s || s.status === 'draft' ? (unlocked ? (s ? 'Draft saved' : 'Open') : 'Locked') : s.acknowledged ? 'Done' : 'Corrections to read'
          const key = state.split(' ')[0].toLowerCase()
          const href = `${base}/${m.id.toLowerCase()}`
          const count = itemsFor(m, ctx.gender ?? 'female').length
          return (
            <li key={m.id} className={`rd-module is-${key}`}>
              <span className="rd-module-badge" aria-hidden="true">
                {key === 'done' ? '✓' : i + 1}
              </span>
              <div className="rd-module-body">
                {unlocked ? (
                  <Link href={href} className="title">
                    {m.title}
                  </Link>
                ) : (
                  <span className="title">{m.title}</span>
                )}
                <span className="rd-module-meta">{count} questions</span>
              </div>
              <span className={`rd-pill rd-pill-${key}`}>{state}</span>
            </li>
          )
        })}
      </ol>

      <p style={{ marginTop: '1.5rem' }} className="rd-actions">
        <Link className="btn secondary" href={`${base}/report`}>
          View my readiness report
        </Link>
        {status === 'passed' ? (
          <Link className="btn" href={`/${locale}/guides/matchmaking`}>
            Go to matchmaking
          </Link>
        ) : null}
      </p>

      <section style={{ marginTop: '3rem' }}>
        <h2 className="h-small">Your account</h2>
        <AccountActions home={base} />
      </section>
    </ReadinessShell>
  )
}
