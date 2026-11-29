// The matchmaking questions. Most come straight from the readiness bank (same ids, same wording), so
// a member's readiness answers fill them in and the member only confirms or updates them. The rest
// are matchmaking-only (ids starting "M"), in the readiness bank's format so the same form and
// checks work.

import { findItem, resolveItem, type Gender, type Item, type Module, type Option, type ResolvedItem } from '@/readiness/bank'

export const MM_VERSION = '2026-11-29.1'

const o = (...pairs: [string, string][]): Option[] => pairs.map(([value, label]) => ({ value, label }))

export const CURRENCIES = o(
  ['USD', 'US dollar (USD)'],
  ['KES', 'Kenyan shilling (KES)'],
  ['TZS', 'Tanzanian shilling (TZS)'],
  ['UGX', 'Ugandan shilling (UGX)'],
  ['GBP', 'Pound sterling (GBP)'],
  ['EUR', 'Euro (EUR)'],
  ['SAR', 'Saudi riyal (SAR)'],
  ['AED', 'UAE dirham (AED)'],
  ['QAR', 'Qatari riyal (QAR)'],
  ['NGN', 'Nigerian naira (NGN)'],
  ['ZAR', 'South African rand (ZAR)'],
  ['CAD', 'Canadian dollar (CAD)'],
)

// What each gender says about their own practice, worded to answer the other gender's "Religious
// practice you require" list (R5.06) option for option.
const PRACTICE_SELF: { f: Option[]; m: Option[] } = {
  f: o(
    ['prayers', 'I pray all five prayers on time'],
    ['hijab', 'I wear full hijab'],
    ['niqab', 'I wear niqab'],
    ['quran', 'I read Qur’an regularly'],
    ['study', 'I study the religion regularly'],
    ['manhaj', 'I follow the Salafi manhaj'],
  ),
  m: o(
    ['prayers', 'I pray all five prayers on time'],
    ['masjid', 'I pray in the masjid'],
    ['quran', 'I read Qur’an regularly'],
    ['study', 'I study the religion regularly'],
    ['manhaj', 'I follow the Salafi manhaj'],
    ['beard', 'I keep a beard'],
  ),
}

export const CONTRACT_CONDITIONS = o(
  ['no-second-wife', 'No second wife'],
  ['study', 'She may continue her studies'],
  ['work', 'She may work'],
  ['near-family', 'Live near her family'],
  ['separate-home', 'A separate home'],
)

const MONEY_RANGE = { min: 0, max: 1_000_000_000, unit: '' }

