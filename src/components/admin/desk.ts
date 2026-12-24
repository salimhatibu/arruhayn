import type { BasePayload, PayloadRequest, SanitizedPermissions, TypedUser, Where } from 'payload'

// What the sidebar, the search box and the dashboard all need: which sections this person may see,
// and what is waiting for them.

export type Slug = Parameters<BasePayload['count']>[0]['collection']
export type Viewer = { payload: BasePayload; user?: TypedUser | null; permissions?: SanitizedPermissions; req?: PayloadRequest }

export const label = (value: unknown, fallback: string): string => {
  if (typeof value === 'string') return value
  if (value && typeof value === 'object') {
    const en = (value as Record<string, unknown>).en
    if (typeof en === 'string') return en
  }
  return fallback
}

// Work that waits for a person, by section: what counts as waiting and how to say it.
export const WAITING: { slug: Slug; status: string; one: string; many: string }[] = [
  { slug: 'classes', status: 'live', one: 'class is live now', many: 'classes are live now' },
  { slug: 'questions', status: 'new', one: 'question to answer', many: 'questions to answer' },
  { slug: 'match-reports', status: 'open', one: 'concern to look into', many: 'concerns to look into' },
  { slug: 'match-profiles', status: 'pending', one: 'match profile to verify', many: 'match profiles to verify' },
  { slug: 'match-suggestions', status: 'proposed', one: 'suggested match to approve', many: 'suggested matches to approve' },
  { slug: 'readiness-submissions', status: 'submitted', one: 'readiness module to review', many: 'readiness modules to review' },
  { slug: 'readiness-members', status: 'awaiting-decision', one: 'readiness pass to decide', many: 'readiness passes to decide' },
]

export const can = ({ permissions }: Viewer, slug: string, action: 'read' | 'create' = 'read'): boolean => {
  const own = (permissions?.collections as Record<string, true | Record<string, unknown>> | undefined)?.[slug]
  return own === true || Boolean(own?.[action])
}

// Counted as the person signed in, so nobody is told about work they cannot open.
export const tally = async ({ payload, user }: Viewer, collection: Slug, where?: Where): Promise<number> => {
  try {
    return (await payload.count({ collection, where, user, overrideAccess: false })).totalDocs
  } catch {
    return 0
  }
}

export const listHref = (slug: string, status?: string) =>
  `/admin/collections/${slug}${status ? `?where[status][equals]=${status}` : ''}`

// The first name as people write it, with the letter shown where there is no picture.
export const firstName = (user?: TypedUser | null) => ((user as { name?: string } | null | undefined)?.name ?? '').trim().split(/\s+/)[0] ?? ''

// Which way a line reads, by its letters: a question may open in Arabic and carry on in English.
export const direction = (text: string): 'rtl' | 'ltr' =>
  (text.match(/[\u0600-\u06ff]/g)?.length ?? 0) > (text.match(/[a-z]/gi)?.length ?? 0) ? 'rtl' : 'ltr'
