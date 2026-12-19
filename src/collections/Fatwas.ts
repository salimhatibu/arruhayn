import { APIError, type CollectionConfig } from 'payload'

import { contentStaff, hiddenUnless, publishedOr } from '@/access/roles'
import { indexFatwa, removeFromIndex } from '@/lib/search-index'

import { recommendedBooks } from '@/fields/books'


export const Fatwas: CollectionConfig = {
  slug: 'fatwas',
  admin: {
    useAsTitle: 'title',
    listSearchableFields: ['title', 'number'],
    defaultColumns: ['number', 'title', 'status', 'scholar', 'publishedAt'],
    hidden: hiddenUnless('admin', 'reviewer'),
    group: 'Fatwas',
  },
  defaultSort: '-number',
  access: {
    read: publishedOr('admin', 'reviewer'),
    create: contentStaff,
    update: contentStaff,
    delete: contentStaff,
  },
  fields: [
    {
      name: 'number',
      type: 'number',
      unique: true,
      index: true,
      access: { update: () => false },
      admin: { position: 'sidebar', description: 'Filled in automatically when left empty.' },
    },
    { name: 'title', type: 'text', required: true, localized: true },
    { name: 'question', type: 'textarea', required: true, localized: true },
    { name: 'answer', type: 'richText', localized: true },
    {
      name: 'topics',
      type: 'relationship',
      relationTo: 'topics',
      hasMany: true,
      index: true,
      validate: (value: unknown, { siblingData }: { siblingData: { status?: string } }) =>
        siblingData?.status === 'published' && !(Array.isArray(value) && value.length)
          ? 'Choose at least one topic before publishing.'
          : true,
    },
    { name: 'scholar', type: 'relationship', relationTo: 'scholars' },
    {
      name: 'sources',
      type: 'array',
      labels: { singular: 'Source', plural: 'Sources' },
      fields: [
        { name: 'reference', type: 'text', required: true, localized: true },
        { name: 'url', type: 'text' },
        { name: 'translator', type: 'text', admin: { description: 'Who translated this source into English, if it is a translation (for example Dar al-Ifta).' } },
      ],
    },
    {
      name: 'language',
      type: 'select',
      options: [
        { label: 'English', value: 'en' },
        { label: 'Arabic', value: 'ar' },
      ],
      admin: {
        position: 'sidebar',
        description: 'The language the fatwa is written in. A fatwa with no translation shows in this language on both versions of the site.',
      },
    },
    {
      name: 'importKey',
      type: 'text',
      unique: true,
      index: true,
      admin: { hidden: true },
    },
    { name: 'translatedBy', type: 'text', localized: true },
    { name: 'originalUrl', type: 'text', admin: { description: 'Link to the original fatwa, if it was published elsewhere.' } },
    {
      name: 'publishedBy',
      type: 'text',
      admin: { description: 'Name of the site that first published it, shown with the link above.' },
    },
    { name: 'related', type: 'relationship', relationTo: 'fatwas', hasMany: true },
    recommendedBooks(),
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
    { name: 'reviewedBy', type: 'relationship', relationTo: 'users', admin: { position: 'sidebar', readOnly: true } },
    {
      name: 'lastReviewedAt',
      label: 'Last reviewed',
      type: 'date',
      admin: { position: 'sidebar', readOnly: true, description: 'Shown on the fatwa when it is later than the publishing date.' },
    },
    {
      name: 'markReviewed',
      label: 'I have checked this answer again and it still stands',
      type: 'checkbox',
      virtual: true,
      admin: { position: 'sidebar', readOnly: false, description: 'Records you as the reviewer, with today’s date.' },
    },
    { name: 'fromQuestion', type: 'relationship', relationTo: 'questions', admin: { position: 'sidebar', readOnly: true } },
  ],
  hooks: {
    beforeChange: [
      async ({ data, originalDoc, req }) => {
        if (originalDoc?.number != null && data.number !== undefined && data.number !== originalDoc.number) {
          throw new APIError('A fatwa’s number cannot be changed after it is created.', 400, undefined, true)
        }
        if (!data.number && !originalDoc?.number) {
          const last = await req.payload.find({
            collection: 'fatwas',
            sort: '-number',
            limit: 1,
            depth: 0,
            overrideAccess: true,
            req,
          })
          data.number = (last.docs[0]?.number ?? 0) + 1
        }
        // The person who publishes a fatwa is recorded as its reviewer.
        if (data.status === 'published' && originalDoc?.status !== 'published') {
          data.reviewedBy = req.user?.id ?? data.reviewedBy
          data.publishedAt = data.publishedAt ?? new Date().toISOString()
        }
        // A later check of a published answer is recorded with who did it and when.
        if (data.markReviewed && (data.status ?? originalDoc?.status) === 'published') {
          data.reviewedBy = req.user?.id ?? data.reviewedBy
          data.lastReviewedAt = new Date().toISOString()
        }
        delete data.markReviewed
        return data
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, req }) => {
        await indexFatwa(req.payload, doc.id)
        // Publishing a fatwa made from a question marks that question answered.
        const questionId = typeof doc.fromQuestion === 'object' ? doc.fromQuestion?.id : doc.fromQuestion
        if (questionId && doc.status === 'published' && previousDoc?.status !== 'published') {
          await req.payload.update({
            collection: 'questions',
            id: questionId,
            data: { status: 'answered', answeredAt: new Date().toISOString(), linkedFatwa: doc.id },
            overrideAccess: true,
            req,
          })
          // The question's own hook emails the asker, if they left an email.
        }
        return doc
      },
    ],
    afterDelete: [({ id, req }) => removeFromIndex(req.payload, 'fatwa', id)],
  },
}
