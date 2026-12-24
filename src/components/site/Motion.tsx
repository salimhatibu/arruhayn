'use client'

import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { usePathname, useSearchParams } from 'next/navigation'
import { useEffect, useLayoutEffect, useRef } from 'react'

import { inkDirection } from '@/lib/ink'

// Page-wide motion. The wordmark's kashida (see Word.tsx) is the one moving part: it stretches as the
// page is read and while the next page loads, and a stroke like it carries one page into the next.
// This component only sets attributes, names and one number; styles/ink.css does the drawing. Without
// JavaScript, or for people who prefer reduced motion, pages simply change.

// The layout effect below never runs on the server, where React would warn about it.
const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

const root = () => document.documentElement
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const inView = (el: Element) => {
  const box = el.getBoundingClientRect()
  return box.width > 0 && box.bottom > 0 && box.top < window.innerHeight
}
// The browser's own record of the history entry on show, where it keeps one.
type Entry = { key: string; index: number }
const entry = () => (window as { navigation?: { currentEntry?: Entry | null } }).navigation?.currentEntry
const ARRIVED = 'ink:arrived'
// Called by the first popstate listener on the page, see lib/ink.ts.
type InkWindow = Window & { inkPop?: (e: PopStateEvent) => void }

const rememberPlace = (at: Entry | null, y: number) => {
  if (!at) return
  try {
    sessionStorage.setItem(`scroll:${at.key}`, String(Math.round(y)))
  } catch {
    // Storage is full or blocked: going back then starts at the top.
  }
}
const recallPlace = () => {
  try {
    return Number(sessionStorage.getItem(`scroll:${entry()?.key}`)) || 0
  } catch {
    return 0
  }
}
// What fades in as it is scrolled to: stories, rows and the heads and panels between them. The text of an
// answer is not among them, so it can be read at any speed.
const REVEALED = [
  '[data-reveal]', '[data-story]', '.front-aside', '.section-head', '.duroos-section-head', '.duroos-section > h2', '.topic-columns > li',
  '.paper-section .panel', '.newsletter-band > .wrap', '.series-episode', '.cal-agenda > li', '.feeds', '.footer-word',
].join()

const findCarried = (key: string) =>
  [...document.querySelectorAll<HTMLElement>('[data-carry]')].find((el) => el.dataset.carry === key && inView(el))

