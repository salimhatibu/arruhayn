// The Maktabah Ruhayn bookshop. Fatwas, guides and the readiness report recommend its books by
// link; the shop's public catalogue endpoint fills in the title, author, cover and price.

export type BookshopLink = { kind: 'book' | 'list'; handle: string }

const HANDLE = /^[a-z0-9][a-z0-9-]{0,119}$/

export const bookshopUrl = () => (process.env.BOOKSHOP_URL || 'https://maktabahruhayn.com').replace(/\/+$/, '')

/** Reads a pasted shop link (or a bare "books/handle" path) into what it points at. */
export function parseBookshopLink(raw: string): BookshopLink | null {
  const value = raw.trim()
  if (!value) return null
  let path = value
  try {
    path = new URL(value, 'https://x.invalid').pathname
  } catch {
    return null
  }
  const match = path.match(/^\/?(books|lists)\/([^/?#]+)\/?$/)
  if (!match) return null
  const handle = decodeURIComponent(match[2]).toLowerCase()
  if (!HANDLE.test(handle)) return null
  return { kind: match[1] === 'lists' ? 'list' : 'book', handle }
}

export type ShopBook = {
  handle: string
  title: string
  author: string | null
  cover: string | null
  url: string
  price: { amount: number; currency: string } | null
}

export type ShopList = {
  slug: string
  title: string
  url: string
  curator: string | null
  books: ShopBook[]
}

type CatalogueReply = { books?: ShopBook[]; lists?: ShopList[] }

/**
 * Looks up books and reading lists on the shop. Anything the shop cannot find, or a shop that
 * does not answer, is left out rather than breaking the page. Answers are cached for an hour.
 */
export async function lookUpBookshop(links: BookshopLink[], currency?: string): Promise<CatalogueReply> {
  const books = [...new Set(links.filter((l) => l.kind === 'book').map((l) => l.handle))]
  const lists = [...new Set(links.filter((l) => l.kind === 'list').map((l) => l.handle))]
  if (!books.length && !lists.length) return {}
  const query = new URLSearchParams()
  if (books.length) query.set('books', books.join(','))
  if (lists.length) query.set('lists', lists.join(','))
  if (currency) query.set('currency', currency)
  try {
    const res = await fetch(`${bookshopUrl()}/api/catalogue?${query}`, {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(4000),
    } as RequestInit)
    if (!res.ok) return {}
    return ((await res.json()) as CatalogueReply) ?? {}
  } catch {
    return {}
  }
}