// Matchmaking-only questions.
const MM_ITEMS: Item[] = [
  {
    id: 'M.languages',
    text: 'Languages you speak well, separated by commas',
    help: 'For example: English, Swahili, Arabic. At least one shared language is always required.',
    format: 'text',
    match: 'P:languages',
  },
  {
    id: 'M.occupation',
    text: 'Your work in a few words, as a suggested person would see it',
    help: 'For example: "Teacher", "Runs a small shop", "University student". No employer names.',
    format: 'text',
    match: 'P:occupation',
  },
  {
    id: 'M.childrenCount',
    text: 'How many children do you already have?',
    format: 'number',
    range: { min: 0, max: 20, unit: 'children' },
    match: 'P:children',
  },
  {
    id: 'M.childrenLive',
    text: 'If you have children, will they live with you after marriage?',
    format: 'single',
    options: o(['none', 'I have no children'], ['yes', 'Yes'], ['some', 'Some of them'], ['no', 'No']),
  },
  {
    id: 'M.practice',
    text: 'Which of these describe your own practice now?',
    help: 'Tick only what is true today. This is checked against what the other person requires.',
    format: 'multi',
    options: PRACTICE_SELF,
    optional: true,
    match: 'P:practice',
  },
  {
    id: 'M.hijrah',
    text: 'Do you plan hijrah?',
    format: 'single',
    options: o(['no', 'No'], ['maybe', 'Maybe, no firm plan'], ['yes', 'Yes, I plan to']),
    match: 'P:hijrah',
  },
  // Section 4 of the spec (M1.xx)
  {
    id: 'M1.01',
    text: 'Home address: street, city and country',
    help: 'Seen only by the facilitator. The platform never shares it.',
    format: 'text',
  },
  {
    id: 'M1.02',
    text: 'The masjid you attend most: its name, area, and how often you go',
    help: 'Shared with the other wali only after both of you accept.',
    format: 'text',
  },
  {
    id: 'M1.04',
    text: 'Are you willing to move after marriage?',
    format: 'single',
    options: o(['no', 'No'], ['city', 'Within my country'], ['abroad', 'Yes, including to another country']),
    match: 'P:relocate',
  },
  {
    id: 'M1.05',
    text: {
      f: 'Which of these conditions would you want in your marriage contract?',
      m: 'Which of these conditions would you accept if a woman asked for them?',
    },
    format: 'multi',
    options: CONTRACT_CONDITIONS,
    optional: true,
    match: 'P:contract_conditions',
  },
  {
    id: 'M1.05b',
    text: 'Of the conditions you chose, which are non-negotiable?',
    help: 'You will only be suggested to men who accept every condition you tick here.',
    format: 'multi',
    options: CONTRACT_CONDITIONS,
    optional: true,
    onlyFor: 'female',
  },
  {
    id: 'M1.09',
    text: 'How many wives do you have now?',
    help: 'Shown to the facilitator, and summarised to the woman’s wali after both accept.',
    format: 'number',
    range: { min: 0, max: 3, unit: 'wives' },
    onlyFor: 'male',
  },
  {
    id: 'M1.09b',
    text: 'If you are married, does your wife know you are seeking another marriage?',
    format: 'single',
    options: o(['na', 'I am not married'], ['yes', 'Yes'], ['no', 'No']),
    onlyFor: 'male',
  },
  {
    id: 'M.currency',
    text: 'Currency for the amounts below',
    format: 'single',
    options: CURRENCIES,
  },
  {
    id: 'M1.11',
    text: { f: 'The mahr range you would accept', m: 'The mahr you can realistically give' },
    help: { f: 'Lowest and highest, in the currency above.', m: 'One amount, in the currency above.' },
    format: { f: 'range', m: 'number' },
    range: MONEY_RANGE,
    match: 'P:mahr',
  },
  {
    id: 'M1.12',
    text: {
      f: 'Monthly household provision you expect, roughly (lowest and highest)',
      m: 'Monthly household provision you can give, roughly',
    },
    format: { f: 'range', m: 'number' },
    range: MONEY_RANGE,
    match: 'P:provision',
  },
  {
    id: 'M1.13',
    text: 'How could meetings happen?',
    format: 'single',
    options: o(['local', 'Only in person in my city'], ['travel', 'I can travel to meet'], ['host', 'I can receive the other side if they travel']),
    match: 'P:meeting_format',
  },
]

const mmItem = (id: string) => MM_ITEMS.find((i) => i.id === id)
const item = (id: string): Item => {
  const found = id.startsWith('M') ? mmItem(id) : findItem(id)
  if (!found) throw new Error(`Unknown question ${id}`)
  return found
}

// The three sections of the matchmaking profile.
export const MM_SECTIONS: Module[] = [
  {
    id: 'about',
    title: 'About you',
    intro: 'Most of these come from your readiness answers. Check each one and update anything that has changed.',
    basis: 'Profile (what I am)',
    items: [
      'R1.02',
      'R1.03',
      'M.languages',
      'R1.06',
      'R1.07',
      'R1.08',
      'R1.09',
      'R1.10',
      'M.occupation',
      'R1.12',
      'M.childrenCount',
      'M.childrenLive',
      'M.practice',
      'R6.01',
      'R2.12',
      'R2.13',
      'R6.02',
      'R8.04',
      'R4.06',
      'R7.03',
      'R7.13',
      'R9.07',
      'R8.03',
      'R8.11',
      'R8.10',
      'R3.01',
      'R3.07',
      'R7.08',
      'R1.19',
      'M.hijrah',
    ].map(item),
  },
  {
    id: 'wanted',
    title: 'What you are looking for',
    intro:
      'Your golden list from readiness. Mark something non-negotiable only if you would truly refuse anyone without it: those are used to rule people out.',
    basis: 'Wanted (what I want)',
    items: ['R5.01', 'R5.02', 'R5.03', 'R5.03b', 'R5.04', 'R5.05', 'R5.06', 'R5.08', 'R5.09', 'R5.10a', 'R5.10b', 'R5.10c', 'R5.11'].map(
      item,
    ),
  },
  {
    id: 'details',
    title: 'Matchmaking details',
    intro: 'Only for matchmaking. Your address and contacts are seen by the facilitator and never shown to suggested people.',
    basis: 'Matchmaking',
    items: ['M1.01', 'M1.02', 'M1.04', 'M1.05', 'M1.05b', 'M1.09', 'M1.09b', 'M.currency', 'M1.11', 'M1.12', 'M1.13'].map(item),
  },
]

