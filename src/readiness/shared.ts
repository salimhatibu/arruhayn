// The small pieces the answer forms need in the browser. Kept apart from the question bank so the
// answer key and explanations never reach the browser before a module is submitted.

export type Tier = 'S' | 'M' | 'L'
export const TIER_WORDS: Record<Tier, number> = { S: 30, M: 60, L: 120 }

export type Importance = 'none' | 'nice' | 'important' | 'non-negotiable'
export const IMPORTANCE: { value: Importance; label: string }[] = [
  { value: 'none', label: 'Does not matter' },
  { value: 'nice', label: 'Nice to have' },
  { value: 'important', label: 'Important' },
  { value: 'non-negotiable', label: 'Non-negotiable' },
]

export function countWords(text: string | undefined | null): number {
  if (!text) return 0
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
}

export type ClientOption = { value: string; label: string }
// A question as the form shows it: wording and format only.
export type ClientItem = {
  id: string
  text: string
  help?: string
  format: string
  options?: ClientOption[]
  minWords?: Tier
  why?: Tier
  importance?: boolean
  optional?: boolean
  range?: { min: number; max: number; unit: string }
}

// Whether a question has an answer yet, for the progress counter on the forms.
export function isAnswered(v: unknown): boolean {
  if (v === null || v === undefined) return false
  if (typeof v === 'string') return v.trim().length > 0
  if (Array.isArray(v)) return v.length > 0 && v.every((x) => x !== null && !(typeof x === 'number' && Number.isNaN(x)))
  return true
}
