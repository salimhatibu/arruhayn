import type { Metadata } from 'next'

import { PageHead } from '@/components/site/PageHead'
import { SavedLists } from '@/components/site/SavedLists'
import { t, type Locale } from '@/i18n/dictionary'

type Props = { params: Promise<{ locale: Locale }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return { title: t(locale).saved.title, robots: { index: false } }
}

export default async function SavedPage({ params }: Props) {
  const { locale } = await params
  const d = t(locale)
  return (
    <div className="wrap">
      <PageHead locale={locale} section="saved" title={d.saved.title} deck={d.saved.intro} />
      <SavedLists locale={locale} />
    </div>
  )
}
