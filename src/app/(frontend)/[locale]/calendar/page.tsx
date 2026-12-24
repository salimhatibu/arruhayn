import type { Metadata } from 'next'
import Link from 'next/link'

import { LocalTime } from '@/components/site/LocalTime'
import { PageHead } from '@/components/site/PageHead'
import { t, type Locale } from '@/i18n/dictionary'
import { getClassesBetween, getCustomEvents } from '@/lib/calendar'
import { fastingDays, islamicDates, type CalendarEntry } from '@/lib/fasting'
import { addDays, formatHijri, HIJRI_MONTHS, isoDay, toHijri, utcDay } from '@/lib/hijri'
import { googleCalendarLink } from '@/lib/ics'
import { getMonthOverrides } from '@/lib/payload'

type Props = { params: Promise<{ locale: Locale }>; searchParams: Promise<{ month?: string; show?: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return { title: t(locale).calendar.title }
}

const SHOW = ['classes', 'islamic', 'fasts'] as const

export default async function CalendarPage({ params, searchParams }: Props) {
  const { locale } = await params
  const sp = await searchParams
  const d = t(locale)
  const overrides = await getMonthOverrides()
  const today = utcDay(new Date())
  // Only a real month in a range the Hijri tables cover; anything else (a typo, "2026-13",
  // "99999-01") shows this month.
  const asked = /^(\d{4})-(\d{2})$/.exec(sp.month ?? '')
  const [y, m] = asked && Number(asked[2]) >= 1 && Number(asked[2]) <= 12 && Number(asked[1]) >= 1900 && Number(asked[1]) <= 2200
    ? [Number(asked[1]), Number(asked[2])]
    : [today.getUTCFullYear(), today.getUTCMonth() + 1]
  const first = new Date(Date.UTC(y, m - 1, 1))
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0))
  const gridStart = addDays(first, -first.getUTCDay())
  const gridEnd = addDays(last, 6 - last.getUTCDay())
  const show = new Set(typeof sp.show === 'string' && sp.show ? sp.show.split(',') : SHOW)

  const [classes, custom] = await Promise.all([
    getClassesBetween(gridStart, addDays(gridEnd, 1), locale),
    getCustomEvents(gridStart, gridEnd, locale, overrides),
  ])
  const fasts = fastingDays(gridStart, gridEnd, overrides)
  const islamic = [...islamicDates(gridStart, gridEnd, overrides), ...custom]

  // `at` is a class's start; its time is written in the visitor's own zone in the browser.
  type Item = { kind: string; label: string; href?: string; title: string; at?: string }
  const byDay = new Map<string, Item[]>()
  const add = (date: string, item: Item) =>
    byDay.set(date, [...(byDay.get(date) ?? []), item])
  if (show.has('classes')) {
    for (const c of classes) {
      add(c.startsAt.slice(0, 10), { kind: 'class', label: c.title, title: c.title, href: `/${locale}/live/${c.id}`, at: c.startsAt })
    }
  }
  const label = (e: CalendarEntry) => `${e.title[locale]}${e.expected ? ` (${d.expected})` : ''}`
  if (show.has('islamic')) for (const e of islamic) add(e.date, { kind: 'islamic', label: label(e), title: label(e) })
  if (show.has('fasts')) {
    for (const e of fasts) {
      if (e.kind === 'islamic') continue
      add(e.date, { kind: e.kind, label: label(e), title: label(e) })
    }
  }

  // A fast kept on several days running is one stroke across them, so what continues from the day
  // before comes first in its cell.
  const continues = (day: Date, offset: 1 | -1, item: Item) =>
    !item.href && (byDay.get(isoDay(addDays(day, offset))) ?? []).some((other) => !other.href && other.kind === item.kind && other.label === item.label)
  const itemsOn = (day: Date) => {
    const items = byDay.get(isoDay(day)) ?? []
    return [...items.filter((it) => continues(day, -1, it)), ...items.filter((it) => !continues(day, -1, it))]
  }

  const weeks: Date[][] = []
  for (let day = gridStart; day <= gridEnd; day = addDays(day, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(day, i)))
  }
  const monthName = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(first)
  const hFirst = toHijri(first, overrides)
  const hLast = toHijri(last, overrides)
  const hijriRange =
    hFirst.month === hLast.month
      ? formatHijri(hFirst, locale).replace(/^\S+\s/, '')
      : `${HIJRI_MONTHS[locale][hFirst.month - 1]} – ${formatHijri(hLast, locale).replace(/^\S+\s/, '')}`
  const monthParam = (offset: number) => {
    const target = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + offset, 1))
    const q = new URLSearchParams({ month: isoDay(target).slice(0, 7) })
    if (sp.show) q.set('show', sp.show)
    return `/${locale}/calendar?${q}`
  }
  const toggleHref = (key: string) => {
    const next = new Set(show)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    const q = new URLSearchParams({ month: isoDay(first).slice(0, 7), show: [...next].join(',') })
    return `/${locale}/calendar?${q}`
  }
  const base = process.env.PUBLIC_URL ?? 'http://localhost:3000'
  const feedUrl = (f: string) => `${base}/calendar/${f}.ics${locale === 'ar' ? '?lang=ar' : ''}`
  const webcal = (f: string) => feedUrl(f).replace(/^https?:/, 'webcal:')
  const googleSub = (f: string) => `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal(f))}`

  return (
    <div className="wrap">
      <PageHead locale={locale} section="calendar" title={d.calendar.title} deck={d.calendar.intro} />

      <div className="cal-nav">
        <Link className="btn secondary small cal-arrow" href={monthParam(-1)} aria-label={d.calendar.prev}>
          {locale === 'ar' ? '→' : '←'}
        </Link>
        <h2>
          {monthName} <span className="muted">{hijriRange}</span>
        </h2>
        <Link className="btn secondary small cal-arrow" href={monthParam(1)} aria-label={d.calendar.next}>
          {locale === 'ar' ? '←' : '→'}
        </Link>
        <div className="tags">
          {(
            [
              ['classes', d.calendar.classes],
              ['islamic', d.calendar.islamic],
              ['fasts', d.calendar.fasts],
            ] as const
          ).map(([key, text]) => (
            <Link key={key} className={`tag ${show.has(key) ? '' : 'lilac'}`} href={toggleHref(key)} aria-pressed={show.has(key)}>
              {show.has(key) ? '✓ ' : ''}
              {text}
            </Link>
          ))}
        </div>
      </div>

      <div className="cal-scroll">
        <table className="cal">
          <thead>
            <tr>
              {d.calendar.weekdays.map((w) => (
                <th key={w} scope="col">
                  {w}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={isoDay(week[0])}>
                {week.map((day) => {
                  const iso = isoDay(day)
                  const h = toHijri(day, overrides)
                  const items = itemsOn(day)
                  const cls = [day.getUTCMonth() !== first.getUTCMonth() ? 'out' : '', iso === isoDay(today) ? 'today' : ''].join(' ')
                  return (
                    <td key={iso} className={cls}>
                      <div className="d">
                        <span>{day.getUTCDate()}</span>
                        <span className="h">
                          {h.day}
                          {h.day === 1 ? <span className="h-month"> {HIJRI_MONTHS[locale][h.month - 1]}</span> : null}
                        </span>
                      </div>
                      {items.map((it, i) =>
                        it.href ? (
                          <Link key={i} className={`e ${it.kind}`} href={it.href} title={it.title}>
                            {it.at ? <><LocalTime value={it.at} locale={locale} options={{ hour: 'numeric', minute: '2-digit' }} /> </> : null}
                            {it.label}
                          </Link>
                        ) : (
                          <span
                            key={i}
                            className={`e ${it.kind}${day.getUTCDay() > 0 && continues(day, -1, it) ? ' from-before' : ''}${day.getUTCDay() < 6 && continues(day, 1, it) ? ' to-next' : ''}`}
                            title={it.title}
                          >
                            {it.at ? <><LocalTime value={it.at} locale={locale} options={{ hour: 'numeric', minute: '2-digit' }} /> </> : null}
                            {it.label}
                          </span>
                        ),
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* On phones the grid shows dots; this list spells out the month's dates underneath. */}
      <ol className="cal-agenda" aria-label={d.calendar.agenda}>
        {Array.from({ length: last.getUTCDate() }, (_, i) => addDays(first, i))
          .filter((day) => byDay.has(isoDay(day)))
          .map((day) => {
            const iso = isoDay(day)
            return (
              <li key={iso} className={iso === isoDay(today) ? 'today' : undefined}>
                <span className="cal-agenda-date">
                  <strong>{new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(day)}</strong>
                  <span>{formatHijri(toHijri(day, overrides), locale).replace(/\s*[0-9٠-٩]{3,4}\s*(AH|هـ)?$/, '')}</span>
                </span>
                <span className="cal-agenda-items">
                  {(byDay.get(iso) ?? []).map((it, i) =>
                    it.href ? (
                      <Link key={i} className={`e ${it.kind}`} href={it.href}>
                        {it.at ? <><LocalTime value={it.at} locale={locale} options={{ hour: 'numeric', minute: '2-digit' }} /> </> : null}
                            {it.label}
                      </Link>
                    ) : (
                      <span key={i} className={`e ${it.kind}`}>
                        {it.at ? <><LocalTime value={it.at} locale={locale} options={{ hour: 'numeric', minute: '2-digit' }} /> </> : null}
                            {it.label}
                      </span>
                    ),
                  )}
                </span>
              </li>
            )
          })}
      </ol>

      <section className="card feeds">
        <h2>{d.calendar.feeds}</h2>
        <p className="muted">
          {d.calendar.feedsIntro} {d.calendar.reminder}
        </p>
        <ul className="list">
          {(
            [
              ['classes', d.calendar.classes],
              ['islamic-dates', d.calendar.islamic],
              ['sunnah-fasts', d.calendar.fasts],
            ] as const
          ).map(([f, text]) => (
            <li key={f} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <strong style={{ flex: '1 1 12rem' }}>{text}</strong>
              <a className="btn secondary small" href={googleSub(f)} target="_blank" rel="noopener noreferrer">
                {d.calendar.google}
              </a>
              <a className="btn secondary small" href={webcal(f)}>
                {d.calendar.apple}
              </a>
              <a className="btn secondary small" href={feedUrl(f)} download>
                {d.calendar.icsFile}
              </a>
            </li>
          ))}
        </ul>
      </section>

      {classes.filter((c) => new Date(c.startsAt) > new Date()).length ? (
        <section>
          <h2>{d.live.upcoming}</h2>
          <ul className="list">
            {classes
              .filter((c) => new Date(c.startsAt) > new Date())
              .map((c) => (
                <li key={c.id} style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  <Link className="title" style={{ flex: 1 }} href={`/${locale}/live/${c.id}`}>
                    {c.title}
                  </Link>
                  <a
                    className="btn ghost small"
                    target="_blank"
                    rel="noopener noreferrer"
                    href={googleCalendarLink({
                      title: c.title,
                      start: c.startsAt,
                      end: new Date(new Date(c.startsAt).getTime() + c.durationMinutes * 60_000).toISOString(),
                      details: `${base}/${locale}/live/${c.id}`,
                    })}
                  >
                    {d.calendar.addToCalendar}
                  </a>
                </li>
              ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
