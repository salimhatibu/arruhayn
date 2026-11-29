// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { allProfileItems, consentsFor, MM_SECTIONS, sectionItems, sectionModule, STANDARD_AGENDA } from '@/matchmaking/bank'
import { cardRows } from '@/matchmaking/display'
import { frictions, hardFilter, mutual, pairKey, parseRates, planSuggestions, toProfile, toUsd, type Profile } from '@/matchmaking/engine'
import { cleanPeople, peopleProblems } from '@/matchmaking/people'
import type { Gender } from '@/readiness/bank'
import { checkAnswers, type Answers } from '@/readiness/rules'

const dob = (age: number) => `${new Date().getUTCFullYear() - age}-01-01`

// A plain, compatible pair; each test changes what it needs.
const base = (gender: Gender): Answers => ({
  'R1.02': { v: 'Kenyan' },
  'R1.03': { v: 'Swahili' },
  'M.languages': { v: 'English, Swahili' },
  'R1.10': { v: 'degree' },
  'R1.12': { v: 'never' },
  'M.childrenCount': { v: 0 },
  'R6.01': { v: 'yes' },
  'R2.12': { v: 'no' },
  'R4.06': { v: [2, 4] },
  'R7.03': { v: 'soon' },
  'R7.13': { v: 'separate' },
  'R9.07': { v: 'same-city' },
  'R8.10': { v: 'yes' },
  'R3.01': { v: 'yes' },
  'R3.07': { v: 'yes' },
  'M.hijrah': { v: 'maybe' },
  'M1.04': { v: 'city' },
  'M1.13': { v: 'local' },
  'M.currency': { v: 'KES' },
  ...(gender === 'female'
    ? { 'R6.02': { v: 'after-children' }, 'M1.11': { v: [50_000, 150_000] }, 'M1.12': { v: [40_000, 80_000] } }
    : { 'R6.02': { v: 'her-choice' }, 'M1.11': { v: 100_000 }, 'M1.12': { v: 60_000 }, 'M1.09': { v: 0 } }),
})

let n = 0
function person(gender: Gender, extra: Answers = {}, opts: { age?: number; city?: string; country?: string; poolSince?: string } = {}): Profile {
  n += 1
  return toProfile({
    id: `${gender === 'female' ? 'w' : 'm'}${n}`,
    gender,
    dateOfBirth: dob(opts.age ?? 28),
    country: opts.country ?? 'Kenya',
    city: opts.city ?? 'Nairobi',
    answers: { ...base(gender), ...extra },
    deen: 0.9,
    character: 0.85,
    referralsPositive: 3,
    poolSince: opts.poolSince ?? '2026-11-01',
  })
}

describe('matchmaking questions', () => {
  it('has unique question ids that all resolve, for both genders', () => {
    for (const g of ['female', 'male'] as Gender[]) {
      const ids = allProfileItems(g).map((i) => i.id)
      expect(new Set(ids).size).toBe(ids.length)
      expect(ids.length).toBeGreaterThan(30)
      for (const s of MM_SECTIONS) expect(sectionItems(s, g).every((i) => i.text)).toBe(true)
    }
  })

  it('asks men their polygyny intention once only', () => {
    const wanted = MM_SECTIONS.find((s) => s.id === 'wanted')!
    expect(sectionItems(wanted, 'male').some((i) => i.id === 'R5.11')).toBe(false)
    expect(sectionItems(wanted, 'female').some((i) => i.id === 'R5.11')).toBe(true)
    expect(sectionModule(wanted, 'male').items.some((i) => i.id === 'R5.11')).toBe(false)
  })

  it('needs every section answered before it passes the checks', () => {
    for (const s of MM_SECTIONS) expect(Object.keys(checkAnswers(sectionModule(s, 'female'), 'female', {})).length).toBeGreaterThan(0)
  })

  it('has gendered consent, a photo ban and an ID consent', () => {
    const f = consentsFor('female').map((c) => c.label).join(' ')
    const m = consentsFor('male').map((c) => c.label).join(' ')
    expect(f).toMatch(/not married and not in ‘iddah/)
    expect(m).toMatch(/declared any current marriage/)
    expect(f).toMatch(/photos/)
    expect(f).toMatch(/face blurred/)
  })

  it('has a standard agenda for all three meetings', () => {
    expect(new Set(STANDARD_AGENDA.map((a) => a.meeting))).toEqual(new Set([1, 2, 3]))
  })
})

