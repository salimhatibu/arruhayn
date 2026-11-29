// The matching engine (spec section 7). Pure functions only, so it can be tested and run anywhere:
// turn answers into a comparable profile, rule out impossible pairs, score each direction, take the
// geometric mean, then hand out at most N suggestions per person, best first, spreading demand.

import type { Gender } from '@/readiness/bank'
import type { Answer, Answers } from '@/readiness/rules'

// ---------------------------------------------------------------------------------------------
// Profiles

export type Importance = 'none' | 'nice' | 'important' | 'non-negotiable'
type Pref<T> = { value: T; imp: Importance }

export type Profile = {
  id: string
  gender: Gender
  age: number | null
  country: string
  city: string
  nationalities: string[]
  ethnicities: string[]
  languages: string[]
  height: number | null
  build: string | null
  complexion: string | null
  revert: boolean
  education: string | null
  occupation: string
  marital: string | null
  childrenCount: number
  practice: string[]
  manhaj: string | null
  // Men: no / later / yes. Women: open to being a later wife (yes/no).
  polygynySelf: string | null
  // Women only: would accept her husband taking another wife (yes/no).
  acceptsCoWife: string | null
  wivesNow: number
  wifeWork: string | null
  furtherStudy: string | null
  childrenWanted: [number, number] | null
  childrenTiming: string | null
  housing: string | null
  familyProximity: string | null
  socialMedia: string | null
  houseHelp: string | null
  medicalCheck: string | null
  interculturalOpen: string | null
  familyAcceptsIntercultural: string | null
  dependents: string | null
  healthDisclosure: string | null
  hijrah: string | null
  relocate: string | null
  contract: string[]
  contractNonNegotiable: string[]
  currency: string | null
  mahr: [number, number] | number | null
  provision: [number, number] | number | null
  meeting: string | null
  // 0 to 1, from readiness scores and verification.
  deen: number | null
  character: number | null
  referralsPositive: number
  poolSince: number
  masjidArea: string
  wanted: {
    age: Pref<[number, number] | null>
    ethnicity: Pref<string[]>
    height: Pref<[number, number] | null>
    build: Pref<string[]>
    languages: Pref<string[]>
    education: Pref<string | null>
    practice: Pref<string[]>
    location: Pref<string | null>
    complexion: Pref<string[]>
    marital: Pref<string | null>
    revert: Pref<string | null>
    children: Pref<string | null>
    polygyny: Pref<string | null>
  }
}

const str = (a: Answer | undefined): string | null => (typeof a?.v === 'string' && a.v ? a.v : null)
const num = (a: Answer | undefined): number | null => (typeof a?.v === 'number' && Number.isFinite(a.v) ? a.v : null)
const arr = (a: Answer | undefined): string[] => (Array.isArray(a?.v) ? (a!.v as unknown[]).filter((x): x is string => typeof x === 'string') : [])
const pair = (a: Answer | undefined): [number, number] | null =>
  Array.isArray(a?.v) && a!.v.length === 2 && a!.v.every((x) => typeof x === 'number' && Number.isFinite(x))
    ? ([Math.min(...(a!.v as number[])), Math.max(...(a!.v as number[]))] as [number, number])
    : null
const imp = (a: Answer | undefined): Importance => (a?.imp as Importance) ?? 'important'

// Splits free text like "Somali, Kenyan / Arab" into lower-case tokens.
export function tokens(text: string | null | undefined): string[] {
  if (!text) return []
  return [
    ...new Set(
      text
        .toLowerCase()
        .split(/[,;/|\n]+|\band\b/)
        .map((t) => t.replace(/\(.*?\)/g, '').replace(/\b(fluent|good|basic|native|some|a little)\b/g, '').trim())
        .filter(Boolean),
    ),
  ]
}
const ANY = new Set(['any', 'anyone', 'all', 'no preference', 'none', 'not important', 'any nationality', 'any ethnicity'])
const isAny = (list: string[]) => list.length === 0 || list.some((t) => ANY.has(t))

export function ageOn(dob: string | null | undefined, today = new Date()): number | null {
  if (!dob) return null
  const d = new Date(dob)
  if (Number.isNaN(d.getTime())) return null
  let age = today.getUTCFullYear() - d.getUTCFullYear()
  const m = today.getUTCMonth() - d.getUTCMonth()
  if (m < 0 || (m === 0 && today.getUTCDate() < d.getUTCDate())) age -= 1
  return age
}

