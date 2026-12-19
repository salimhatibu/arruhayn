import { redirect } from 'next/navigation'
import type { Locale } from '@/i18n/dictionary'

export default async function LivePage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params
  redirect(`/${locale}/library`)
}
