import type { CollectionConfig } from 'payload'

import { anyone, contentStaff, hiddenUnless } from '@/access/roles'

export const Scholars: CollectionConfig = {
  slug: 'scholars',
  admin: { useAsTitle: 'name', hidden: hiddenUnless('admin', 'reviewer'), group: 'Fatwas' },
  access: { read: anyone, create: contentStaff, update: contentStaff, delete: contentStaff },
  fields: [
    { name: 'name', type: 'text', required: true, localized: true },
    {
      name: 'honorific',
      label: 'Title',
      type: 'text',
      localized: true,
      admin: { description: 'Shown before the name, for example Mufti or Shaykh.' },
    },
    {
      name: 'qualifications',
      type: 'textarea',
      localized: true,
      admin: {
        description:
          'One or two lines shown under every fatwa this scholar answers, for example where they studied and what they are licensed to teach (ijazah).',
      },
    },
    { name: 'bio', type: 'textarea', localized: true },
  ],
}