export type ProfileInput = {
  id: string
  gender: Gender
  dateOfBirth?: string | null
  country?: string | null
  city?: string | null
  answers: Answers
  deen?: number | null
  character?: number | null
  referralsPositive?: number
  poolSince?: string | number | null
  masjidArea?: string | null
}

export function toProfile(input: ProfileInput): Profile {
  const a = input.answers
  const money = (id: string) => (input.gender === 'female' ? pair(a[id]) : num(a[id]))
  return {
    id: input.id,
    gender: input.gender,
    age: ageOn(input.dateOfBirth),
    country: (input.country ?? '').trim().toLowerCase(),
    city: (input.city ?? '').trim().toLowerCase(),
    nationalities: tokens(str(a['R1.02'])),
    ethnicities: tokens(str(a['R1.03'])),
    languages: tokens(str(a['M.languages'])),
    height: num(a['R1.06']),
    build: str(a['R1.07']),
    complexion: str(a['R1.08']),
    revert: str(a['R1.09']) === 'yes',
    education: str(a['R1.10']),
    occupation: str(a['M.occupation']) ?? '',
    marital: str(a['R1.12']),
    childrenCount: num(a['M.childrenCount']) ?? 0,
    practice: arr(a['M.practice']),
    manhaj: str(a['R6.01']),
    polygynySelf: str(a['R2.12']),
    acceptsCoWife: input.gender === 'female' ? str(a['R2.13']) : null,
    wivesNow: input.gender === 'male' ? (num(a['M1.09']) ?? 0) : 0,
    wifeWork: str(a['R6.02']),
    furtherStudy: str(a['R8.04']),
    childrenWanted: pair(a['R4.06']),
    childrenTiming: str(a['R7.03']),
    housing: str(a['R7.13']),
    familyProximity: str(a['R9.07']),
    socialMedia: str(a['R8.03']),
    houseHelp: str(a['R8.11']),
    medicalCheck: str(a['R8.10']),
    interculturalOpen: str(a['R3.01']),
    familyAcceptsIntercultural: str(a['R3.07']),
    dependents: str(a['R7.08']),
    healthDisclosure: str(a['R1.19']),
    hijrah: str(a['M.hijrah']),
    relocate: str(a['M1.04']),
    contract: arr(a['M1.05']),
    contractNonNegotiable: input.gender === 'female' ? arr(a['M1.05b']) : [],
    currency: str(a['M.currency']),
    mahr: money('M1.11'),
    provision: money('M1.12'),
    meeting: str(a['M1.13']),
    deen: input.deen ?? null,
    character: input.character ?? null,
    referralsPositive: input.referralsPositive ?? 0,
    poolSince: input.poolSince ? new Date(input.poolSince).getTime() : Date.now(),
    masjidArea: (input.masjidArea ?? '').trim().toLowerCase(),
    wanted: {
      age: { value: pair(a['R5.01']), imp: imp(a['R5.01']) },
      ethnicity: { value: tokens(str(a['R5.02'])), imp: imp(a['R5.02']) },
      height: { value: pair(a['R5.03']), imp: imp(a['R5.03']) },
      build: { value: arr(a['R5.03b']), imp: imp(a['R5.03b']) },
      languages: { value: tokens(str(a['R5.04'])), imp: imp(a['R5.04']) },
      education: { value: str(a['R5.05']), imp: imp(a['R5.05']) },
      practice: { value: arr(a['R5.06']), imp: imp(a['R5.06']) },
      location: { value: str(a['R5.08']), imp: imp(a['R5.08']) },
      complexion: { value: arr(a['R5.09']), imp: imp(a['R5.09']) },
      marital: { value: str(a['R5.10a']), imp: imp(a['R5.10a']) },
      revert: { value: str(a['R5.10b']), imp: imp(a['R5.10b']) },
      children: { value: str(a['R5.10c']), imp: imp(a['R5.10c']) },
      polygyny: { value: str(a['R5.11']), imp: imp(a['R5.11']) },
    },
  }
}

// ---------------------------------------------------------------------------------------------
// Field comparisons. Each returns 0 to 1, or null when there is nothing to compare.

