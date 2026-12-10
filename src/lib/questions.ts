import type { Payload, PayloadRequest } from 'payload'

import { isLocale, type Locale } from '@/i18n/dictionary'
import { emailConfigured, sendMail } from './email'
import { questionEmail } from './email-templates'

// Questions sent through the Ask form: the private link that follows one, and the emails to the
// asker when it arrives and when it is answered.

const publicUrl = () => (process.env.PUBLIC_URL ?? '').replace(/\/$/, '')

/** A long random id for the private link. It is the only thing that opens the page. */
export function newTrackingId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export const trackingPath = (locale: Locale, id: string) => `/${locale}/ask/track/${id}`

const localeOf = (language: unknown): Locale => (typeof language === 'string' && isLocale(language) ? language : 'en')

/** Emails the asker the private link to their question. Never throws: a failed email must not lose the question. */
export async function sendQuestionReceived(question: { question: string; email?: string | null; language?: string | null; trackingId?: string | null }) {
  if (!question.email || !question.trackingId || !emailConfigured()) return false
  const locale = localeOf(question.language)
  try {
    await sendMail({ to: question.email, ...questionEmail({ locale, kind: 'received', question: question.question, url: `${publicUrl()}${trackingPath(locale, question.trackingId)}` }) })
    return true
  } catch (error) {
    console.error('Could not email the question link', error)
    return false
  }
}

/**
 * Tells the asker their question was answered, once. The email links to the published fatwa
 * when there is one, or else to their private page, which says it was answered.
 */
export async function sendQuestionAnswered(payload: Payload, questionId: number, req?: PayloadRequest) {
  const q = await payload.findByID({ collection: 'questions', id: questionId, depth: 1, overrideAccess: true, req }).catch((): null => null)
  if (!q || q.status !== 'answered' || !q.email || q.answerEmailedAt || !emailConfigured()) return
  const locale = localeOf(q.language)
  const fatwa = typeof q.linkedFatwa === 'object' ? q.linkedFatwa : null
  const url =
    fatwa?.status === 'published' && fatwa.number
      ? `${publicUrl()}/${locale}/fatwas/${fatwa.number}`
      : q.trackingId
        ? `${publicUrl()}${trackingPath(locale, q.trackingId)}`
        : null
  if (!url) return
  try {
    await sendMail({ to: q.email, ...questionEmail({ locale, kind: 'answered', question: q.question, url }) })
    await payload.update({ collection: 'questions', id: q.id, data: { answerEmailedAt: new Date().toISOString() }, overrideAccess: true, req })
  } catch (error) {
    console.error('Could not email that a question was answered', q.id, error)
  }
}
