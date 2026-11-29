import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'

import { IdUpload } from '@/components/matchmaking/IdUpload'
import { PeopleForm } from '@/components/matchmaking/PeopleForm'
import { SectionForm } from '@/components/matchmaking/SectionForm'
import { ReadinessShell } from '@/components/readiness/Shell'
import type { Locale } from '@/i18n/dictionary'
import { sectionById, sectionItems } from '@/matchmaking/bank'
import { clientItem } from '@/readiness/bank'
import { matchmakingContext } from '@/matchmaking/page-data'
import { cleanPeople } from '@/matchmaking/people'
import type { Answers } from '@/readiness/rules'

type Props = { params: Promise<{ locale: Locale; section: string }> }

export const metadata: Metadata = { title: 'Matchmaking profile', robots: { index: false } }

const EDITABLE = ['draft', 'pending', 'active', 'paused']

export default async function ProfileSection({ params }: Props) {
  const { locale, section } = await params
  const base = `/${locale}/guides/matchmaking`
  const ctx = await matchmakingContext()
  if (!ctx.open || !ctx.member || !ctx.passed) redirect(base)
  if (!ctx.profile || !ctx.consented) redirect(`${base}/start`)
  const profile = ctx.profile
  const gender = ctx.gender ?? 'female'
  const locked = !EDITABLE.includes(profile.status)
  const header = (title: string, note: string) => (
    <>
      <p className="label">Matchmaking · Your profile</p>
      <h1>{title}</h1>
      <p className="muted">{note}</p>
      {locked ? <p className="notice">Your profile is locked while you are in a match.</p> : null}
      {profile.status === 'active' ? <p className="notice">Changes apply to your next suggestions.</p> : null}
    </>
  )

  if (section === 'people') {
    return (
      <ReadinessShell locale={locale}>
        {header(gender === 'female' ? 'Your wali, masjid and referrals' : 'Your representative, masjid and referrals', 'Only the facilitator sees these details, and contacts each person before you enter the pool.')}
        <PeopleForm
          gender={gender}
          locked={locked}
          home={base}
          saved={cleanPeople({ guardian: profile.guardian, masjidContact: profile.masjidContact, referrals: profile.referrals }, gender)}
        />
      </ReadinessShell>
    )
  }

  if (section === 'id') {
    return (
      <ReadinessShell locale={locale}>
        {header('Your ID', 'Used only to confirm your name and age. No photo of you is ever stored or shown.')}
        {profile.verification?.idStatus === 'verified' ? (
          <p className="notice">Your ID has been verified, and the image has been deleted.</p>
        ) : (
          <IdUpload status={profile.verification?.idStatus ?? 'none'} />
        )}
        <p style={{ marginTop: '1.5rem' }}>
          <a href={base}>Back to your profile</a>
        </p>
      </ReadinessShell>
    )
  }

  const s = sectionById(section)
  if (!s) notFound()
  return (
    <ReadinessShell locale={locale}>
      {header(s.title, s.basis ?? '')}
      <SectionForm sectionId={s.id} items={sectionItems(s, gender).map(clientItem)} saved={(profile.answers ?? {}) as Answers} home={base} locked={locked} />
    </ReadinessShell>
  )
}
