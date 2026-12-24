import type { ServerProps, Where } from 'payload'
import { Link } from '@payloadcms/ui'

import { formatHijri, toHijri, utcDay } from '@/lib/hijri'

import { can, direction, firstName, label, listHref, type Slug, tally, WAITING } from './desk'
import { Glyph } from './Glyph'
import { Lattice } from './Lattice'
import { LIST_ICONS, sentence } from './listMeta'

// The first page staff see. It answers three questions in order: what is waiting for me, what is
// coming up, and how the collection stands. The last is measured the way a calligrapher measures a
// letter, in nuqtas: the diamond dots the pen makes, filled for what is published.

const DOTS = 20
const ago = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
const when = (iso: string) => {
  const minutes = Math.round((new Date(iso).getTime() - Date.now()) / 60_000)
  if (Math.abs(minutes) < 60) return ago.format(minutes, 'minute')
  if (Math.abs(minutes) < 60 * 24) return ago.format(Math.round(minutes / 60), 'hour')
  if (Math.abs(minutes) < 60 * 24 * 30) return ago.format(Math.round(minutes / 1440), 'day')
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}
const clip = (text: string, n = 110) => (text.length > n ? `${text.slice(0, n).trimEnd()}…` : text)

const CREATE: Slug[] = ['fatwas', 'newsletters', 'classes', 'recordings', 'news']
const MEASURED: Slug[] = ['fatwas', 'newsletters', 'news', 'guides', 'recordings']
const EDITED: Slug[] = ['fatwas', 'newsletters', 'news', 'guides', 'recordings', 'classes']

