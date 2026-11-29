import type { CollectionConfig } from 'payload'
import { APIError } from 'payload'

import { hasRole, hiddenUnless } from '@/access/roles'

import { facilitatorOnly, facilitatorOrFemaleFor } from './ReadinessMembers'

// A readiness member's matchmaking profile: their answers, wali or representative, masjid contact,
// three referrals, and the facilitator's verification of each. Members create and edit it on the
// public site; staff verify it here.

export const PROFILE_STATUSES = [
  { label: 'Draft', value: 'draft' },
  { label: 'Pending verification', value: 'pending' },
  { label: 'Active in pool', value: 'active' },
  { label: 'In a match', value: 'in-match' },
  { label: 'Cooldown', value: 'cooldown' },
  { label: 'Paused', value: 'paused' },
  { label: 'Closed', value: 'closed' },
  { label: 'Removed', value: 'removed' },
]

const OUTCOMES = [
  { label: 'Not checked yet', value: 'pending' },
  { label: 'Positive', value: 'positive' },
  { label: 'Concerns', value: 'concerns' },
  { label: 'Unreachable', value: 'unreachable' },
]

// Why a profile can't be made active yet, or an empty list.
export function verificationProblems(doc: Record<string, unknown>): string[] {
  const v = (doc.verification ?? {}) as Record<string, unknown>
  const refs = (doc.referrals ?? []) as { outcome?: string | null }[]
  const problems: string[] = []
  if (v.idStatus !== 'verified') problems.push('The ID has not been verified.')
  if (v.masjidOutcome !== 'confirmed') problems.push('The masjid check is not confirmed.')
  if (refs.filter((r) => r.outcome === 'positive').length < 2) problems.push('Fewer than two referrals are positive.')
  if (refs.some((r) => r.outcome === 'concerns') && !v.concernsResolved) problems.push('A referral raised a concern that is not marked resolved.')
  if (doc.gender === 'female' && v.guardianOutcome !== 'confirmed') problems.push('The wali (or imam or qadi acting for her) is not confirmed.')
  return problems
}

