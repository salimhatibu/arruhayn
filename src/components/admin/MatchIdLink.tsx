'use client'

import { useDocumentInfo, useFormFields } from '@payloadcms/ui'

// The facilitator's view of an uploaded ID. The image is streamed by a staff-only route and is
// deleted as soon as the ID is marked verified or rejected.
export function MatchIdLink() {
  const { id } = useDocumentInfo()
  const key = useFormFields(([fields]) => fields['verification.idKey']?.value as string | undefined)
  const status = useFormFields(([fields]) => fields['verification.idStatus']?.value as string | undefined)
  if (!id) return null
  return (
    <div style={{ marginBottom: 24 }}>
      <p style={{ fontWeight: 600, marginBottom: 6 }}>ID document</p>
      {key ? (
        <>
          <a className="btn btn--style-secondary btn--size-small" href={`/svc/staff/matchmaking/id?profile=${id}`} target="_blank" rel="noreferrer">
            View the ID image
          </a>
          <p style={{ opacity: 0.7, marginTop: 8 }}>
            Check the name, date of birth and document. Reject it if the face is visible. Marking it verified or rejected deletes the image.
          </p>
        </>
      ) : (
        <p style={{ opacity: 0.7 }}>{status === 'verified' || status === 'rejected' ? 'Checked. The image has been deleted.' : 'No ID image uploaded.'}</p>
      )}
    </div>
  )
}