export async function Desk({ payload, user, permissions }: ServerProps) {
  const viewer = { payload, user, permissions }
  const names = Object.fromEntries(payload.config.collections.map((c) => [c.slug, { one: label(c.labels?.singular, c.slug), many: label(c.labels?.plural, c.slug), title: c.admin.useAsTitle, hidden: c.admin.hidden }]))
  const open = (slug: Slug) => {
    const hidden = names[slug]?.hidden
    return can(viewer, slug) && !(typeof hidden === 'function' ? hidden({ user } as never) : hidden)
  }
  const find = async (collection: Slug, where: Where | undefined, sort: string, limit: number) => {
    if (!open(collection)) return []
    try {
      const { docs } = await payload.find({ collection, where, sort, limit, depth: 0, pagination: false, user, overrideAccess: false, locale: 'en' })
      return docs as unknown as Record<string, string>[]
    } catch {
      return []
    }
  }
  const now = new Date().toISOString()
  const waitingFor = WAITING.filter((w) => open(w.slug))
  const measuredFor = MEASURED.filter(open)
  const [counts, questions, classes, issues, measured, edited] = await Promise.all([
    Promise.all(waitingFor.map((w) => tally(viewer, w.slug, { status: { equals: w.status } }))),
    find('questions', { status: { equals: 'new' } }, 'createdAt', 3),
    find('classes', { and: [{ status: { equals: 'scheduled' } }, { startsAt: { greater_than: now } }] }, 'startsAt', 4),
    find('newsletters', { status: { equals: 'scheduled' } }, 'publishAt', 3),
    Promise.all(measuredFor.map(async (slug) => ({ slug, all: await tally(viewer, slug), done: await tally(viewer, slug, { status: { equals: 'published' } }) }))),
    Promise.all(EDITED.map(async (slug) => (await find(slug, undefined, '-updatedAt', 8)).map((doc) => ({ slug, doc })))),
  ])

  const waiting = waitingFor.map((w, i) => ({ ...w, n: counts[i] })).filter((w) => w.n)
  const total = waiting.reduce((sum, w) => sum + w.n, 0)
  const others = waiting.filter((w) => w.slug !== 'questions')
  const asked = waiting.find((w) => w.slug === 'questions')?.n ?? 0
  const recent = edited
    .flat()
    .sort((a, b) => (a.doc.updatedAt < b.doc.updatedAt ? 1 : -1))
    .slice(0, 8)
  const ahead = [
    ...classes.map((c) => ({ slug: 'classes' as Slug, id: c.id, title: c.title, at: c.startsAt })),
    ...issues.map((n) => ({ slug: 'newsletters' as Slug, id: n.id, title: n.title, at: n.publishAt })),
  ].sort((a, b) => (a.at < b.at ? -1 : 1))
  const create = CREATE.filter((slug) => open(slug) && can(viewer, slug, 'create'))
  const today = utcDay(new Date())
  const fatwas = measured.find((m) => m.slug === 'fatwas')
  const field = (fatwas?.all ?? 0) >= 40
  const shelves = measured.filter((m) => m.all && !(field && m.slug === 'fatwas'))
  // One nuqta in the field stands for this many fatwas: a round number that keeps the field near 260.
  const each = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find((n) => (fatwas?.all ?? 0) / n <= 290) ?? 1000
  const name = firstName(user)

  return (
    <div className="desk gutter--left gutter--right">
      <header className="desk-hello">
        <div className="desk-hello__text">
          <p className="desk-date">
            {formatHijri(toHijri(today, []), 'en')}
            <span className="nuqta" aria-hidden="true" />
            {today.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}
          </p>
          <h1>Assalāmu ʿalaykum{name ? `, ${name}` : ''}</h1>
          <p className="desk-lede">{total ? `${total} ${total === 1 ? 'thing is' : 'things are'} waiting for you.` : 'Nothing is waiting for you.'}</p>
        </div>
        {field && fatwas ? (
          <Link className="desk-field" href={listHref('fatwas')} prefetch={false}>
            <Lattice total={Math.ceil(fatwas.all / each)} filled={Math.round(fatwas.done / each)} each={each} />
            <span className="desk-field__note">
              <span>
                <b>{fatwas.done.toLocaleString('en')}</b> of {fatwas.all.toLocaleString('en')} fatwas published
              </span>
              {each > 1 ? <span>One nuqta is {each} fatwas</span> : null}
            </span>
          </Link>
        ) : null}
        {create.length ? (
          <ul className="desk-create" aria-label="Create">
            {create.map((slug) => (
              <li key={slug}>
                <Link href={`/admin/collections/${slug}/create`} prefetch={false}>
                  <Glyph d={LIST_ICONS[slug]} size={20} />
                  <span>New {names[slug].one.toLowerCase()}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </header>

      <div className="desk-columns">
        <div className="desk-main">
          <section className="desk-panel desk-waiting" aria-labelledby="desk-waiting">
            <div className="desk-panel__head">
              <h2 id="desk-waiting">Waiting for you</h2>
              {asked > questions.length ? (
                <Link href={listHref('questions', 'new')} prefetch={false}>
                  All {asked} questions
                </Link>
              ) : null}
            </div>
            {total ? (
              <ul className="desk-rows">
                {others.map((w) => (
                  <li key={w.slug}>
                    <Link className={`desk-row desk-row--${w.status}`} href={listHref(w.slug, w.status)} prefetch={false}>
                      <span className="desk-row__icon">
                        <Glyph d={LIST_ICONS[w.slug]} />
                      </span>
                      <span className="desk-row__text">
                        <strong>
                          {w.n} {w.n === 1 ? w.one : w.many}
                        </strong>
                      </span>
                      <Glyph name="arrow" />
                    </Link>
                  </li>
                ))}
                {questions.map((q) => (
                  <li key={q.id}>
                    <Link className="desk-row" href={`/admin/collections/questions/${q.id}`} prefetch={false}>
                      <span className="desk-row__icon">
                        <Glyph d={LIST_ICONS.questions} />
                      </span>
                      <span className="desk-row__text">
                        <strong dir={direction(q.question)}>{clip(q.question, 160)}</strong>
                        <small>Asked {when(q.createdAt)}</small>
                      </span>
                      <Glyph name="arrow" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="desk-calm">
                <span className="nuqta" aria-hidden="true" />
                Anything that needs you appears here as it arrives.
              </p>
            )}
          </section>

          {recent.length ? (
            <section className="desk-panel desk-recent" aria-labelledby="desk-recent">
              <div className="desk-panel__head">
                <h2 id="desk-recent">Recently changed</h2>
              </div>
              <ul className="desk-rows">
                {recent.map(({ slug, doc }) => (
                  <li key={`${slug}-${doc.id}`}>
                    <Link className="desk-row" href={`/admin/collections/${slug}/${doc.id}`} prefetch={false}>
                      <span className="desk-row__icon">
                        <Glyph d={LIST_ICONS[slug]} />
                      </span>
                      <span className="desk-row__text">
                        <strong dir="auto">{clip(String(doc.title ?? 'Untitled'), 80)}</strong>
                        <small>
                          {names[slug].one} {doc.number ?? doc.issue ?? ''} changed {when(doc.updatedAt)}
                        </small>
                      </span>
                      {doc.status ? <span className={`status-pill status-pill--${doc.status}`}>{sentence(doc.status)}</span> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <div className="desk-side">
          {open('classes') || open('newsletters') ? (
            <section className="desk-panel desk-coming" aria-labelledby="desk-ahead">
              <div className="desk-panel__head">
                <h2 id="desk-ahead">Coming up</h2>
              </div>
              {ahead.length ? (
                <ol className="desk-ahead">
                  {ahead.map((a) => (
                    <li key={`${a.slug}-${a.id}`}>
                      <span className="nuqta" aria-hidden="true" />
                      <time dateTime={a.at}>
                        {new Date(a.at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC
                      </time>
                      <Link href={`/admin/collections/${a.slug}/${a.id}`} prefetch={false} dir="auto">
                        {a.title}
                      </Link>
                      <small>{names[a.slug].one}</small>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="desk-calm">
                  <span className="nuqta" aria-hidden="true" />
                  No classes or newsletters are scheduled.
                </p>
              )}
            </section>
          ) : null}
          {shelves.length ? (
            <section className="desk-panel desk-measure" aria-labelledby="desk-measure">
              <div className="desk-panel__head">
                <h2 id="desk-measure">On the shelves</h2>
                <p className="desk-key" aria-hidden="true">
                  <span className="nuqta" /> Published <span className="nuqta nuqta--open" /> Draft
                </p>
              </div>
              <ul>
                {shelves.map(({ slug, all, done }, row) => {
                  const dots = Math.min(DOTS, Math.max(all, 0))
                  // A few of either kind always shows, however small its share.
                  const filled = all ? Math.min(dots - (done < all && dots > 1 ? 1 : 0), Math.max(done ? 1 : 0, Math.round((done / all) * dots))) : 0
                  return (
                    <li key={slug} style={{ '--row': row } as React.CSSProperties}>
                      <Link className="desk-measure__name" href={listHref(slug)} prefetch={false}>
                        <Glyph d={LIST_ICONS[slug]} />
                        {names[slug].many}
                      </Link>
                      <span className="desk-measure__line" aria-hidden="true">
                        {Array.from({ length: dots }, (_, i) => (
                          <i key={i} className={i < filled ? 'nuqta' : 'nuqta nuqta--open'} style={{ '--i': i } as React.CSSProperties} />
                        ))}
                      </span>
                      <span className="desk-measure__n">
                        <Link href={listHref(slug, 'published')} prefetch={false}>
                          <b>{done.toLocaleString('en')}</b> published
                        </Link>
                        {all > done ? (
                          <Link href={listHref(slug, 'draft')} prefetch={false}>
                            <b>{(all - done).toLocaleString('en')}</b> draft
                          </Link>
                        ) : null}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  )
}
