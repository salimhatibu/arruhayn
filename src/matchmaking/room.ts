// The match room: who may speak in it, and posting, reporting and ending, shared by the member route
// and the wali/representative route.

import type { Payload } from 'payload'

import type { Match, MatchMessage } from '@/payload-types'

import { notifyFacilitator, setMatchStatus } from './server'

export type RoomRole = 'woman' | 'man' | 'wali' | 'representative'

export const ROLE_LABELS: Record<RoomRole | 'facilitator', string> = {
  woman: 'The woman',
  man: 'The man',
  wali: 'Her wali',
  representative: 'His representative',
  facilitator: 'Facilitator',
}

const MAX_PER_HOUR = 30

export async function roomMessages(payload: Payload, matchId: number | string): Promise<MatchMessage[]> {
  const res = await payload.find({
    collection: 'match-messages',
    where: { and: [{ match: { equals: matchId } }, { hidden: { not_equals: true } }] },
    sort: 'createdAt',
    limit: 500,
    depth: 0,
    overrideAccess: true,
  })
  return res.docs as MatchMessage[]
}

export async function roomAction(payload: Payload, match: Match, role: RoomRole, body: Record<string, unknown> | null) {
  const action = typeof body?.action === 'string' ? body.action : ''

  if (action === 'send') {
    if (match.status !== 'active') throw new RoomError('The room is closed for messages at the moment.', 409)
    const text = typeof body?.body === 'string' ? body.body.trim().slice(0, 2000) : ''
    if (!text) throw new RoomError('Write a message first.', 400)
    const since = new Date(Date.now() - 3_600_000).toISOString()
    const recent = await payload.count({
      collection: 'match-messages',
      where: { and: [{ match: { equals: match.id } }, { role: { equals: role } }, { createdAt: { greater_than: since } }] },
      overrideAccess: true,
    })
    if (recent.totalDocs >= MAX_PER_HOUR) throw new RoomError('That is a lot of messages in one hour. Please wait a little.', 429)
    await payload.create({ collection: 'match-messages', overrideAccess: true, data: { match: match.id, role, author: ROLE_LABELS[role], body: text } })
    return { ok: true }
  }

  if (action === 'report') {
    const text = typeof body?.body === 'string' ? body.body.trim().slice(0, 2000) : ''
    if (!text) throw new RoomError('Say what the concern is.', 400)
    const messageId = typeof body?.message === 'number' ? body.message : null
    if (messageId) {
      const m = (await payload.findByID({ collection: 'match-messages', id: messageId, depth: 0, overrideAccess: true }).catch((): null => null)) as MatchMessage | null
      const mm = m && (typeof m.match === 'object' ? m.match.id : m.match)
      if (!m || String(mm) !== String(match.id)) throw new RoomError('That message is not in this room.', 404)
      await payload.update({ collection: 'match-messages', id: messageId, data: { reported: true }, overrideAccess: true })
    }
    await payload.create({
      collection: 'match-reports',
      overrideAccess: true,
      data: {
        title: `Concern in ${match.title ?? `match ${match.id}`}`,
        status: 'open',
        from: ROLE_LABELS[role],
        match: match.id,
        message: messageId ?? undefined,
        forWoman: role === 'woman' || role === 'wali',
        body: text,
      },
    })
    await notifyFacilitator(payload, 'A concern was raised in a match room', `${ROLE_LABELS[role]} raised a concern in ${match.title}. See Matchmaking › Concerns.`)
    return { ok: true }
  }

  if (action === 'end') {
    if (!['review', 'wali', 'active', 'paused'].includes(match.status)) throw new RoomError('This match has already ended.', 409)
    if (role === 'representative') throw new RoomError('Only the man, the woman or her wali can end the match.', 403)
    await setMatchStatus(payload, match, 'ended', {
      outcomeNote: [match.outcomeNote, `Ended by ${ROLE_LABELS[role].toLowerCase()} on ${new Date().toISOString().slice(0, 10)}.`].filter(Boolean).join('\n'),
    })
    await notifyFacilitator(payload, 'A match was ended', `${ROLE_LABELS[role]} ended ${match.title}.`)
    return { ok: true }
  }

  throw new RoomError('Unknown action.', 400)
}

export class RoomError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}