describe('hard filters', () => {
  it('accepts a compatible pair', () => {
    expect(hardFilter(person('female'), person('male'))).toEqual({ ok: true })
  })

  it('rules out a broken non-negotiable in either direction', () => {
    const w = person('female', { 'R5.01': { v: [25, 30], imp: 'non-negotiable' } })
    expect(hardFilter(w, person('male', {}, { age: 40 }))).toMatchObject({ ok: false, reason: 'non-negotiable age' })
    expect(hardFilter(w, person('male', {}, { age: 29 })).ok).toBe(true)
    const m = person('male', { 'R5.01': { v: [20, 24], imp: 'non-negotiable' } })
    expect(hardFilter(person('female'), m).ok).toBe(false)
  })

  it('needs a shared language', () => {
    expect(hardFilter(person('female', { 'M.languages': { v: 'Arabic' } }), person('male', { 'M.languages': { v: 'Somali' } }))).toMatchObject({ ok: false })
  })

  it('needs someone willing to move when they live in different countries', () => {
    const w = person('female', {}, { country: 'Kenya' })
    expect(hardFilter(w, person('male', {}, { country: 'Tanzania', city: 'Dar' }))).toMatchObject({ ok: false, reason: 'neither will move abroad' })
    const willing = person('male', { 'M1.04': { v: 'abroad' }, 'M1.13': { v: 'travel' } }, { country: 'Tanzania', city: 'Dar' })
    expect(hardFilter(w, willing).ok).toBe(true)
  })

  it('never suggests a married man, or one seeking a second wife, to a woman who refuses it', () => {
    const w = person('female', { 'R2.13': { v: 'no' }, 'R5.11': { v: 'neither' } })
    expect(hardFilter(w, person('male', { 'M1.09': { v: 1 } }))).toMatchObject({ ok: false, reason: 'polygyny' })
    expect(hardFilter(w, person('male', { 'R2.12': { v: 'yes' } }))).toMatchObject({ ok: false, reason: 'polygyny' })
  })

  it("enforces a woman's non-negotiable contract condition", () => {
    const w = person('female', { 'M1.05': { v: ['study'] }, 'M1.05b': { v: ['study'] } })
    expect(hardFilter(w, person('male', { 'M1.05': { v: [] } }))).toMatchObject({ ok: false, reason: 'contract condition' })
    expect(hardFilter(w, person('male', { 'M1.05': { v: ['study'] } })).ok).toBe(true)
  })

  it('rules out a refused medical check and meetings that cannot happen', () => {
    expect(hardFilter(person('female', { 'R8.10': { v: 'no' } }), person('male')).ok).toBe(false)
    expect(hardFilter(person('female'), person('male', {}, { city: 'Mombasa' }))).toMatchObject({ ok: false, reason: 'meetings impossible' })
  })
})

describe('scores', () => {
  it('is mutual and between 0 and 1', () => {
    const w = person('female')
    const m = person('male')
    const r = mutual(w, m)
    expect(r.score).toBeGreaterThan(0.6)
    expect(r.score).toBeLessThanOrEqual(1)
    expect(mutual(m, w).score).toBeCloseTo(r.score, 5)
  })

  it('scores a worse fit lower', () => {
    const w = person('female', { 'R5.05': { v: 'postgraduate', imp: 'important' }, 'R5.06': { v: ['beard', 'masjid'], imp: 'important' } })
    const good = person('male', { 'R1.10': { v: 'postgraduate' }, 'M.practice': { v: ['beard', 'masjid'] } })
    const poor = person('male', { 'R1.10': { v: 'secondary' }, 'M.practice': { v: [] }, 'R7.13': { v: 'his-parents' }, 'M.hijrah': { v: 'yes' } })
    expect(mutual(w, good).score).toBeGreaterThan(mutual(w, poor).score)
  })
})

