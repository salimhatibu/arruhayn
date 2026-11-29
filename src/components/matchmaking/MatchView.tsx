import type { Payload } from 'payload'

import type { Match, MatchProfile, ReadinessMember } from '@/payload-types'
import { cardRows, detailsForWali, waliContact } from '@/matchmaking/display'
import { ROLE_LABELS, roomMessages, type RoomRole } from '@/matchmaking/room'

import { Room } from './Room'

const MEETING_TITLE: Record<string, string> = {
  '0': 'Before Meeting 1: where you differ',
  '1': 'Meeting 1',
  '2': 'Meeting 2',
  '3': 'Meeting 3',
}

const idOf = (v: unknown) => (v && typeof v === 'object' ? (v as { id: number }).id : (v as number))

// The match as one person in it sees it: the other side's details as the privacy notice allows,
// the agenda once the match is active, and the room.
export async function MatchView({ payload, match, role, token }: { payload: Payload; match: Match; role: RoomRole; token?: string }) {
  const [woman, man] = (await Promise.all([
    payload.findByID({ collection: 'match-profiles', id: idOf(match.woman), depth: 0, overrideAccess: true }),
    payload.findByID({ collection: 'match-profiles', id: idOf(match.man), depth: 0, overrideAccess: true }),
  ])) as [MatchProfile, MatchProfile]
  const [womanMember, manMember] = (await Promise.all([
    payload.findByID({ collection: 'readiness-members', id: idOf(woman.member), depth: 0, overrideAccess: true }),
    payload.findByID({ collection: 'readiness-members', id: idOf(man.member), depth: 0, overrideAccess: true }),
  ])) as [ReadinessMember, ReadinessMember]
  const open = match.status === 'active' || match.status === 'paused'
  const herSide = role === 'woman' || role === 'wali'
  const otherCard = herSide ? cardRows(man, manMember.dateOfBirth) : cardRows(woman, womanMember.dateOfBirth)
  const details = detailsForWali(man, manMember)
  const messages = open ? await roomMessages(payload, match.id) : []

  return (
    <div className="stack">
      <section className="card">
        <h2 className="h-small">{herSide ? 'About him' : 'About her'}</h2>
        <dl className="mm-rows">
          {otherCard.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {herSide && (open || role === 'wali') ? (
          <dl className="mm-rows">
            <div>
              <dt>Name</dt>
              <dd>{details.name}</dd>
            </div>
            <div>
              <dt>Masjid</dt>
              <dd>{details.masjid || '–'}</dd>
            </div>
            <div>
              <dt>Representative</dt>
              <dd>{details.representative}</dd>
            </div>
            <div>
              <dt>Platform checks</dt>
              <dd>{details.checks}</dd>
            </div>
          </dl>
        ) : null}
        {!herSide && open ? (
          <dl className="mm-rows">
            <div>
              <dt>Her wali</dt>
              <dd>{waliContact(woman) || '–'}</dd>
            </div>
          </dl>
        ) : null}
        <p className="help">Addresses are never shared. Speak only in this room or in person with a wali or mahram present.</p>
      </section>

      {open && match.agenda?.length ? (
        <section className="card">
          <h2 className="h-small">Questions to go through together</h2>
          {['0', '1', '2', '3'].map((m) => {
            const items = (match.agenda ?? []).filter((a) => (a.meeting ?? '1') === m)
            if (!items.length) return null
            return (
              <div key={m}>
                <h3 className="h-small">{MEETING_TITLE[m]}</h3>
                <ul className="rd-points">
                  {items.map((a, i) => (
                    <li key={i}>{a.text}</li>
                  ))}
                </ul>
              </div>
            )
          })}
          <p className="help">Up to three meetings, always with a wali or mahram present. The facilitator can join and add questions.</p>
        </section>
      ) : null}

      {open ? (
        <section>
          <h2 className="h-small">Match room</h2>
          <p className="muted small">
            In the room: {[ROLE_LABELS.woman, ROLE_LABELS.wali, ROLE_LABELS.man, ...(man.guardian?.route === 'representative' ? [ROLE_LABELS.representative] : []), ROLE_LABELS.facilitator].join(', ')}.
          </p>
          <Room
            token={token}
            me={role}
            canSend={match.status === 'active'}
            canEnd={role !== 'representative'}
            messages={messages.map((m) => ({ id: m.id as number, role: m.role ?? 'facilitator', author: m.author ?? ROLE_LABELS.facilitator, body: m.body, at: m.createdAt }))}
          />
        </section>
      ) : null}
    </div>
  )
}
