// The consent screen: what a person reads and ticks before the first question. The wording follows
// section 2 of the readiness specification.

export const CONSENT_ITEMS = [
  {
    key: 'terms',
    required: true,
    label: 'I have read and accept the Terms and Conditions.',
  },
  {
    key: 'privacy',
    required: true,
    label:
      'I have read the Privacy Notice and consent to the processing of my personal data, including sensitive data about my religion, health, ethnicity and family, for this readiness programme.',
  },
  { key: 'adult', required: true, label: 'I confirm I am 18 or older.' },
  {
    key: 'honest',
    required: true,
    label: 'My answers will be my own and truthful, and nobody has pressured me into taking part.',
  },
  {
    key: 'review',
    required: true,
    label:
      'I understand my answers will be reviewed by the facilitator, and that women’s reflective answers will be reviewed by a female co-facilitator once one is appointed.',
  },
  {
    key: 'separate',
    required: true,
    label:
      'I understand that finishing this programme does not put me on any matchmaking list. That needs separate consent and verification.',
  },
  {
    key: 'stats',
    required: false,
    label: 'Optional: anonymous, combined statistics from my answers may be used to improve the programme.',
  },
] as const

export type ConsentKey = (typeof CONSENT_ITEMS)[number]['key']
export const CONSENT_KEYS = CONSENT_ITEMS.map((c) => c.key) as ConsentKey[]
export const REQUIRED_CONSENTS = CONSENT_ITEMS.filter((c) => c.required).map((c) => c.key) as ConsentKey[]

export const TERMS: { title: string; points: string[] }[] = [
  {
    title: 'Terms and Conditions',
    points: [
      'This is an educational readiness programme. It is not a marriage or matchmaking service, and it does not introduce anyone to anyone.',
      'Answer honestly and in your own words. Your answers are scored and corrected so that you can learn.',
      'Where scholars differ, the programme follows the view chosen by its facilitator, and says so. You are free to follow your own scholars in your own life.',
      'A result of "prepared" is not a certificate of anyone’s religion or character, and "not yet" does not mean you may not marry.',
      'Accounts can be closed for dishonesty, abuse of others, or sharing other people’s data.',
    ],
  },
  {
    title: 'Privacy Notice',
    points: [
      'We collect your email, display name, full name, gender, date of birth, country and city, and your answers. We do not collect ID documents, photos, your street address, your masjid or referrals here.',
      'Only you and the programme’s facilitators can see your answers. They are never shown to potential spouses, published, sold or used for advertising.',
      'Your data is stored encrypted with Cloudflare, which may hold it outside your country. It is protected by Cloudflare’s data-processing terms.',
      'You can download all your data, correct it, or delete your account and every answer at any time from the programme page.',
      'Accounts with no sign-in for 24 months may be deleted after a warning.',
    ],
  },
  {
    title: 'Data protection',
    points: [
      'Your answers include sensitive personal data: religious belief, health, ethnicity and family details. We process it only because you consent, and only for this programme.',
      'We follow Kenya’s Data Protection Act 2019 and, for people in Europe and the United Kingdom, the GDPR and UK GDPR. Other countries’ laws apply where they give you more protection.',
      'You may withdraw consent at any time by deleting your account. You may also complain to your data-protection regulator.',
    ],
  },
  {
    title: 'Amanah',
    points: ['Your answers are a trust. They will not be shared with anyone outside the programme’s facilitators.'],
  },
]
