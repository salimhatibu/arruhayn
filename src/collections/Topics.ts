import type { CollectionConfig } from 'payload'

import { anyone, contentStaff, hiddenUnless } from '@/access/roles'

export const Topics: CollectionConfig = {
  slug: 'topics',
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'parent', 'slug', 'order'],
    hidden: hiddenUnless('admin', 'reviewer'),
    group: 'Fatwas',
  },
  defaultSort: 'order',
  access: { read: anyone, create: contentStaff, update: contentStaff, delete: contentStaff },
  fields: [
    { name: 'name', type: 'text', required: true, localized: true },
    { name: 'slug', type: 'text', required: true, unique: true, index: true },
    {
      name: 'parent',
      label: 'Inside',
      type: 'relationship',
      relationTo: 'topics',
      index: true,
      admin: { description: 'The wider category this belongs to, for example Prayer inside Fiqh. Empty for a main category.' },
      filterOptions: ({ id }) => (id ? { id: { not_equals: id } } : true),
      validate: async (value: unknown, { id, req }: { id?: number | string; req: { payload: import('payload').Payload } }) => {
        // A topic cannot sit inside itself, directly or further down.
        let next = typeof value === 'object' && value ? (value as { id: number }).id : (value as number | null | undefined)
        for (let depth = 0; next && depth < 10; depth++) {
          if (id && String(next) === String(id)) return 'A topic cannot sit inside itself or one of its own subtopics.'
          const up = await req.payload.findByID({ collection: 'topics', id: next, depth: 0, disableErrors: true, select: { parent: true } })
          next = typeof up?.parent === 'object' && up?.parent ? up.parent.id : (up?.parent as number | null | undefined)
        }
        return true
      },
    },
    { name: 'description', type: 'textarea', localized: true },
    { name: 'order', type: 'number', defaultValue: 100 },
    {
      name: 'searchWords',
      type: 'text',
      hasMany: true,
      admin: { description: 'Other words that should find this topic, for example "dowry" for mahr.' },
    },
    { name: 'related', type: 'relationship', relationTo: 'topics', hasMany: true },
  ],
}
