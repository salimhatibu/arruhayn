'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type PointerEvent } from 'react'

type Rect = { x: number; y: number; w: number; h: number }
const MAX_SIDE = 1600

// The ID image is prepared in the browser: the member draws boxes over their face (and anything else
// they want hidden), the boxes are painted solid, and the picture is re-encoded, which also drops
// the camera's location data. Only the covered copy is uploaded.
export function IdUpload({ status }: { status: string }) {
  const router = useRouter()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [rects, setRects] = useState<Rect[]>([])
  const [draft, setDraft] = useState<Rect | null>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const c = canvas.current
    if (!c || !img) return
    const ctx = c.getContext('2d')!
    ctx.drawImage(img, 0, 0, c.width, c.height)
    ctx.fillStyle = '#000'
    for (const r of [...rects, ...(draft ? [draft] : [])]) ctx.fillRect(r.x, r.y, r.w, r.h)
  }, [img, rects, draft])

  function load(file: File | undefined) {
    setError('')
    setRects([])
    setConfirmed(false)
    if (!file) return
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return setError('Choose a JPEG, PNG or WebP photo of your ID.')
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height))
      const c = canvas.current!
      c.width = Math.round(image.width * scale)
      c.height = Math.round(image.height * scale)
      setImg(image)
      URL.revokeObjectURL(url)
    }
    image.onerror = () => setError('That image could not be opened.')
    image.src = url
  }

  const point = (e: PointerEvent<HTMLCanvasElement>) => {
    const c = canvas.current!
    const box = c.getBoundingClientRect()
    return { x: ((e.clientX - box.left) / box.width) * c.width, y: ((e.clientY - box.top) / box.height) * c.height }
  }
  const rectFrom = (a: { x: number; y: number }, b: { x: number; y: number }): Rect => ({
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x),
    h: Math.abs(a.y - b.y),
  })

  async function upload() {
    setError('')
    if (!rects.length) return setError('Draw a box over your face first.')
    if (!confirmed) return setError('Confirm that your face is fully covered.')
    setBusy(true)
    const blob = await new Promise<Blob | null>((resolve) => canvas.current!.toBlob(resolve, 'image/jpeg', 0.85))
    if (!blob) {
      setBusy(false)
      return setError('The image could not be prepared. Try another photo.')
    }
    const form = new FormData()
    form.set('file', new File([blob], 'id.jpg', { type: 'image/jpeg' }))
    form.set('faceCovered', 'yes')
    const res = await fetch('/svc/matchmaking/id', { method: 'POST', body: form }).catch((): null => null)
    setBusy(false)
    if (!res?.ok) {
      const data = (await res?.json().catch(() => ({}))) as { error?: string } | undefined
      return setError(data?.error ?? 'The upload failed. Check your connection and try again.')
    }
    router.refresh()
  }

  return (
    <div className="stack">
      {status === 'uploaded' ? <p className="notice">Your ID is uploaded and waiting to be checked. You can replace it below.</p> : null}
      {status === 'rejected' ? <p className="notice">Your last ID image was not accepted. Please upload a clearer one, with your face covered.</p> : null}
      <div className="field">
        <label htmlFor="mm-id-file">Photo of your passport, national ID, driving licence or residence permit</label>
        <input id="mm-id-file" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => load(e.target.files?.[0])} />
        <p className="help">Your name, date of birth and the document number must be readable. Your face must not be.</p>
      </div>
      <div className={img ? 'mm-id-canvas' : 'mm-id-canvas is-empty'}>
        <canvas
          ref={canvas}
          width={10}
          height={10}
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => {
            if (!img) return
            e.currentTarget.setPointerCapture(e.pointerId)
            start.current = point(e)
          }}
          onPointerMove={(e) => {
            if (start.current) setDraft(rectFrom(start.current, point(e)))
          }}
          onPointerUp={(e) => {
            if (!start.current) return
            const r = rectFrom(start.current, point(e))
            start.current = null
            setDraft(null)
            if (r.w > 8 && r.h > 8) setRects((prev) => [...prev, r])
          }}
        />
      </div>
      {img ? (
        <>
          <p className="help">Drag across your face on the picture to cover it with a black box. Draw more boxes if needed.</p>
          <div className="rd-actions">
            <button className="btn ghost" type="button" onClick={() => setRects(rects.slice(0, -1))} disabled={!rects.length}>
              Undo last box
            </button>
          </div>
          <label className="rd-check">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            <span>My face is fully covered, and the rest of the document is readable.</span>
          </label>
          {error ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : null}
          <div>
            <button className="btn" type="button" onClick={upload} disabled={busy}>
              {busy ? 'Uploading…' : 'Upload the covered image'}
            </button>
          </div>
        </>
      ) : error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      <p className="help">Only the facilitator sees it. It is deleted as soon as it has been checked, and only the result is kept.</p>
    </div>
  )
}
