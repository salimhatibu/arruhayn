'use client'

import { useEffect, useRef, useState } from 'react'

import { dir, t, type Locale } from '@/i18n/dictionary'

import { Icon } from './Icon'

// "Share as image": draws a branded card of a fatwa — its question and the start of its answer —
// in the visitor's own browser, which shapes Arabic and uses the site's fonts properly. Phones
// can send it straight to WhatsApp, Instagram or Status; elsewhere it downloads.

type Card = {
  number: number
  title: string
  question: string
  answer: string
  scholar?: string | null
  path: string
}

const W = 1080
const H = 1350
const PAD = 88
const WINE = '#6b1f33'
const INK = '#24121f'
const MUTED = '#6e5f6a'
const PAPER = '#f8f4eb'

// The real family names behind the site's font variables, for the canvas.
function family(variable: string) {
  const probe = document.createElement('span')
  probe.style.fontFamily = `var(${variable})`
  probe.style.position = 'absolute'
  probe.style.visibility = 'hidden'
  document.body.appendChild(probe)
  const resolved = getComputedStyle(probe).fontFamily
  probe.remove()
  return resolved || 'Georgia, serif'
}

// Breaks text into lines that fit, ending with … when it runs past the allowed number of lines.
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, maxLines: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ')
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width <= width || !line) {
      line = next
      continue
    }
    lines.push(line)
    line = word
    if (lines.length === maxLines) break
  }
  if (lines.length < maxLines && line) lines.push(line)
  const used = lines.join(' ').split(' ').length
  if (used < words.length && lines.length) {
    let last = lines[lines.length - 1]
    while (last && ctx.measureText(`${last}…`).width > width) last = last.split(' ').slice(0, -1).join(' ')
    lines[lines.length - 1] = `${last}…`
  }
  return lines
}

async function draw(card: Card, locale: Locale): Promise<Blob> {
  const d = t(locale)
  const rtl = dir(locale) === 'rtl'
  const serif = family(locale === 'ar' ? '--font-amiri' : '--font-crimson')
  const sans = family(locale === 'ar' ? '--font-plex-ar' : '--font-plex')
  const arabic = family('--font-amiri')
  await Promise.all([
    document.fonts.load(`700 64px ${serif}`, card.title),
    document.fonts.load(`400 38px ${serif}`, card.answer),
    document.fonts.load(`500 28px ${sans}`, card.path),
    document.fonts.load(`700 72px ${arabic}`, 'الرُّحَين'),
  ]).catch(() => {})

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no canvas')
  ctx.direction = rtl ? 'rtl' : 'ltr'
  ctx.textAlign = rtl ? 'right' : 'left'
  const x = rtl ? W - PAD : PAD
  const width = W - PAD * 2

  // Paper, with the brand band across the top.
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, W, H)
  const band = ctx.createLinearGradient(W, 0, 0, 0)
  band.addColorStop(0, '#5a1a33')
  band.addColorStop(0.45, '#8e2a3c')
  band.addColorStop(1, '#bb3e37')
  ctx.fillStyle = band
  ctx.fillRect(0, 0, W, 210)

  // Wordmark.
  ctx.fillStyle = '#fff'
  ctx.save()
  ctx.direction = 'rtl'
  ctx.textAlign = rtl ? 'right' : 'left'
  ctx.font = `700 72px ${arabic}`
  ctx.fillText('الرُّحَين', rtl ? W - PAD : PAD, 118)
  ctx.restore()
  ctx.font = `500 22px ${sans}`
  ctx.fillStyle = 'rgba(255,255,255,0.8)'
  ctx.fillText(rtl ? `${d.fatwaNumber} ${card.number.toLocaleString('ar-EG')}` : `ARRUHAYN · ${d.fatwaNumber.toUpperCase()} ${card.number}`, x, 168)

  let y = 300
  // Title.
  ctx.fillStyle = INK
  ctx.font = `700 58px ${serif}`
  for (const line of wrap(ctx, card.title, width, 3)) {
    ctx.fillText(line, x, y)
    y += 70
  }

  // Question, in a ruled block.
  y += 24
  ctx.font = `600 22px ${sans}`
  ctx.fillStyle = WINE
  ctx.fillText(rtl ? d.question : d.question.toUpperCase(), x, y)
  y += 48
  ctx.font = `italic 400 34px ${serif}`
  ctx.fillStyle = MUTED
  const qLines = wrap(ctx, card.question, width - 32, 4)
  const qTop = y - 38
  for (const line of qLines) {
    ctx.fillText(line, rtl ? x - 32 : x + 32, y)
    y += 46
  }
  ctx.fillStyle = WINE
  ctx.fillRect(rtl ? W - PAD - 5 : PAD, qTop, 5, y - qTop - 20)

  // The start of the answer.
  y += 36
  ctx.font = `600 22px ${sans}`
  ctx.fillStyle = WINE
  ctx.fillText(rtl ? d.answer : d.answer.toUpperCase(), x, y)
  y += 52
  ctx.font = `400 38px ${serif}`
  ctx.fillStyle = INK
  const room = Math.max(2, Math.floor((H - 250 - y) / 54))
  for (const line of wrap(ctx, card.answer, width, room)) {
    ctx.fillText(line, x, y)
    y += 54
  }

  // Footer: who answered, and where to read the rest.
  ctx.fillStyle = '#e6dfd1'
  ctx.fillRect(PAD, H - 200, width, 2)
  ctx.font = `600 28px ${sans}`
  ctx.fillStyle = INK
  if (card.scholar) ctx.fillText(`${d.trust.answeredBy}: ${card.scholar}`, x, H - 140)
  ctx.font = `400 26px ${sans}`
  ctx.fillStyle = MUTED
  ctx.fillText(d.shareCard.readMore, x, H - 96)
  ctx.save()
  ctx.direction = 'ltr'
  ctx.font = `600 26px ${sans}`
  ctx.fillStyle = WINE
  const link = card.path.replace(/^https?:\/\//, '')
  ctx.textAlign = rtl ? 'right' : 'left'
  ctx.fillText(link, x, H - 58)
  ctx.restore()

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no image'))), 'image/png'))
}

