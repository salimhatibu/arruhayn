import type { CollectionConfig, FieldAccess } from 'payload'

import { hiddenUnless } from '@/access/roles'
import { MODULES } from '@/readiness/bank'

import { facilitatorOnly, facilitatorOrFemaleFor } from './ReadinessMembers'

// One document per member per module. Members write answers through /svc/readiness/progress;
// facilitators score the reflective answers here and write feedback.

const never: FieldAccess = () => false

export const ReadinessSubmissions: CollectionConfig = {
  slug: 'readiness-submissions',
  labels: { singular: 'Readiness module', plural: 'Readiness modules' },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'gender', 'status', 'submittedAt'],
    hidden: hiddenUnless('facilitator', 'cofacilitator'),
    group: 'Readiness',
    description:
      'Score each reflective answer from 0 to 4: 0 missing or off-topic, 1 generic, 2 relevant but vague, 3 specific with an example, 4 specific, self-aware and with a plan. Length earns nothing.',
  },
  defaultSort: '-submittedAt',
  access: {
    read: facilitatorOrFemaleFor,
    create: () => false,
    update: facilitatorOrFemaleFor,
    delete: facilitatorOnly,
  },
  fields: [
    { name: 'title', type: 'text', access: { update: never }, admin: { readOnly: true } },
    {
      type: 'row',
      fields: [
        { name: 'member', type: 'relationship', relationTo: 'readiness-members', required: true, index: true, access: { update: never }, admin: { readOnly: true } },
        {
          name: 'module',
          type: 'select',
          required: true,
          index: true,
          options: MODULES.map((m) => ({ label: `${m.id} · ${m.title}`, value: m.id })),
          access: { update: never },
          admin: { readOnly: true },
        },
        {
          name: 'gender',
          type: 'select',
          index: true,
          options: [
            { label: 'Female', value: 'female' },
            { label: 'Male', value: 'male' },
          ],
          access: { update: never },
          admin: { readOnly: true },
        },
      ],
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      index: true,
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Submitted', value: 'submitted' },
        { label: 'Reviewed', value: 'reviewed' },
      ],
      // Set by the hook below, so no field-level lock here (that would discard the hook's value).
      admin: { position: 'sidebar', readOnly: true, description: 'Becomes "Reviewed" when every answer below has a score.' },
    },
    { name: 'attempt', type: 'number', defaultValue: 1, access: { update: never }, admin: { position: 'sidebar', readOnly: true } },
    { name: 'submittedAt', type: 'date', index: true, access: { update: never }, admin: { position: 'sidebar', readOnly: true } },
    { name: 'acknowledgedAt', type: 'date', access: { update: never }, admin: { position: 'sidebar', readOnly: true } },
    { name: 'reviewedBy', type: 'relationship', relationTo: 'users', admin: { position: 'sidebar', readOnly: true } },
    { name: 'reviewedAt', type: 'date', admin: { position: 'sidebar', readOnly: true } },
    {
      name: 'flags',
      type: 'textarea',
      access: { update: never },
      admin: { readOnly: true, condition: (data) => Boolean(data?.flags) },
    },
    {
      name: 'reviews',
      label: 'Answers to score',
      type: 'array',
      admin: { description: 'Each reflective or scenario answer in this module.' },
      fields: [
        { name: 'itemId', label: 'Question', type: 'text', access: { update: never }, admin: { readOnly: true, width: '15%' } },
        { name: 'question', type: 'textarea', access: { update: never }, admin: { readOnly: true } },
        { name: 'answer', type: 'textarea', access: { update: never }, admin: { readOnly: true } },
        {
          type: 'row',
          fields: [
            {
              name: 'score',
              type: 'select',
              options: [
                { label: '0 · missing or off-topic', value: '0' },
                { label: '1 · generic', value: '1' },
                { label: '2 · relevant but vague', value: '2' },
                { label: '3 · specific, with an example', value: '3' },
                { label: '4 · specific, self-aware, with a plan', value: '4' },
              ],
            },
            { name: 'note', type: 'text', admin: { description: 'Optional. Shown to the person with their corrections.' } },
          ],
        },
      ],
    },
    {
      name: 'feedback',
      type: 'textarea',
      admin: { description: 'Feedback on the whole module, shown to the person with their corrections.' },
    },
    {
      name: 'answersText',
      label: 'All answers',
      type: 'textarea',
      access: { update: never },
      admin: { readOnly: true, description: 'Everything the person answered in this module, as submitted.' },
    },
    { name: 'answers', type: 'json', access: { update: never }, admin: { hidden: true } },
    { name: 'reanswers', type: 'json', access: { update: never }, admin: { hidden: true } },
    { name: 'history', type: 'json', access: { update: never }, admin: { hidden: true } },
  ],
  hooks: {
    beforeChange: [
      ({ data, originalDoc, req, operation }) => {
        if (operation !== 'update' || !req.user) return data
        const reviews = (data.reviews ?? originalDoc?.reviews ?? []) as { score?: string | null }[]
        const status = data.status ?? originalDoc?.status
        if (status !== 'draft' && reviews.every((r) => r.score !== null && r.score !== undefined && r.score !== '')) {
          data.status = 'reviewed'
          data.reviewedBy = req.user.id
          data.reviewedAt = new Date().toISOString()
        }
        return data
      },
    ],
    afterChange: [
      async ({ doc, req, context }) => {
        if (context?.skipRefresh) return doc
        const { refreshMember } = await import('@/readiness/server')
        const memberId = typeof doc.member === 'object' ? doc.member?.id : doc.member
        if (memberId) await refreshMember(req.payload, memberId, req)
        return doc
      },
    ],
  },
}
