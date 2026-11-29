import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'

import { Acknowledge, Reanswer } from '@/components/readiness/Actions'
import { ModuleForm } from '@/components/readiness/ModuleForm'
import { ReadinessShell } from '@/components/readiness/Shell'
import type { Locale } from '@/i18n/dictionary'
import { clientItem, itemsFor, MODULES, moduleById, moduleIndex, type ResolvedItem } from '@/readiness/bank'
import { readinessContext } from '@/readiness/page-data'
import { answerText, correctAnswers, isUnlocked, knowledgeResult, type Answers } from '@/readiness/rules'
import { canRetake } from '@/readiness/server'

type Props = {
  params: Promise<{ locale: Locale; module: string }>
  searchParams: Promise<{ retake?: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { module: id } = await params
  const m = moduleById(id.toUpperCase())
  return { title: m ? `${m.id} · ${m.title}` : 'Marriage readiness', robots: { index: false } }
}

const EXPLAIN_LABEL = { ruling: 'The ruling', difference: 'Where the scholars differ', advice: 'Advice' } as const

export default async function ReadinessModule({ params, searchParams }: Props) {
  const { locale, module: param } = await params
  const { retake } = await searchParams
  const base = `/${locale}/guides/readiness`
  const mod = moduleById(param.toUpperCase())
  if (!mod || param !== param.toLowerCase()) notFound()

  const ctx = await readinessContext()
  if (!ctx.open || !ctx.member) redirect(base)
  if (!ctx.started || !ctx.gender) redirect(`${base}/start`)
  const gender = ctx.gender

  const index = moduleIndex(mod.id)
  const next = MODULES[index + 1]
  const nextHref = next ? `${base}/${next.id.toLowerCase()}` : `${base}/report`
  const header = (
    <>
      <p className="label">
        Marriage readiness · Module {index + 1} of {MODULES.length}
      </p>
      <h1>{mod.title}</h1>
    </>
  )

  if (!isUnlocked(mod.id, ctx.states)) {
    return (
      <ReadinessShell locale={locale}>
        {header}
        <p className="notice">This module opens when the one before it is submitted and its corrections are read.</p>
        <p>
          <Link href={base}>Back to your programme</Link>
        </p>
      </ReadinessShell>
    )
  }

  const doc = ctx.docs[mod.id]
  const state = ctx.states[mod.id]
  const retaking = Boolean(state && state.status !== 'draft' && canRetake(ctx.member) && retake === '1')

  // Not yet submitted, or being redone after a "Not yet" decision.
  if (!state || state.status === 'draft' || retaking) {
    return (
      <ReadinessShell locale={locale}>
        {header}
        <p className="lede" style={{ whiteSpace: 'pre-line' }}>
          {mod.intro}
        </p>
        {retaking ? (
          <p className="notice">
            You are redoing this module. Your earlier answers are kept for the facilitator, and your new answers replace them in
            your report once you submit.
          </p>
        ) : null}
        <ModuleForm locale={locale} moduleId={mod.id} items={itemsFor(mod, gender).map(clientItem)} askedParents={mod.askedParents} saved={retaking ? ({} as Answers) : state?.answers ?? {}} />
      </ReadinessShell>
    )
  }

  // Submitted: the corrections.
  const notes = Object.fromEntries((doc?.reviews ?? []).filter((r) => r.itemId).map((r) => [r.itemId as string, r.note ?? '']))
  const items = itemsFor(mod, gender)
  const views = ctx.rules.views ?? {}

  const label = (item: ResolvedItem, values: string[]) =>
    values
      .filter((v) => v !== 'differ' || item.options?.some((o) => o.value === 'differ'))
      .map((v) => item.options?.find((o) => o.value === v)?.label ?? v)

  return (
    <ReadinessShell locale={locale}>
      {header}
      <p className="muted">
        Submitted. Read each correction below. When you have read them all, confirm at the bottom to open the next module.
      </p>

      <ol className="rd-corrections">
        {items.map((item, n) => {
          const a = state.answers[item.id]
          const shown = answerText(item, a)
          const isKnowledge = item.format === 'knowledge'
          const result = isKnowledge ? knowledgeResult(item, state, views) : null
          const again = state.reanswers?.[item.id]
          const score = state.reviews?.[item.id]
          const reveal = result && (result.known || !result.canRetry)
          return (
            <li key={item.id} className={`rd-correction ${result ? (result.known ? 'is-right' : result.corrected ? 'is-corrected' : 'is-wrong') : ''}`}>
              <p className="rd-q">
                <span className="rd-num" aria-hidden="true">
                  {n + 1}
                </span>
                {item.text}
              </p>
              <div className="rd-answer">
                <span className="muted small">Your answer</span>
                <p style={{ whiteSpace: 'pre-line' }}>{shown || <em>No answer</em>}</p>
              </div>

              {result ? (
                <p className="rd-verdict">
                  {result.known
                    ? 'Correct.'
                    : again === undefined
                      ? 'Not quite. Read the explanation, then answer again.'
                      : result.corrected
                        ? `Your second answer (${label(item, [again]).join('')}) is correct.`
                        : `Your second answer (${label(item, [again]).join('')}) is still not right.`}
                </p>
              ) : null}

              {item.explain ? (
                <div className="rd-explain">
                  <p className="rd-explain-label">{EXPLAIN_LABEL[item.explain.label]}</p>
                  <p style={{ whiteSpace: 'pre-line' }}>{item.explain.text}</p>
                  <p className="muted small">Source: {item.explain.source}</p>
                </div>
              ) : null}

              {reveal && result && !result.known ? (
                <p className="small">
                  Correct answer{correctAnswers(item, views).full.length > 1 ? 's' : ''}: {label(item, correctAnswers(item, views).full).join('; ')}
                </p>
              ) : null}

              {result?.canRetry && item.options ? <Reanswer moduleId={mod.id} itemId={item.id} options={item.options} /> : null}

              {item.reflect ? (
                <p className="rd-reflect">
                  <strong>To think about:</strong> {item.reflect}
                </p>
              ) : null}

              {item.reviewed ? (
                <p className="rd-review small">
                  {typeof score === 'number' ? (
                    <>
                      Facilitator: {score} of 4{notes[item.id] ? `. ${notes[item.id]}` : ''}
                    </>
                  ) : (
                    <span className="muted">The facilitator will review this answer.</span>
                  )}
                </p>
              ) : null}
            </li>
          )
        })}
      </ol>

      {doc?.feedback ? (
        <section className="rd-terms">
          <h2 className="h-small">From the facilitator</h2>
          <p style={{ whiteSpace: 'pre-line' }}>{doc.feedback}</p>
        </section>
      ) : null}

      <div style={{ marginTop: '2rem' }}>
        {state.acknowledged ? (
          <p className="stack">
            <Link className="btn" href={nextHref}>
              {next ? `Go to ${next.id}: ${next.title}` : 'View my readiness report'}
            </Link>
            {canRetake(ctx.member) ? (
              <Link className="btn secondary" href={`${base}/${mod.id.toLowerCase()}?retake=1`}>
                Redo this module
              </Link>
            ) : null}
          </p>
        ) : (
          <Acknowledge moduleId={mod.id} next={nextHref} />
        )}
        <p style={{ marginTop: '1rem' }}>
          <Link href={base}>Back to your programme</Link>
        </p>
      </div>
    </ReadinessShell>
  )
}
