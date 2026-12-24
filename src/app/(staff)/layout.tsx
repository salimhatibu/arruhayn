import Link from 'next/link'
import type { ReactNode } from 'react'

import '@/styles/site.css'
import '@/styles/word.css'
import '@/styles/staff.css'
import { Word } from '@/components/site/Word'
import { fontVariables } from '@/fonts'

// Pages only on the admin Worker (the teacher's live room). The public Worker refuses /teach.
export const dynamic = 'force-dynamic'
export const metadata = { title: 'Live room · Arruhayn staff', robots: { index: false } }

export default function StaffLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" dir="ltr" className={fontVariables}>
      <body>
        <header className="staff-bar">
          <div className="wrap">
            <Link className="staff-bar__word" href="/admin" aria-label="Arruhayn staff desk">
              <Word />
              <span>Live room</span>
            </Link>
            <Link href="/admin/collections/classes">Back to classes</Link>
          </div>
        </header>
        <main id="content">{children}</main>
      </body>
    </html>
  )
}