export const MatchProfiles: CollectionConfig = {
  slug: 'match-profiles',
  labels: { singular: 'Match profile', plural: 'Match profiles' },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'gender', 'country', 'status', 'updatedAt'],
    hidden: hiddenUnless('facilitator', 'cofacilitator'),
    group: 'Matchmaking',
    description:
      'Verify each profile (ID, masjid, referrals and, for women, the wali), then set the status to "Active in pool". Only active profiles are matched.',
  },
  defaultSort: '-updatedAt',
  access: {
    read: facilitatorOrFemaleFor,
    create: () => false,
    update: facilitatorOrFemaleFor,
    delete: facilitatorOnly,
  },
  fields: [
    { name: 'title', type: 'text', admin: { readOnly: true } },
    {
      type: 'row',
      fields: [
        { name: 'member', type: 'relationship', relationTo: 'readiness-members', required: true, unique: true, admin: { readOnly: true } },
        {
          name: 'gender',
          type: 'select',
          index: true,
          options: [
            { label: 'Female', value: 'female' },
            { label: 'Male', value: 'male' },
          ],
          admin: { readOnly: true },
        },
        { name: 'country', type: 'text', admin: { readOnly: true } },
        { name: 'city', type: 'text', admin: { readOnly: true } },
      ],
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      index: true,
      options: PROFILE_STATUSES,
      admin: {
        position: 'sidebar',
        description: '"Active in pool" needs every check below. Staff can also pause, close or remove a profile.',
      },
    },
    { name: 'poolSince', type: 'date', admin: { position: 'sidebar', readOnly: true } },
    { name: 'cooldownUntil', type: 'date', admin: { position: 'sidebar', readOnly: true } },
    { name: 'submittedAt', type: 'date', admin: { position: 'sidebar', readOnly: true } },
    {
      type: 'ui',
      name: 'idLink',
      admin: { position: 'sidebar', components: { Field: '@/components/admin/MatchIdLink#MatchIdLink' } },
    },
    {
      name: 'verification',
      type: 'group',
      admin: { description: 'Record each check. The ID image is deleted as soon as you mark it verified or rejected.' },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'idStatus',
              label: 'ID',
              type: 'select',
              defaultValue: 'none',
              options: [
                { label: 'Not uploaded', value: 'none' },
                { label: 'Uploaded, to check', value: 'uploaded' },
                { label: 'Verified', value: 'verified' },
                { label: 'Rejected', value: 'rejected' },
              ],
            },
            {
              name: 'idDocType',
              label: 'Document',
              type: 'select',
              options: [
                { label: 'Passport', value: 'passport' },
                { label: 'National ID', value: 'national-id' },
                { label: 'Driving licence', value: 'licence' },
                { label: 'Residence permit', value: 'residence' },
              ],
            },
            { name: 'idCountry', label: 'Issuing country', type: 'text' },
            { name: 'idBirthYear', label: 'Year of birth on ID', type: 'number' },
          ],
        },
        { name: 'idNote', label: 'ID note (for example why it was rejected)', type: 'text' },
        { name: 'idCheckedAt', type: 'date', admin: { readOnly: true } },
        { name: 'idCheckedBy', type: 'relationship', relationTo: 'users', admin: { readOnly: true } },
        {
          type: 'row',
          fields: [
            {
              name: 'masjidOutcome',
              label: 'Masjid check',
              type: 'select',
              defaultValue: 'pending',
              options: [
                { label: 'Not checked yet', value: 'pending' },
                { label: 'Confirmed', value: 'confirmed' },
                { label: 'Not known there', value: 'not-known' },
                { label: 'Unreachable', value: 'unreachable' },
              ],
            },
            {
              name: 'guardianOutcome',
              label: 'Wali or representative',
              type: 'select',
              defaultValue: 'pending',
              options: [
                { label: 'Not checked yet', value: 'pending' },
                { label: 'Confirmed', value: 'confirmed' },
                { label: 'Declined', value: 'declined' },
                { label: 'Not needed (man with no representative)', value: 'not-needed' },
              ],
            },
          ],
        },
        { name: 'masjidNote', type: 'text' },
        { name: 'guardianNote', type: 'text' },
        { name: 'concernsResolved', type: 'checkbox', label: 'Referral concerns looked into and resolved' },
        { name: 'idKey', type: 'text', admin: { hidden: true }, access: { read: ({ req }) => hasRole(req.user, 'facilitator') } },
        { name: 'idUploadedAt', type: 'date', admin: { readOnly: true } },
      ],
    },
    {
      name: 'guardian',
      label: 'Wali (women) or representative (men)',
      type: 'group',
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'name', type: 'text' },
            { name: 'relationship', type: 'text' },
            {
              name: 'route',
              type: 'select',
              options: [
                { label: 'Her wali', value: 'wali' },
                { label: 'An imam or qadi acting for her', value: 'imam' },
                { label: 'His representative', value: 'representative' },
                { label: 'None (men only)', value: 'none' },
              ],
            },
          ],
        },
        {
          type: 'row',
          fields: [
            { name: 'phone', type: 'text' },
            { name: 'email', type: 'email' },
            { name: 'country', type: 'text' },
          ],
        },
        { name: 'agreed', type: 'checkbox', label: 'The member says he agreed to be contacted' },
      ],
    },
    {
      name: 'masjidContact',
      label: 'Masjid contact (imam or someone known there)',
      type: 'group',
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'name', type: 'text' },
            { name: 'role', type: 'text' },
            { name: 'phone', type: 'text' },
          ],
        },
      ],
    },
    {
      name: 'referrals',
      type: 'array',
      maxRows: 3,
      admin: {
        description:
          'Ask as nasihah: prayer and where, dealings with people, money and anger, character at home, marriage history, anything a family should know.',
      },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'name', type: 'text' },
            { name: 'relationship', type: 'text' },
            { name: 'yearsKnown', type: 'number' },
          ],
        },
        {
          type: 'row',
          fields: [
            { name: 'phone', type: 'text' },
            { name: 'email', type: 'email' },
            { name: 'country', type: 'text' },
          ],
        },
        {
          type: 'row',
          fields: [
            { name: 'masjidLink', type: 'checkbox', label: 'Connected to the masjid or a teacher' },
            { name: 'closeRelative', type: 'checkbox', label: 'Close relative' },
            { name: 'agreed', type: 'checkbox', label: 'Agreed to be contacted' },
          ],
        },
        { name: 'outcome', type: 'select', defaultValue: 'pending', options: OUTCOMES },
        { name: 'note', type: 'textarea', admin: { description: 'A short summary of what they said.' } },
      ],
    },
    {
      name: 'answersText',
      label: 'All answers',
      type: 'textarea',
      admin: { readOnly: true },
    },
    { name: 'flags', type: 'textarea', admin: { readOnly: true } },
    { name: 'facilitatorNote', type: 'textarea', admin: { description: 'Private. Never shown to the member.' } },
    { name: 'answers', type: 'json', admin: { hidden: true } },
    { name: 'consents', type: 'json', admin: { hidden: true } },
  ],
  hooks: {
    beforeChange: [
      async ({ data, originalDoc, req, operation, context }) => {
        if (operation !== 'update' || !req.user || context?.systemUpdate) return data
        const merged = { ...originalDoc, ...data, verification: { ...originalDoc?.verification, ...data.verification } }
        const v = data.verification ?? {}
        const before = originalDoc?.verification ?? {}
        if (v.idStatus && v.idStatus !== before.idStatus && (v.idStatus === 'verified' || v.idStatus === 'rejected')) {
          data.verification = { ...v, idCheckedAt: new Date().toISOString(), idCheckedBy: req.user.id }
        }
        if (data.status && data.status !== originalDoc?.status) {
          if (data.status === 'active') {
            if (!hasRole(req.user, 'facilitator')) throw new APIError('Only the facilitator can make a profile active.', 400, undefined, true)
            const problems = verificationProblems(merged)
            if (problems.length) throw new APIError(`This profile can't be made active yet: ${problems.join(' ')}`, 400, undefined, true)
            if (!originalDoc?.poolSince) data.poolSince = new Date().toISOString()
          }
          if (['in-match', 'cooldown', 'draft'].includes(data.status)) {
            throw new APIError('That status is set by the platform. Use Active, Paused, Closed or Removed.', 400, undefined, true)
          }
        }
        return data
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, req }) => {
        // The ID image is deleted as soon as it has been checked.
        const v = doc.verification ?? {}
        if (v.idKey && (v.idStatus === 'verified' || v.idStatus === 'rejected') && previousDoc?.verification?.idStatus !== v.idStatus) {
          const { deleteIdImage } = await import('@/matchmaking/server')
          await deleteIdImage(req.payload, doc.id, v.idKey, req)
        }
        // Leaving the pool withdraws open suggestions.
        if (doc.status !== previousDoc?.status && ['paused', 'closed', 'removed'].includes(doc.status)) {
          const { withdrawSuggestionsFor } = await import('@/matchmaking/server')
          await withdrawSuggestionsFor(req.payload, [doc.id], req)
        }
        return doc
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        const { deleteProfileLinks } = await import('@/matchmaking/server')
        await deleteProfileLinks(req.payload, id, req)
      },
    ],
    afterDelete: [
      async ({ doc, req }) => {
        const { deleteIdImage } = await import('@/matchmaking/server')
        if (doc.verification?.idKey) await deleteIdImage(req.payload, null, doc.verification.idKey, req)
      },
    ],
  },
}
