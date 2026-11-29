import type { GlobalConfig } from 'payload'

import { hasRole } from '@/access/roles'
import { BANK_VERSION, DEFAULT_WEIGHTS, DIMENSIONS, type Dimension } from '@/readiness/bank'

// Settings for the readiness programme. Only the facilitator may change them, and only the
// facilitator can sign off the question bank, which is what opens the programme to the public.

export const ReadinessSettings: GlobalConfig = {
  slug: 'readiness-settings',
  label: 'Readiness settings',
  admin: {
    group: 'Readiness',
    hidden: ({ user }) => !hasRole(user, 'facilitator'),
    description:
      'The programme only opens when "Open to the public" is ticked and the current question bank is signed off. Every change to the questions needs a new sign-off.',
  },
  access: {
    read: ({ req }) => hasRole(req.user, 'facilitator', 'cofacilitator', 'admin'),
    update: ({ req }) => hasRole(req.user, 'facilitator'),
  },
  fields: [
    {
      type: 'collapsible',
      label: 'Sign-off',
      fields: [
        {
          name: 'currentBankVersion',
          label: 'Question bank in this build',
          type: 'text',
          virtual: true,
          admin: { readOnly: true },
          hooks: { afterRead: [() => BANK_VERSION] },
        },
        {
          name: 'signOff',
          label: 'I have reviewed the questions, answer key, explanations and views, and I sign them off',
          type: 'checkbox',
          virtual: true,
          // Payload makes virtual fields read-only in the staff desk unless this is said outright.
          // Payload makes virtual fields read-only in the admin unless this is set.
          admin: { readOnly: false },
        },
        { name: 'signedOffVersion', type: 'text', admin: { readOnly: true } },
        { name: 'signedOffBy', type: 'relationship', relationTo: 'users', admin: { readOnly: true } },
        { name: 'signedOffAt', type: 'date', admin: { readOnly: true } },
        {
          name: 'open',
          label: 'Open to the public',
          type: 'checkbox',
          defaultValue: false,
          admin: { description: 'Has no effect until the current question bank is signed off.' },
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Views where scholars differ',
      fields: [
        {
          name: 'viewR610',
          label: 'R6.10 · What may be seen of a woman before proposing',
          type: 'select',
          options: [
            { label: 'Face and hands (the majority)', value: 'face-hands' },
            { label: 'What normally shows at home in front of mahrams (narration from Imam Ahmad)', value: 'usual' },
          ],
          admin: { description: 'Until chosen, either view and "scholars differ" are all marked correct.' },
        },
        {
          name: 'viewR712',
          label: 'R7.12 · A contract condition such as "no second wife"',
          type: 'select',
          options: [
            { label: 'Valid and binding (Hanbali)', value: 'binding' },
            { label: 'Not binding (the majority)', value: 'void' },
          ],
          admin: { description: 'Until chosen, either view and "scholars differ" are all marked correct.' },
        },
        {
          name: 'viewR1002',
          label: 'R10.02 · Marriage without a wali',
          type: 'select',
          defaultValue: 'required',
          options: [
            { label: 'No marriage without a wali (the majority)', value: 'required' },
            { label: 'An adult woman may contract her own marriage (Hanafi)', value: 'hanafi' },
          ],
        },
        {
          name: 'methodology',
          type: 'textarea',
          admin: { description: 'Shown on the consent screen: whose methodology the programme follows where scholars differ.' },
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Pass requirements',
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'passOverall', label: 'Overall score needed', type: 'number', defaultValue: 85, min: 0, max: 100 },
            { name: 'passDimension', label: 'Lowest area allowed', type: 'number', defaultValue: 60, min: 0, max: 100 },
            { name: 'passKnowledge', label: 'Knowledge check needed (%)', type: 'number', defaultValue: 80, min: 0, max: 100 },
            { name: 'retakeDays', label: 'Days before a retake', type: 'number', defaultValue: 30, min: 0, max: 365 },
          ],
        },
        {
          name: 'weights',
          type: 'group',
          admin: { description: 'How much each area counts toward the overall score. They need not add up to 100.' },
          fields: (Object.keys(DIMENSIONS) as Dimension[]).map((d) => ({
            name: d,
            label: DIMENSIONS[d],
            type: 'number' as const,
            defaultValue: DEFAULT_WEIGHTS[d],
            min: 0,
            max: 100,
          })),
        },
      ],
    },
    {
      name: 'termsVersion',
      type: 'text',
      defaultValue: '1',
      admin: { description: 'Change this when the terms or privacy notice change: everyone is asked to consent again.' },
    },
  ],
  hooks: {
    beforeChange: [
      ({ data, req }) => {
        if (data.signOff) {
          data.signedOffVersion = BANK_VERSION
          data.signedOffBy = req.user?.id
          data.signedOffAt = new Date().toISOString()
        }
        delete data.signOff
        return data
      },
    ],
  },
}
