// The readiness rules, kept free of the database so they can be tested on their own: answer
// checks (required fields, word minimums, filler), module gating, scoring, and the pass decision.

import {
  DEFAULT_WEIGHTS,
  DIMENSIONS,
  isGate,
  itemsFor,
  MODULES,
  moduleById,
  TIER_WORDS,
  type Dimension,
  type Gender,
  type Module,
  type ResolvedItem,
  type ViewKey,
} from './bank'

export type Importance = 'none' | 'nice' | 'important' | 'non-negotiable'
export const IMPORTANCE: { value: Importance; label: string }[] = [
  { value: 'none', label: 'Does not matter' },
  { value: 'nice', label: 'Nice to have' },
  { value: 'important', label: 'Important' },
  { value: 'non-negotiable', label: 'Non-negotiable' },
]
export const MAX_NON_NEGOTIABLES = 7
export const MAX_TEXT = 5000
export const MAX_LINE = 300

export type AnswerValue = string | string[] | number | [number, number] | null
export type Answer = { v?: AnswerValue; why?: string; imp?: Importance }
export type Answers = Record<string, Answer>

// The facilitator's chosen view for each difference of opinion. Empty means "not chosen yet".
export type Views = Partial<Record<ViewKey, string | null>>

// What a module's submission looks like to the rules.
export type SubmissionState = {
  module: string
  status: 'draft' | 'submitted' | 'reviewed'
  answers: Answers
  acknowledged?: boolean
  // Facilitator scores (0 to 4) for reviewed items, by item id.
  reviews?: Record<string, number | null | undefined>
  // Second attempts at knowledge questions, by item id.
  reanswers?: Record<string, string>
}

export type Settings = {
  weights?: Partial<Record<Dimension, number>>
  passOverall?: number
  passDimension?: number
  passKnowledge?: number
  views?: Views
}

export const PASS_DEFAULTS = { passOverall: 85, passDimension: 60, passKnowledge: 80 }

// ---------------------------------------------------------------------------------------------
// Words and filler

export function countWords(text: string | undefined | null): number {
  if (!text) return 0
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
}

const normalizeText = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

// Returns why a text looks like padding rather than an answer, or null if it looks fine.
export function fillerProblem(text: string): string | null {
  const words = normalizeText(text).split(' ').filter(Boolean)
  if (words.length < 10) return null
  let run = 1
  for (let i = 1; i < words.length; i++) {
    run = words[i] === words[i - 1] ? run + 1 : 1
    if (run >= 4) return 'It repeats the same word several times in a row.'
  }
  const unique = new Set(words).size
  if (words.length >= 30 && unique / words.length < 0.3) return 'It repeats the same few words over and over.'
  const sentences = text
    .split(/[.!?؟\n]+/)
    .map(normalizeText)
    .filter((s) => s.split(' ').length >= 5)
  const counts = new Map<string, number>()
  for (const s of sentences) {
    counts.set(s, (counts.get(s) ?? 0) + 1)
    if ((counts.get(s) ?? 0) >= 3) return 'It repeats the same sentence.'
  }
  const raw = text.split(/\s+/).filter(Boolean)
  const junk = raw.filter((w) => w.length > 30 || !/[\p{L}]/u.test(w)).length
  if (junk / raw.length > 0.3) return 'It looks like random characters rather than words.'
  return null
}

// True when one long answer is copied into another.
export function isCopied(text: string, others: string[]): boolean {
  const a = normalizeText(text)
  if (a.split(' ').length < 30) return false
  return others.some((other) => {
    const b = normalizeText(other)
    return b.split(' ').length >= 30 && (a === b || a.includes(b) || b.includes(a))
  })
}

// ---------------------------------------------------------------------------------------------
// Checking a module's answers

const optionValues = (item: ResolvedItem) => new Set((item.options ?? []).map((o) => o.value))
const isBlank = (v: AnswerValue | undefined) =>
  v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)

export type Problems = Record<string, string>

