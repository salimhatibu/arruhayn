import type { Metadata, Viewport } from 'next'
import { notFound } from 'next/navigation'
import { Suspense, type ReactNode } from 'react'

import '@/styles/site.css'
import '@/styles/ink-keyframes.css'
import '@/styles/word.css'
import '@/styles/ink.css'
import { Footer } from '@/components/site/Footer'
import { Header } from '@/components/site/Header'
import { InkSeam } from '@/components/site/InkSeam'
import { LiveBanner } from '@/components/site/LiveBanner'
import { Motion } from '@/components/site/Motion'
import { NewsletterPopup } from '@/components/site/NewsletterPopup'
import { VisitorIsland } from '@/components/site/VisitorIsland'
import { fontVariables } from '@/fonts'
import { dir, isLocale, LOCALES, t } from '@/i18n/dictionary'
import { INK_POP_SCRIPT } from '@/lib/ink'
import { turnstileSiteKey } from '@/lib/turnstile'

// The phone's browser bar matches the dark masthead.
export const viewport: Viewport = { themeColor: '#24130f', colorScheme: 'light' }

// Every page reads from the database, so nothing is pre-rendered at build time.
export const dynamic = 'force-dynamic'

type Props = { children: ReactNode; params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  const d = t(locale)
  const base = process.env.PUBLIC_URL ?? 'http://localhost:3000'
  return {
    metadataBase: new URL(base),
    title: { default: `${d.siteName} · ${d.tagline}`, template: `%s · ${d.siteName}` },
    description: d.hero.body,
    icons: { icon: '/favicon.ico', apple: '/brand/apple-touch-icon.png' },
    openGraph: { siteName: d.siteName, images: ['/brand/og.jpg'], locale: locale === 'ar' ? 'ar_AR' : 'en_GB' },
    alternates: { languages: Object.fromEntries(LOCALES.map((l) => [l, `/${l}`])) },
  }
}

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const d = t(locale)
  return (
    // Browser extensions and the menu (data-menu-open) change attributes on <html> after load.
    // Naming the page's own picture here is what keeps React from leaving it out of a page change.
    <html lang={locale} dir={dir(locale)} className={fontVariables} style={{ viewTransitionName: 'root' }} data-scroll-behavior="smooth" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: INK_POP_SCRIPT }} />
        <a className="skip" href="#content">
          {d.skipToContent}
        </a>
        <LiveBanner locale={locale} />
        <Header locale={locale} />
        <main id="content">{children}</main>
        <Footer locale={locale} />
        <NewsletterPopup locale={locale} siteKey={turnstileSiteKey()} />
        <VisitorIsland locale={locale} />
        <Suspense>
          <InkSeam />
          <Motion />
        </Suspense>
      </body>
    </html>
  )
}