describe('planning suggestions', () => {
  it('gives nobody more than the limit, and keeps to the threshold', () => {
    const women = Array.from({ length: 8 }, () => person('female'))
    const men = Array.from({ length: 8 }, () => person('male'))
    const plan = planSuggestions([...women, ...men], { maxSuggestions: 5, threshold: 0.6 })
    const count: Record<string, number> = {}
    for (const c of plan) {
      count[c.a] = (count[c.a] ?? 0) + 1
      count[c.b] = (count[c.b] ?? 0) + 1
      expect(c.score).toBeGreaterThanOrEqual(0.6)
      expect(c.a.startsWith('w') && c.b.startsWith('m')).toBe(true)
    }
    expect(Math.max(...Object.values(count))).toBeLessThanOrEqual(5)
    expect(plan.length).toBeGreaterThan(0)
    expect(planSuggestions([...women, ...men], { threshold: 1.01 })).toEqual([])
  })

  it('counts open suggestions and never repeats a blocked pair', () => {
    const w = person('female')
    const m1 = person('male')
    const m2 = person('male')
    const plan = planSuggestions([w, m1, m2], { blocked: new Set([pairKey(w.id, m1.id)]) })
    expect(plan.map((c) => c.b)).toEqual([m2.id])
    expect(planSuggestions([w, m1, m2], { current: { [w.id]: 5 } })).toEqual([])
  })

  it('breaks near-ties by same area and then by longer waiting', () => {
    const w = person('female', { 'M1.13': { v: 'travel' } })
    const far = person('male', { 'M1.13': { v: 'travel' } }, { city: 'Mombasa', poolSince: '2026-01-01' })
    const near = person('male', { 'M1.13': { v: 'travel' } }, { poolSince: '2026-11-20' })
    const plan = planSuggestions([w, far, near], { maxSuggestions: 1 })
    if (Math.abs(mutual(w, far).score - mutual(w, near).score) < 0.02) expect(plan[0].b).toBe(near.id)
    else expect(plan).toHaveLength(1)
  })
})

describe('friction questions', () => {
  it('turns differences into questions, with the medical check last', () => {
    const w = person('female', { 'R4.06': { v: [4, 6] }, 'M1.11': { v: [200_000, 300_000] } })
    const m = person('male', { 'R4.06': { v: [1, 2] }, 'M1.09': { v: 1 } })
    const q = frictions(w, m, parseRates('KES=0.0077'))
    expect(q.some((x) => x.includes('children'))).toBe(true)
    expect(q.some((x) => x.includes('mahr'))).toBe(true)
    expect(q.some((x) => x.includes('currently married'))).toBe(true)
    expect(q.at(-1)).toMatch(/medical check/)
  })
})

describe('currencies', () => {
  it('parses the rates box and converts', () => {
    const r = parseRates('KES=0.0077\nGBP: 1.27\nbad line')
    expect(r).toEqual({ USD: 1, KES: 0.0077, GBP: 1.27 })
    expect(toUsd(1000, 'KES', r)).toBeCloseTo(7.7)
    expect(toUsd(10, 'XYZ', r)).toBeNull()
  })
})