const EDUCATION_RANK: Record<string, number> = { none: 0, secondary: 1, islamic: 2, diploma: 2, degree: 3, postgraduate: 4 }

const overlap = (a: string[], b: string[]) => a.some((x) => b.some((y) => x === y || x.includes(y) || y.includes(x)))

function inRange(value: number | null, range: [number, number] | null, soft: number): number | null {
  if (value === null || !range) return null
  const [lo, hi] = range
  if (value >= lo && value <= hi) return 1
  const off = value < lo ? lo - value : value - hi
  return Math.max(0, 1 - off / soft)
}

function rangeOverlap(a: [number, number] | null, b: [number, number] | null): number | null {
  if (!a || !b) return null
  if (a[0] <= b[1] && b[0] <= a[1]) return 1
  const gap = a[1] < b[0] ? b[0] - a[1] : a[0] - b[1]
  return Math.max(0, 1 - gap / 3)
}

// Ordered scales: 1 minus the normalised distance.
function scale(order: string[], a: string | null, b: string | null): number | null {
  const i = a ? order.indexOf(a) : -1
  const j = b ? order.indexOf(b) : -1
  if (i < 0 || j < 0) return null
  return 1 - Math.abs(i - j) / (order.length - 1)
}

const SOCIAL = ['none', 'private', 'limits', 'fine']
const HELP = ['never', 'occasional', 'live-out', 'live-in']
const PROXIMITY = ['same-area', 'same-city', 'same-country', 'anywhere']
const TIMING = ['soon', '1y', 'later']

function locationFit(want: string | null, a: Profile, b: Profile): number | null {
  if (!want) return null
  const sameCity = a.city && a.city === b.city && a.country === b.country
  const sameCountry = a.country && a.country === b.country
  const willMove = (p: Profile, abroad: boolean) => p.relocate === 'abroad' || (!abroad && p.relocate === 'city')
  switch (want) {
    case 'same-city':
      return sameCity ? 1 : sameCountry ? 0.4 : 0
    case 'same-country':
      return sameCountry ? 1 : willMove(b, true) ? 0.6 : 0
    case 'will-move':
    case 'anywhere':
      return 1
    default:
      return null
  }
}

// What she plans about work, against what he accepts.
function wifeWorkFit(woman: string | null, man: string | null): number | null {
  if (!woman || !man) return null
  // Her answers: yes (stay home), after-children, home-business, no (will work).
  // His answers: home, home-business, her-choice, work.
  const table: Record<string, Record<string, number>> = {
    yes: { home: 1, 'home-business': 1, 'her-choice': 1, work: 0.4 },
    'after-children': { home: 0.6, 'home-business': 0.8, 'her-choice': 1, work: 0.8 },
    'home-business': { home: 0.4, 'home-business': 1, 'her-choice': 1, work: 0.8 },
    no: { home: 0, 'home-business': 0.4, 'her-choice': 1, work: 1 },
  }
  return table[woman]?.[man] ?? null
}

function hijrahFit(a: Profile, b: Profile): number | null {
  if (!a.hijrah || !b.hijrah) return null
  if (a.hijrah === b.hijrah) return 1
  if (a.hijrah === 'maybe' || b.hijrah === 'maybe') return 0.6
  return 0.1
}

function sameOr(a: string | null, b: string | null, flexible?: string): number | null {
  if (!a || !b) return null
  if (a === b) return 1
  if (flexible && (a === flexible || b === flexible)) return 0.7
  return 0
}

// Converts an amount to US dollars with the facilitator's rates (units of USD per 1 unit).
export function toUsd(amount: number, currency: string | null, rates: Record<string, number>): number | null {
  if (!currency) return null
  const rate = currency === 'USD' ? 1 : rates[currency]
  return rate ? amount * rate : null
}

function moneyFit(woman: Profile, man: Profile, field: 'mahr' | 'provision', rates: Record<string, number>): number | null {
  const want = woman[field]
  const give = man[field]
  if (!Array.isArray(want) || typeof give !== 'number') return null
  const lo = toUsd(want[0], woman.currency, rates)
  const hi = toUsd(want[1], woman.currency, rates)
  const has = toUsd(give, man.currency, rates)
  if (lo === null || hi === null || has === null) return null
  if (field === 'mahr') {
    if (has >= lo && has <= hi) return 1
    if (has > hi) return 1
    return lo > 0 ? Math.max(0, has / lo) : 1
  }
  if (has >= lo) return 1
  return lo > 0 ? Math.max(0, has / lo) : 1
}