export function ShareCard({ card, locale }: { card: Omit<Card, 'path'> & { path: string }; locale: Locale }) {
  const d = t(locale).shareCard
  const [open, setOpen] = useState(false)
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null)
  const [failed, setFailed] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => () => {
    if (image) URL.revokeObjectURL(image.url)
  }, [image])

  async function start() {
    setOpen(true)
    dialog.current?.showModal()
    if (image) return
    setFailed(false)
    try {
      const blob = await draw({ ...card, path: new URL(card.path, window.location.origin).toString() }, locale)
      setImage({ blob, url: URL.createObjectURL(blob) })
    } catch {
      setFailed(true)
    }
  }

  const fileName = `arruhayn-fatwa-${card.number}.png`
  const file = image ? new File([image.blob], fileName, { type: 'image/png' }) : null
  const canShareFile = Boolean(file && typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] }))

  async function share() {
    if (!file) return
    await navigator
      .share({ files: [file], title: card.title, text: new URL(card.path, window.location.origin).toString() })
      .catch(() => {})
  }

  return (
    <>
      <button type="button" className="btn secondary small" onClick={start}>
        <Icon name="image" size={15} />
        {d.open}
      </button>
      <dialog
        ref={dialog}
        className="share-card-dialog"
        aria-labelledby="share-card-title"
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close()
        }}
      >
        {open ? (
          <div className="share-card-body">
            <div className="share-card-head">
              <h2 id="share-card-title">{d.title}</h2>
              <button type="button" className="share-card-close" aria-label={d.close} onClick={() => dialog.current?.close()}>
                <Icon name="close" />
              </button>
            </div>
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image.url} alt={d.alt} width={W} height={H} />
            ) : (
              <p className="muted" role="status">
                {failed ? d.failed : d.preparing}
              </p>
            )}
            {image ? (
              <div className="controls">
                {canShareFile ? (
                  <button type="button" className="btn" onClick={share}>
                    <Icon name="send" size={15} />
                    {d.share}
                  </button>
                ) : null}
                <a className={canShareFile ? 'btn secondary' : 'btn'} href={image.url} download={fileName}>
                  {d.download}
                </a>
              </div>
            ) : null}
          </div>
        ) : null}
      </dialog>
    </>
  )
}
