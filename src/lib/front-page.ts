import { sql } from '@payloadcms/db-d1-sqlite'

import { repeatsTitle } from './format'
import { getPayloadClient } from './payload'
import { trail, type TopicNode } from './topics'

// The fatwas on the front page: a different handful each day, from across the whole collection and
// from as many sections as possible. The newest fatwas are usually one book being added, so showing
// those would fill the page with a single subject.

type Candidate = { id: number; title: string; question: string; topic: number | null }

// The front page is seen by everyone, children included, so intimate and distressing subjects are
// left to their topics.
const PRIVATE =
  /intercourse|masturbat|sexual|\bsex\b|semen|sperm|ejaculat|orgasm|genital|penis|vagina|\banal\b|\banus\b|menstruat|\bmenses\b|haidh|\bhayd\b|nifaas|postnatal|post-natal|\bnudity|naked|zina\b|adulter|fornicat|homosexual|sodom|bestial|circumcis|diaper|nappy|urine|urinat|feces|faeces|defecat|breast|impoten|\brap(e|ed|ist)\b|janabah|\bpus\b|vomit|corpse|deceased|autops|dissect|slit|f(o)?etus|abort|miscarr|stillb|suicid|murder|kill|tortur|terroris|behead|execut|\bbomb|beat(ing|s)?\b/i
const DAMAGED = /[|_~^\\<>{}@$\[\]]|\.\.\.|…|^\W*\d|\bfatwa no\b|\bquestions? (of|from)\b/i

export function chooseFront(candidates: Candidate[], sectionOf: (topic: number) => number | undefined, count: number): number[] {
  const good = candidates.filter((c) => !DAMAGED.test(c.title) && !/[|_~^\\=]|\bfatwa no\b/i.test(c.question) && !PRIVATE.test(`${c.title} ${c.question}`))
  // The lead is set in very large type and shows its question, so it needs a headline of its own.
  const lead = good.find((c) => !repeatsTitle(c.title, c.question)) ?? good[0]
  if (!lead) return []
  const chosen = [lead]
  const sections = new Set([lead.topic == null ? undefined : sectionOf(lead.topic)])
  for (const c of good) {
    const section = c.topic == null ? undefined : sectionOf(c.topic)
    if (chosen.length < count && section !== undefined && !sections.has(section)) {
      sections.add(section)
      chosen.push(c)
    }
  }
  for (const c of good) if (chosen.length < count && !chosen.includes(c)) chosen.push(c)
  return chosen.map((c) => c.id)
}

// The part of the collection a topic belongs to: a section of Fiqh (Prayer, Marriage...) or one of
// the other main sections.
function section(byId: Map<number, TopicNode>, topic: number): number | undefined {
  const node = byId.get(topic)
  if (!node) return undefined
  const path = trail(node)
  return (path[0].slug === 'fiqh' ? path[1] ?? path[0] : path[0]).id
}

export async function frontPageFatwas(byId: Map<number, TopicNode>, day: Date, count: number): Promise<number[]> {
  const payload = await getPayloadClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = payload.db.drizzle as any
  // Multiplying by a number that changes daily and dividing by a prime shuffles the ids: the same
  // order all day for everyone, and a new one tomorrow.
  const step = ((Math.floor(day.getTime() / 86_400_000) * 7919) % 100_003) + 1
  const rows: Candidate[] = await db.all(sql`SELECT f.id AS id, l.title AS title, substr(l.question, 1, 700) AS question,
      (SELECT r.topics_id FROM fatwas_rels r WHERE r.parent_id = f.id AND r.path = 'topics' AND r.topics_id IS NOT NULL ORDER BY r."order" LIMIT 1) AS topic
    FROM fatwas f JOIN fatwas_locales l ON l._parent_id = f.id AND l._locale = 'en'
    WHERE f.status = 'published' AND f.scholar_id IS NOT NULL AND length(l.title) BETWEEN 15 AND 85 AND length(l.question) BETWEEN 50 AND 700
    ORDER BY (f.id * ${step}) % 100003 LIMIT 80`)
  return chooseFront(rows, (topic) => section(byId, topic), count)
}