const WEIGHT: Record<Importance, number> = { none: 0, nice: 1, important: 2, 'non-negotiable': 2 }

// ---------------------------------------------------------------------------------------------
// Step 2: hard filters (both directions)

type Check = { field: string; score: number | null; imp: Importance }

// How well B meets each of A's stated preferences.
function preferenceChecks(a: Profile, b: Profile): Check[] {
  const w = a.wanted
  const ed = (x: string | null) => (x ? (EDUCATION_RANK[x] ?? null) : null)
  const accepts = (pref: string | null, applies: boolean): number | null => (applies ? (pref === 'no' ? 0 : pref === 'yes' ? 1 : null) : 1)
  return [
    { field: 'age', score: inRange(b.age, w.age.value, 5), imp: w.age.imp },
    {
      field: 'ethnicity',
      score: isAny(w.ethnicity.value) ? 1 : b.nationalities.length + b.ethnicities.length === 0 ? null : overlap(w.ethnicity.value, [...b.nationalities, ...b.ethnicities]) ? 1 : 0,
      imp: w.ethnicity.imp,
    },
    { field: 'height', score: inRange(b.height, w.height.value, 10), imp: w.height.imp },
    { field: 'build', score: w.build.value.length === 0 || !b.build ? null : w.build.value.includes(b.build) ? 1 : 0, imp: w.build.imp },
    {
      field: 'languages',
      score: isAny(w.languages.value) ? null : b.languages.length === 0 ? null : overlap(w.languages.value, b.languages) ? 1 : 0,
      imp: w.languages.imp,
    },
    {
      field: 'education',
      score: (() => {
        const need = ed(w.education.value)
        const has = ed(b.education)
        if (need === null || has === null) return null
        return has >= need ? 1 : Math.max(0, 1 - (need - has) / 2)
      })(),
      imp: w.education.imp,
    },
    {
      field: 'practice',
      score: w.practice.value.length === 0 ? null : w.practice.value.filter((p) => b.practice.includes(p)).length / w.practice.value.length,
      imp: w.practice.imp,
    },
    { field: 'location', score: locationFit(w.location.value, a, b), imp: w.location.imp },
    {
      field: 'complexion',
      score: w.complexion.value.length === 0 || w.complexion.value.includes('any') || !b.complexion ? null : w.complexion.value.includes(b.complexion) ? 1 : 0,
      imp: w.complexion.imp,
    },
    { field: 'marital', score: accepts(w.marital.value, b.marital === 'divorced' || b.marital === 'widowed' || b.marital === 'married'), imp: w.marital.imp },
    { field: 'revert', score: accepts(w.revert.value, b.revert), imp: w.revert.imp },
    { field: 'children', score: accepts(w.children.value, b.childrenCount > 0), imp: w.children.imp },
  ]
}

// Polygyny: his intention (and any current wife) must be within what she accepts.
function polygynyOk(woman: Profile, man: Profile): boolean {
  const seeks = man.polygynySelf === 'yes' || man.polygynySelf === 'later'
  const married = man.wivesNow > 0 || man.marital === 'married'
  const pref = woman.wanted.polygyny.value
  const acceptsLater = woman.polygynySelf === 'yes' || pref === 'later-wife' || pref === 'both'
  const acceptsCoWife = woman.acceptsCoWife === 'yes' || pref === 'his-choice' || pref === 'both'
  if (married && !acceptsLater) return false
  if (seeks && !acceptsCoWife) return false
  return true
}

export type FilterResult = { ok: true } | { ok: false; reason: string }

