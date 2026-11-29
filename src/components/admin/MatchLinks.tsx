'use client'

import { useDocumentInfo, useFormFields } from '@payloadcms/ui'
import { useState } from 'react'

// The private links for the woman's wali and the man's representative, who have no accounts, and a
// link to this match's room messages.
export function MatchLinks({ publicUrl }: { publicUrl?: string }) {
  const { id } = useDocumentInfo()
  const wali = useFormFields(([fields]) => fields.waliToken?.value as string | undefined)
  const rep = useFormFields(([fields]) => fields.repToken?.value as string | undefined)
  const [copied, setCopied] = useState('')
  if (!id) return null
  const base = (publicUrl ?? '').replace(/\/$/, '')
  const link = (t: string) => `${base}/en/guides/matchmaking/wali?t=${t}`
  const copy = (name: string, text: string) => {
    void navigator.clipboard.writeText(text).then(() => setCopied(name))
  }
  return (
    <div style={{ marginBottom: 24 }}>
      <p style={{ fontWeight: 600, marginBottom: 6 }}>Links</p>
      {wali ? (
        <p>
          <button type="button" className="btn btn--style-secondary btn--size-small" onClick={() => copy('wali', link(wali))}>
            {copied === 'wali' ? 'Copied' : 'Copy the wali link'}
          </button>
        </p>
      ) : (
        <p style={{ opacity: 0.7 }}>Set the match to “With the wali” and save to create the wali link.</p>
      )}
      {rep ? (
        <p>
          <button type="button" className="btn btn--style-secondary btn--size-small" onClick={() => copy('rep', link(rep))}>
            {copied === 'rep' ? 'Copied' : 'Copy the representative link'}
          </button>
        </p>
      ) : null}
      <p>
        <a href={`/admin/collections/match-messages?where[match][equals]=${id}`}>Room messages</a>
        {' · '}
        <a href={`/admin/collections/match-reports?where[match][equals]=${id}`}>Concerns</a>
      </p>
      <p style={{ opacity: 0.7, marginTop: 8 }}>Send each link privately. Anyone with a link can act for that person.</p>
    </div>
  )
}
