import type { CollectionConfig } from 'payload'

import { hiddenUnless } from '@/access/roles'

import { facilitatorOnly } from './ReadinessMembers'

// Concerns raised by members or walis: dishonesty, pressure, inappropriate contact, harm.

export const MatchReports: CollectionConfig = {
  slug: 'match-reports',
  labels: { singular: 'Concern', plural: 'Concerns' },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'status', 'createdAt'],
    hidden: hiddenUnless('facilitator', 'cofacilitator'),
    group: 'Matchmaking',
    description: 'Look into each concern. To pause a match while you do, set the match to "Paused (concern)".',
  },
  defaultSort: '-createdAt',
  access: {
    read: ({ req }) => (req.user?.roles?.includes('facilitator') ? true : req.user?.roles?.includes('cofacilitator') ? { forWoman: { equals: true } } : false),
    create: () => false,
    update: facilitatorOnly,
    delete: facilitatorOnly,
  },
  fields: [
    { name: 'title', type: 'text', admin: { readOnly: true } },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'open',
      index: true,
      options: [
        { label: 'Open', value: 'open' },
        { label: 'Closed', value: 'closed' },
      ],
      admin: { position: 'sidebar' },
    },
    { name: 'from', type: 'text', admin: { readOnly: true, description: 'Who raised it.' } },
    { name: 'profile', type: 'relationship', relationTo: 'match-profiles', admin: { readOnly: true } },
    { name: 'match', type: 'relationship', relationTo: 'matches', admin: { readOnly: true } },
    { name: 'message', type: 'relationship', relationTo: 'match-messages', admin: { readOnly: true } },
    { name: 'forWoman', type: 'checkbox', admin: { hidden: true } },
    { name: 'body', type: 'textarea', admin: { readOnly: true } },
    { name: 'note', type: 'textarea', admin: { description: 'What you found and did. Private.' } },
  ],
}
