'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import { ViewTransition } from 'react'

// React only runs a view transition when a <ViewTransition> on the page takes part in the change.
// This one-pixel mark is replaced on every change of address, so every navigation runs one, and
// because the page itself sits outside it, the browser's own "root" picture carries the page.
// styles/ink.css draws that picture's change; Motion.tsx says in which direction.
export function InkSeam() {
  const pathname = usePathname()
  const search = useSearchParams()
  return (
    <ViewTransition key={`${pathname}?${search}`} enter="ink-seam" exit="ink-seam" default="none">
      <span className="ink-seam" aria-hidden="true" />
    </ViewTransition>
  )
}
