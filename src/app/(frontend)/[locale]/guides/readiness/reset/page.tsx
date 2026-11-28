import type { Metadata } from 'next'
import Link from 'next/link'

import { ResetForm } from '@/components/readiness/Actions'
import { ReadinessShell } from '@/components/readiness/Shell'
import type { Locale } from '@/i18n/dictionary'

type Props = { params: Promise<{ locale: Locale }>; searchParams: Promise<{ t?: string }> }

export const metadata: Metadata = { title: 'Set a new password', robots: { index: false } }

export default async function ReadinessReset({ params, searchParams }: Props) {
  const { locale } = await params
  const { t } = await searchParams
  const base = `/${locale}/guides/readiness`
  return (
    <ReadinessShell locale={locale}>
      <p className="label">Marriage readiness · Account</p>
      <h1>Set a new password</h1>
      {t ? (
        <ResetForm token={t} home={base} />
      ) : (
        <p className="notice">
          This link is incomplete. Ask for a new one from the <Link href={base}>sign-in page</Link>.
        </p>
      )}
    </ReadinessShell>
  )
}
