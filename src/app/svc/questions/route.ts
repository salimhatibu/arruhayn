import { isLocale } from '@/i18n/dictionary'
import { getPayloadClient } from '@/lib/payload'
import { newTrackingId, sendQuestionReceived, trackingPath } from '@/lib/questions'
import { bodyText, errorJson, json } from '@/lib/staff'
import { verifyTurnstile } from '@/lib/turnstile'

// Public "ask a question" form. Questions are stored privately for reviewers. The asker gets a
// private link to follow their question, and an email with it if they gave one.
export async function POST(request: Request) {
  const body = (await request.json().catch((): null => null)) as {
    question?: string
    language?: string
    email?: string
    token?: string
    locale?: string
  } | null
  const question = bodyText(body?.question)
  if (question.length < 20 || question.length > 4000) return errorJson('Write your question in 20 to 4,000 characters.', 400, 'questionLength')
  const rawEmail = bodyText(body?.email).toLowerCase()
  if ((body?.email != null && typeof body.email !== 'string') || (rawEmail && (rawEmail.length > 254 || !/^\S+@\S+\.\S+$/.test(rawEmail)))) {
    return errorJson('Enter a valid email address.', 400, 'invalidEmail')
  }
  if (!(await verifyTurnstile(body?.token, request.headers.get('cf-connecting-ip')))) {
    return errorJson('The bot check did not go through. Wait for it to finish, then try again.', 403, 'botCheck')
  }
  const email = rawEmail || undefined
  const language = body?.language === 'ar' ? 'ar' : 'en'
  // The page the visitor is on decides the language of their link; the question's own language
  // decides the email's.
  const pageLocale = typeof body?.locale === 'string' && isLocale(body.locale) ? body.locale : language
  const trackingId = newTrackingId()
  const payload = await getPayloadClient()
  await payload.create({
    collection: 'questions',
    overrideAccess: true,
    data: { question, language, email, status: 'new', trackingId },
  })
  const emailed = await sendQuestionReceived({ question, email, language, trackingId })
  return json({ ok: true, track: trackingPath(pageLocale, trackingId), emailed }, 201)
}
