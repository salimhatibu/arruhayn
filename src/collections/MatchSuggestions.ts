import type { CollectionConfig } from 'payload'
import { APIError } from 'payload'

import { hiddenUnless } from '@/access/roles'

import { facilitatorOnly } from './ReadinessMembers'

// One suggested pair. The matching run creates it as "Proposed"; nobody sees it until the
// facilitator releases it. Each side then decides privately, and neither sees the other's choice.

export const SUGGESTION_STATUSES = [
  { label: 'Proposed (needs approval)', value: 'proposed' },
  { label: 'Released', value: 'released' },
  { label: 'Both interested', value: 'both-interested' },
  { label: 'Closed', value: 'closed' },
  { label: 'Withdrawn', value: 'withdrawn' },
  { label: 'Removed by facilitator', value: 'removed' },
]

const DECISIONS = [
  { label: 'Waiting', value: 'pending' },
  { label: 'Interested', value: 'interested' },
  { label: 'Not interested', value: 'declined' },
  { label: 'No reply (expired)', value: 'expired' },
]

export const MatchSuggestions: CollectionConfig = {
  slug: 'match-suggestions',
  labels: { singular: 'Suggestion', plural: 'Suggestions' },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'score', 'status', 'womanDecision', 'manDecision', 'createdAt'],
    hidden: hiddenUnless('facilitator'),
    group: 'Matchmaking',
    description:
      'Approve each proposed pair by setting it to "Released" (select several and use Edit to release them together). To refuse one, set "Removed by facilitator" and give a reason.',
  },
  defaultSort: '-createdAt',
  access: { read: facilitatorOnly, create: () => false, update: facilitatorOnly, delete: facilitatorOnly },
  fields: [
    { name: 'title', type: 'text', admin: { readOnly: true } },
    {
      type: 'row',
      fields: [
        { name: 'woman', type: 'relationship', relationTo: 'match-profiles', required: true, index: true, admin: { readOnly: true } },
        { name: 'man', type: 'relationship', relationTo: 'match-profiles', required: true, index: true, admin: { readOnly: true } },
        { name: 'score', type: 'number', admin: { readOnly: true, description: 'Mutual score, 0 to 1.' } },
      ],
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'proposed',
      index: true,
      options: SUGGESTION_STATUSES,
      admin: { position: 'sidebar' },
    },
    {
      name: 'removalReason',
      type: 'text',
      admin: { position: 'sidebar', description: 'Required when you remove a suggestion. Internal only.' },
    },
    {
      type: 'row',
      fields: [
        { name: 'womanDecision', type: 'select', defaultValue: 'pending', options: DECISIONS, admin: { readOnly: true } },
        { name: 'manDecision', type: 'select', defaultValue: 'pending', options: DECISIONS, admin: { readOnly: true } },
      ],
    },
    { name: 'releasedAt', type: 'date', admin: { position: 'sidebar', readOnly: true } },
    { name: 'expiresAt', type: 'date', admin: { position: 'sidebar', readOnly: true } },
    { name: 'details', label: 'Why they were suggested', type: 'textarea', admin: { readOnly: true } },
    { name: 'womanAlignments', type: 'json', admin: { hidden: true } },
    { name: 'manAlignments', type: 'json', admin: { hidden: true } },
  ],
  hooks: {
    beforeChange: [
      async ({ data, originalDoc, req, operation, context }) => {
        if (operation !== 'update' || !req.user || context?.systemUpdate) return data
        if (data.status && data.status !== originalDoc?.status) {
          const from = originalDoc?.status
          if (data.status === 'released') {
            if (from !== 'proposed') throw new APIError('Only a proposed suggestion can be released.', 400, undefined, true)
            const { mmSettings } = await import('@/matchmaking/server')
            const settings = await mmSettings(req.payload)
            const days = settings.expiryDays ?? 7
            data.releasedAt = new Date().toISOString()
            data.expiresAt = new Date(Date.now() + days * 86_400_000).toISOString()
          } else if (data.status === 'removed') {
            if (!(data.removalReason ?? originalDoc?.removalReason)) throw new APIError('Give a reason for removing this suggestion.', 400, undefined, true)
            if (from !== 'proposed' && from !== 'released') throw new APIError('Only a proposed or released suggestion can be removed.', 400, undefined, true)
          } else {
            throw new APIError('Staff can release or remove a suggestion. The other statuses follow the members’ decisions.', 400, undefined, true)
          }
        }
        return data
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, req, context }) => {
        if (context?.systemUpdate || doc.status !== 'released' || previousDoc?.status === 'released') return doc
        const { notifyMember } = await import('@/matchmaking/server')
        for (const side of [doc.woman, doc.man]) {
          const id = typeof side === 'object' ? side.id : side
          await notifyMember(req.payload, id, 'You have a new suggestion', [
            'Assalamu alaykum.',
            '',
            'A new suggestion is waiting for you in Arruhayn matchmaking. Neither of you sees the other\'s answer, and you have a few days to reply.',
            `${(process.env.PUBLIC_URL ?? '').replace(/\/$/, '')}/en/guides/matchmaking`,
          ])
        }
        return doc
      },
    ],
  },
}
