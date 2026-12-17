import type { CollectionConfig } from 'payload'

import { allow, hiddenUnless } from '@/access/roles'

export const ClassSeries: CollectionConfig = {
  slug: 'class-series',
  labels: { singular: 'Class series', plural: 'Class series' },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'updatedAt'],
    hidden: hiddenUnless('admin', 'teacher'),
    group: 'Classes',
    description: 'Group live classes and published recordings into a series. Deleting a series unlinks its classes and recordings without deleting them.',
  },
  access: {
    read: () => true,
    create: allow('admin', 'teacher'),
    update: allow('admin', 'teacher'),
    delete: allow('admin'),
  },
  fields: [
    { name: 'title', type: 'text', required: true, localized: true },
    { name: 'description', type: 'textarea', localized: true },
    { name: 'cover', type: 'upload', relationTo: 'media', filterOptions: { mimeType: { like: 'image/' } }, admin: { description: 'Optional cover image for the series.' } },
  ],
}
