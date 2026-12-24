'use client'

import { Link, useNav } from '@payloadcms/ui'
import { usePathname } from 'next/navigation'
import { type ReactNode, useEffect } from 'react'

import { Glyph } from './Glyph'
import { openPalette, Palette } from './Palette'

export type NavItem = {
  slug: string
  label: string
  href: string
  icon?: string
  waiting?: { n: number; label: string; href: string }
  create?: { label: string; href: string }
}
export type NavSection = { label: string; items: NavItem[] }

export function NavShell({
  word,
  sections,
  who,
  siteUrl,
  logoutHref,
}: {
  word: ReactNode
  sections: NavSection[]
  who: { name: string; roles: string }
  siteUrl: string
  logoutHref: string
}) {
  const pathname = usePathname() ?? ''
  const { navOpen, navRef, setNavOpen, hydrated } = useNav()
  const isHere = (href: string) => pathname === href || pathname.startsWith(`${href}/`)

  // On a phone the menu closes once a page has been chosen from it, and when a wide window or a turned
  // tablet becomes narrow, so it never covers the page unasked.
  useEffect(() => {
    const narrow = window.matchMedia('(max-width: 1024px)')
    const close = () => {
      if (narrow.matches) setNavOpen(false)
    }
    close()
    narrow.addEventListener('change', close)
    return () => narrow.removeEventListener('change', close)
  }, [pathname, setNavOpen])

  // The section being shown is always in view in the sidebar.
  useEffect(() => {
    navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' })
  }, [pathname, navRef])

  return (
    <aside className={['desk-nav', navOpen && 'desk-nav--open', hydrated && 'desk-nav--ready'].filter(Boolean).join(' ')} aria-label="Staff desk">
      <div className="desk-nav__head">
        <Link className="desk-nav__word" href="/admin" prefetch={false} aria-label="Arruhayn staff desk, home">
          {word}
          <span className="desk-nav__sub">Staff desk</span>
        </Link>
        <button type="button" className="desk-nav__close icon-button" aria-label="Close the menu" onClick={() => setNavOpen(false)}>
          <Glyph name="close" />
        </button>
      </div>

      <button type="button" className="desk-find" onClick={openPalette} aria-haspopup="dialog">
        <Glyph name="search" size={16} />
        <span>Search or jump to</span>
        <kbd suppressHydrationWarning>{typeof navigator !== 'undefined' && /Mac/.test(navigator.platform) ? '⌘K' : 'Ctrl K'}</kbd>
      </button>

      <div className="desk-nav__scroll" ref={navRef}>
        <nav className="desk-links" aria-label="Sections">
          <Link className="desk-link" href="/admin" prefetch={false} aria-current={pathname === '/admin' ? 'page' : undefined}>
            <Glyph name="home" />
            <span className="desk-link__label">Today</span>
          </Link>
          {sections.map((s) => (
            <section key={s.label} className="desk-links__group">
              <h2>{s.label}</h2>
              <ul>
                {s.items.map((i) => (
                  <li key={i.slug}>
                    <Link className="desk-link" href={i.href} prefetch={false} aria-current={isHere(i.href) ? 'page' : undefined}>
                      <Glyph d={i.icon} name="settings" />
                      <span className="desk-link__label">{i.label}</span>
                    </Link>
                    {i.waiting ? (
                      <Link className="desk-count" href={i.waiting.href} prefetch={false} aria-label={i.waiting.label} title={i.waiting.label}>
                        {i.waiting.n > 99 ? '99+' : i.waiting.n}
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
      </div>

      <div className="desk-nav__foot">
        <Link className="desk-who" href="/admin/account" prefetch={false}>
          <span className="desk-who__text">
            <span className="desk-who__name">{who.name}</span>
            <span className="desk-who__roles">{who.roles}</span>
          </span>
        </Link>
        <a className="icon-button" href={siteUrl} target="_blank" rel="noreferrer" aria-label="Open the public site" title="Open the public site">
          <Glyph name="out" />
        </a>
        <a className="icon-button" href={logoutHref} aria-label="Log out" title="Log out">
          <Glyph name="leave" />
        </a>
      </div>
      <Palette sections={sections} siteUrl={siteUrl} />
    </aside>
  )
}
