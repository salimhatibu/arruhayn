import type { CollectionConfig } from 'payload'

import { allow, hasRole, hiddenUnless, ownOrAdmin } from '@/access/roles'

export const Recordings: CollectionConfig = {
  slug: 'recordings',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'speaker', 'status', 'publishedAt'],
    hidden: hiddenUnless('admin', 'teacher'),
    group: 'Classes',
    description: 'Upload a video or audio recording from your computer. Videos are turned into MP3 first. Recordings only appear in the library once published.',
  },
  defaultSort: '-publishedAt',
  access: {
    read: ({ req }) => {
      if (hasRole(req.user, 'admin')) return true
      if (hasRole(req.user, 'teacher')) {
        return { or: [{ status: { equals: 'published' } }, { teacher: { equals: req.user?.id } }] }
      }
      return { status: { equals: 'published' } }
    },
    create: allow('admin', 'teacher'),
    update: ownOrAdmin,
    delete: ownOrAdmin,
  },
  fields: [
    { name: 'title', type: 'text', required: true, localized: true },
    { name: 'description', type: 'textarea', localized: true },
    { name: 'cover', type: 'upload', relationTo: 'media', filterOptions: { mimeType: { like: 'image/' } }, admin: { description: 'Optional cover image shown on the class shelf.' } },
    {
      name: 'speaker',
      type: 'text',
      localized: true,
      admin: {
        description: 'The name shown in the library. Anyone can be named here; they need no account. Left empty, the uploader\'s name is used.',
      },
    },
    {
      name: 'teacher',
      label: 'Uploaded by',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
      filterOptions: { roles: { contains: 'teacher' } },
      defaultValue: ({ user }) => user?.id,
      access: { update: ({ req }) => hasRole(req.user, 'admin') },
      admin: { position: 'sidebar', description: 'The staff member who can edit this recording.' },
    },
    { name: 'class', type: 'relationship', relationTo: 'classes' },
    {
      name: 'series',
      type: 'relationship',
      relationTo: 'class-series',
      index: true,
      admin: { description: 'Optional when the linked live class already belongs to this series. If different, the recording appears only in its own series.' },
    },
    { name: 'episodeNumber', type: 'number', min: 1, admin: { description: 'Optional: the episode’s position in the series.' } },
    { name: 'topics', type: 'relationship', relationTo: 'topics', hasMany: true },
    {
      name: 'language',
      type: 'select',
      defaultValue: 'ar',
      options: [
        { label: 'Arabic', value: 'ar' },
        { label: 'English', value: 'en' },
        { label: 'Both', value: 'both' },
      ],
    },
    {
      name: 'upload',
      type: 'ui',
      admin: { components: { Field: '@/components/admin/AudioUpload#AudioUpload' } },
    },
    { name: 'fileKey', type: 'text', required: true, admin: { readOnly: true, description: 'Set by the upload above.' } },
    { name: 'mimeType', type: 'text', admin: { readOnly: true } },
    { name: 'sizeBytes', type: 'number', admin: { readOnly: true } },
    { name: 'durationSeconds', type: 'number', admin: { readOnly: true } },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      index: true,
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Published', value: 'published' },
      ],
      admin: { position: 'sidebar' },
    },
    { name: 'publishedAt', type: 'date', index: true, admin: { position: 'sidebar', readOnly: true } },
  ],
  hooks: {
    beforeChange: [
      ({ data, originalDoc, req, operation }) => {
        if (operation === 'create' && !hasRole(req.user, 'admin') && req.user) data.teacher = req.user.id
        if (data.status === 'published' && originalDoc?.status !== 'published') {
          data.publishedAt = data.publishedAt ?? new Date().toISOString()
        }
        return data
      },
    ],
    afterDelete: [
      async ({ doc, req }) => {
        // Remove the audio file from storage along with the record.
        const { getCloudflareContext } = await import('@opennextjs/cloudflare')
        const { env } = await getCloudflareContext({ async: true })
        if (doc.fileKey) await env.R2.delete(doc.fileKey).catch((err: unknown) => req.payload.logger.error(err))
      },
    ],
  },
}
