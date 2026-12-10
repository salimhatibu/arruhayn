// Text normalization for search, so the same word matches with or without diacritics
// and across common spelling variants.

export function normalize(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[ً-ٰٟۖ-ۭ]/g, '') // tashkeel and Qur'anic marks
    .replace(/ـ/g, '') // tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .toLowerCase()
}

export function words(text: string): string[] {
  return normalize(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 1)
}

// Builds an FTS5 MATCH expression. Every query word must appear (as a prefix); a word can also be
// matched by any of its synonyms, for example "dowry" also matches "mahr".
export function buildMatchQuery(query: string, synonyms: Map<string, string[]> = new Map()): string {
  // Single words match as a prefix; multi-word synonyms match as an exact phrase.
  const quote = (term: string) => {
    const parts = words(term)
    const phrase = `"${parts.join(' ').replace(/"/g, '""')}"`
    return parts.length > 1 ? phrase : `${phrase}*`
  }
  return words(query)
    .slice(0, 12)
    .map((w) => {
      const alternatives = [...new Set([w, ...(synonyms.get(w) ?? [])].map((a) => normalize(a)))]
      return alternatives.length > 1 ? `(${alternatives.map(quote).join(' OR ')})` : quote(w)
    })
    .join(' AND ')
}

// Words too common to say what a question is about.
const STOPWORDS = new Set(
  (
    'the a an and or but if is are was were be been being am do does did have has had i me my mine we our you your he him his she her it its they them their this that these those ' +
    'what which who whom whose when where why how can could should would will shall may might must not no yes to of in on at by for with about from into as than then so also just ' +
    'there here any some all very more most much many get got please question ask asking know want need regarding is it allowed permissible ' +
    'في من على الى إلى عن ما ماذا هل لا نعم أن ان إن او أو ثم هذا هذه ذلك تلك التي الذي الذين هو هي هم انا أنا نحن انت أنت كان كانت يكون قد لم لن مع عند بين كل بعض اي أي ' +
    'سؤال اسال أسأل حكم يجوز'
  )
    .split(/\s+/)
    .map((w) => normalize(w)),
)

/**
 * A loose MATCH expression for finding answers similar to a question as it is written: the most
 * telling words, any of which may match, so the closest answers rank first instead of a whole
 * sentence matching nothing.
 */
export function buildSimilarQuery(text: string, synonyms: Map<string, string[]> = new Map()): string {
  const picked = [...new Set(words(text).filter((w) => w.length > 2 && !STOPWORDS.has(w)))]
    .sort((a, b) => b.length - a.length)
    .slice(0, 10)
  return picked
    .map((w) => {
      const alternatives = [...new Set([w, ...(synonyms.get(w) ?? [])].map((a) => normalize(a)))]
      return alternatives.map((a) => (a.includes(' ') ? `"${a.replace(/"/g, '""')}"` : `"${a.replace(/"/g, '""')}"*`)).join(' OR ')
    })
    .join(' OR ')
}
