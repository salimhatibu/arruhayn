// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { hashPassword, passwordProblem, verifyPassword } from '@/readiness/auth'
import { BANK_VERSION, itemsFor, MODULES, moduleById, TIER_WORDS, type Gender, type Module, type ResolvedItem } from '@/readiness/bank'
import {
  checkAnswers,
  correctAnswers,
  countWords,
  eligibility,
  fillerProblem,
  flagsFor,
  isCopied,
  isUnlocked,
  knowledgeResult,
  MAX_NON_NEGOTIABLES,
  type Answer,
  type Answers,
  type SubmissionState,
} from '@/readiness/rules'

const POOL =
  'patience mercy honesty family home trust prayer kindness duty respect parents children money budget work study travel community masjid neighbours friends anger silence listening advice forgiveness gratitude health sleep food cooking cleaning reading learning teaching quran sunnah character modesty gentleness courage fairness promise contract rights duties'.split(
    ' ',
  )

// A real-looking answer of n words, different for each seed so answers are never copies.
function prose(n: number, seed: string) {
  let h = 0
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const words: string[] = []
  for (let i = 0; i < n; i++) {
    h = (h * 1103515245 + 12345) >>> 0
    words.push(POOL[(h >>> 16) % POOL.length] + (i % 7 === 0 ? 's' : ''))
  }
  return `${seed} ${words.join(' ')}.`
}

function validAnswer(item: ResolvedItem): Answer {
  const first = item.options?.[0]?.value
  const a: Answer = {}
  switch (item.format) {
    case 'text':
      a.v = `Answer for ${item.id}`
      break
    case 'textarea':
      a.v = prose(TIER_WORDS[item.minWords ?? 'S'] + 5, item.id)
      break
    case 'single':
      a.v = first
      break
    case 'knowledge':
      a.v = item.answer?.[0] ?? first
      break
    case 'scenario':
      a.v = first
      a.why = prose(TIER_WORDS[item.minWords ?? 'M'] + 5, `${item.id}-why`)
      break
    case 'multi':
      a.v = first ? [first] : []
      break
    case 'scale':
      a.v = 7
      break
    case 'number':
      a.v = item.range?.min ?? 1
      break
    case 'range':
      a.v = [item.range?.min ?? 1, item.range?.max ?? 2]
      break
  }
  if (item.why && item.format !== 'scenario') a.why = prose(TIER_WORDS[item.why] + 5, `${item.id}-reason`)
  if (item.importance) a.imp = 'important'
  return a
}

function validAnswers(mod: Module, gender: Gender): Answers {
  const answers: Answers = {}
  for (const item of itemsFor(mod, gender)) answers[item.id] = validAnswer(item)
  if (mod.askedParents) answers._askedParents = { v: 'yes' }
  return answers
}

// Every module submitted, read and fully reviewed with the given score.
function finished(gender: Gender, score = 4): Record<string, SubmissionState> {
  const subs: Record<string, SubmissionState> = {}
  for (const mod of MODULES) {
    const answers = validAnswers(mod, gender)
    const reviews = Object.fromEntries(itemsFor(mod, gender).filter((i) => i.reviewed).map((i) => [i.id, score]))
    subs[mod.id] = { module: mod.id, status: 'reviewed', answers, acknowledged: true, reviews, reanswers: {} }
  }
  return subs
}

describe('readiness bank', () => {
  it('has ten modules with unique item ids', () => {
    expect(MODULES.map((m) => m.id)).toEqual(['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10'])
    const ids = MODULES.flatMap((m) => m.items.map((i) => i.id))
    expect(new Set(ids).size).toBe(ids.length)
    expect(BANK_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}\.\d+$/)
  })

  it('resolves every item for both genders, with options where needed', () => {
    for (const gender of ['female', 'male'] as Gender[]) {
      for (const mod of MODULES) {
        for (const item of itemsFor(mod, gender)) {
          expect(item.text, item.id).not.toBe('')
          if (['single', 'multi', 'knowledge', 'scenario'].includes(item.format)) expect(item.options?.length, item.id).toBeGreaterThan(1)
          if (item.format === 'knowledge' && !item.viewKey) {
            for (const v of item.answer ?? []) expect(item.options?.some((o) => o.value === v), item.id).toBe(true)
          }
          if (item.format === 'range' || item.format === 'number') expect(item.range, item.id).toBeDefined()
        }
      }
    }
  })
})

describe('words and filler', () => {
  it('counts words, not punctuation', () => {
    expect(countWords('')).toBe(0)
    expect(countWords('  one two  — three. ')).toBe(3)
    expect(countWords('صبر وشكر')).toBe(2)
  })

  it('catches padding', () => {
    expect(fillerProblem('word word word word and then some more words to pass ten')).toMatch(/same word/)
    expect(fillerProblem(Array(40).fill('yes no maybe').join(' '))).toMatch(/same few words/)
    expect(fillerProblem(prose(60, 'fine'))).toBeNull()
  })

  it('spots a copied answer', () => {
    const long = prose(40, 'copy')
    expect(isCopied(long, [long])).toBe(true)
    expect(isCopied(long, [prose(40, 'other')])).toBe(false)
  })
})

