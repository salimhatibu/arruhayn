import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { ReadinessShell } from '@/components/readiness/Shell'
import { RecommendedBooks } from '@/components/site/RecommendedBooks'
import type { Locale } from '@/i18n/dictionary'
import { getPayloadClient } from '@/lib/payload'
import { DIMENSIONS, pick, READINGS, type Dimension } from '@/readiness/bank'
import { readinessContext } from '@/readiness/page-data'
import { dimensionScores, eligibility, gateResults, PASS_DEFAULTS, type GateStatus } from '@/readiness/rules'
import { canRetake } from '@/readiness/server'

type Props = { params: Promise<{ locale: Locale }> }

export const metadata: Metadata = { title: 'My readiness report', robots: { index: false } }

const GATE_TEXT: Record<GateStatus, string> = {
  known: 'Known',
  corrected: 'Corrected on the second attempt',
  outstanding: 'Still to learn',
  'not-answered': 'Not answered yet',
}

const formatDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

export default async function ReadinessReport({ params }: Props) {
  const { locale } = await params
  const base = `/${locale}/guides/readiness`
  const ctx = await readinessContext()
  if (!ctx.open || !ctx.member) redirect(base)
  if (!ctx.started || !ctx.gender) redirect(`${base}/start`)
  const gender = ctx.gender
  const m = ctx.member
  const settings = await (await getPayloadClient()).findGlobal({ slug: 'site-settings', locale, depth: 0 })

  const views = ctx.rules.views ?? {}
  const scores = dimensionScores(gender, ctx.states, views)
  const result = eligibility(gender, ctx.states, ctx.rules)
  const gates = gateResults(gender, ctx.states, views)
  const passDimension = ctx.rules.passDimension ?? PASS_DEFAULTS.passDimension
  const dims = Object.keys(DIMENSIONS) as Dimension[]
  const strengths = dims.filter((d) => (scores[d].pct ?? 0) >= 80)
  const areas = dims.filter((d) => scores[d].pct !== null && scores[d].pct! < Math.max(passDimension, 70))

  let verdict: string
  if (m.status === 'passed') verdict = 'Passed. You are prepared for marriage, and may apply to matchmaking when it opens.'
  else if (m.status === 'not-yet')
    verdict = `Not yet. Work through the learning plan below.${m.retakeAfter ? ` You can redo modules from ${formatDate(m.retakeAfter)}.` : ''}`
  else if (!result.complete) verdict = 'In progress. This report fills in as you submit modules and the facilitator reviews them.'
  else if (!result.reviewed) verdict = 'All modules submitted. The facilitator is reviewing your answers.'
  else verdict = 'Reviewed. The facilitator will now make the final decision.'

  return (
    <ReadinessShell locale={locale}>
      <p className="label">Marriage readiness · Report</p>
      <h1>Your readiness report</h1>
      <p className="notice">{verdict}</p>

      <section className="rd-terms">
        <h2 className="h-small">Scores</h2>
        <dl className="rd-totals">
          <div>
            <dt>Overall</dt>
            <dd>{result.overall ?? '–'}</dd>
          </div>
          <div>
            <dt>Knowledge check</dt>
            <dd>{result.knowledge === null ? '–' : `${result.knowledge}%`}</dd>
          </div>
        </dl>
        <ul className="rd-bars">
          {dims.map((d) => {
            const s = scores[d]
            return (
              <li key={d}>
                <span className="rd-bar-label">{DIMENSIONS[d]}</span>
                <span className="rd-bar" aria-hidden="true">
                  <span style={{ width: `${s.pct ?? 0}%` }} className={s.pct !== null && s.pct < passDimension ? 'is-low' : ''} />
                </span>
                <span className="rd-bar-value">
                  {s.pct === null ? '–' : s.pct}
                  {s.pending ? <span className="muted small"> ({s.pending} to review)</span> : null}
                </span>
              </li>
            )
          })}
        </ul>
        <p className="muted small">
          Scores come from the knowledge questions and the facilitator’s review of your reflections. Preference answers are not
          scored.
        </p>
      </section>

      <section className="rd-terms">
        <h2 className="h-small">Core questions</h2>
        <ul>
          {gates.map((g) => (
            <li key={g.id}>
              <strong>{GATE_TEXT[g.status]}:</strong> {g.text}
            </li>
          ))}
        </ul>
      </section>

      {strengths.length ? (
        <section className="rd-terms">
          <h2 className="h-small">Strengths</h2>
          <ul>
            {strengths.map((d) => (
              <li key={d}>{DIMENSIONS[d]}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {areas.length ? (
        <section className="rd-terms">
          <h2 className="h-small">Learning plan</h2>
          {areas.map((d) => (
            <div key={d} style={{ marginBottom: '1rem' }}>
              <p style={{ marginBottom: '0.25rem' }}>
                <strong>{DIMENSIONS[d]}</strong> ({scores[d].pct})
              </p>
              <ul>
                {(pick(READINGS[d], gender) ?? []).map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ) : null}

      {result.reasons.length && m.status !== 'passed' ? (
        <section className="rd-terms">
          <h2 className="h-small">Still needed to pass</h2>
          <ul>
            {result.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {m.facilitatorNote ? (
        <section className="rd-terms">
          <h2 className="h-small">From the facilitator</h2>
          <p style={{ whiteSpace: 'pre-line' }}>{m.facilitatorNote}</p>
        </section>
      ) : null}

      {canRetake(m) ? (
        <p className="muted">You can now redo any module. Open it from your programme and choose “Redo this module”.</p>
      ) : null}

      <RecommendedBooks items={settings.readinessBooks} locale={locale} />

      <p style={{ marginTop: '2rem' }}>
        <Link href={base}>Back to your programme</Link>
      </p>
    </ReadinessShell>
  )
}
