// Which way the ink crosses the screen when the address changes.
//   down: on to another page       up: back to the page above
//   next / prev: turning a page of the same list, month or guide
//   swap: the same page with another filter

export type InkDirection = 'down' | 'up' | 'next' | 'prev' | 'swap'
type Address = { pathname: string; search: string }

// Where an address stands in a numbered run. "2026-12" becomes 202612, so months compare like page
// numbers; without a number it is the first page, or this month.
function place(query: URLSearchParams, key: string): number {
  const value = query.get(key)?.replace('-', '')
  if (value) return Number(value)
  if (key !== 'month') return 1
  const now = new Date()
  return now.getUTCFullYear() * 100 + now.getUTCMonth() + 1
}

export function inkDirection(from: Address, to: Address): InkDirection {
  if (from.pathname !== to.pathname) return from.pathname.startsWith(`${to.pathname}/`) ? 'up' : 'down'
  const [a, b] = [from, to].map((x) => new URLSearchParams(x.search))
  for (const key of ['page', 'month', 'step']) {
    const [was, now] = [place(a, key), place(b, key)]
    if (was !== now) return now > was ? 'next' : 'prev'
  }
  return 'swap'
}

// Browsers call the window's popstate listeners in the order they were added, and Motion.tsx has to see
// back and forward before the router does. This runs as the page is parsed, ahead of both.
export const INK_POP_SCRIPT = "addEventListener('popstate',function(e){window.inkPop&&window.inkPop(e)})"