export function Motion(): null {
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const lenis = useRef<Lenis | null>(null)
  // What travels from the page being left to the next: a fatwa's number, a lesson's play button.
  const carried = useRef<string | null>(null)
  // The history entry this page belongs to, and whether it is being reached with back or forward.
  const at = useRef<Entry | null>(null)
  const returning = useRef(false)
  const lastY = useRef(0)

  useEffect(() => {
    if (calm()) return
    const scroller = new Lenis({ lerp: 0.1, smoothWheel: true, wheelMultiplier: 0.95 })
    lenis.current = scroller
    let frame = requestAnimationFrame(function raf(time) {
      scroller.raf(time)
      frame = requestAnimationFrame(raf)
    })
    // Pause while the phone menu is open, and jump smoothly to in-page links.
    const menu = new MutationObserver(() => (root().hasAttribute('data-menu-open') ? scroller.stop() : scroller.start()))
    menu.observe(root(), { attributes: true, attributeFilter: ['data-menu-open'] })
    const onClick = (e: MouseEvent) => {
      const link = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]')
      const target = link && document.querySelector(link.getAttribute('href') ?? '')
      if (target instanceof HTMLElement) {
        e.preventDefault()
        scroller.scrollTo(target, { offset: -88 })
      }
    }
    document.addEventListener('click', onClick)
    return () => {
      cancelAnimationFrame(frame)
      menu.disconnect()
      document.removeEventListener('click', onClick)
      scroller.destroy()
      lenis.current = null
    }
  }, [])

  // Leaving a page: note the direction, what to carry across, and that the next page is on its way.
  useEffect(() => {
    let slow: ReturnType<typeof setTimeout>
    const carry = (key: string | undefined, el: HTMLElement | null | undefined) => {
      carried.current = null
      // Two elements with one name would cancel the whole transition.
      for (const old of document.querySelectorAll<HTMLElement>('[data-carry]')) old.style.removeProperty('view-transition-name')
      if (!key || !el || !inView(el)) return
      el.style.viewTransitionName = 'carried'
      carried.current = key
    }
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const link = (e.target as HTMLElement).closest?.<HTMLAnchorElement>('a[href]')
      if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return
      const to = new URL(link.href, location.href)
      if (to.origin !== location.origin || to.pathname + to.search === location.pathname + location.search) return
      root().dataset.ink = inkDirection(location, to)
      const story = link.closest('[data-story]') ?? link
      const mark = story.matches('[data-carry]') ? (story as HTMLElement) : story.querySelector<HTMLElement>('[data-carry]')
      // Only the link to the story itself carries its number; a topic label beside it does not.
      carry(mark && to.pathname.endsWith(mark.dataset.carry ?? '') ? mark.dataset.carry : undefined, mark)
      // Nothing is shown for a page that arrives at once.
      clearTimeout(slow)
      slow = setTimeout(() => root().setAttribute('data-pending', ''), 120)
    }
    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement
      if (form.method !== 'get') return
      root().dataset.ink = new URL(form.action).pathname === location.pathname ? 'swap' : 'down'
    }
    // React changes the page at once, without a transition, on back and forward, so that the browser
    // can put the scroll position back. To carry those across too, the picture of the old page is
    // taken first, the event is then passed on, and the position is restored here.
    const animates = Boolean(entry()) && 'startViewTransition' in document && !calm()
    let passingOn = false
    const onPop = (e: PopStateEvent) => {
      if (passingOn) return
      clearTimeout(slow)
      const from = at.current
      root().dataset.ink = from && entry() && entry()!.index > from.index ? 'down' : 'up'
      const head = document.querySelector<HTMLElement>('[data-carry-head]')
      carry(head?.dataset.carry, head)
      if (!animates) return
      returning.current = true
      e.stopImmediatePropagation()
      const change = document.startViewTransition(
        () =>
          new Promise<void>((resolve) => {
            // A page that has to be fetched again is not waited for: the screen would freeze.
            const giveUp = setTimeout(() => {
              change.skipTransition()
              resolve()
            }, 400)
            window.addEventListener(ARRIVED, () => (clearTimeout(giveUp), resolve()), { once: true })
            passingOn = true
            window.dispatchEvent(new PopStateEvent('popstate', { state: e.state }))
            passingOn = false
          }),
      )
      change.ready.catch(() => {})
      change.finished.catch(() => {})
    }
    if (animates) {
      history.scrollRestoration = 'manual'
      const [arrival] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
      if (arrival?.type === 'back_forward' && window.scrollY === 0) window.scrollTo({ top: recallPlace(), behavior: 'instant' })
    }
    // Reloading, or coming back from another site, is the browser's to restore.
    const onHide = () => {
      rememberPlace(entry() ?? null, window.scrollY)
      history.scrollRestoration = 'auto'
    }
    const onShow = () => {
      if (animates) history.scrollRestoration = 'manual'
    }
    window.addEventListener('pagehide', onHide)
    window.addEventListener('pageshow', onShow)
    document.addEventListener('click', onClick, true)
    document.addEventListener('submit', onSubmit, true)
    ;(window as InkWindow).inkPop = onPop
    const onArrive = () => clearTimeout(slow)
    window.addEventListener(ARRIVED, onArrive)
    return () => {
      clearTimeout(slow)
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('submit', onSubmit, true)
      delete (window as InkWindow).inkPop
      window.removeEventListener(ARRIVED, onArrive)
      window.removeEventListener('pagehide', onHide)
      window.removeEventListener('pageshow', onShow)
    }
  }, [])

  // Arriving: this runs before the browser takes its picture of the new page.
  useBrowserLayoutEffect(() => {
    root().removeAttribute('data-pending')
    // The last position reported belongs to the page being left; this one has not reported any yet.
    if (at.current?.key !== entry()?.key) rememberPlace(at.current, lastY.current)
    at.current = entry() ?? null
    if (returning.current) window.scrollTo({ top: recallPlace(), behavior: 'instant' })
    returning.current = false
    // Scrolling still under way belongs to the page that was left.
    const rest = () => {
      lenis.current?.resize()
      lenis.current?.scrollTo(window.scrollY, { immediate: true, force: true })
    }
    rest()

    const from = carried.current
    const to = from && findCarried(from)
    if (to) to.style.viewTransitionName = 'carried'
    carried.current = null
    const clear = setTimeout(() => to?.style.removeProperty('view-transition-name'), 1200)
    window.dispatchEvent(new Event(ARRIVED))

    const word = document.querySelector<HTMLElement>('.site-header .word')
    const hero = document.querySelector<HTMLElement>('.hero-word')
    const onScroll = () => {
      const y = (lastY.current = window.scrollY)
      const end = document.documentElement.scrollHeight - window.innerHeight
      document.getElementById('site-header')?.setAttribute('data-scrolled', String(y > 24))
      // On the home page the header takes over the name once the large one has scrolled away.
      const start = hero ? hero.offsetHeight + 60 : 0
      document.getElementById('site-header')?.toggleAttribute('data-named', !hero || y >= start)
      if (!calm()) word?.style.setProperty('--k', end > start + 40 ? Math.min(1, Math.max(0, (y - start) / (end - start))).toFixed(4) : '0')
    }
    onScroll()
    const settle = requestAnimationFrame(() => {
      rest()
      onScroll()
    })
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      clearTimeout(clear)
      cancelAnimationFrame(settle)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [pathname, search])

  // Fading in on the way down. Only what is still below the screen is hidden, so nothing on show
  // flickers, and without this script nothing is hidden at all.
  useBrowserLayoutEffect(() => {
    if (calm()) return
    const observer = new IntersectionObserver(
      (entries) => {
        let together = 0
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting) continue
          // Neighbours arriving at the same moment follow one another.
          ;(target as HTMLElement).style.setProperty('--after', `${Math.min(together++, 3) * 0.08}s`)
          target.setAttribute('data-shown', '')
          observer.unobserve(target)
        }
      },
      // Everything above the screen counts as seen, however quickly it was passed.
      { rootMargin: '1000000px 0px -8% 0px', threshold: 0.08 },
    )
    for (const el of document.querySelectorAll<HTMLElement>(REVEALED)) {
      if (el.hasAttribute('data-shown') || el.parentElement?.closest('[data-hidden]:not([data-shown])')) continue
      const below = el.getBoundingClientRect().top > window.innerHeight
      el.toggleAttribute('data-hidden', below)
      if (below) observer.observe(el)
    }
    // Once in, an element goes back to its own hover effects.
    const onEnd = (e: TransitionEvent) => {
      const el = e.target as HTMLElement
      if (e.propertyName === 'opacity' && el.hasAttribute?.('data-shown')) el.removeAttribute('data-hidden')
    }
    document.addEventListener('transitionend', onEnd)
    return () => {
      observer.disconnect()
      document.removeEventListener('transitionend', onEnd)
    }
  }, [pathname, search])

  return null
}
