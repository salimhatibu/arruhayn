'use client'

import { useRouteTransition } from '@payloadcms/ui'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useLayoutEffect, useRef, ViewTransition } from 'react'

// Page changes on the desk. The sidebar and top bar stay still while the page between them is
// exchanged, and a title chosen from a list travels to the head of its own page. React runs the
// transition because the keyed marker below changes with the address; styles are in custom.scss.
const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

export function DeskMotion() {
  const pathname = usePathname() ?? ''
  const router = useRouter()
  const { startRouteTransition } = useRouteTransition()
  const carried = useRef<string | null>(null)

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      carried.current = null
      for (const old of document.querySelectorAll<HTMLElement>('[data-carried]')) {
        old.style.removeProperty('view-transition-name')
        old.removeAttribute('data-carried')
      }
      const link = (e.target as HTMLElement).closest?.<HTMLAnchorElement>('.cell-title a, td a, .desk-row')
      if (!link) return
      const title = link.closest('tr')?.querySelector<HTMLElement>('.cell-title a, .cell-title span') ?? link.querySelector<HTMLElement>('strong') ?? link
      title.style.viewTransitionName = 'desk-title'
      title.setAttribute('data-carried', '')
      carried.current = new URL(link.href, location.href).pathname
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])

  // A Payload list clears its history entry as it opens, and Next ignores Back to such an entry: the
  // address changed but the page did not. Those are opened here instead.
  useEffect(() => {
    const onBack = (e: PopStateEvent) => {
      if (e.state || location.pathname === pathname) return
      startRouteTransition(() => router.replace(location.pathname + location.search))
    }
    window.addEventListener('popstate', onBack)
    return () => window.removeEventListener('popstate', onBack)
  }, [pathname, router, startRouteTransition])

  useBrowserLayoutEffect(() => {
    if (carried.current !== pathname) return
    carried.current = null
    const head = document.querySelector<HTMLElement>('.doc-header__title')
    if (!head) return
    head.style.viewTransitionName = 'desk-title'
    const clear = setTimeout(() => head.style.removeProperty('view-transition-name'), 900)
    return () => clearTimeout(clear)
  }, [pathname])

  return (
    <ViewTransition key={pathname} enter="desk-page" exit="desk-page" default="none">
      <span className="desk-marker" aria-hidden="true" />
    </ViewTransition>
  )
}
