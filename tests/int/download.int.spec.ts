import { beforeEach, describe, expect, it, vi } from 'vitest'

import { attachmentHeader, formatFileSize, recordingDownloadHref } from '@/lib/download'

const bytes = new TextEncoder().encode('0123456789')
const R2 = {
  head: vi.fn(async (key: string) => (key.endsWith('missing.mp3') ? null : { size: bytes.length })),
  get: vi.fn(async (key: string, o?: { range?: { offset: number; length: number } }) =>
    key.endsWith('missing.mp3') ? null : { size: bytes.length, httpEtag: '"e"', httpMetadata: { contentType: 'audio/mpeg' }, body: o?.range ? bytes.slice(o.range.offset, o.range.offset + o.range.length) : bytes }),
}
vi.mock('@opennextjs/cloudflare', () => ({ getCloudflareContext: async () => ({ env: { R2 } }) }))

const { GET } = await import('@/app/media/[...key]/route')
const get = (path: string, headers: Record<string, string> = {}) => {
  const url = new URL(path, 'https://example.test')
  return GET(new Request(url, { headers }), { params: Promise.resolve({ key: url.pathname.split('/').slice(2) }) })
}

describe('downloading a recording', () => {
  beforeEach(() => vi.clearAllMocks())

  it('saves the whole file under a readable name', async () => {
    const res = await get(recordingDownloadHref('recordings/a1b2.mp3', ['Kitab at-Tawheed', 'Episode 5']))
    expect(res.status).toBe(200)
    expect(res.headers.get('content-disposition')).toContain('attachment; filename="Kitab at-Tawheed - Episode 5.mp3"')
    expect(await res.text()).toBe('0123456789')
  })

  it('can continue an interrupted download', async () => {
    const res = await get(recordingDownloadHref('recordings/a1b2.mp3', ['Lesson']), { range: 'bytes=4-' })
    expect(res.status).toBe(206)
    expect(res.headers.get('content-range')).toBe('bytes 4-9/10')
    expect(res.headers.get('content-disposition')).toContain('attachment')
    expect(await res.text()).toBe('456789')
  })

  it('still plays in the page without the download address', async () => {
    expect((await get('/media/recordings/a1b2.mp3')).headers.get('content-disposition')).toBeNull()
  })

  it('leaves images and private files alone', async () => {
    expect((await get('/media/cover.png?download=x')).headers.get('content-disposition')).toBeNull()
    expect((await get('/media/private/id.png?download=x')).status).toBe(404)
    expect((await get('/media/recordings/missing.mp3?download=x')).status).toBe(404)
  })

  it('keeps Arabic names and refuses unsafe ones', () => {
    const arabic = attachmentHeader('شرح العقيدة - الحلقة ٥', 'recordings/x.mp3')
    expect(decodeURIComponent(arabic.split("UTF-8''")[1])).toBe('شرح العقيدة - الحلقة ٥.mp3')
    const nasty = attachmentHeader('../a"b\r\nSet-Cookie: x\u202e.exe', 'recordings/x.mp3')
    expect(nasty).not.toMatch(/[\r\n]|\.\.\//)
    expect(nasty.match(/filename="([^"]*)"/)?.[1]).toMatch(/\.mp3$/)
    expect(attachmentHeader('', 'recordings/x.m4a')).toContain('filename="recording.m4a"')
    expect(() => attachmentHeader('\ud800', 'recordings/x.mp3')).not.toThrow()
  })

  it('shows sizes people can judge, or nothing when unknown', () => {
    expect(formatFileSize(79507451, 'en')).toMatch(/^80\sMB$/)
    expect(formatFileSize(null, 'en')).toBe('')
  })
})
