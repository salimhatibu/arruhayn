import type { Access, CollectionConfig, FieldAccess } from 'payload'
import { APIError } from 'payload'

import { hasRole, hiddenUnless } from '@/access/roles'

// People taking the readiness programme. They sign in on the public site with their own password
// (see src/readiness/auth.ts), never in the staff desk. Their answers are private: only the
// facilitator sees everyone, and a co-facilitator sees women only.

export const facilitatorOrFemaleFor: Access = ({ req }) => {
  if (hasRole(req.user, 'facilitator')) return true
  if (hasRole(req.user, 'cofacilitator')) return { gender: { equals: 'female' } }
  return false
}
export const facilitatorOnly: Access = ({ req }) => hasRole(req.user, 'facilitator')
const never: FieldAccess = () => false
const facilitatorField: FieldAccess = ({ req }) => hasRole(req.user, 'facilitator')

export const MEMBER_STATUSES = [
  { label: 'Started', value: 'started' },
  { label: 'In progress', value: 'in-progress' },
  { label: 'Awaiting review', value: 'awaiting-review' },
  { label: 'Awaiting decision', value: 'awaiting-decision' },
  { label: 'Passed', value: 'passed' },
  { label: 'Not yet', value: 'not-yet' },
]

export const ReadinessMembers: CollectionConfig = {
  slug: 'readiness-members',
  labels: { singular: 'Readiness member', plural: 'Readiness members' },
  admin: {
    useAsTitle: 'displayName',
    defaultColumns: ['displayName', 'gender', 'country', 'status', 'updatedAt'],
    hidden: hiddenUnless('facilitator', 'cofacilitator'),
    group: 'Readiness',
    description:
      'Decide a pass only when "Summary" says the person meets every requirement. Setting "Not yet" with a retake date lets them redo modules from that date.',
  },
  defaultSort: '-updatedAt',
  access: {
    read: facilitatorOrFemaleFor,
    // Members sign up on the public site through /svc/readiness/account.
    create: () => false,
    update: facilitatorOrFemaleFor,
    delete: facilitatorOnly,
  },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'displayName', type: 'text', required: true, maxLength: 80 },
        { name: 'fullName', type: 'text', maxLength: 160, access: { update: never } },
      ],
    },
    { name: 'email', type: 'email', required: true, unique: true, index: true, access: { update: never } },
    {
      type: 'row',
      fields: [
        {
          name: 'gender',
          type: 'select',
          index: true,
          options: [
            { label: 'Female', value: 'female' },
            { label: 'Male', value: 'male' },
          ],
          // Locked once chosen. The facilitator may correct a proven mistake.
          access: { update: facilitatorField },
        },
        { name: 'dateOfBirth', type: 'date', access: { update: never } },
        { name: 'country', type: 'text', maxLength: 80, access: { update: never } },
        { name: 'city', type: 'text', maxLength: 80, access: { update: never } },
      ],
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'started',
      index: true,
      options: MEMBER_STATUSES,
      access: { update: facilitatorField },
      admin: {
        position: 'sidebar',
        description: 'Only the facilitator can set "Passed" or "Not yet". "Passed" needs every requirement in the summary.',
      },
    },
    {
      name: 'retakeAfter',
      type: 'date',
      access: { update: facilitatorField },
      admin: { position: 'sidebar', description: 'With "Not yet": the date from which modules can be redone.' },
    },
    {
      name: 'decidedBy',
      type: 'relationship',
      relationTo: 'users',
      admin: { position: 'sidebar', readOnly: true },
    },
    { name: 'decidedAt', type: 'date', admin: { position: 'sidebar', readOnly: true } },
    {
      name: 'summary',
      type: 'textarea',
      access: { update: never },
      admin: { readOnly: true, description: 'Worked out automatically from the scored modules.' },
    },
    {
      name: 'flags',
      type: 'textarea',
      access: { update: never },
      admin: { readOnly: true, description: 'Answers that need a facilitator to look, such as possible harm.' },
    },
    {
      name: 'facilitatorNote',
      type: 'textarea',
      admin: { description: 'A personal note shown to the person in their readiness report.' },
    },
    { name: 'consents', type: 'json', access: { update: never }, admin: { readOnly: true } },
    { name: 'bankVersion', type: 'text', access: { update: never }, admin: { readOnly: true } },
    // Sign-in data. Never shown in the staff desk.
    { name: 'passwordHash', type: 'text', access: { read: never, update: never }, admin: { hidden: true } },
    { name: 'sessionVersion', type: 'number', defaultValue: 0, access: { read: never, update: never }, admin: { hidden: true } },
    { name: 'failedLogins', type: 'number', defaultValue: 0, access: { read: never, update: never }, admin: { hidden: true } },
    { name: 'lockedUntil', type: 'date', access: { read: never, update: never }, admin: { hidden: true } },
    { name: 'resetTokenHash', type: 'text', index: true, access: { read: never, update: never }, admin: { hidden: true } },
    { name: 'resetExpires', type: 'date', access: { read: never, update: never }, admin: { hidden: true } },
  ],
  hooks: {
    beforeChange: [
      async ({ data, originalDoc, req, operation, context }) => {
        // Progress updates from the programme itself (refreshMember) are not staff decisions.
        if (operation !== 'update' || !req.user || context?.systemUpdate) return data
        const next = data.status
        if (next && next !== originalDoc?.status) {
          if (next !== 'passed' && next !== 'not-yet') {
            throw new APIError('Staff can only set "Passed" or "Not yet". The other statuses follow the person’s progress.', 400, undefined, true)
          }
          if (next === 'passed') {
            const { memberEligibility } = await import('@/readiness/server')
            const result = await memberEligibility(req.payload, originalDoc.id)
            if (!result.eligible) {
              throw new APIError(`This person does not meet the pass requirements yet: ${result.reasons.join(' ')}`, 400, undefined, true)
            }
          }
          data.decidedBy = req.user.id
          data.decidedAt = new Date().toISOString()
        }
        return data
      },
    ],
    // A member's answers and matchmaking profile go with them. This runs before the delete because
    // the database clears their links to the member once the member is gone.
    beforeDelete: [
      async ({ id, req }) => {
        await req.payload.delete({ collection: 'match-profiles', where: { member: { equals: id } }, overrideAccess: true, req })
        await req.payload.delete({ collection: 'readiness-submissions', where: { member: { equals: id } }, overrideAccess: true, req })
      },
    ],
  },
}