// Men's R5.11 repeats R2.12 (his own intention), so it is asked once only.
const SKIP: Record<Gender, string[]> = { female: [], male: ['R5.11'] }

export function sectionItems(section: Module, gender: Gender): ResolvedItem[] {
  return section.items
    .filter((i) => (!i.onlyFor || i.onlyFor === gender) && !SKIP[gender].includes(i.id))
    .map((i) => resolveItem(i, gender))
}

export const sectionById = (id: string) => MM_SECTIONS.find((s) => s.id === id)

// The section as a module for this gender, so the readiness checks (checkAnswers, cleanAnswers) apply.
export const sectionModule = (section: Module, gender: Gender): Module => ({
  ...section,
  items: section.items.filter((i) => !SKIP[gender].includes(i.id)),
})

// Questions that need no answer from the readiness programme to be "confirmed".
export const allProfileItems = (gender: Gender) => MM_SECTIONS.flatMap((s) => sectionItems(s, gender))

// ---------------------------------------------------------------------------------------------
// Consent (section 3 of the spec)

export const MM_CONSENTS: { key: string; label: string; onlyFor?: Gender }[] = [
  { key: 'terms', label: 'I have read and accept the Matchmaking Terms and Conditions.' },
  {
    key: 'privacy',
    label:
      'I have read the Privacy Notice and consent to the processing of my personal data, including sensitive data about my religion, health, ethnicity and family, for matchmaking.',
  },
  {
    key: 'share',
    label:
      'I consent to my matchmaking profile summary being shared with people suggested to me, and with their wali or representative, as described in the Privacy Notice, including with people in other countries.',
  },
  {
    key: 'id',
    label:
      'I consent to the platform verifying my identity and age from an ID document I upload with my face blurred, and understand the image will be deleted after verification.',
  },
  {
    key: 'contacts',
    label: 'I consent to the platform contacting my three referrals and my wali or representative, and I confirm they have agreed to be contacted.',
  },
  { key: 'true', label: 'I confirm that all information I give is true, and I will update it if it changes, for example my marital status.' },
  { key: 'status', label: 'I confirm I am not married and not in ‘iddah.', onlyFor: 'female' },
  { key: 'status', label: 'I have declared any current marriage.', onlyFor: 'male' },
  {
    key: 'photos',
    label:
      'I agree not to request, send or share photos, and not to contact any suggested person privately outside the platform’s supervised process.',
  },
  {
    key: 'responsibility',
    label:
      'I understand the platform’s suggestions are not a guarantee of anyone’s religion or character, and that I and my wali remain responsible for our own enquiries and decision.',
  },
]

export const consentsFor = (gender: Gender) => MM_CONSENTS.filter((c) => !c.onlyFor || c.onlyFor === gender)