export function checkAnswers(mod: Module, gender: Gender, answers: Answers): Problems {
  const problems: Problems = {}
  const items = itemsFor(mod, gender)
  const longTexts: { id: string; text: string }[] = []

  for (const item of items) {
    const a = answers[item.id] ?? {}
    const v = a.v
    const fail = (message: string) => {
      problems[item.id] = message
    }
    if (isBlank(v)) {
      if (!item.optional) fail('This question needs an answer.')
      continue
    }
    switch (item.format) {
      case 'text':
        if (typeof v !== 'string') fail('Write your answer as text.')
        else if (v.length > MAX_LINE) fail(`Keep this to ${MAX_LINE} characters.`)
        break
      case 'textarea': {
        if (typeof v !== 'string') {
          fail('Write your answer as text.')
          break
        }
        const need = TIER_WORDS[item.minWords ?? 'S']
        const have = countWords(v)
        if (v.length > MAX_TEXT) fail(`Keep this to ${MAX_TEXT.toLocaleString('en')} characters.`)
        else if (have < need) fail(`This needs at least ${need} words (you have ${have}).`)
        else {
          const filler = fillerProblem(v)
          if (filler) fail(`${filler} Please write a real answer.`)
          else longTexts.push({ id: item.id, text: v })
        }
        break
      }
      case 'single':
      case 'knowledge':
        if (typeof v !== 'string' || !optionValues(item).has(v)) fail('Choose one of the options.')
        break
      case 'scenario': {
        if (typeof v !== 'string' || !optionValues(item).has(v)) {
          fail('Choose one of the approaches.')
          break
        }
        const need = TIER_WORDS[item.minWords ?? 'M']
        const have = countWords(a.why)
        if (have < need) fail(`Explain your choice in at least ${need} words (you have ${have}).`)
        else {
          const filler = fillerProblem(a.why ?? '')
          if (filler) fail(`${filler} Please write a real answer.`)
          else longTexts.push({ id: item.id, text: a.why ?? '' })
        }
        break
      }
      case 'multi':
        if (!Array.isArray(v) || !v.every((x) => typeof x === 'string' && optionValues(item).has(x)))
          fail('Choose at least one of the options.')
        break
      case 'scale':
        if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > 10) fail('Choose a number from 1 to 10.')
        break
      case 'number': {
        const r = item.range
        if (typeof v !== 'number' || !Number.isFinite(v)) fail('Enter a number.')
        else if (r && (v < r.min || v > r.max)) fail(`Enter a number from ${r.min} to ${r.max} ${r.unit}.`)
        break
      }
      case 'range': {
        const r = item.range
        if (!Array.isArray(v) || v.length !== 2 || !v.every((x) => typeof x === 'number' && Number.isFinite(x))) {
          fail('Enter both numbers.')
          break
        }
        const [lo, hi] = v as [number, number]
        if (lo > hi) fail('The first number must not be larger than the second.')
        else if (r && (lo < r.min || hi > r.max)) fail(`Use numbers from ${r.min} to ${r.max} ${r.unit}.`)
        break
      }
    }
    if (problems[item.id]) continue
    if (item.why && item.format !== 'scenario') {
      const need = TIER_WORDS[item.why]
      const have = countWords(a.why)
      if (have < need) fail(`Explain why in at least ${need} words (you have ${have}).`)
      else if (fillerProblem(a.why ?? '')) fail('The explanation repeats itself. Please write a real answer.')
    }
    if (item.importance && !IMPORTANCE.some((i) => i.value === a.imp)) fail('Say how important this is to you.')
  }

  // A long answer pasted into another question is not an answer to it.
  for (const entry of longTexts) {
    const others = longTexts.filter((o) => o.id !== entry.id && o.id < entry.id).map((o) => o.text)
    if (!problems[entry.id] && isCopied(entry.text, others)) {
      problems[entry.id] = 'This is the same as another of your answers. Answer this question on its own.'
    }
  }

  const nonNegotiables = items.filter((i) => i.importance && answers[i.id]?.imp === 'non-negotiable').length
  if (nonNegotiables > MAX_NON_NEGOTIABLES) {
    problems._nonNegotiables = `You marked ${nonNegotiables} things as non-negotiable. Keep it to ${MAX_NON_NEGOTIABLES} at most.`
  }
  if (mod.askedParents) {
    const asked = answers._askedParents ?? {}
    if (asked.v !== 'yes' && asked.v !== 'no') problems._askedParents = 'Confirm whether you asked your parents these questions.'
    else if (asked.v === 'no' && countWords(asked.why) < 10) problems._askedParents = 'Say briefly why you could not ask them.'
  }
  return problems
}

