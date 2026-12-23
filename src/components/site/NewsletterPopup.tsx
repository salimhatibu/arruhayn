'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'

import { t, type Locale } from '@/i18n/dictionary'

import { SubscribeForm } from './SubscribeForm'

// A small card in the corner inviting visitors to the newsletter. It waits until someone has looked
// around, never covers the page or takes the keyboard, and stays away from pages where people are
// reading an answer, listening, or filling something in.
const PAGES = /^\/(en|ar)(\/(fatwas|newsletters(\/\d+)?|news|scholars|calendar|glossary|about))?\/?$/
const SCROLLED = 0.5

export function NewsletterPopup({ locale, siteKey }: { locale: Locale; siteKey: string }) {
  const d = t(locale)
  const pathname = usePathname() ?? ''
  const allowed = PAGES.test(pathname)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(false)

  useEffect(() => {
    if (!allowed || open) return
    try {
      if (localStorage.getItem('arruhayn-subscribed') || localStorage.getItem('arruhayn-popup-dismissed')) return
    } catch {}
    const onScroll = () => {
      const room = document.documentElement.scrollHeight - window.innerHeight
      if (window.scrollY > 600 && window.scrollY > room * SCROLLED) setOpen(true)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [allowed, open, pathname])

  if (!open || !allowed) return null

  function dismiss() {
    setOpen(false)
    try {
      localStorage.setItem('arruhayn-popup-dismissed', '1')
    } catch {}
  }

  return (
    <aside className="nl-popup" aria-labelledby="nl-popup-title">
      <button type="button" className="nl-popup-close" onClick={dismiss} aria-label={d.library.close}>
        ×
      </button>
      <h2 id="nl-popup-title">{d.home.newsletterTitle}</h2>
      <p>{d.home.newsletterBody}</p>
      {form ? (
        <SubscribeForm locale={locale} siteKey={siteKey} onSuccess={dismiss} askForName />
      ) : (
        <button type="button" className="btn" onClick={() => setForm(true)}>
          {d.newsletter.subscribe}
        </button>
      )}
    </aside>
  )
}