export function hardFilter(a: Profile, b: Profile): FilterResult {
  if (a.gender === b.gender) return { ok: false, reason: 'same gender' }
  const woman = a.gender === 'female' ? a : b
  const man = a.gender === 'female' ? b : a
  for (const [x, y] of [
    [a, b],
    [b, a],
  ] as const) {
    for (const c of preferenceChecks(x, y)) {
      if (c.imp === 'non-negotiable' && c.score !== null && c.score < 1) return { ok: false, reason: `non-negotiable ${c.field}` }
    }
  }
  if (a.languages.length && b.languages.length && !overlap(a.languages, b.languages)) return { ok: false, reason: 'no shared language' }
  const differentCountry = a.country && b.country && a.country !== b.country
  if (differentCountry && a.relocate !== 'abroad' && b.relocate !== 'abroad') return { ok: false, reason: 'neither will move abroad' }
  if (!polygynyOk(woman, man)) return { ok: false, reason: 'polygyny' }
  if (woman.contractNonNegotiable.some((c) => !man.contract.includes(c))) return { ok: false, reason: 'contract condition' }
  const sameCulture = overlap([...a.ethnicities, ...a.nationalities], [...b.ethnicities, ...b.nationalities])
  if (!sameCulture && (a.interculturalOpen === 'no' || b.interculturalOpen === 'no' || a.familyAcceptsIntercultural === 'no' || b.familyAcceptsIntercultural === 'no'))
    return { ok: false, reason: 'culture' }
  const differentCity = a.city !== b.city || differentCountry
  if (differentCity && a.meeting === 'local' && b.meeting === 'local') return { ok: false, reason: 'meetings impossible' }
  if (a.medicalCheck === 'no' || b.medicalCheck === 'no') return { ok: false, reason: 'medical check' }
  return { ok: true }
}

// ---------------------------------------------------------------------------------------------
// Step 3: scores

export const GROUPS = ['deen', 'character', 'life', 'money', 'family', 'personal'] as const
export type Group = (typeof GROUPS)[number]
export const DEFAULT_GROUP_WEIGHTS: Record<Group, number> = { deen: 30, character: 20, life: 25, money: 10, family: 10, personal: 5 }
export const GROUP_LABELS: Record<Group, string> = {
  deen: 'Deen and manhaj',
  character: 'Character',
  life: 'Life plan',
  money: 'Money and mahr',
  family: 'Family fit',
  personal: 'Personal preferences',
}

type Part = { group: Group; key: string; score: number | null; weight: number }

function parts(a: Profile, b: Profile, rates: Record<string, number>): Part[] {
  const woman = a.gender === 'female' ? a : b
  const man = a.gender === 'female' ? b : a
  const prefs = preferenceChecks(a, b)
  const pref = (field: string) => prefs.find((p) => p.field === field)!
  const fromPref = (group: Group, field: string): Part => ({ group, key: field, score: pref(field).score, weight: WEIGHT[pref(field).imp] })
  const sameCulture = overlap([...a.ethnicities, ...a.nationalities], [...b.ethnicities, ...b.nationalities])
  const accept = (x: string | null) => (x === 'yes' ? 1 : x === 'unsure' ? 0.5 : x === 'no' ? 0 : null)
  return [
    fromPref('deen', 'practice'),
    { group: 'deen', key: 'manhaj', score: a.manhaj === 'yes' ? (b.manhaj === 'yes' ? 1 : b.manhaj === 'unsure' ? 0.5 : 0) : null, weight: 2 },
    { group: 'deen', key: 'readiness-deen', score: b.deen, weight: 1 },
    { group: 'character', key: 'readiness-character', score: b.character, weight: 2 },
    { group: 'character', key: 'referrals', score: Math.min(1, b.referralsPositive / 3), weight: 1 },
    fromPref('life', 'location'),
    { group: 'life', key: 'children-wanted', score: rangeOverlap(a.childrenWanted, b.childrenWanted), weight: 2 },
    { group: 'life', key: 'children-timing', score: a.childrenTiming === 'undecided' || b.childrenTiming === 'undecided' ? null : scale(TIMING, a.childrenTiming, b.childrenTiming), weight: 1 },
    { group: 'life', key: 'housing', score: sameOr(a.housing, b.housing, 'flexible'), weight: 1 },
    { group: 'life', key: 'family-proximity', score: scale(PROXIMITY, a.familyProximity, b.familyProximity), weight: 1 },
    { group: 'life', key: 'social-media', score: scale(SOCIAL, a.socialMedia, b.socialMedia), weight: 1 },
    { group: 'life', key: 'house-help', score: scale(HELP, a.houseHelp, b.houseHelp), weight: 0.5 },
    { group: 'life', key: 'wife-work', score: wifeWorkFit(woman.wifeWork, man.wifeWork), weight: 2 },
    { group: 'life', key: 'hijrah', score: hijrahFit(a, b), weight: 1 },
    { group: 'money', key: 'mahr', score: moneyFit(woman, man, 'mahr', rates), weight: 1 },
    { group: 'money', key: 'provision', score: moneyFit(woman, man, 'provision', rates), weight: 2 },
    { group: 'family', key: 'culture', score: sameCulture ? 1 : Math.min(accept(a.familyAcceptsIntercultural) ?? 0.5, accept(b.familyAcceptsIntercultural) ?? 0.5), weight: 1 },
    fromPref('personal', 'age'),
    fromPref('personal', 'ethnicity'),
    fromPref('personal', 'height'),
    fromPref('personal', 'build'),
    fromPref('personal', 'complexion'),
    fromPref('personal', 'education'),
    fromPref('personal', 'languages'),
    fromPref('personal', 'marital'),
    fromPref('personal', 'revert'),
    fromPref('personal', 'children'),
  ]
}

