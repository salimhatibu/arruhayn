// What one person sees of another. Before both accept: the summary card only (no names, contacts,
// free text or health). After the wali agrees: the details the privacy notice names.

import type { MatchProfile, ReadinessMember } from '@/payload-types'
import type { Gender } from '@/readiness/bank'
import { answerText, type Answers } from '@/readiness/rules'

import { allProfileItems } from './bank'
import { ageOn } from './engine'

// Short, structured answers only, in the order shown on the card.
const CARD_ITEMS: [string, string][] = [
  ['R1.02', 'Nationality'],
  ['R1.03', 'Ethnicity or culture'],
  ['M.languages', 'Languages'],
  ['R1.06', 'Height'],
  ['R1.07', 'Build'],
  ['R1.09', 'Revert'],
  ['R1.10', 'Education'],
  ['M.occupation', 'Work'],
  ['R1.12', 'Marital status'],
  ['M.childrenCount', 'Children now'],
  ['R6.01', 'Salafi manhaj'],
  ['M.practice', 'Practice'],
  ['R4.06', 'Children hoped for'],
  ['R6.02', 'Work after marriage'],
  ['R7.13', 'Living arrangement'],
  ['M.hijrah', 'Hijrah'],
  ['R2.12', 'Polygyny'],
  ['M1.09', 'Wives now'],
]

const cap = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase())

export function cardRows(profile: Pick<MatchProfile, 'gender' | 'answers' | 'country' | 'city'>, dateOfBirth?: string | null) {
  const gender = (profile.gender ?? 'female') as Gender
  const answers = (profile.answers ?? {}) as Answers
  const items = new Map(allProfileItems(gender).map((i) => [i.id, i]))
  const rows: [string, string][] = []
  const age = ageOn(dateOfBirth)
  if (age !== null) rows.push(['Age', String(age)])
  rows.push(['Lives in', [profile.city, profile.country].filter(Boolean).map((s) => cap(String(s))).join(', ')])
  for (const [id, label] of CARD_ITEMS) {
    const item = items.get(id)
    const a = answers[id]
    if (!item || !a) continue
    // The value only: never the "why" text or how important it is.
    let text = answerText(item, { v: a.v })
    if (item.format === 'text') text = text.slice(0, 120)
    if (text) rows.push([label, text])
  }
  return rows
}

// After the wali agrees (and for the wali's decision): the details named in the privacy notice.
export function detailsForWali(man: MatchProfile, member: ReadinessMember) {
  const answers = (man.answers ?? {}) as Answers
  const v = man.verification ?? {}
  const positive = (man.referrals ?? []).filter((r) => r.outcome === 'positive').length
  const g = man.guardian
  return {
    name: member.fullName || member.displayName,
    masjid: typeof answers['M1.02']?.v === 'string' ? (answers['M1.02'].v as string) : '',
    representative: g?.route === 'representative' ? [g.name, g.relationship, g.phone, g.email].filter(Boolean).join(' · ') : 'None',
    wivesNow: typeof answers['M1.09']?.v === 'number' ? (answers['M1.09'].v as number) : 0,
    checks: [
      `ID ${v.idStatus === 'verified' ? 'verified' : 'not verified'}`,
      `Masjid ${v.masjidOutcome === 'confirmed' ? 'confirmed' : 'not confirmed'}`,
      `${positive} of 3 referrals positive`,
    ].join(' · '),
  }
}

export function waliContact(woman: MatchProfile) {
  const g = woman.guardian
  if (!g) return ''
  return [g.name, g.relationship, g.phone, g.email].filter(Boolean).join(' · ')
}
