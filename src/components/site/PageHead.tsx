import type { ReactNode } from 'react'

import { t, type Locale } from '@/i18n/dictionary'

type Section = 'fatwas' | 'newsletters' | 'library' | 'calendar' | 'guides' | 'ask' | 'saved'

// The head of a section: its name in this language, a kashida, and its name in the other language.
// The second name repeats the first, so screen readers skip it.
export function PageHead({
  locale,
  title,
  section,
  kicker,
  deck,
  lead,
  children,
}: {
  locale: Locale
  title: ReactNode
  section?: Section
  kicker?: ReactNode
  deck?: ReactNode
  lead?: ReactNode
  children?: ReactNode
}) {
  const other = locale === 'ar' ? 'en' : 'ar'
  return (
    <header className="page-head">
      {kicker ? <p className="section-kicker">{kicker}</p> : null}
      {lead}
      <div className="page-title">
        <h1>{title}</h1>
        <span className="kashida" aria-hidden="true" />
        {section ? (
          <span className="page-title-other" lang={other} dir={other === 'ar' ? 'rtl' : 'ltr'} aria-hidden="true">
            {t(other).nav[section]}
          </span>
        ) : null}
      </div>
      {deck ? <p className="section-deck">{deck}</p> : null}
      {children}
    </header>
  )
}