export type OneWay = { score: number; groups: Record<Group, number>; parts: Part[] }

// S(A→B): how well B fits what A wants.
export function oneWay(a: Profile, b: Profile, weights: Record<Group, number> = DEFAULT_GROUP_WEIGHTS, rates: Record<string, number> = {}): OneWay {
  const all = parts(a, b, rates)
  const groups = {} as Record<Group, number>
  let total = 0
  let weightSum = 0
  for (const g of GROUPS) {
    const ps = all.filter((p) => p.group === g && p.score !== null && p.weight > 0)
    const w = ps.reduce((s, p) => s + p.weight, 0)
    // Nothing to compare in a group counts as neutral, not as a mismatch.
    groups[g] = w ? ps.reduce((s, p) => s + (p.score as number) * p.weight, 0) / w : 1
    total += groups[g] * (weights[g] ?? 0)
    weightSum += weights[g] ?? 0
  }
  return { score: weightSum ? total / weightSum : 0, groups, parts: all }
}

export function mutual(a: Profile, b: Profile, weights?: Record<Group, number>, rates?: Record<string, number>) {
  const ab = oneWay(a, b, weights, rates)
  const ba = oneWay(b, a, weights, rates)
  return { score: Math.sqrt(ab.score * ba.score), ab, ba }
}

export const band = (score: number) => (score >= 0.85 ? 'Very high' : score >= 0.72 ? 'High' : 'Good')

// ---------------------------------------------------------------------------------------------
// The three strongest points of alignment, in plain words, for a suggestion card.

const ALIGN_TEXT: Record<string, (a: Profile, b: Profile) => string | null> = {
  practice: () => 'Their practice meets what you asked for',
  manhaj: () => 'Both follow the Salafi manhaj',
  location: (a, b) => (a.city && a.city === b.city ? 'You live in the same city' : a.country === b.country ? 'You live in the same country' : null),
  'children-wanted': () => 'You want a similar number of children',
  'children-timing': () => 'You agree on when to have children',
  housing: (a) => (a.housing === 'separate' ? 'You both want a separate home' : 'You agree on living arrangements'),
  'family-proximity': () => 'You agree on how near family to live',
  'social-media': () => 'You agree on social media',
  'wife-work': () => 'You agree on work and staying at home',
  hijrah: (a) => (a.hijrah === 'yes' ? 'You both plan hijrah' : null),
  culture: (a, b) => (overlap(a.ethnicities, b.ethnicities) ? 'You share a culture' : 'Both families are open to another culture'),
  provision: () => 'Your expectations of provision fit',
  mahr: () => 'Your expectations of the mahr fit',
  'readiness-character': () => 'Strong readiness results on character and communication',
  'readiness-deen': () => 'Strong readiness results on aqeedah and worship',
  age: () => 'Their age is in your range',
  education: () => 'Their education meets your minimum',
}

export function alignments(a: Profile, b: Profile, result: OneWay, n = 3): string[] {
  const strong = result.parts
    .filter((p) => p.score !== null && p.score >= 0.95 && p.weight > 0 && ALIGN_TEXT[p.key])
    .sort((x, y) => (DEFAULT_GROUP_WEIGHTS[y.group] * y.weight) - (DEFAULT_GROUP_WEIGHTS[x.group] * x.weight))
  const out: string[] = []
  for (const p of strong) {
    const text = ALIGN_TEXT[p.key](a, b)
    if (text && !out.includes(text)) out.push(text)
    if (out.length === n) break
  }
  return out
}

