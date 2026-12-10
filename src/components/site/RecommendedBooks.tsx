import { t, type Locale } from '@/i18n/dictionary'
import { bookshopUrl, lookUpBookshop, parseBookshopLink, type ShopBook } from '@/lib/bookshop'

// "Books we recommend": books and reading lists from the Maktabah Ruhayn bookshop chosen for a
// fatwa, a guide or the readiness report. Titles and covers come from the shop when the page is
// shown; anything the shop no longer has is left out, and the section disappears if none is left.

type Item = { link: string; note?: string | null; id?: string | null }

const tag = (url: string) => {
  try {
    const u = new URL(url)
    u.searchParams.set('utm_source', 'arruhayn')
    u.searchParams.set('utm_medium', 'recommendation')
    return u.toString()
  } catch {
    return url
  }
}

function Cover({ book }: { book: ShopBook }) {
  return book.cover ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={book.cover} alt="" loading="lazy" width={120} height={180} />
  ) : (
    <span className="rec-cover-blank" aria-hidden="true">
      {book.title.slice(0, 1)}
    </span>
  )
}

export async function RecommendedBooks({ items, locale }: { items?: Item[] | null; locale: Locale }) {
  const parsed = (items ?? []).map((item) => ({ item, link: parseBookshopLink(item.link) })).filter((x) => x.link)
  if (!parsed.length) return null
  const shop = await lookUpBookshop(parsed.map((x) => x.link!))
  const books = new Map((shop.books ?? []).map((b) => [b.handle, b]))
  const lists = new Map((shop.lists ?? []).map((l) => [l.slug, l]))
  const d = t(locale).books

  const rows = parsed
    .map(({ item, link }) => {
      if (link!.kind === 'book') {
        const book = books.get(link!.handle)
        return book ? { key: `b-${book.handle}`, note: item.note, book } : null
      }
      const list = lists.get(link!.handle)
      return list ? { key: `l-${list.slug}`, note: item.note, list } : null
    })
    .filter((r): r is NonNullable<typeof r> => Boolean(r))
  if (!rows.length) return null

  return (
    <section className="rec-books" aria-labelledby="rec-books-title">
      <div className="rec-books-head">
        <h2 id="rec-books-title" className="rule-head">
          {d.heading}
        </h2>
        <a className="small muted" href={tag(bookshopUrl())} target="_blank" rel="noopener">
          {d.from}
        </a>
      </div>
      <ul>
        {rows.map((row) =>
          'book' in row && row.book ? (
            <li key={row.key} className="rec-book">
              <a href={tag(row.book.url)} target="_blank" rel="noopener" className="rec-cover">
                <Cover book={row.book} />
              </a>
              <div>
                <a href={tag(row.book.url)} target="_blank" rel="noopener" className="rec-title" dir="auto">
                  {row.book.title}
                </a>
                {row.book.author ? (
                  <p className="small muted" dir="auto">
                    {row.book.author}
                  </p>
                ) : null}
                {row.note ? <p className="rec-note" dir="auto">{row.note}</p> : null}
                <a href={tag(row.book.url)} target="_blank" rel="noopener" className="read-link">
                  {d.view}
                </a>
              </div>
            </li>
          ) : 'list' in row && row.list ? (
            <li key={row.key} className="rec-book rec-list">
              <a href={tag(row.list.url)} target="_blank" rel="noopener" className="rec-stack" aria-hidden="true" tabIndex={-1}>
                {row.list.books.slice(0, 3).map((b) => (
                  <Cover key={b.handle} book={b} />
                ))}
              </a>
              <div>
                <p className="section-kicker" style={{ margin: 0 }}>
                  {d.list}
                </p>
                <a href={tag(row.list.url)} target="_blank" rel="noopener" className="rec-title" dir="auto">
                  {row.list.title}
                </a>
                <p className="small muted">
                  {row.list.curator ? `${d.chosenBy(row.list.curator)} · ` : ''}
                  {row.list.books
                    .slice(0, 2)
                    .map((b) => b.title)
                    .join(locale === 'ar' ? '، ' : ', ')}
                  {row.list.books.length > 2 ? `${locale === 'ar' ? '، ' : ', '}${d.more(row.list.books.length - 2)}` : ''}
                </p>
                {row.note ? <p className="rec-note" dir="auto">{row.note}</p> : null}
                <a href={tag(row.list.url)} target="_blank" rel="noopener" className="read-link">
                  {d.view}
                </a>
              </div>
            </li>
          ) : null,
        )}
      </ul>
    </section>
  )
}
