import Link from 'next/link'
import { Fragment } from 'react'

import type { Locale } from '@/i18n/dictionary'
import { formatNumber } from '@/lib/format'
import { trail, type TopicNode } from '@/lib/topics'

// The fatwa categories in the side column. Main sections and the sections inside them always show;
// the topics inside a section open when it, or one of its topics, is chosen. Empty categories are
// left out unless they are the one being viewed.
export function TopicTree({
  roots,
  active,
  locale,
  allLabel,
  total,
}: {
  roots: TopicNode[]
  active?: TopicNode
  locale: Locale
  allLabel: string
  total: number
}) {
  const open = new Set(active ? trail(active).map((n) => n.id) : [])
  const render = (nodes: TopicNode[]) =>
    nodes
      .filter((n) => n.count > 0 || open.has(n.id))
      .map((n) => (
        <Fragment key={n.id}>
          <Link
            className={`topic-link topic-depth-${Math.min(n.depth, 2)}`}
            href={`/${locale}/fatwas?topic=${n.slug}`}
            aria-current={active?.id === n.id}
          >
            <span>{n.name}</span>
            <span className="count">{formatNumber(n.count, locale)}</span>
          </Link>
          {n.children.length && (n.depth === 0 || open.has(n.id)) ? render(n.children) : null}
        </Fragment>
      ))
  return (
    <>
      <Link href={`/${locale}/fatwas`} aria-current={!active}>
        <span>{allLabel}</span>
        <span className="count">{formatNumber(total, locale)}</span>
      </Link>
      {render(roots)}
    </>
  )
}
