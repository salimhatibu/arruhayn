import type { CollectionConfig } from 'payload'
import { APIError } from 'payload'

import { hiddenUnless } from '@/access/roles'

import { facilitatorOnly } from './ReadinessMembers'

// A pair who both said "Interested". The facilitator reviews it, the woman's wali decides, and then
// it is active: the match room opens and the friction agenda is shown to both sides and the walis.

export const MATCH_STATES = [
  { label: 'Facilitator review', value: 'review' },
  { label: 'With the wali', value: 'wali' },
  { label: 'Active', value: 'active' },
  { label: 'Paused (concern)', value: 'paused' },
  { label: 'Nikah', value: 'nikah' },
  { label: 'Did not proceed', value: 'ended' },
]

export const Matches: CollectionConfig = {
  slug: 'matches',
  labels: { singular: 'Match', plural: 'Matches' },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'status', 'startedAt', 'updatedAt'],
    hidden: hiddenUnless('facilitator'),
    group: 'Matchmaking',
    description:
      'Review a new match, then set it to "With the wali" and send him the wali link. When he agrees it becomes active. Record the outcome here: "Nikah" or "Did not proceed".',
  },
  defaultSort: '-updatedAt',
  access: { read: facilitatorOnly, create: () => false, update: facilitatorOnly, delete: facilitatorOnly },
  fields: [
    { name: 'title', type: 'text', admin: { readOnly: true } },
    {
      type: 'row',
      fields: [
        { name: 'woman', type: 'relationship', relationTo: 'match-profiles', required: true, index: true, admin: { readOnly: true } },
        { name: 'man', type: 'relationship', relationTo: 'match-profiles', required: true, index: true, admin: { readOnly: true } },
        { name: 'suggestion', type: 'relationship', relationTo: 'match-suggestions', admin: { readOnly: true } },
      ],
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'review',
      index: true,
      options: MATCH_STATES,
      admin: { position: 'sidebar' },
    },
    {
      type: 'ui',
      name: 'links',
      admin: { position: 'sidebar', components: { Field: { path: '@/components/admin/MatchLinks#MatchLinks', clientProps: { publicUrl: process.env.PUBLIC_URL } } } },
    },
    { name: 'waliDecision', type: 'select', defaultValue: 'pending', options: [
      { label: 'Waiting', value: 'pending' },
      { label: 'Agreed', value: 'agreed' },
      { label: 'Declined', value: 'declined' },
    ], admin: { position: 'sidebar', readOnly: true } },
    { name: 'startedAt', type: 'date', admin: { position: 'sidebar', readOnly: true } },
    { name: 'endedAt', type: 'date', admin: { position: 'sidebar', readOnly: true } },
    {
      name: 'agenda',
      type: 'array',
      admin: {
        description: 'Shown to both of them and the walis only once the match is active. You may add or remove questions.',
      },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'meeting',
              type: 'select',
              defaultValue: '1',
              options: [
                { label: 'Before Meeting 1 (differences)', value: '0' },
                { label: 'Meeting 1', value: '1' },
                { label: 'Meeting 2', value: '2' },
                { label: 'Meeting 3', value: '3' },
              ],
              admin: { width: '25%' },
            },
            { name: 'text', type: 'textarea', required: true },
          ],
        },
      ],
    },
    {
      name: 'meetings',
      type: 'array',
      admin: { description: 'Up to three meetings, always with a wali or mahram present. Notes are private.' },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'date', type: 'date' },
            { name: 'place', type: 'text' },
          ],
        },
        { name: 'notes', type: 'textarea' },
      ],
    },
    { name: 'outcomeNote', label: 'Private note on the outcome', type: 'textarea' },
    { name: 'waliToken', type: 'text', admin: { hidden: true } },
    { name: 'repToken', type: 'text', admin: { hidden: true } },
  ],
  hooks: {
    beforeChange: [
      async ({ data, originalDoc, req, operation, context }) => {
        if (operation !== 'update' || !req.user || context?.systemUpdate) return data
        const from = originalDoc?.status
        const to = data.status
        if (!to || to === from) return data
        const allowed: Record<string, string[]> = {
          review: ['wali', 'ended'],
          wali: ['active', 'ended'],
          active: ['paused', 'nikah', 'ended'],
          paused: ['active', 'ended'],
        }
        if (!allowed[from]?.includes(to)) throw new APIError(`A match can't go from "${from}" to "${to}".`, 400, undefined, true)
        return data
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, req, context }) => {
        if (context?.systemUpdate || doc.status === previousDoc?.status) return doc
        const { onMatchStatus } = await import('@/matchmaking/server')
        await onMatchStatus(req.payload, doc, previousDoc?.status, req)
        return doc
      },
    ],
  },
}
