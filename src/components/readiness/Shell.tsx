import type { ReactNode } from 'react'

import { t, type Locale } from '@/i18n/dictionary'

// The programme is written in English for now. On the Arabic site it still reads left to right,
// with a note at the top.
export function ReadinessShell({ locale, children }: { locale: Locale; children: ReactNode }) {
  const note = t(locale).guides.readinessEnglishOnly
  return (
    <div className="wrap reading rd">
      {locale === 'ar' && note ? (
        <p className="notice" dir="rtl" lang="ar">
          {note}
        </p>
      ) : null}
      <div dir="ltr" lang="en">
        {children}
      </div>
    </div>
  )
}
