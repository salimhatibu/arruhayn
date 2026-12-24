import type { Metadata } from 'next'

import { AskForm } from '@/components/site/AskForm'
import { MyQuestions } from '@/components/site/MyQuestions'
import { PageHead } from '@/components/site/PageHead'
import { t, type Locale } from '@/i18n/dictionary'
import { turnstileSiteKey } from '@/lib/turnstile'

type Props = { params: Promise<{ locale: Locale }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return { title: t(locale).ask.title }
}

export default async function AskPage({ params }: Props) {
  const { locale } = await params
  const d = t(locale)
  return (
    <div className="wrap">
      <PageHead locale={locale} section="ask" title={d.ask.title} deck={d.ask.intro} />
      <div className="ask-layout">
        <AskForm locale={locale} siteKey={turnstileSiteKey()} />
        <aside className="ask-aside">
          <p className="ask-note">{d.ask.disclaimer}</p>
          <MyQuestions locale={locale} />
        </aside>
      </div>
    </div>
  )
}
