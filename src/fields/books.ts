import type { ArrayField } from 'payload'

import { parseBookshopLink } from '@/lib/bookshop'

// Books from the Maktabah Ruhayn bookshop recommended alongside a fatwa, guide or report. Staff
// paste the link of a book or a reading list from the shop; the title, cover and price are read
// from the shop when the page is shown, so they never go out of date.
export const recommendedBooks = ({ name = 'books', description }: { name?: string; description?: string } = {}): ArrayField => ({
  name,
  label: 'Recommended books',
  type: 'array',
  maxRows: 6,
  labels: { singular: 'Book or reading list', plural: 'Books and reading lists' },
  admin: {
    initCollapsed: true,
    description:
      description ??
      'Shown at the end as "Books we recommend". Paste the link of a book (…/books/…) or a reading list (…/lists/…) from the bookshop.',
  },
  fields: [
    {
      name: 'link',
      type: 'text',
      required: true,
      validate: (value: unknown) =>
        typeof value === 'string' && parseBookshopLink(value) ? true : 'Paste a link to a book or a reading list on the bookshop.',
    },
    {
      name: 'note',
      type: 'textarea',
      localized: true,
      admin: { description: 'Optional: why you recommend it, in a sentence or two.' },
    },
  ],
})
