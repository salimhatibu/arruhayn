// The people behind a profile: the wali (women) or representative (men), a masjid contact, and three
// referrals. Pure checks, shared by the profile route and the tests.

import type { Gender } from '@/readiness/bank'

export type Guardian = {
  name: string
  relationship: string
  route: 'wali' | 'imam' | 'representative' | 'none' | ''
  phone: string
  email: string
  country: string
  agreed: boolean
}
export type MasjidContact = { name: string; role: string; phone: string }
export type Referral = {
  name: string
  relationship: string
  yearsKnown: number | null
  phone: string
  email: string
  country: string
  masjidLink: boolean
  closeRelative: boolean
  agreed: boolean
}
export type People = { guardian: Guardian; masjidContact: MasjidContact; referrals: Referral[] }

const t = (v: unknown, max = 160) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const b = (v: unknown) => v === true
const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(80, Math.round(v))) : null)
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^\+?[0-9 ()-]{7,20}$/

export function cleanPeople(input: unknown, gender: Gender): People {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const g = (raw.guardian ?? {}) as Record<string, unknown>
  const m = (raw.masjidContact ?? {}) as Record<string, unknown>
  const routes = gender === 'female' ? ['wali', 'imam'] : ['representative', 'none']
  const refs = Array.isArray(raw.referrals) ? raw.referrals.slice(0, 3) : []
  return {
    guardian: {
      name: t(g.name),
      relationship: t(g.relationship, 80),
      route: (routes.includes(g.route as string) ? g.route : '') as Guardian['route'],
      phone: t(g.phone, 30),
      email: t(g.email, 160).toLowerCase(),
      country: t(g.country, 80),
      agreed: b(g.agreed),
    },
    masjidContact: { name: t(m.name), role: t(m.role, 80), phone: t(m.phone, 30) },
    referrals: refs.map((r) => {
      const x = (r ?? {}) as Record<string, unknown>
      return {
        name: t(x.name),
        relationship: t(x.relationship, 80),
        yearsKnown: n(x.yearsKnown),
        phone: t(x.phone, 30),
        email: t(x.email, 160).toLowerCase(),
        country: t(x.country, 80),
        masjidLink: b(x.masjidLink),
        closeRelative: b(x.closeRelative),
        agreed: b(x.agreed),
      }
    }),
  }
}

// Problems keyed by field path ("guardian.phone", "referrals.1.name", "referrals" for the set).
export function peopleProblems(p: People, gender: Gender): Record<string, string> {
  const out: Record<string, string> = {}
  const contact = (prefix: string, phone: string, email: string) => {
    if (!phone && !email) out[`${prefix}.phone`] = 'Give a phone number or an email address.'
    if (phone && !PHONE.test(phone)) out[`${prefix}.phone`] = 'Enter the phone number with its country code, such as +254 700 000000.'
    if (email && !EMAIL.test(email)) out[`${prefix}.email`] = 'Enter a valid email address.'
  }

  const g = p.guardian
  if (gender === 'female') {
    if (!g.route) out['guardian.route'] = 'Say whether this is your wali or an imam or qadi acting for you.'
    if (!g.name) out['guardian.name'] = 'Give his name.'
    if (!g.relationship) out['guardian.relationship'] = 'Say how he is related to you, or his role.'
    contact('guardian', g.phone, g.email)
    if (!g.country) out['guardian.country'] = 'Say which country he lives in.'
    if (!g.agreed) out['guardian.agreed'] = 'He must agree to be contacted before you submit.'
  } else {
    if (!g.route) out['guardian.route'] = 'Say whether you have a representative.'
    if (g.route === 'representative') {
      if (!g.name) out['guardian.name'] = 'Give his name.'
      if (!g.relationship) out['guardian.relationship'] = 'Say how he is related to you.'
      contact('guardian', g.phone, g.email)
      if (!g.agreed) out['guardian.agreed'] = 'He must agree to be contacted before you submit.'
    }
  }

  const m = p.masjidContact
  if (!m.name) out['masjidContact.name'] = 'Give the name of the imam or someone known at your masjid.'
  if (!m.role) out['masjidContact.role'] = 'Say what their role is.'
  if (!m.phone) out['masjidContact.phone'] = 'Give their phone number.'
  else if (!PHONE.test(m.phone)) out['masjidContact.phone'] = 'Enter the phone number with its country code.'

  if (p.referrals.length < 3) out.referrals = 'Give three referrals.'
  p.referrals.forEach((r, i) => {
    const k = `referrals.${i}`
    if (!r.name) out[`${k}.name`] = 'Give their name.'
    if (!r.relationship) out[`${k}.relationship`] = 'Say how they know you.'
    if (r.yearsKnown === null || r.yearsKnown < 2) out[`${k}.yearsKnown`] = 'A referral must have known you for at least two years.'
    contact(k, r.phone, r.email)
    if (!r.agreed) out[`${k}.agreed`] = 'They must agree to be contacted.'
  })
  if (p.referrals.length === 3) {
    if (!p.referrals.some((r) => r.masjidLink)) out.referrals = 'At least one referral must be connected to your masjid or a teacher.'
    else if (p.referrals.filter((r) => r.closeRelative).length > 1) out.referrals = 'At most one referral may be a close relative.'
    const keys = p.referrals.map((r) => (r.phone || r.email).replace(/\D/g, '') || r.email)
    if (new Set(keys.filter(Boolean)).size < keys.filter(Boolean).length) out.referrals = 'Each referral must be a different person.'
  }
  return out
}
