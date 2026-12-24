import type { ServerProps } from 'payload'
import { EntityType, groupNavItems } from '@payloadcms/ui/shared'

import { ACCESS_LOGOUT, accessEnabled } from '@/auth/access-config'
import { Word } from '@/components/site/Word'

import { can, label, listHref, tally, WAITING } from './desk'
import { NavShell, type NavSection } from './NavShell'
import { LIST_ICONS } from './listMeta'

// The desk's sidebar: who you are, a search that reaches everything, and each section with its icon
// and the number of things waiting in it.
export async function DeskNav(props: ServerProps & { visibleEntities?: { collections: string[]; globals: string[] } }) {
  const { payload, user, permissions, i18n, visibleEntities } = props
  if (!user || !permissions) return null
  const shown = visibleEntities ?? { collections: [], globals: [] }
  const viewer = { payload, user, permissions }
  const waiting = WAITING.filter((w) => shown.collections.includes(w.slug))
  const counts = await Promise.all(waiting.map((w) => tally(viewer, w.slug, { status: { equals: w.status } })))
  const count = Object.fromEntries(waiting.map((w, i) => [w.slug, { n: counts[i], ...w }]))

  const groups = groupNavItems(
    [
      ...payload.config.collections.filter((c) => shown.collections.includes(c.slug)).map((entity) => ({ type: EntityType.collection as const, entity })),
      ...payload.config.globals.filter((g) => shown.globals.includes(g.slug)).map((entity) => ({ type: EntityType.global as const, entity })),
    ],
    permissions,
    i18n,
  )
  const singular = Object.fromEntries(payload.config.collections.map((c) => [c.slug, label(c.labels?.singular, c.slug)]))
  const sections: NavSection[] = groups.map((g) => ({
    // The group's own name would only repeat its first section.
    label: { Fatwas: 'Answers', Classes: 'Teaching' }[g.label] ?? g.label,
    items: g.entities.map((e) => {
      const isList = e.type === EntityType.collection
      const n = isList ? count[e.slug] : undefined
      return {
        slug: e.slug,
        label: label(e.label, e.slug),
        href: isList ? listHref(e.slug) : `/admin/globals/${e.slug}`,
        icon: LIST_ICONS[e.slug],
        waiting: n?.n ? { n: n.n, label: `${n.n} ${n.n === 1 ? n.one : n.many}`, href: listHref(e.slug, n.status) } : undefined,
        create: isList && can(viewer, e.slug, 'create') ? { label: `New ${singular[e.slug].toLowerCase()}`, href: `/admin/collections/${e.slug}/create` } : undefined,
      }
    }),
  }))

  const who = user as { name?: string; email?: string; roles?: string[] }
  return (
    <NavShell
      word={<Word sag={34} />}
      sections={sections}
      who={{ name: who.name || who.email || '', roles: (who.roles ?? []).join(', ') }}
      siteUrl={process.env.PUBLIC_URL || '/en'}
      logoutHref={accessEnabled() ? ACCESS_LOGOUT : '/admin/logout'}
    />
  )
}
