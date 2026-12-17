import type { Media } from '@/payload-types'

export function coverImage(cover: number | Media | null | undefined): string | undefined {
  if (!cover || typeof cover !== 'object' || !cover.mimeType?.startsWith('image/')) return undefined
  return cover.url ?? undefined
}