// Keeps only answers to questions in this module, in the shapes the questions expect.
export function cleanAnswers(mod: Module, gender: Gender, input: unknown): Answers {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const out: Answers = {}
  const ids = new Set(itemsFor(mod, gender).map((i) => i.id))
  if (mod.askedParents) ids.add('_askedParents')
  for (const id of ids) {
    const a = raw[id] as Record<string, unknown> | undefined
    if (!a || typeof a !== 'object') continue
    const entry: Answer = {}
    const v = a.v
    if (typeof v === 'string') entry.v = v.slice(0, MAX_TEXT)
    else if (typeof v === 'number' && Number.isFinite(v)) entry.v = v
    else if (Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number' && Number.isFinite(x)))
      entry.v = [v[0] as number, v[1] as number]
    else if (Array.isArray(v) && v.every((x) => typeof x === 'string')) entry.v = (v as string[]).slice(0, 20)
    if (typeof a.why === 'string') entry.why = a.why.slice(0, MAX_TEXT)
    if (typeof a.imp === 'string' && IMPORTANCE.some((i) => i.value === a.imp)) entry.imp = a.imp as Importance
    out[id] = entry
  }
  return out
}

// ---------------------------------------------------------------------------------------------
// Gating: a module opens only when the one before it is submitted and its corrections are read.

export function isUnlocked(moduleId: string, subs: Record<string, SubmissionState | undefined>): boolean {
  const index = MODULES.findIndex((m) => m.id === moduleId)
  if (index <= 0) return index === 0
  const prev = subs[MODULES[index - 1].id]
  return Boolean(prev && prev.status !== 'draft' && prev.acknowledged)
}

// ---------------------------------------------------------------------------------------------
// Knowledge questions

const VIEW_OPTIONS: Record<ViewKey, string[]> = {
  r610: ['face-hands', 'usual'],
  r712: ['binding', 'void'],
  r1002: ['required', 'hanafi'],
}
// Until the facilitator chooses, the wali question follows the majority; the other two accept
// either view.
const VIEW_DEFAULTS: Partial<Record<ViewKey, string>> = { r1002: 'required' }

export function correctAnswers(item: ResolvedItem, views: Views = {}): { full: string[]; partial: string[] } {
  if (!item.viewKey) return { full: item.answer ?? [], partial: item.partial ?? [] }
  const options = VIEW_OPTIONS[item.viewKey]
  const chosen = views[item.viewKey] || VIEW_DEFAULTS[item.viewKey]
  if (!chosen || !options.includes(chosen)) return { full: [...options, 'differ'], partial: [] }
  return { full: [chosen, 'differ'], partial: options.filter((o) => o !== chosen) }
}

export function knowledgePoints(item: ResolvedItem, value: unknown, views: Views = {}): number {
  if (typeof value !== 'string') return 0
  const { full, partial } = correctAnswers(item, views)
  if (full.includes(value)) return 1
  if (partial.includes(value)) return 0.5
  return 0
}

// Points for a knowledge question after any second attempt: a corrected answer earns half.
export function knowledgeResult(item: ResolvedItem, sub: SubmissionState, views: Views = {}) {
  const first = knowledgePoints(item, sub.answers[item.id]?.v, views)
  const again = sub.reanswers?.[item.id]
  const second = again === undefined ? 0 : knowledgePoints(item, again, views)
  const corrected = first < 1 && second === 1
  return {
    first,
    points: corrected ? Math.max(first, 0.5) : first,
    corrected,
    known: first === 1,
    canRetry: first < 1 && again === undefined,
  }
}

// ---------------------------------------------------------------------------------------------
// Scores

export type DimensionScore = { points: number; max: number; pct: number | null; pending: number }

export function dimensionScores(
  gender: Gender,
  subs: Record<string, SubmissionState | undefined>,
  views: Views = {},
): Record<Dimension, DimensionScore> {
  const scores = Object.fromEntries(
    (Object.keys(DIMENSIONS) as Dimension[]).map((d) => [d, { points: 0, max: 0, pct: null as number | null, pending: 0 }]),
  ) as Record<Dimension, DimensionScore>
  for (const mod of MODULES) {
    const sub = subs[mod.id]
    if (!sub || sub.status === 'draft') continue
    for (const item of itemsFor(mod, gender)) {
      if (!item.dims?.length) continue
      let points: number | null = null
      let max = 0
      if (item.format === 'knowledge') {
        points = knowledgeResult(item, sub, views).points
        max = 1
      } else if (item.reviewed) {
        const score = sub.reviews?.[item.id]
        max = 4
        points = typeof score === 'number' ? score : null
      } else continue
      for (const d of item.dims) {
        if (points === null) scores[d].pending += 1
        else {
          scores[d].points += points
          scores[d].max += max
        }
      }
    }
  }
  for (const d of Object.keys(scores) as Dimension[]) {
    const s = scores[d]
    s.pct = s.max > 0 ? Math.round((s.points / s.max) * 100) : null
  }
  return scores
}

export function overallScore(scores: Record<Dimension, DimensionScore>, weights: Settings['weights'] = {}): number | null {
  let total = 0
  let weight = 0
  for (const d of Object.keys(scores) as Dimension[]) {
    const pct = scores[d].pct
    const w = weights?.[d] ?? DEFAULT_WEIGHTS[d]
    if (pct === null || !w) continue
    total += pct * w
    weight += w
  }
  return weight ? Math.round(total / weight) : null
}

export function knowledgeScore(gender: Gender, sub: SubmissionState | undefined, views: Views = {}): number | null {
  if (!sub || sub.status === 'draft') return null
  const mod = moduleById('R10')
  if (!mod) return null
  const items = itemsFor(mod, gender).filter((i) => i.format === 'knowledge')
  const points = items.reduce((sum, item) => sum + knowledgeResult(item, sub, views).points, 0)
  return Math.round((points / items.length) * 100)
}

export type GateStatus = 'known' | 'corrected' | 'outstanding' | 'not-answered'

export function gateResults(gender: Gender, subs: Record<string, SubmissionState | undefined>, views: Views = {}) {
  const out: { id: string; text: string; status: GateStatus }[] = []
  for (const mod of MODULES) {
    for (const item of itemsFor(mod, gender)) {
      if (!isGate(item, gender)) continue
      const sub = subs[mod.id]
      let status: GateStatus = 'not-answered'
      if (sub && sub.status !== 'draft') {
        const r = knowledgeResult(item, sub, views)
        status = r.known ? 'known' : r.corrected ? 'corrected' : 'outstanding'
      }
      out.push({ id: item.id, text: item.text, status })
    }
  }
  return out
}

export type Eligibility = {
  complete: boolean
  reviewed: boolean
  overall: number | null
  lowest: { dim: Dimension; pct: number } | null
  knowledge: number | null
  gatesOk: boolean
  eligible: boolean
  reasons: string[]
}

export function eligibility(
  gender: Gender,
  subs: Record<string, SubmissionState | undefined>,
  settings: Settings = {},
): Eligibility {
  const views = settings.views ?? {}
  const passOverall = settings.passOverall ?? PASS_DEFAULTS.passOverall
  const passDimension = settings.passDimension ?? PASS_DEFAULTS.passDimension
  const passKnowledge = settings.passKnowledge ?? PASS_DEFAULTS.passKnowledge
  const scores = dimensionScores(gender, subs, views)
  const overall = overallScore(scores, settings.weights)
  const complete = MODULES.every((m) => subs[m.id] && subs[m.id]!.status !== 'draft' && subs[m.id]!.acknowledged)
  const pending = Object.values(scores).reduce((n, s) => n + s.pending, 0)
  const reviewed = complete && pending === 0
  let lowest: Eligibility['lowest'] = null
  for (const d of Object.keys(scores) as Dimension[]) {
    const pct = scores[d].pct
    if (pct !== null && (!lowest || pct < lowest.pct)) lowest = { dim: d, pct }
  }
  const knowledge = knowledgeScore(gender, subs.R10, views)
  const gates = gateResults(gender, subs, views)
  const gatesOk = gates.every((g) => g.status === 'known' || g.status === 'corrected')

  const reasons: string[] = []
  if (!complete) reasons.push('Not every module has been submitted and its corrections read.')
  else if (!reviewed) reasons.push('Some answers are still waiting for the facilitator’s review.')
  if (!gatesOk) reasons.push('A core question (wali, consent, conditions of the nikah, meetings' + (gender === 'male' ? ', nafaqah' : '') + ') is not yet answered correctly.')
  if (reviewed && overall !== null && overall < passOverall) reasons.push(`The overall score is ${overall}; ${passOverall} is needed.`)
  if (reviewed && lowest && lowest.pct < passDimension)
    reasons.push(`${DIMENSIONS[lowest.dim]} is at ${lowest.pct}; every area needs at least ${passDimension}.`)
  if (knowledge !== null && knowledge < passKnowledge) reasons.push(`The knowledge check is at ${knowledge}%; ${passKnowledge}% is needed.`)

  return {
    complete,
    reviewed,
    overall,
    lowest,
    knowledge,
    gatesOk,
    eligible: reasons.length === 0,
    reasons,
  }
}

// ---------------------------------------------------------------------------------------------
// Flags for the facilitator

const HARM_WORDS = [
  'hits me',
  'hit me',
  'beats me',
  'beat me',
  'abuse',
  'abused',
  'abusive',
  'suicide',
  'kill myself',
  'self-harm',
  'self harm',
  'hurt myself',
  'forced to marry',
  'forcing me to marry',
  'rape',
  'threatens me',
]

export function flagsFor(mod: Module, gender: Gender, answers: Answers): string[] {
  const flags: string[] = []
  for (const item of itemsFor(mod, gender)) {
    const a = answers[item.id]
    if (item.flagIf && a?.v === item.flagIf) flags.push(`${item.id}: answered "${item.flagIf}"`)
    const texts = [typeof a?.v === 'string' ? a.v : '', a?.why ?? ''].join(' ').toLowerCase()
    const hit = HARM_WORDS.find((w) => texts.includes(w))
    if (hit) flags.push(`${item.id}: mentions "${hit}" (check for harm)`)
  }
  return flags
}

// Reviewed questions in a module, for the facilitator's review list.
export const reviewedItems = (mod: Module, gender: Gender) => itemsFor(mod, gender).filter((i) => i.reviewed)

// Text of an answer, for showing it back to people.
export function answerText(item: ResolvedItem, a: Answer | undefined): string {
  if (!a || a.v === undefined || a.v === null) return ''
  const label = (value: string) => item.options?.find((o) => o.value === value)?.label ?? value
  let main = ''
  if (Array.isArray(a.v) && item.format === 'range') main = `${a.v[0]} to ${a.v[1]} ${item.range?.unit ?? ''}`.trim()
  else if (Array.isArray(a.v)) main = (a.v as string[]).map(label).join(', ')
  else if (typeof a.v === 'number') main = `${a.v}${item.range ? ` ${item.range.unit}` : ''}`
  else main = item.options?.length ? label(a.v) : a.v
  const parts = [main]
  if (a.why) parts.push(a.why)
  if (a.imp) parts.push(`(${IMPORTANCE.find((i) => i.value === a.imp)?.label})`)
  return parts.filter(Boolean).join('\n')
}
