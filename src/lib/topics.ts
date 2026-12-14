import { sql } from '@payloadcms/db-d1-sqlite'
import { cache } from 'react'

import type { Topic } from '@/payload-types'

import { getPayloadClient, getTopics } from './payload'

// Fatwa categories form a tree: main sections (Aqeedah, Fiqh...), the sections inside them (Prayer,
// Marriage...) and their topics. A fatwa filed under Wali also counts under Marriage and Fiqh.

export type TopicNode = Topic & { children: TopicNode[]; parentNode: TopicNode | null; depth: number; count: number }

const parentId = (t: Topic): number | null => {
  const p = t.parent
  if (p == null) return null
  return typeof p === 'object' ? p.id : p
}

// Published fatwa ids for each topic, read straight from the join table so the count stays quick
// with thousands of fatwas.
const fatwaTopicRows = cache(async () => {
  const payload = await getPayloadClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = payload.db.drizzle as any
  const [rows, total]: [{ f: number; t: number }[], { n: number }[]] = await Promise.all([
    db.all(sql`SELECT r.parent_id AS f, r.topics_id AS t FROM fatwas_rels r JOIN fatwas ON fatwas.id = r.parent_id
      WHERE r.path = 'topics' AND r.topics_id IS NOT NULL AND fatwas.status = 'published'`),
    db.all(sql`SELECT count(*) AS n FROM fatwas WHERE status = 'published'`),
  ])
  return { rows, total: Number(total[0]?.n ?? 0) }
})

export const getTopicTree = cache(async (locale: 'en' | 'ar') => {
  const [topics, { rows, total }] = await Promise.all([getTopics(locale), fatwaTopicRows()])
  const byId = new Map<number, TopicNode>(topics.map((t): [number, TopicNode] => [t.id, { ...t, children: [], parentNode: null, depth: 0, count: 0 }]))
  const roots: TopicNode[] = []
  for (const node of byId.values()) {
    const parent = byId.get(parentId(node) ?? -1)
    if (parent) {
      node.parentNode = parent
      parent.children.push(node)
    } else roots.push(node)
  }
  const setDepth = (n: TopicNode, depth: number) => {
    n.depth = depth
    n.children.forEach((c) => setDepth(c, depth + 1))
  }
  roots.forEach((r) => setDepth(r, 0))

  // Each fatwa counts once per category, even when it sits in two topics of the same section.
  const seen = new Map<number, Set<number>>()
  for (const { f, t } of rows) {
    for (let n = byId.get(t); n; n = n.parentNode ?? undefined) {
      const set = seen.get(n.id) ?? new Set<number>()
      set.add(f)
      seen.set(n.id, set)
    }
  }
  for (const [id, set] of seen) byId.get(id)!.count = set.size

  const bySlug = new Map([...byId.values()].map((n) => [n.slug, n]))
  return { roots, byId, bySlug, total }
})

// One page of the published fatwas in a category or anything inside it, newest first. Done in SQL
// with a recursive query: D1 takes at most 100 values per query, fewer than a big category's topics.
export async function fatwaPageInTopic(topicId: number, page: number, perPage: number, scholarId?: number) {
  const payload = await getPayloadClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = payload.db.drizzle as any
  const inTopic = sql`WITH RECURSIVE sub(id) AS (SELECT ${topicId} UNION SELECT t.id FROM topics t JOIN sub ON t.parent_id = sub.id)
    SELECT DISTINCT f.id, f.number FROM fatwas f JOIN fatwas_rels r ON r.parent_id = f.id AND r.path = 'topics'
    WHERE r.topics_id IN (SELECT id FROM sub) AND f.status = 'published'${scholarId ? sql` AND f.scholar_id = ${scholarId}` : sql``}`
  const [rows, total]: [{ id: number }[], { n: number }[]] = await Promise.all([
    db.all(sql`${inTopic} ORDER BY f.number DESC LIMIT ${perPage} OFFSET ${(page - 1) * perPage}`),
    db.all(sql`SELECT count(*) AS n FROM (${inTopic})`),
  ])
  const totalDocs = Number(total[0]?.n ?? 0)
  return { ids: rows.map((r) => r.id), totalPages: Math.ceil(totalDocs / perPage) }
}

// From the main section down to this topic.
export function trail(node: TopicNode): TopicNode[] {
  const out: TopicNode[] = []
  for (let n: TopicNode | null = node; n; n = n.parentNode) out.unshift(n)
  return out
}
