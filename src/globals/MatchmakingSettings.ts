import type { GlobalConfig } from 'payload'

import { hasRole } from '@/access/roles'
import { MM_VERSION } from '@/matchmaking/bank'
import { DEFAULT_GROUP_WEIGHTS, GROUP_LABELS, GROUPS } from '@/matchmaking/engine'

// Settings for matchmaking. Only the facilitator may change them, and only the facilitator can sign
// off the matchmaking questions, terms and agenda, which is what opens matchmaking to members.

export const MatchmakingSettings: GlobalConfig = {
  slug: 'matchmaking-settings',
  label: 'Matchmaking settings',
  admin: {
    group: 'Matchmaking',
    hidden: ({ user }) => !hasRole(user, 'facilitator'),
    description:
      'Matchmaking only opens when "Open to members" is ticked and the current matchmaking content is signed off. Only members who passed readiness can join.',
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
          name: 'currentVersion',
          label: 'Matchmaking content in this build',
          type: 'text',
          virtual: true,
          admin: { readOnly: true },
          hooks: { afterRead: [() => MM_VERSION] },
        },
        {
          name: 'signOff',
          label: 'I have reviewed the profile questions, terms, consent wording and meeting agenda, and I sign them off',
          type: 'checkbox',
          virtual: true,
          // Payload makes virtual fields read-only in the admin unless this is set.
          admin: { readOnly: false },
        },
        { name: 'signedOffVersion', type: 'text', admin: { readOnly: true } },
        { name: 'signedOffBy', type: 'relationship', relationTo: 'users', admin: { readOnly: true } },
        { name: 'signedOffAt', type: 'date', admin: { readOnly: true } },
        {
          name: 'open',
          label: 'Open to members',
          type: 'checkbox',
          defaultValue: false,
          admin: { description: 'Has no effect until the current matchmaking content is signed off.' },
        },
        {
          name: 'marriedMenAdmitted',
          label: 'Admit men who are already married',
          type: 'checkbox',
          defaultValue: true,
          admin: { description: 'They are only ever suggested to women who said they are open to it.' },
        },
        {
          name: 'termsVersion',
          type: 'text',
          defaultValue: '1',
          admin: { description: 'Change this when the matchmaking terms or privacy notice change: everyone is asked to consent again.' },
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Matching',
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'threshold', label: 'Lowest mutual score suggested (0 to 1)', type: 'number', defaultValue: 0.6, min: 0, max: 1 },
            { name: 'maxSuggestions', label: 'Suggestions per person', type: 'number', defaultValue: 5, min: 1, max: 5 },
            { name: 'expiryDays', label: 'Days to reply', type: 'number', defaultValue: 7, min: 1, max: 60 },
            { name: 'cooldownDays', label: 'Pause after a match ends (days)', type: 'number', defaultValue: 14, min: 0, max: 365 },
          ],
        },
        {
          name: 'weights',
          type: 'group',
          admin: { description: 'How much each area counts in the score. They need not add up to 100.' },
          fields: GROUPS.map((g) => ({
            name: g,
            label: GROUP_LABELS[g],
            type: 'number' as const,
            defaultValue: DEFAULT_GROUP_WEIGHTS[g],
            min: 0,
            max: 100,
          })),
        },
        {
          name: 'rates',
          label: 'Exchange rates (US dollars per unit)',
          type: 'textarea',
          defaultValue: 'KES=0.0077\nGBP=1.27\nEUR=1.08\nSAR=0.27\nAED=0.27\nNGN=0.00065\nTZS=0.00038\nUGX=0.00027',
          admin: { description: 'One per line, such as KES=0.0077. Used to compare mahr and provision across currencies.' },
        },
        {
          name: 'runNow',
          label: 'Run matching now when I save',
          type: 'checkbox',
          virtual: true,
          admin: { readOnly: false, description: 'Matching also runs every Monday. New suggestions wait for your approval.' },
        },
        { name: 'lastRunAt', type: 'date', admin: { readOnly: true } },
        { name: 'lastRunSummary', type: 'textarea', admin: { readOnly: true } },
      ],
    },
  ],
  hooks: {
    beforeChange: [
      ({ data, req, context }) => {
        if (data.signOff) {
          data.signedOffVersion = MM_VERSION
          data.signedOffBy = req.user?.id
          data.signedOffAt = new Date().toISOString()
        }
        if (data.runNow) context.runMatching = true
        delete data.signOff
        delete data.runNow
        return data
      },
    ],
    afterChange: [
      async ({ req, context }) => {
        if (!context.runMatching || context.systemUpdate) return
        const { runMatching } = await import('@/matchmaking/server')
        await runMatching(req.payload, req)
      },
    ],
  },
}
