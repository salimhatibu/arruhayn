import type { CollectionConfig } from 'payload'

import { hiddenUnless } from '@/access/roles'

import { facilitatorOnly } from './ReadinessMembers'

// Messages in a match room: text only, logged, seen by the woman, her wali, the man, his
// representative and the facilitator. The facilitator can post from here too.

export const MatchMessages: CollectionConfig = {
  slug: 'match-messages',
  labels: { singular: 'Match room message', plural: 'Match room messages' },
  admin: {
    useAsTitle: 'author',
    defaultColumns: ['match', 'author', 'body', 'reported', 'createdAt'],
    hidden: hiddenUnless('facilitator'),
    group: 'Matchmaking',
    description: 'Every match room message. To post as the facilitator, create a message here and choose the match.',
  },
  defaultSort: '-createdAt',
  access: { read: facilitatorOnly, create: facilitatorOnly, update: facilitatorOnly, delete: facilitatorOnly },
  fields: [
    { name: 'match', type: 'relationship', relationTo: 'matches', required: true, index: true },
    {
      name: 'role',
      type: 'select',
      defaultValue: 'facilitator',
      options: [
        { label: 'Woman', value: 'woman' },
        { label: 'Man', value: 'man' },
        { label: 'Wali', value: 'wali' },
        { label: 'Representative', value: 'representative' },
        { label: 'Facilitator', value: 'facilitator' },
      ],
      admin: { readOnly: true },
    },
    { name: 'author', type: 'text', admin: { readOnly: true } },
    { name: 'body', type: 'textarea', required: true, maxLength: 2000 },
    { name: 'reported', type: 'checkbox', admin: { description: 'Someone in the room reported this message.' } },
    { name: 'hidden', type: 'checkbox', admin: { description: 'Hide it from the room.' } },
  ],
  hooks: {
    beforeChange: [
      ({ data, req, operation }) => {
        if (operation === 'create' && req.user) {
          data.role = 'facilitator'
          data.author = 'Facilitator'
        }
        return data
      },
    ],
  },
}
