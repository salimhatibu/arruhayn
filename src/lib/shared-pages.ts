// Keeps a copy of each public page close to visitors, so a page is built for the first visitor and
// not for every one. A copy is used as it is for a few minutes; after that it is still shown at
// once while a new one is built behind it. If building fails, visitors get the last good copy.
//
// Only pages that look the same to everyone are kept. Anything with an account, a form's result or
// a live class is always built fresh, and so is any address with something unexpected in it.

const FRESH_MS = 5 * 60_000
const KEEP_MS = 30 * 60_000

const SAME_FOR_EVERYONE =
  /^\/(en|ar)(\/(fatwas(\/\d+)?|scholars(\/\d+)?|library\/(recordings|series|\d+|series\/\d+)|newsletters(\/\d+)?|news(\/\d+)?|calendar|glossary|guides|guides\/nikah-checklist|about|privacy|disclaimer))?\/?$/
const KNOWN_PARAMS = new Set(['topic', 'scholar', 'page', 'month', 'show', 'play', '_rsc'])
// Next.js asks for parts of a page with these, and the answer depends on every one of them.
const NEXT_HEADERS = ['rsc', 'next-router-state-tree', 'next-router-prefetch', 'next-router-segment-prefetch', 'next-url']

type Store = { match(key: Request): Promise<Response | undefined>; put(key: Request, response: Response): Promise<void> }
type Options = {
  build: () => Promise<Response>
  store: Store
  /** Names the running version of the site: a new release never shows pages from the old one. */
  version: string
  waitUntil: (promise: Promise<unknown>) => void
  now?: number
}

export function isShared(request: Request): boolean {
  if (request.method !== 'GET' || request.headers.has('authorization') || request.headers.has('next-action')) return false
  const url = new URL(request.url)
  return SAME_FOR_EVERYONE.test(url.pathname) && [...url.searchParams.keys()].every((k) => KNOWN_PARAMS.has(k)) && url.search.length < 300
}

async function keyFor(request: Request, version: string, now: number): Promise<Request> {
  const url = new URL(request.url)
  // The pages show today's date, so each day has its own copies.
  const parts = [version, new Date(now).toISOString().slice(0, 10), url.pathname, url.search, ...NEXT_HEADERS.map((h) => request.headers.get(h) ?? '')]
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(parts)))
  const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
  return new Request(new URL(`/__pages/${hash}`, url.origin))
}

export async function sharedPage(request: Request, { build, store, version, waitUntil, now = Date.now() }: Options): Promise<Response> {
  const key = await keyFor(request, version, now)
  const kept = await store.match(key).catch((): undefined => undefined)
  const age = kept ? now - Number(kept.headers.get('x-kept-at')) : Infinity

  const keep = async (response: Response) => {
    if (response.status !== 200 || response.headers.has('set-cookie')) return
    const body = await response.text()
    // A part of a page can fail, or turn out to be missing, after the page has started to be sent.
    if (/:E\{\\?"digest/.test(body)) return
    const headers = new Headers(response.headers)
    headers.set('x-kept-at', String(now))
    headers.set('x-page-cache-control', response.headers.get('cache-control') ?? '')
    headers.set('cache-control', `public, max-age=${KEEP_MS / 1000}`)
    headers.delete('vary')
    await store.put(key, new Response(body, { status: 200, headers }))
  }

  if (kept && age < KEEP_MS) {
    if (age >= FRESH_MS) waitUntil(build().then(keep).catch(() => {}))
    return show(kept, age < FRESH_MS ? 'hit' : 'stale')
  }

  let response = await build()
  // Right after a release or a quiet spell, visits that arrive together can fail while the site is
  // still starting. The second try finds it running.
  if (response.status >= 500) {
    console.error(JSON.stringify({ level: 'error', msg: 'Page failed, trying once more', path: new URL(request.url).pathname, status: response.status }))
    await response.body?.cancel()
    response = await build()
  }
  if (response.status === 200) waitUntil(keep(response.clone()).catch(() => {}))
  return show(response, 'miss')
}

function show(response: Response, state: string): Response {
  const headers = new Headers(response.headers)
  const original = headers.get('x-page-cache-control')
  if (original !== null) {
    if (original) headers.set('cache-control', original)
    else headers.delete('cache-control')
    headers.set('vary', NEXT_HEADERS.join(', '))
  }
  headers.delete('x-kept-at')
  headers.delete('x-page-cache-control')
  headers.delete('age')
  headers.set('x-page', state)
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}