describe('checking answers', () => {
  it('accepts complete answers for every module and both genders', () => {
    for (const gender of ['female', 'male'] as Gender[]) {
      for (const mod of MODULES) expect(checkAnswers(mod, gender, validAnswers(mod, gender)), `${mod.id} ${gender}`).toEqual({})
    }
  })

  it('enforces word minimums', () => {
    const mod = MODULES.find((m) => itemsFor(m, 'female').some((i) => i.format === 'textarea'))!
    const item = itemsFor(mod, 'female').find((i) => i.format === 'textarea')!
    const answers = validAnswers(mod, 'female')
    answers[item.id] = { v: 'Too short.' }
    expect(checkAnswers(mod, 'female', answers)[item.id]).toMatch(/at least/)
  })

  it('limits non-negotiables', () => {
    const mod = MODULES.find((m) => itemsFor(m, 'male').filter((i) => i.importance).length > MAX_NON_NEGOTIABLES)
    if (!mod) return
    const answers = validAnswers(mod, 'male')
    for (const item of itemsFor(mod, 'male')) if (item.importance) answers[item.id].imp = 'non-negotiable'
    expect(checkAnswers(mod, 'male', answers)._nonNegotiables).toBeDefined()
  })

  it('needs the asked-parents confirmation where the module asks for it', () => {
    const mod = MODULES.find((m) => m.askedParents)!
    const answers = validAnswers(mod, 'female')
    delete answers._askedParents
    expect(checkAnswers(mod, 'female', answers)._askedParents).toBeDefined()
    answers._askedParents = { v: 'no', why: 'short' }
    expect(checkAnswers(mod, 'female', answers)._askedParents).toBeDefined()
  })

  it('flags possible harm for the facilitator', () => {
    const mod = MODULES.find((m) => itemsFor(m, 'female').some((i) => i.format === 'textarea'))!
    const item = itemsFor(mod, 'female').find((i) => i.format === 'textarea')!
    const answers = validAnswers(mod, 'female')
    answers[item.id] = { v: `${prose(60, 'x')} my brother hits me when he is angry` }
    expect(flagsFor(mod, 'female', answers).some((f) => f.includes('hits me'))).toBe(true)
  })
})

describe('gating', () => {
  it('opens a module only after the one before is submitted and read', () => {
    expect(isUnlocked('R1', {})).toBe(true)
    expect(isUnlocked('R2', {})).toBe(false)
    const r1: SubmissionState = { module: 'R1', status: 'submitted', answers: {}, acknowledged: false }
    expect(isUnlocked('R2', { R1: r1 })).toBe(false)
    expect(isUnlocked('R2', { R1: { ...r1, acknowledged: true } })).toBe(true)
    expect(isUnlocked('R2', { R1: { ...r1, status: 'draft', acknowledged: true } })).toBe(false)
  })
})

describe('knowledge and views', () => {
  const wali = itemsFor(moduleById('R10')!, 'female').find((i) => i.id === 'R10.02')!

  it('follows the majority on the wali until the facilitator chooses', () => {
    expect(correctAnswers(wali).full).toEqual(['required', 'differ'])
    expect(correctAnswers(wali, { r1002: 'hanafi' }).full).toEqual(['hanafi', 'differ'])
  })

  it('gives half a point for a corrected second attempt, once', () => {
    const sub: SubmissionState = { module: 'R10', status: 'submitted', answers: { 'R10.02': { v: 'civil' } } }
    expect(knowledgeResult(wali, sub).canRetry).toBe(true)
    const again = knowledgeResult(wali, { ...sub, reanswers: { 'R10.02': 'required' } })
    expect(again).toMatchObject({ corrected: true, points: 0.5, canRetry: false })
  })
})

describe('eligibility', () => {
  it('passes a complete, well-reviewed programme', () => {
    for (const gender of ['female', 'male'] as Gender[]) {
      const result = eligibility(gender, finished(gender))
      expect(result.reasons).toEqual([])
      expect(result.eligible).toBe(true)
    }
  })

  it('waits for the review', () => {
    const subs = finished('female')
    const r = Object.values(subs).find((s) => Object.keys(s.reviews ?? {}).length)!
    r.reviews = Object.fromEntries(Object.keys(r.reviews!).map((k): [string, null] => [k, null]))
    const result = eligibility('female', subs)
    expect(result.reviewed).toBe(false)
    expect(result.eligible).toBe(false)
  })

  it('fails low scores and a wrong core question', () => {
    expect(eligibility('male', finished('male', 1)).eligible).toBe(false)
    const subs = finished('male')
    subs.R10.answers['R10.01'] = { v: 'civil' }
    const result = eligibility('male', subs)
    expect(result.gatesOk).toBe(false)
    expect(result.eligible).toBe(false)
  })
})

describe('passwords', () => {
  it('hashes and verifies', async () => {
    const hash = await hashPassword('a long enough password')
    expect(hash).not.toContain('a long enough password')
    expect(await verifyPassword('a long enough password', hash)).toBe(true)
    expect(await verifyPassword('wrong password here', hash)).toBe(false)
    expect(passwordProblem('short')).toBeTruthy()
    expect(passwordProblem('long enough now')).toBeNull()
  })
})