describe('the summary card', () => {
  it('shows structured answers only, never the reasons or free text', () => {
    const answers: Answers = { ...base('male'), 'R1.10': { v: 'degree', why: 'SECRET reason' }, 'M1.01': { v: '12 Secret Street' }, 'R1.19': { v: 'yes' } }
    const rows = cardRows({ gender: 'male', answers, country: 'kenya', city: 'nairobi' }, dob(30))
    const text = rows.map((r) => r.join(': ')).join('\n')
    expect(text).toMatch(/Age: 30/)
    expect(text).toMatch(/Lives in: Nairobi, Kenya/)
    expect(text).not.toMatch(/SECRET|Secret Street/)
    expect(rows.some(([k]) => /health/i.test(k))).toBe(false)
  })
})

describe('wali and referrals', () => {
  const ref = (i: number, extra = {}) => ({
    name: `Ref ${i}`,
    relationship: 'Teacher',
    yearsKnown: 5,
    phone: `+254 700 00000${i}`,
    agreed: true,
    masjidLink: i === 0,
    ...extra,
  })
  const good = {
    guardian: { name: 'Abu Ahmad', relationship: 'Father', route: 'wali', phone: '+254 711 111111', country: 'Kenya', agreed: true },
    masjidContact: { name: 'Imam', role: 'Imam', phone: '+254 722 222222' },
    referrals: [ref(0), ref(1), ref(2)],
  }

  it('accepts a complete set for a woman', () => {
    expect(peopleProblems(cleanPeople(good, 'female'), 'female')).toEqual({})
  })

  it('needs her wali, three referrals, two years, a masjid link and at most one close relative', () => {
    expect(peopleProblems(cleanPeople({ ...good, guardian: {} }, 'female'), 'female')['guardian.name']).toBeTruthy()
    expect(peopleProblems(cleanPeople({ ...good, referrals: [ref(0), ref(1)] }, 'female'), 'female').referrals).toBeTruthy()
    expect(peopleProblems(cleanPeople({ ...good, referrals: [ref(0, { yearsKnown: 1 }), ref(1), ref(2)] }, 'female'), 'female')['referrals.0.yearsKnown']).toBeTruthy()
    expect(peopleProblems(cleanPeople({ ...good, referrals: [ref(0, { masjidLink: false }), ref(1), ref(2)] }, 'female'), 'female').referrals).toMatch(/masjid/)
    expect(
      peopleProblems(cleanPeople({ ...good, referrals: [ref(0), ref(1, { closeRelative: true }), ref(2, { closeRelative: true })] }, 'female'), 'female').referrals,
    ).toMatch(/close relative/)
    expect(peopleProblems(cleanPeople({ ...good, referrals: [ref(0), ref(1), ref(1)] }, 'female'), 'female').referrals).toMatch(/different/)
  })

  it('lets a man go without a representative, but not choose a wali route', () => {
    const man = cleanPeople({ ...good, guardian: { route: 'none' } }, 'male')
    expect(peopleProblems(man, 'male')).toEqual({})
    expect(cleanPeople(good, 'male').guardian.route).toBe('')
  })
})

describe('what reaches the browser', () => {
  it('sends questions without the answer key, explanations or scoring', async () => {
    const { clientItem, MODULES, itemsFor } = await import('@/readiness/bank')
    const items = MODULES.flatMap((m) => itemsFor(m, 'female')).map(clientItem)
    const text = JSON.stringify(items)
    for (const key of ['"answer"', '"partial"', '"explain"', '"dims"', '"gate"', '"flagIf"', '"reflect"', '"viewKey"']) expect(text).not.toContain(key)
    expect(items.find((i) => i.format === 'knowledge')?.options?.length).toBeGreaterThan(1)
  })

  it('keeps the answer forms free of the question bank', async () => {
    const fs = await import('fs')
    for (const f of ['src/components/readiness/ItemField.tsx', 'src/components/readiness/ModuleForm.tsx', 'src/components/matchmaking/SectionForm.tsx']) {
      const src = fs.readFileSync(f, 'utf8')
      expect(src).not.toMatch(/import \{[^}]*\} from '@\/(readiness|matchmaking)\/bank'/)
      expect(src).not.toMatch(/import \{[^}]*\} from '@\/readiness\/rules'/)
    }
  })
})