// ---------------------------------------------------------------------------------------------
// Step 4: hand out suggestions

export type Settings = {
  weights?: Record<Group, number>
  rates?: Record<string, number>
  threshold?: number
  maxSuggestions?: number
}

export type Candidate = { a: string; b: string; score: number }

const pairKey = (x: string, y: string) => (x < y ? `${x}|${y}` : `${y}|${x}`)
export { pairKey }

// Pairs every eligible woman and man, best first. `current` counts suggestions each person already
// has open; `blocked` holds pairs never to suggest again (declined, expired, ended, already open).
export function planSuggestions(
  pool: Profile[],
  opts: Settings & { current?: Record<string, number>; blocked?: Set<string> } = {},
): Candidate[] {
  const threshold = opts.threshold ?? 0.6
  const max = opts.maxSuggestions ?? 5
  const count: Record<string, number> = { ...(opts.current ?? {}) }
  const women = pool.filter((p) => p.gender === 'female')
  const men = pool.filter((p) => p.gender === 'male')
  const scored: (Candidate & { sameArea: boolean; waiting: number })[] = []
  for (const w of women) {
    for (const m of men) {
      if (opts.blocked?.has(pairKey(w.id, m.id))) continue
      if (!hardFilter(w, m).ok) continue
      const s = mutual(w, m, opts.weights, opts.rates).score
      if (s < threshold) continue
      const sameArea = Boolean((w.city && w.city === m.city) || (w.masjidArea && w.masjidArea === m.masjidArea))
      scored.push({ a: w.id, b: m.id, score: s, sameArea, waiting: Math.min(w.poolSince, m.poolSince) })
    }
  }
  scored.sort((x, y) => {
    if (Math.abs(x.score - y.score) >= 0.02) return y.score - x.score
    if (x.sameArea !== y.sameArea) return x.sameArea ? -1 : 1
    return x.waiting - y.waiting
  })
  // Greedy, best pairs first: each person is in at most `max` open suggestions, which also caps how
  // many lists anyone appears in, so a few profiles can't be suggested to everyone.
  const chosen: Candidate[] = []
  for (const c of scored) {
    if ((count[c.a] ?? 0) >= max || (count[c.b] ?? 0) >= max) continue
    count[c.a] = (count[c.a] ?? 0) + 1
    count[c.b] = (count[c.b] ?? 0) + 1
    chosen.push({ a: c.a, b: c.b, score: Math.round(c.score * 1000) / 1000 })
  }
  return chosen
}

// ---------------------------------------------------------------------------------------------
// Friction questions (section 9): differences, worded as questions. Shown only after both accept.

const LABEL: Record<string, Record<string, string>> = {
  housing: { separate: 'a separate home', 'his-parents': 'living with his parents', 'her-parents': 'living with her parents', flexible: 'flexible' },
  timing: { soon: 'soon', '1y': 'after about a year', later: 'later', undecided: 'undecided' },
  proximity: { 'same-area': 'in the same area as family', 'same-city': 'in the same city as family', 'same-country': 'in the same country as family', anywhere: 'anywhere' },
}

