import Link from 'next/link'

import { t, type Locale } from '@/i18n/dictionary'

import { DateStrip } from './DateStrip'
import { LanguageSwitch, NavLinks, NavToggle } from './HeaderClient'
import { Word } from './Word'

export function Header({ locale }: { locale: Locale }) {
  const d = t(locale)
  const links: [string, string][] = [
    ['/fatwas', d.nav.fatwas],
    ['/newsletters', d.nav.newsletters],
    ['/library', d.nav.library],
    ['/calendar', d.nav.calendar],
    ['/guides', d.nav.guides],
    ['/ask', d.nav.ask],
    ['/saved', d.nav.saved],
  ]
  return (
    <header className="site-header" id="site-header" data-scrolled="false">
      <DateStrip locale={locale} />
      <div className="wrap header-row">
        <div className="word-cell">
          <Link className="wordmark" href={`/${locale}`} aria-label={`Arruhayn · ${d.nav.home}`}>
            <Word />
            <span className="wordmark-en" lang="en">
              Arruhayn
            </span>
          </Link>
        </div>
        <nav className="site-nav" id="site-nav" aria-label={d.nav.menu} data-lenis-prevent>
          <NavLinks locale={locale} links={links} />
          <LanguageSwitch locale={locale} label={d.switchLanguage} className="lang-switch mobile-only" />
        </nav>
        <div className="header-actions">
          <LanguageSwitch locale={locale} label={d.switchLanguage} className="lang-switch desktop-only" />
          <NavToggle label={d.nav.menu} />
        </div>
      </div>
    </header>
  )
}
