import type { Locale } from '@/i18n/dictionary'

// Letters no system allows in a file name, and control characters.
const UNSAFE = /[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069<>:"/\\|?*]+/g

const mediaPath = (fileKey: string) => `/media/${fileKey.split('/').map(encodeURIComponent).join('/')}`

export const recordingSrc = mediaPath

// A link that saves a recording under a readable name, such as "Kitab at-Tawheed - Episode 5.mp3",
// instead of the random name it is stored under.
export function recordingDownloadHref(fileKey: string, nameParts: (string | null | undefined)[]): string {
  const name = nameParts.filter(Boolean).join(' - ')
  return `${mediaPath(fileKey)}?download=${encodeURIComponent(name)}`
}

// The header that makes the browser save a recording. The name comes from the address, so it is
// cleaned here, and the extension is always the stored file's own.
export function attachmentHeader(name: string, fileKey: string): string {
  const ext = fileKey.match(/\.([a-z0-9]{1,5})$/i)?.[1].toLowerCase()
  const clean = Array.from(name.replace(/\p{Surrogate}/gu, ' ').replace(UNSAFE, ' ').replace(/\s+/g, ' ').trim()).slice(0, 120).join('').replace(/^[. ]+|[. ]+$/g, '')
  const full = `${clean || 'recording'}${ext ? `.${ext}` : ''}`
  const ascii = full.replace(/[^\x20-\x7e]/g, '_').replace(/%/g, '_')
  const encoded = encodeURIComponent(full).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`
}

export function formatFileSize(bytes: number | null | undefined, locale: Locale): string {
  if (!bytes || bytes < 0) return ''
  return new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { style: 'unit', unit: 'megabyte', maximumFractionDigits: 0 }).format(Math.max(1, bytes / 1e6))
}