export function frictions(woman: Profile, man: Profile, rates: Record<string, number> = {}): string[] {
  const out: string[] = []
  const cw = woman.childrenWanted
  const cm = man.childrenWanted
  if (cw && cm && rangeOverlap(cw, cm)! < 1) out.push(`She would like ${cw[0]} to ${cw[1]} children and he would like ${cm[0]} to ${cm[1]}. How do you each see this?`)
  if (woman.childrenTiming && man.childrenTiming && woman.childrenTiming !== man.childrenTiming)
    out.push(`She would like children ${LABEL.timing[woman.childrenTiming] ?? woman.childrenTiming}; he would like them ${LABEL.timing[man.childrenTiming] ?? man.childrenTiming}. Talk this through.`)
  const ww = wifeWorkFit(woman.wifeWork, man.wifeWork)
  if (ww !== null && ww < 1) out.push('You see her work and staying at home differently. Agree what happens before and after children.')
  if (woman.housing && man.housing && woman.housing !== man.housing && woman.housing !== 'flexible' && man.housing !== 'flexible')
    out.push(`She wants ${LABEL.housing[woman.housing]}; he wants ${LABEL.housing[man.housing]}. Where will you live?`)
  if (woman.familyProximity && man.familyProximity && woman.familyProximity !== man.familyProximity)
    out.push(`She wants to live ${LABEL.proximity[woman.familyProximity]}; he wants ${LABEL.proximity[man.familyProximity]}.`)
  if (woman.hijrah && man.hijrah && woman.hijrah !== man.hijrah) out.push('Your plans for hijrah differ. Where do you see yourselves in five years?')
  const mahr = moneyFit(woman, man, 'mahr', rates)
  if (mahr !== null && mahr < 1) out.push('Her preferred mahr is above the amount he entered. Discuss it with the wali.')
  const prov = moneyFit(woman, man, 'provision', rates)
  if (prov !== null && prov < 1) out.push('Her expected monthly provision is above what he expects to give. Go through a real budget together.')
  if (woman.socialMedia && man.socialMedia && woman.socialMedia !== man.socialMedia) out.push('You see social media differently. Agree on accounts, privacy and limits.')
  if (woman.houseHelp && man.houseHelp && Math.abs(HELP.indexOf(woman.houseHelp) - HELP.indexOf(man.houseHelp)) >= 2) out.push('You see house-help differently. Will there be a maid, and on what terms?')
  if (woman.contract.length) {
    const missing = woman.contract.filter((c) => !man.contract.includes(c))
    if (missing.length) out.push('She would like contract conditions he did not tick as accepted. Go through each one with the wali.')
  }
  if (man.polygynySelf === 'yes' || man.polygynySelf === 'later') out.push('He intends to marry more than one wife. Discuss it openly, with the wali present.')
  if (man.wivesNow > 0) out.push(`He is currently married (${man.wivesNow} wife${man.wivesNow === 1 ? '' : 'ves'}). The wali should hear how he will be just and provide for both homes.`)
  // Disclosure reminders
  for (const p of [woman, man]) {
    const who = p === woman ? 'She' : 'He'
    if (p.healthDisclosure === 'yes') out.push(`${who} indicated a health matter to disclose before marriage. Please do so with the family before Meeting 2.`)
    if (p.dependents === 'yes') out.push(`${who} supports family members financially. Discuss what this means for the household.`)
    if (p.childrenCount > 0) out.push(`${who} has ${p.childrenCount} child${p.childrenCount === 1 ? '' : 'ren'}. Discuss where they will live and how they will be cared for.`)
  }
  out.push('Arrange the premarital medical check before any commitment.')
  return out
}

// What a suggestion card shows before acceptance (section 7). No names, contacts, free text or health.
export type Card = {
  age: number | null
  country: string
  city: string
  nationality: string
  ethnicity: string
  height: number | null
  build: string | null
  education: string | null
  occupation: string
  marital: string | null
  childrenCount: number
  revert: boolean
  manhaj: string | null
  practice: string[]
  languages: string[]
  childrenWanted: [number, number] | null
  wifeWork: string | null
  housing: string | null
  hijrah: string | null
  polygyny: string | null
}

export function cardFor(p: Profile, raw: Answers): Card {
  const text = (id: string) => (typeof raw[id]?.v === 'string' ? (raw[id]!.v as string).slice(0, 120) : '')
  return {
    age: p.age,
    country: p.country,
    city: p.city,
    nationality: text('R1.02'),
    ethnicity: text('R1.03'),
    height: p.height,
    build: p.build,
    education: p.education,
    occupation: p.occupation.slice(0, 80),
    marital: p.marital,
    childrenCount: p.childrenCount,
    revert: p.revert,
    manhaj: p.manhaj,
    practice: p.practice,
    languages: p.languages,
    childrenWanted: p.childrenWanted,
    wifeWork: p.wifeWork,
    housing: p.housing,
    hijrah: p.hijrah,
    polygyny: p.polygynySelf,
  }
}

// Parses the facilitator's rates text: one "CODE = USD value" per line.
export function parseRates(text: string | null | undefined): Record<string, number> {
  const out: Record<string, number> = { USD: 1 }
  for (const line of (text ?? '').split(/\n|,/)) {
    const m = line.match(/^\s*([A-Za-z]{3})\s*[=:]\s*([0-9.]+)\s*$/)
    if (m) out[m[1].toUpperCase()] = Number(m[2])
  }
  return out
}