export const MM_TERMS: { title: string; points: string[] }[] = [
  {
    title: 'Matchmaking terms',
    points: [
      'The platform only suggests. The decision belongs to the two of you, the woman’s wali, istikharah and consultation.',
      'You will see at most five suggestions at a time, each chosen for you. Nobody can browse or search other people.',
      'There are no photos at any stage. Seeing each other happens in person, with a wali or mahram present, once both sides agree.',
      'There is no private contact. After both of you accept and the wali agrees, a supervised match room is opened for you, the woman’s wali, the man’s representative and the facilitator.',
      'You may have one active match at a time. While it is active you are removed from everyone else’s suggestions.',
      'If a match does not proceed, you return after a 14-day pause, and the two of you are never suggested to each other again.',
      'False information, sharing photos, contact outside the rules, hiding a marriage or a false document lead to permanent removal.',
      'The facilitator chooses the view followed where scholars differ, and is the only one who signs off the platform’s content.',
    ],
  },
  {
    title: 'Privacy notice',
    points: [
      'Before both sides accept, a suggested person sees only a summary card: age, country and city, nationality, education, general occupation, marital status and children, manhaj, practice, languages, life plans, polygyny stance, and why you were suggested. Never your name, address, masjid, referrals, wali, health or any free text.',
      'After both sides accept and the wali agrees: the woman’s wali receives the man’s name, masjid, representative, declared marital status and a summary of his checks; the man receives the wali’s contact. The platform never shares addresses.',
      'Your ID image is seen only by the facilitator and is deleted within 7 days of the check. Only the result is kept.',
      'Your referrals and wali are told who is calling, why, what will be recorded, and that they may decline. Referral contact details are deleted when your profile closes.',
      'Your data is stored with Cloudflare. You can download it, correct it or delete it at any time. Withdrawing consent pauses your profile straight away.',
      'At nikah, or if you close your profile, personal data is deleted within 30 days. Only anonymous statistics remain.',
    ],
  },
  {
    title: 'Data protection',
    points: [
      'This is processing of sensitive personal data (religion, health, ethnicity, family) on the basis of your explicit consent, under Kenya’s Data Protection Act 2019 and, for people there, the EU and UK GDPR and equivalent local laws.',
      'Your summary may be shared with people and walis in other countries. That is an international transfer, and you consent to it here.',
      'You may complain to the data protection regulator in your country.',
    ],
  },
  {
    title: 'Referrals and your wali',
    points: [
      'You need three referrals: adults who have known you at least two years, at least one connected to your masjid or a teacher, at most one close relative, and none a possible spouse.',
      'Women need a wali who agrees to be contacted. A woman with no Muslim male guardian can ask the facilitator to arrange an imam or qadi to act for her.',
      'Only give people who have agreed to be contacted.',
    ],
  },
]

// ---------------------------------------------------------------------------------------------
// The standard agenda for every active match (section 9), by meeting.

export const STANDARD_AGENDA: { meeting: 1 | 2 | 3; text: string }[] = [
  { meeting: 1, text: 'Why do you want to marry now, and what do you hope marriage brings to your deen?' },
  { meeting: 1, text: 'Describe your daily routine of prayer, Qur’an and learning. What would you like to do together?' },
  { meeting: 1, text: 'What role do your parents and the wali play in this decision? Has anyone raised concerns?' },
  { meeting: 1, text: 'Is either of you in talks with anyone else at the moment?' },
  { meeting: 1, text: 'How much may be seen at a viewing, and when will it happen? Agree it with the wali.' },
  { meeting: 2, text: 'Walk through a normal month’s budget: housing, food, family support, savings and charity.' },
  { meeting: 2, text: 'How will decisions be made in the home, big and small? Give a real example.' },
  { meeting: 2, text: 'Any debts, loans or interest-based products? How will you avoid riba?' },
  { meeting: 2, text: 'Health: anything to disclose, and when will you do the premarital medical check?' },
  { meeting: 2, text: 'How often will you see each family, and who may visit and stay in your home?' },
  { meeting: 3, text: 'Describe the last time you were really angry. What happened, and how did you put it right?' },
  { meeting: 3, text: 'What is one flaw of yours the other should know about before marriage?' },
  { meeting: 3, text: 'How will you raise and discipline children? What about phones and screens?' },
  { meeting: 3, text: 'If your iman dips, or the other’s does, what should the other do?' },
  { meeting: 3, text: 'Any addictions or habits to disclose (phone, smoking, gaming, anything else)?' },
  { meeting: 3, text: 'What are the remaining steps to the nikah, and the date you are each aiming for?' },
]
