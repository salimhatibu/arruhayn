import { redirect } from 'next/navigation'

import type { Locale } from '@/i18n/dictionary'

// Search results now appear on the fatwas page. Old links to /search still work.
export default async function SearchPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>
  searchParams: Promise<{ q?: string }>
}) {
  const { locale } = await params
  const { q } = await searchParams
  // Searches use the first few words, so a pasted essay is cut down rather than carried along.
  const text = typeof q === 'string' ? q.trim().slice(0, 200) : ''
  redirect(`/${locale}/fatwas${text ? `?q=${encodeURIComponent(text)}` : ''}`)
}
