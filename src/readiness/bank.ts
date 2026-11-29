// The readiness question bank: ten modules, with the women's set and the mirrored men's set side
// by side. It follows "Readiness platform spec.md" (Project Ruhayn). Question ids are stable: never
// reuse an id for a different question. Changing anything here means a new BANK_VERSION, which the
// facilitator must sign off in the staff desk before the programme opens again.

export const BANK_VERSION = '2026-11-29.1'

export type Gender = 'female' | 'male'
export type Dimension = 'AQ' | 'FQ' | 'WS' | 'SK' | 'CC' | 'RE' | 'FA' | 'PF' | 'PR'
export type Tier = 'S' | 'M' | 'L'
export type Format =
  | 'text' // one line, no word minimum
  | 'textarea' // free text with a word minimum (minWords)
  | 'single'
  | 'multi'
  | 'scale' // 1 to 10
  | 'range' // from and to
  | 'number'
  | 'knowledge' // single choice with a right answer, scored automatically
  | 'scenario' // choose an approach, then explain it (reviewed by the facilitator)

// The views a facilitator chooses between where scholars differ.
export type ViewKey = 'r610' | 'r712' | 'r1002'

export type Gendered<T> = T | { f: T; m: T }
export type Option = { value: string; label: string }

export type Explanation = {
  label: 'ruling' | 'difference' | 'advice'
  text: string
  source: string
}

export type Item = {
  id: string
  text: Gendered<string>
  help?: Gendered<string>
  format: Gendered<Format>
  options?: Gendered<Option[]>
  minWords?: Tier
  // A "why?" box under a structured answer, with its own word minimum.
  why?: Tier
  // Asks "how important is this to you?" after the answer (golden list).
  importance?: boolean
  dims?: Dimension[]
  // Reflection and scenario answers are scored 0 to 4 by the facilitator.
  reviewed?: boolean
  optional?: boolean
  onlyFor?: Gender
  // Field in the matchmaking schema this answer feeds (P: what I am, W: what I want).
  match?: string
  range?: { min: number; max: number; unit: string }
  // Knowledge questions
  answer?: string[]
  partial?: string[]
  viewKey?: ViewKey
  gate?: boolean | Gender
  explain?: Explanation
  // Shown with the corrections for preference questions: a question to think about, never "wrong".
  reflect?: string
  // Seen only by the facilitators, never in any summary.
  privateAnswer?: boolean
  // An answer value that raises a flag for the facilitator.
  flagIf?: string
}

export type Module = {
  id: string
  title: string
  intro: string
  // Where the module came from in Project Ruhayn.
  basis: string
  // Ask the person to confirm they really asked their parents (R3).
  askedParents?: boolean
  items: Item[]
}

export { TIER_WORDS } from './shared'

export const DIMENSIONS: Record<Dimension, string> = {
  AQ: 'Aqeedah and manhaj',
  FQ: 'Fiqh of marriage',
  WS: 'Worship and seeking knowledge',
  SK: 'Self-knowledge',
  CC: 'Communication and conflict',
  RE: 'Realistic expectations',
  FA: 'Family readiness',
  PF: 'Practical and financial readiness',
  PR: 'Process readiness',
}

export const DEFAULT_WEIGHTS: Record<Dimension, number> = {
  AQ: 20,
  FQ: 15,
  WS: 10,
  SK: 10,
  CC: 15,
  RE: 10,
  FA: 8,
  PF: 7,
  PR: 5,
}

// Readings from the project library for each dimension, used in the readiness report.
export const READINGS: Record<Dimension, Gendered<string[]>> = {
  AQ: [
    'Governing Yourself and Your Family According to What Allah Has Revealed (Husayn al-Awaayishah)',
    'The Structure of the Muslim Family (Shaykh Muhammad Aman al-Jami)',
  ],
  FQ: [
    'Encyclopedia of Islamic Jurisprudence Concerning Muslim Women, Vol. II, the chapter on marriage',
    'The Marriage Guide According to the Sunnah (Shaykh al-Albani)',
    'Rights of the Spouses (Shaykh Sulayman ar-Ruhaylee)',
  ],
  WS: {
    f: ['Marriage, a Form of Ibadah', 'Attributes of the Righteous Wife (Shaykh Abdur-Razzaq al-Badr)'],
    m: ['Marriage, a Form of Ibadah', '44 Ways to Manhood'],
  },
  SK: ['How to Coach Your Nafs'],
  CC: [
    'Practical Husbandship (Conflicts)',
    '10 Communication Hubb Cards',
    'Eight Dates: Essential Conversations for a Lifetime of Love',
    'How to Solve Marital Problems (notes and quiz)',
  ],
  RE: {
    f: ['Spouse Seeking Blueprint', 'Fragile Vessels (Muhammad al-Jibaly)'],
    m: ['Brothers Marriage Workshop', 'Closer than a Garment (Muhammad al-Jibaly)'],
  },
  FA: ['Means to Attain a Happy Family Life (Shaykh Sulayman ar-Ruhaylee)', 'Collection of Articles on Family'],
  PF: ['Closer than a Garment (Muhammad al-Jibaly)', 'The Islamic Will and Testament'],
  PR: {
    f: ['Spouse Seeking Blueprint', 'Etiquettes of Marriage'],
    m: ['Brothers Marriage Workshop', 'Etiquettes of Marriage'],
  },
}

const o = (...pairs: [string, string][]): Option[] => pairs.map(([value, label]) => ({ value, label }))
const YES_NO = o(['yes', 'Yes'], ['no', 'No'])
const BUILD = o(['slim', 'Slim'], ['average', 'Average'], ['fit', 'Fit'], ['muscular', 'Muscular'], ['heavy', 'Heavy'])
const COMPLEXION = o(['light', 'Light'], ['medium', 'Medium'], ['brown', 'Brown'], ['dark', 'Dark'])
const EDUCATION = o(
  ['none', 'No formal education'],
  ['secondary', 'Secondary (high school)'],
  ['diploma', 'Diploma or certificate'],
  ['degree', 'Degree'],
  ['postgraduate', 'Postgraduate'],
  ['islamic', 'Islamic studies (institute or university)'],
)
const LOCATION = o(
  ['same-city', 'Same city'],
  ['same-country', 'Same country'],
  ['anywhere', 'Anywhere'],
  ['will-move', 'Anywhere, and I am willing to move'],
)
const HOUSING = o(['separate', 'Our own separate home'], ['his-parents', 'With his parents'], ['her-parents', 'With her parents'], ['flexible', 'Flexible'])

export const MODULES: Module[] = [
  {
    id: 'R1',
    title: 'About you',
    basis: 'Stage 1: Bio Data',
    intro:
      'Facts about you. Your full name and these details are seen only by the facilitators. Some of them become part of a matchmaking profile later, but only if you choose to join matchmaking.',
    items: [
      { id: 'R1.02', text: 'Nationality (list all if more than one)', format: 'text', match: 'P:nationality' },
      { id: 'R1.03', text: 'Ethnicity: race and tribe', format: 'text', match: 'P:ethnicity' },
      {
        id: 'R1.05',
        text: 'Languages you speak, and how well (for example: English fluent, Arabic basic)',
        format: 'text',
        match: 'P:languages',
      },
      {
        id: 'R1.06',
        text: 'Height',
        help: 'In centimetres. 5 ft 3 in is 160 cm, 5 ft 9 in is 175 cm, 6 ft is 183 cm.',
        format: 'number',
        range: { min: 120, max: 230, unit: 'cm' },
        match: 'P:height',
      },
      { id: 'R1.07', text: 'Build', format: 'single', options: BUILD, match: 'P:build' },
      { id: 'R1.08', text: 'Complexion', format: 'single', options: COMPLEXION, match: 'P:complexion' },
      {
        id: 'R1.09',
        text: 'Are you a revert? If yes, which year did you accept Islam?',
        format: 'single',
        options: o(['no', 'No'], ['yes', 'Yes']),
        match: 'P:revert',
      },
      { id: 'R1.09b', text: 'If you are a revert: the year', format: 'text', optional: true },
      {
        id: 'R1.10',
        text: 'Highest education completed',
        format: 'single',
        options: EDUCATION,
        match: 'P:education',
      },
      { id: 'R1.10b', text: 'What are you studying now, if anything?', format: 'text', optional: true },
      {
        id: 'R1.11',
        text: 'Your occupation: describe exactly what you do',
        format: 'textarea',
        minWords: 'S',
        dims: ['PF'],
        match: 'P:occupation',
      },
      {
        id: 'R1.12',
        text: 'Marital status',
        format: 'single',
        options: {
          f: o(['never', 'Never married'], ['divorced', 'Divorced'], ['widowed', 'Widowed']),
          m: o(['never', 'Never married'], ['divorced', 'Divorced'], ['widowed', 'Widowed'], ['married', 'Currently married']),
        },
        match: 'P:marital_status',
      },
      {
        id: 'R1.12b',
        text: 'If currently married: how many wives do you have?',
        format: 'number',
        onlyFor: 'male',
        optional: true,
        range: { min: 1, max: 3, unit: 'wives' },
      },
      {
        id: 'R1.13',
        text: 'Children: how many do you have, their ages, and who they live with (write "none" if none)',
        format: 'text',
        match: 'P:children',
      },
      {
        id: 'R1.14',
        text: {
          f: 'Describe your dress (abaya, jilbab, khimar, niqab, gloves). Is it the same in every setting?',
          m: 'Describe your appearance and dress (beard, thobe or other clothing, garments above the ankles). Is it the same in every setting?',
        },
        format: 'textarea',
        minWords: 'S',
        dims: ['WS'],
        reviewed: true,
        match: 'P:dress',
      },
      {
        id: 'R1.15',
        text: 'Describe your journey in learning Islam: who you studied with, what, and for how long',
        format: 'textarea',
        minWords: 'M',
        dims: ['WS'],
        reviewed: true,
      },
      { id: 'R1.16', text: 'How many are in your immediate family, and where are you among your siblings?', format: 'text' },
      {
        id: 'R1.17',
        text: 'Are both of your parents alive and present in your life?',
        format: 'single',
        options: o(['both', 'Both'], ['one', 'One'], ['none', 'Neither']),
      },
      {
        id: 'R1.18',
        text: {
          f: 'Who is your wali? Give his relationship to you. If you have no Muslim male guardian, say so.',
          m: 'Who would represent you in a proposal (father, relative, imam)?',
        },
        format: 'text',
        match: 'P:wali_route',
      },
      {
        id: 'R1.19',
        text: 'Do you have a health condition (physical or mental) that a spouse should know about before marriage?',
        help: 'Yes or no only. Details are never asked here. If yes, you will disclose it to the other family at the right stage.',
        format: 'single',
        options: YES_NO,
        dims: ['PF'],
        match: 'P:health_disclosure',
      },
    ],
  },
  {
    id: 'R2',
    title: 'Your ideal spouse (first draft)',
    basis: 'Stage 2: Choosing your Spouse',
    intro:
      'Dream freely. This first draft is not used for matching: module R5 is. Comparing the two later shows how your thinking has grown.',
    items: [
      { id: 'R2.01', text: 'Ideal age range', format: 'range', range: { min: 18, max: 80, unit: 'years' }, why: 'S', dims: ['RE'] },
      {
        id: 'R2.02',
        text: 'Ideal nationality and ethnicity',
        format: 'text',
        why: 'S',
        dims: ['RE'],
      },
      {
        id: 'R2.03',
        text: 'Ideal height range',
        format: 'range',
        range: { min: 140, max: 220, unit: 'cm' },
        why: 'S',
        dims: ['RE'],
        reflect:
          'Most people in Project Ruhayn chose "6 feet" and "early 30s" because the numbers sound good, not for a reason. Without a comparison, 5 ft 11 and 6 ft look the same. Ask yourself what the number is for.',
      },
      { id: 'R2.03b', text: 'Ideal build', format: 'multi', options: BUILD },
      {
        id: 'R2.04',
        text: { f: 'Languages he must speak', m: 'Languages she must speak' },
        format: 'text',
        why: 'S',
        dims: ['RE'],
      },
      {
        id: 'R2.05',
        text: { f: 'Education you want him to have', m: 'Education you want her to have' },
        format: 'single',
        options: EDUCATION,
        why: 'S',
        dims: ['RE'],
        reflect:
          'A degree is a common requirement, but it is not a measure of deen, character or the ability to provide. Ask what you really want it to show, and whether you would refuse an upright, hard-working man (or woman) without one.',
      },
      {
        id: 'R2.06',
        text: { f: 'The religious practice and knowledge you want in him', m: 'The religious practice and knowledge you want in her' },
        format: 'textarea',
        minWords: 'M',
        dims: ['AQ'],
        reviewed: true,
      },
      {
        id: 'R2.07',
        text: { f: 'His occupation', m: 'Whether she works or studies' },
        format: 'text',
        why: 'S',
        dims: ['RE'],
      },
      { id: 'R2.08', text: { f: 'Where he should live or be from', m: 'Where she should live or be from' }, format: 'single', options: LOCATION },
      { id: 'R2.09', text: 'Complexion', format: 'multi', options: [...COMPLEXION, { value: 'any', label: 'Does not matter' }] },
      {
        id: 'R2.10',
        text: { f: 'His dress and grooming', m: 'Her dress (hijab, niqab)' },
        format: 'text',
        dims: ['WS'],
      },
      {
        id: 'R2.11a',
        text: { f: 'Would you marry a divorcee or widower?', m: 'Would you marry a divorcee or widow?' },
        format: 'single',
        options: YES_NO,
      },
      { id: 'R2.11b', text: 'Would you marry a revert?', format: 'single', options: YES_NO },
      {
        id: 'R2.11c',
        text: { f: 'Would you marry a man with children from a previous marriage?', m: 'Would you marry a woman with children from a previous marriage?' },
        format: 'single',
        options: YES_NO,
      },
      {
        id: 'R2.12',
        text: { f: 'Are you open to being a second (or later) wife?', m: 'Do you intend to marry more than one wife, now or later?' },
        format: 'single',
        options: { f: YES_NO, m: o(['no', 'No'], ['later', 'Possibly later'], ['yes', 'Yes']) },
        match: 'P:polygyny',
      },
      {
        id: 'R2.13',
        text: {
          f: 'Are you open to your husband taking another wife?',
          m: 'If you intend polygyny, how would you make sure you are just between wives? (Write "not applicable" with a reason if you do not.)',
        },
        format: { f: 'single', m: 'textarea' },
        options: { f: YES_NO, m: [] },
        minWords: 'S',
        dims: ['FQ'],
        match: 'W:polygyny',
      },
      {
        id: 'R2.14',
        text: { f: 'Describe your ideal husband in detail', m: 'Describe your ideal wife in detail' },
        format: 'textarea',
        minWords: 'L',
        dims: ['RE'],
        reviewed: true,
      },
    ],
  },
  {
    id: 'R3',
    title: 'Parents and family',
    basis: 'Stage 3: Parents',
    askedParents: true,
    intro:
      'Several of these questions must be asked to your parents. In Project Ruhayn, parents decided more marriages than culture did: their view shapes who you can realistically marry.',
    items: [
      {
        id: 'R3.01',
        text: 'Are you open to marrying outside your culture, race or wealth class?',
        format: 'single',
        options: YES_NO,
        dims: ['RE'],
        match: 'W:intercultural',
      },
      { id: 'R3.02', text: 'How much do your parents love their culture?', format: 'scale', dims: ['FA'], match: 'P:family_culture_score' },
      {
        id: 'R3.03',
        text: 'Are your parents, or any of your siblings, in an intercultural marriage?',
        format: 'single',
        options: YES_NO,
      },
      {
        id: 'R3.04',
        text: 'What do your parents say made their marriage work? (Ask them)',
        format: 'textarea',
        minWords: 'M',
        dims: ['FA'],
        reviewed: true,
      },
      {
        id: 'R3.05',
        text: {
          f: 'What kind of people do your parents want as in-laws? (Ask them)',
          m: 'What kind of daughter-in-law do your parents want? (Ask them)',
        },
        format: 'textarea',
        minWords: 'M',
        dims: ['FA'],
        reviewed: true,
      },
      {
        id: 'R3.06',
        text: 'How do your parents get on with their own in-laws?',
        format: 'textarea',
        minWords: 'S',
        dims: ['FA'],
        reviewed: true,
      },
      {
        id: 'R3.07',
        text: { f: 'Would your parents accept a husband from another culture?', m: 'Would your parents accept a wife from another culture?' },
        format: 'single',
        options: o(['yes', 'Yes'], ['no', 'No'], ['unsure', 'Not sure']),
        why: 'S',
        dims: ['FA'],
        match: 'P:family_accepts_intercultural',
      },
      {
        id: 'R3.08',
        text: 'Someone from your tribe who treats you badly, or someone from another background who treats you very well: which would your parents choose?',
        format: 'single',
        options: o(['own', 'Own tribe'], ['other', 'The other background'], ['unsure', 'Not sure']),
      },
      { id: 'R3.09', text: 'Would your parents attend a wedding where traditions are mixed?', format: 'single', options: YES_NO },
      {
        id: 'R3.10',
        text: {
          f: 'Would your parents support you as a young couple if your husband is not yet financially strong?',
          m: 'Would your parents support you as a young couple while you build your income?',
        },
        format: 'single',
        options: o(['yes', 'Yes'], ['some', 'Partly'], ['no', 'No']),
        why: 'S',
        dims: ['FA'],
        match: 'P:family_support',
      },
      {
        id: 'R3.11',
        text: 'Do your parents expect you to support them financially, or to live with them after marriage?',
        format: 'single',
        options: o(['no', 'No'], ['support', 'Support them financially'], ['live', 'Live with them'], ['both', 'Both']),
        why: 'S',
        dims: ['PF'],
        onlyFor: 'male',
        match: 'P:family_obligations',
      },
      {
        id: 'R3.12',
        text: {
          f: 'Scenario: after years of searching, under pressure from family, a man appears who ticks every box except one: he is not from your culture. What do you do?',
          m: 'Scenario: a woman ticks every box except culture, and your mother is against it. What do you do?',
        },
        format: 'scenario',
        options: o(
          ['proceed', 'Go ahead anyway; it is my life'],
          ['drop', 'Drop it straight away'],
          ['consult', 'Pray istikhara, consult, and patiently discuss it with my family, then accept the outcome'],
          ['delay', 'Wait and see; maybe it sorts itself out'],
        ),
        minWords: 'M',
        dims: ['FA', 'CC'],
        reviewed: true,
      },
    ],
  },
  {
    id: 'R4',
    title: 'What you have to offer',
    basis: 'Stage 4: What do you have to offer',
    intro:
      'Be specific. Generic answers ("I will be patient and loving") are what everyone writes. Say what you already do, and how you know.',
    items: [
      {
        id: 'R4.01',
        text: {
          f: 'What do you offer as a wife? Be specific: skills, habits, what you already do.',
          m: 'What do you offer as a husband? Cover provision, leadership (qiwamah) and kindness, and say what you already do.',
        },
        format: 'textarea',
        minWords: 'L',
        dims: ['SK'],
        reviewed: true,
      },
      {
        id: 'R4.02',
        text: {
          f: 'What do you offer as a mother? What do you know about tarbiyah, and how did you learn it?',
          m: 'What do you offer as a father? What do you know about tarbiyah, and how did you learn it?',
        },
        format: 'textarea',
        minWords: 'L',
        dims: ['SK'],
        reviewed: true,
      },
      {
        id: 'R4.03',
        text: {
          f: 'What do you offer as a daughter-in-law? How will you handle a difficult mother-in-law?',
          m: "What do you offer as a son-in-law? How will you balance your mother's rights and your wife's?",
        },
        format: 'textarea',
        minWords: 'L',
        dims: ['SK', 'FA'],
        reviewed: true,
      },
      {
        id: 'R4.04',
        text: 'Think of someone you were once drawn to for marriage. What qualities attracted you?',
        format: 'textarea',
        minWords: 'M',
        dims: ['SK'],
        reviewed: true,
      },
      {
        id: 'R4.05',
        text: {
          f: 'Would you propose, through a friend, family or a representative? How would you go about it?',
          m: 'How will you propose? How will you handle a rejection?',
        },
        format: 'textarea',
        minWords: 'M',
        dims: ['PR'],
        reviewed: true,
      },
      {
        id: 'R4.06',
        text: 'How many children would you like?',
        format: 'range',
        range: { min: 0, max: 12, unit: 'children' },
        match: 'P:children_wanted',
      },
      {
        id: 'R4.07',
        text: 'What makes you stand out from others seeking marriage? Give evidence, such as what people say about you.',
        format: 'textarea',
        minWords: 'L',
        dims: ['SK'],
        reviewed: true,
      },
      {
        id: 'R4.08',
        text: 'Are you currently interested in someone for marriage?',
        help: 'Seen only by the facilitators.',
        format: 'single',
        options: YES_NO,
        privateAnswer: true,
        flagIf: 'yes',
      },
    ],
  },
  {
    id: 'R5',
    title: 'Golden list',
    basis: 'Stage 5: Golden List',
    intro:
      'Your final preferences. After each one, say how important it is. "Non-negotiable" means you would refuse an otherwise good spouse over it, so keep those few: you may mark at most seven.',
    items: [
      {
        id: 'R5.01',
        text: { f: 'Age range for your husband', m: 'Age range for your wife' },
        format: 'range',
        range: { min: 18, max: 80, unit: 'years' },
        importance: true,
        match: 'W:age',
      },
      { id: 'R5.02', text: 'Nationalities and ethnicities you accept', format: 'text', importance: true, match: 'W:ethnicity' },
      {
        id: 'R5.03',
        text: 'Height range',
        format: 'range',
        range: { min: 140, max: 220, unit: 'cm' },
        importance: true,
        match: 'W:height',
      },
      { id: 'R5.03b', text: 'Builds you accept', format: 'multi', options: BUILD, importance: true, match: 'W:build' },
      {
        id: 'R5.04',
        text: 'Languages required (at least one shared language is always required)',
        format: 'text',
        importance: true,
        match: 'W:languages',
      },
      { id: 'R5.05', text: 'Minimum education', format: 'single', options: EDUCATION, importance: true, match: 'W:education' },
      {
        id: 'R5.06',
        text: 'Religious practice you require',
        format: 'multi',
        options: {
          f: o(
            ['prayers', 'Prays all five prayers'],
            ['masjid', 'Prays at the masjid'],
            ['quran', 'Recites or memorises Qur’an regularly'],
            ['study', 'Studies regularly'],
            ['manhaj', 'Upon the manhaj of the Salaf'],
            ['beard', 'Keeps a beard'],
          ),
          m: o(
            ['prayers', 'Prays all five prayers'],
            ['hijab', 'Wears hijab or jilbab'],
            ['niqab', 'Wears niqab'],
            ['quran', 'Recites or memorises Qur’an regularly'],
            ['study', 'Studies regularly'],
            ['manhaj', 'Upon the manhaj of the Salaf'],
          ),
        },
        importance: true,
        match: 'W:practice',
      },
      {
        id: 'R5.07',
        text: { f: 'His occupation and stability', m: 'Her work or study after marriage' },
        format: 'text',
        importance: true,
        match: 'W:occupation',
      },
      { id: 'R5.08', text: 'Location', format: 'single', options: LOCATION, importance: true, match: 'W:location' },
      {
        id: 'R5.09',
        text: 'Complexions you accept',
        format: 'multi',
        options: [...COMPLEXION, { value: 'any', label: 'Does not matter' }],
        importance: true,
        match: 'W:complexion',
      },
      {
        id: 'R5.10a',
        text: { f: 'Divorcee or widower accepted?', m: 'Divorcee or widow accepted?' },
        format: 'single',
        options: YES_NO,
        importance: true,
        match: 'W:marital_status',
      },
      { id: 'R5.10b', text: 'Revert accepted?', format: 'single', options: YES_NO, importance: true, match: 'W:revert' },
      {
        id: 'R5.10c',
        text: 'Children from a previous marriage accepted?',
        format: 'single',
        options: YES_NO,
        importance: true,
        match: 'W:children',
      },
      {
        id: 'R5.11',
        text: {
          f: 'Polygyny: would you accept being a later wife, or your husband taking another wife?',
          m: 'Polygyny: do you intend to marry more than one wife?',
        },
        format: 'single',
        options: {
          f: o(['neither', 'Neither'], ['his-choice', 'I accept my husband taking another wife'], ['later-wife', 'I accept being a later wife'], ['both', 'Both']),
          m: o(['no', 'No'], ['later', 'Possibly later'], ['yes', 'Yes']),
        },
        importance: true,
        match: 'W:polygyny',
      },
      {
        id: 'R5.12',
        text: 'Your dealbreakers: explain why each of your non-negotiables matters to you.',
        help: 'Mark items "Non-negotiable" above, then explain them here. You may have at most seven.',
        format: 'textarea',
        minWords: 'M',
        dims: ['RE'],
        reviewed: true,
      },
      {
        id: 'R5.13',
        text: { f: 'Describe your ideal husband now, after everything you have learned', m: 'Describe your ideal wife now, after everything you have learned' },
        format: 'textarea',
        minWords: 'L',
        dims: ['RE'],
        reviewed: true,
      },
      { id: 'R5.14', text: 'What is your plan if you never marry?', format: 'textarea', minWords: 'M', dims: ['SK'], reviewed: true },
      {
        id: 'R5.15',
        text: {
          f: 'How would you handle being divorced?',
          m: 'If a divorce ever became necessary, how would you carry it out Islamically and with kindness?',
        },
        format: 'textarea',
        minWords: 'M',
        dims: ['SK', 'FQ'],
        reviewed: true,
      },
    ],
  },
  {
    id: 'R6',
    title: 'Proposal and process',
    basis: 'Stage 6: Proposal',
    intro: 'How a proposal should be made, how long engagement should last, and the boundaries of the process.',
    items: [
      {
        id: 'R6.01',
        text: 'Are you Salafi? Explain what it means.',
        format: 'single',
        options: o(['yes', 'Yes'], ['no', 'No'], ['unsure', 'Not sure']),
        why: 'S',
        dims: ['AQ'],
        reviewed: true,
        match: 'P:manhaj',
      },
      {
        id: 'R6.02',
        text: {
          f: 'Will you be a stay-at-home wife and mother?',
          m: 'Do you want your wife to stay at home? Would you agree to her working or studying, and on what terms?',
        },
        format: 'single',
        options: {
          f: o(['yes', 'Yes'], ['after-children', 'After children'], ['home-business', 'Yes, with work from home'], ['no', 'No, I plan to work']),
          m: o(['home', 'I want her at home'], ['home-business', 'Home, with work from home allowed'], ['her-choice', 'Her choice, within the Sharia'], ['work', 'I prefer she works']),
        },
        why: 'S',
        dims: ['PF'],
        match: 'P:wife_work',
      },
      {
        id: 'R6.03',
        text: 'Are you open to marriage counselling if it is ever needed? From whom?',
        format: 'single',
        options: YES_NO,
        why: 'S',
        dims: ['CC'],
      },
      {
        id: 'R6.04',
        text: { f: 'Have you received a proposal before? How did it go, and how did you feel?', m: 'Have you proposed before? How did it go?' },
        format: 'textarea',
        minWords: 'M',
        dims: ['PR'],
        reviewed: true,
      },
      {
        id: 'R6.05',
        text: { f: 'How should a man approach you or your family?', m: "How will you approach a woman's family? Describe the steps." },
        format: 'textarea',
        minWords: 'M',
        dims: ['PR'],
        reviewed: true,
      },
      {
        id: 'R6.06',
        text: 'What did you learn from past proposals, and what mistakes did you make? (If none, what have you learned from others?)',
        format: 'textarea',
        minWords: 'M',
        dims: ['SK'],
        reviewed: true,
      },
      {
        id: 'R6.07',
        text: 'How long should an engagement last?',
        format: 'single',
        options: o(['1m', 'Up to 1 month'], ['3m', 'Up to 3 months'], ['6m', 'Up to 6 months'], ['1y', 'Up to a year'], ['longer', 'Longer']),
        why: 'S',
        dims: ['PR'],
        reviewed: true,
      },
      {
        id: 'R6.08',
        text: 'How many marriage meetings should there be, and who must be present?',
        format: 'textarea',
        minWords: 'S',
        dims: ['PR'],
        reviewed: true,
      },
      {
        id: 'R6.09',
        text: 'Do you believe in love at first sight?',
        format: 'single',
        options: YES_NO,
        why: 'S',
        dims: ['RE'],
        reviewed: true,
      },
      {
        id: 'R6.10',
        text: 'What may a man see of a woman he intends to propose to?',
        format: 'knowledge',
        options: o(
          ['face-hands', 'Her face and hands only'],
          ['usual', 'What normally shows of her at home in front of mahrams, such as her hair, neck and feet'],
          ['nothing', 'Nothing at all until the nikah'],
          ['anything', 'Anything, since he intends to marry her'],
          ['differ', 'Scholars differ on this'],
        ),
        viewKey: 'r610',
        dims: ['FQ'],
        explain: {
          label: 'difference',
          text: 'Looking at a woman one intends to marry is sunnah: "Look at her, for that is more likely to create love between you." Scholars differ on how much may be seen. The majority (Hanafi, Maliki and Shafi\'i) say the face and hands. A narration from Imam Ahmad, followed by a number of later scholars, allows what normally shows of her at home in front of mahrams. All agree that seeing happens with a mahram present, never in private, and only once he is serious about proposing.',
          source: 'at-Tirmidhi and an-Nasa\'i (hadith of al-Mughirah); Stage 6 general report, Project Ruhayn',
        },
      },
      {
        id: 'R6.11',
        text: 'Is it permissible to be alone (khalwah) with a fiancé or fiancée?',
        format: 'knowledge',
        options: o(['no', 'No, they are still non-mahram'], ['yes', 'Yes, once engaged'], ['public', 'Yes, if it is in a public place'], ['parents', 'Yes, if the parents agree']),
        answer: ['no'],
        dims: ['FQ'],
        explain: {
          label: 'ruling',
          text: 'An engaged couple are strangers to each other until the nikah. "No man is alone with a woman except with a mahram" applies to them fully. A meeting must include her wali or a mahram.',
          source: 'al-Bukhari and Muslim (hadith of Ibn \'Abbas)',
        },
      },
    ],
  },
  {
    id: 'R7',
    title: 'Meeting 1 topics',
    basis: 'Stage 7: Meeting 1',
    intro: 'The questions every first marriage meeting should cover: belief, mahr, children, money and the home.',
    items: [
      {
        id: 'R7.01',
        text: 'What is your aqeedah? Explain it in your own words; do not just name it.',
        format: 'textarea',
        minWords: 'M',
        dims: ['AQ'],
        reviewed: true,
      },
      {
        id: 'R7.02',
        text: { f: 'What is your mahr, and why? (Any currency)', m: 'How do you see the mahr? What can you realistically give? (Any currency)' },
        format: 'textarea',
        minWords: 'S',
        dims: ['FQ', 'PF'],
        reviewed: true,
        match: 'P:mahr',
      },
      {
        id: 'R7.03',
        text: 'When would you like to have children, and why?',
        format: 'single',
        options: o(['soon', 'As soon as Allah wills'], ['1y', 'After about a year'], ['later', 'Later than that'], ['undecided', 'Undecided']),
        why: 'S',
        match: 'P:children_timing',
      },
      {
        id: 'R7.04',
        text: { f: 'Your source of income, if any', m: 'Your source of income, and whether it is stable and halal' },
        format: 'textarea',
        minWords: 'S',
        dims: ['PF'],
        reviewed: true,
        match: 'P:income',
      },
      {
        id: 'R7.05',
        text: 'Who has the right to name the children?',
        format: 'knowledge',
        options: o(['father', 'The father'], ['mother', 'The mother'], ['turns', 'They take turns'], ['grandparents', 'The grandparents']),
        answer: ['father'],
        dims: ['FQ'],
        explain: {
          label: 'ruling',
          text: 'Naming is the father\'s right, because the child is ascribed to him. Advice: it is wise to consult. In the facilitator\'s account, Ibn Uthaymeen\'s wife chose the names and he approved them, which avoids "rights that cause fights".',
          source: 'Ibn al-Qayyim, Tuhfat al-Mawdud, summarised in Our Precious Sprouts (Muhammad al-Jibaly); Stage 7 general report',
        },
      },
      {
        id: 'R7.06',
        text: 'Your view on friendships with the opposite gender',
        format: 'single',
        options: o(['not-allowed', 'Not allowed'], ['work-only', 'Only what work requires, with limits'], ['fine', 'Fine if it is innocent']),
        why: 'S',
        dims: ['AQ'],
        reviewed: true,
      },
      {
        id: 'R7.07',
        text: 'Which past and present scholars influence you most?',
        format: 'textarea',
        minWords: 'S',
        dims: ['AQ'],
        reviewed: true,
        match: 'P:scholars',
      },
      {
        id: 'R7.08',
        text: 'Are you financially responsible for any family members?',
        format: 'single',
        options: YES_NO,
        why: 'S',
        dims: ['PF'],
        match: 'P:dependents',
      },
      {
        id: 'R7.10',
        text: 'Your thoughts on polygyny',
        format: 'textarea',
        minWords: 'M',
        dims: ['FQ', 'RE'],
        reviewed: true,
      },
      {
        id: 'R7.11',
        text: 'Conditions you would put in the marriage contract (write "none" if none)',
        format: 'textarea',
        minWords: 'S',
        dims: ['FQ'],
        reviewed: true,
        match: 'P:contract_conditions',
      },
      {
        id: 'R7.12',
        text: 'Is a condition such as "he may not take another wife" valid in the marriage contract?',
        format: 'knowledge',
        options: o(
          ['binding', 'Yes, it is valid and binding: if he breaks it she may end the marriage'],
          ['void', 'It is not binding, although the contract itself is valid'],
          ['haram', 'It is haram even to ask for it'],
          ['differ', 'Scholars differ on this'],
        ),
        viewKey: 'r712',
        dims: ['FQ'],
        explain: {
          label: 'difference',
          text: 'The Hanbali school holds that such a condition is valid, and the wife may end the marriage if it is broken, based on the hadith "The conditions most deserving of being fulfilled are those by which you make private parts lawful." The majority hold that the condition is not binding, though the contract stands. Whether it is wise to ask for it is a separate matter of advice.',
          source: 'al-Bukhari and Muslim (hadith of \'Uqbah ibn \'Amir); Stage 7 general report',
        },
      },
      {
        id: 'R7.13',
        text: 'Living arrangements after marriage',
        format: 'single',
        options: HOUSING,
        why: 'S',
        dims: ['PF'],
        match: 'P:housing',
      },
      {
        id: 'R7.14',
        text: "Your children's education: homeschool, Islamic school, public or private? Explain.",
        format: 'textarea',
        minWords: 'M',
        dims: ['PF'],
        reviewed: true,
        match: 'P:schooling',
      },
      {
        id: 'R7.15',
        text: 'What kind of wedding do you want?',
        format: 'textarea',
        minWords: 'S',
        dims: ['FQ'],
        reviewed: true,
        match: 'P:wedding',
      },
    ],
  },
  {
    id: 'R8',
    title: 'Meeting 2 topics',
    basis: 'Stage 8: Meeting 2',
    intro: 'Daily life: guests, social media, study, hijrah, money and health.',
    items: [
      { id: 'R8.01', text: 'How do you give dawah to others?', format: 'textarea', minWords: 'S', dims: ['WS'], reviewed: true },
      {
        id: 'R8.02',
        text: {
          f: "Guests in your home, especially your husband's non-mahram guests: how should they be served?",
          m: 'Your guests and your wife: how should they be served?',
        },
        format: 'textarea',
        minWords: 'S',
        dims: ['FQ'],
        reviewed: true,
        match: 'P:guests',
      },
      {
        id: 'R8.03',
        text: 'Your view on your spouse having social media accounts',
        format: 'single',
        options: o(['none', 'None'], ['private', 'Private accounts only'], ['limits', 'Fine, with limits'], ['fine', 'Fine']),
        why: 'S',
        match: 'P:social_media',
      },
      {
        id: 'R8.04',
        text: { f: 'Will you continue secular education after marriage?', m: "Will you continue secular education? Do you support your wife's?" },
        format: 'single',
        options: YES_NO,
        why: 'S',
        dims: ['PF'],
        match: 'P:further_study',
      },
      {
        id: 'R8.05',
        text: 'Do you plan hijrah? Where, when, and how will it be funded?',
        format: 'textarea',
        minWords: 'S',
        dims: ['PF'],
        reviewed: true,
        match: 'P:hijrah',
      },
      { id: 'R8.06', text: 'Do you exercise? How often?', format: 'text' },
      {
        id: 'R8.07',
        text: 'Premarital workshops or courses you have attended (write "none" if none)',
        format: 'text',
        dims: ['WS'],
      },
      {
        id: 'R8.08',
        text: 'If you feel drawn to someone else after marriage, what will you do?',
        format: 'textarea',
        minWords: 'M',
        dims: ['SK'],
        reviewed: true,
      },
      {
        id: 'R8.09',
        text: {
          f: 'Your financial expectations from your husband',
          m: 'Your plan for providing nafaqah: a rough monthly budget for housing, food and clothing',
        },
        format: 'textarea',
        minWords: 'M',
        dims: ['PF'],
        reviewed: true,
        match: 'P:provision',
      },
      {
        id: 'R8.10',
        text: 'Are you open to a premarital medical check (genetic conditions, fertility, infections)?',
        format: 'single',
        options: YES_NO,
        dims: ['PF'],
        match: 'P:medical_check',
      },
      {
        id: 'R8.11',
        text: 'House-help and maids: your view',
        format: 'single',
        options: o(['never', 'Never'], ['occasional', 'Occasionally'], ['live-out', 'Regular, not living in'], ['live-in', 'Live-in help']),
        why: 'S',
        match: 'P:house_help',
      },
      {
        id: 'R8.12',
        text: 'How do you seek knowledge now? Give teachers, books and your schedule.',
        format: 'textarea',
        minWords: 'M',
        dims: ['WS'],
        reviewed: true,
      },
    ],
  },
  {
    id: 'R9',
    title: 'Meeting 3 topics',
    basis: 'Stage 9: Meeting 3 and the Addictions report',
    intro: 'The harder conversations: flaws, conflict, differences of opinion, and what you would do when things go wrong.',
    items: [
      {
        id: 'R9.01',
        text: 'Your marriage is no longer as it was. What do you do?',
        format: 'textarea',
        minWords: 'L',
        dims: ['CC'],
        reviewed: true,
      },
      {
        id: 'R9.02',
        text: 'What flaws do you recognise in yourself, and what are you doing about each one?',
        format: 'textarea',
        minWords: 'L',
        dims: ['SK'],
        reviewed: true,
      },
      { id: 'R9.03', text: 'Activities you would like to do with your spouse', format: 'textarea', minWords: 'S', match: 'P:interests' },
      { id: 'R9.04', text: 'Your hobbies and skills', format: 'textarea', minWords: 'S', dims: ['SK'], reviewed: true, match: 'P:interests' },
      {
        id: 'R9.05',
        text: 'Do you celebrate your birthday?',
        format: 'knowledge',
        options: o(['no', 'No'], ['yes', 'Yes'], ['family', 'Only small family celebrations']),
        answer: ['no'],
        dims: ['AQ'],
        explain: {
          label: 'ruling',
          text: 'Islam has two festivals, \'Eid al-Fitr and \'Eid al-Adha. Annual celebrations of birthdays are taken from other nations and are not part of the Sunnah.',
          source: 'Abu Dawud (hadith of Anas on the two \'Eids); Shaykh Salih al-Fawzan, khutbah on being distinct from the disbelievers',
        },
      },
      {
        id: 'R9.06',
        text: 'Family traditions you want to continue with your children',
        format: 'textarea',
        minWords: 'S',
      },
      {
        id: 'R9.07',
        text: 'How near your extended family do you want to live?',
        format: 'single',
        options: o(['same-area', 'Same area'], ['same-city', 'Same city'], ['same-country', 'Same country'], ['anywhere', 'Does not matter']),
        why: 'S',
        dims: ['FA'],
        match: 'P:family_proximity',
      },
      {
        id: 'R9.08',
        text: 'How will you handle differences of opinion, especially in religion?',
        format: 'textarea',
        minWords: 'M',
        dims: ['CC', 'AQ'],
        reviewed: true,
      },
      {
        id: 'R9.09',
        text: 'If evidence came against something you have always done, what would you do?',
        format: 'single',
        options: o(['follow', 'Follow the evidence and repent'], ['check', 'Check it with people of knowledge, then follow it'], ['keep', 'Keep my practice']),
        why: 'S',
        dims: ['AQ'],
        reviewed: true,
      },
      {
        id: 'R9.10',
        text: { f: 'Your thoughts on feminism', m: 'Your thoughts on feminism, and on men who misuse qiwamah' },
        format: 'textarea',
        minWords: 'M',
        dims: ['AQ'],
        reviewed: true,
      },
      {
        id: 'R9.11',
        text: {
          f: 'Scenario: you find out your husband is addicted to pornography.',
          m: 'Scenario: you realise you are struggling with pornography, before or after marriage. What do you do, and would you tell your wife?',
        },
        help: { f: '', m: 'Seen only by the facilitators.' },
        format: 'scenario',
        options: {
          f: o(
            ['help', 'Speak to him privately and gently, help him repent and take practical steps, and seek help if needed'],
            ['expose', 'Tell both families straight away'],
            ['divorce', 'Ask for a divorce immediately'],
            ['ignore', 'Ignore it'],
          ),
          m: o(
            ['help', 'Repent, take practical steps (filters, fasting, company), and seek help'],
            ['hide', 'Hide it and hope marriage fixes it'],
            ['ignore', 'It is not a serious problem'],
          ),
        },
        minWords: 'M',
        dims: ['CC'],
        reviewed: true,
      },
      {
        id: 'R9.12',
        text: 'Scenario: your 15-year-old son is found with pornography.',
        format: 'scenario',
        options: o(
          ['guide', 'The father speaks to him calmly, then practical limits, good company and keeping him busy'],
          ['punish', 'Punish him harshly so he never does it again'],
          ['ignore', 'Ignore it; all boys do it'],
        ),
        minWords: 'M',
        dims: ['CC'],
        reviewed: true,
      },
      {
        id: 'R9.13',
        text: 'How do you behave when angry, and how do you calm down?',
        format: 'textarea',
        minWords: 'M',
        dims: ['CC'],
        reviewed: true,
        match: 'P:conflict_style',
      },
      {
        id: 'R9.14',
        text: {
          f: 'Scenario: your husband said something hurtful and does not seem to know it. What do you do?',
          m: 'Scenario: your wife is upset and you do not know why. What do you do?',
        },
        format: 'scenario',
        options: {
          f: o(
            ['talk', 'Calm down first, then tell him gently what hurt and why'],
            ['silent', 'Go quiet until he notices'],
            ['family', 'Tell my family'],
            ['return', 'Say something hurtful back'],
          ),
          m: o(
            ['ask', 'Ask gently, listen without defending myself, then put it right'],
            ['wait', 'Leave her alone until she gets over it'],
            ['dismiss', 'Tell her she is overreacting'],
          ),
        },
        minWords: 'M',
        dims: ['CC'],
        reviewed: true,
      },
    ],
  },
  {
    id: 'R10',
    title: 'Knowledge check: the fiqh of marriage',
    basis: 'Project library',
    intro:
      'Twenty questions on the rulings of marriage, scored automatically. Wrong answers are corrected with their evidence, and you may re-answer each one once.',
    items: [
      {
        id: 'R10.01',
        text: 'What are the conditions of a valid nikah?',
        format: 'knowledge',
        options: o(
          ['pillars', 'A wali, two upright witnesses, offer and acceptance, and the mahr'],
          ['imam', 'An imam, a mosque and a written certificate'],
          ['couple', 'Only the agreement of the man and the woman'],
          ['civil', 'Registration with the government'],
        ),
        answer: ['pillars'],
        gate: true,
        dims: ['FQ'],
        explain: {
          label: 'ruling',
          text: 'The contract needs the wali\'s consent, two upright Muslim witnesses, a clear offer and acceptance, and the mahr. (If the mahr is not named, the contract is still valid and she is owed the customary mahr.) Civil registration protects rights but is not what makes a nikah valid.',
          source: 'Encyclopedia of Islamic Jurisprudence Concerning Muslim Women, Vol. II, pp. 120–121',
        },
      },
      {
        id: 'R10.02',
        text: 'Can a woman marry without her wali?',
        format: 'knowledge',
        options: o(
          ['required', 'No: there is no marriage without a wali'],
          ['hanafi', 'Yes: an adult woman may marry herself to a suitable man'],
          ['civil', 'Yes, if the marriage is registered civilly'],
          ['differ', 'Scholars differ on this'],
        ),
        viewKey: 'r1002',
        gate: true,
        dims: ['FQ'],
        explain: {
          label: 'difference',
          text: 'The Prophet ﷺ said: "There is no marriage without a wali." This is the view of the majority (Maliki, Shafi\'i and Hanbali). The Hanafi school allows an adult woman to contract her own marriage to a suitable man. A civil registration does not replace the wali in any school.',
          source: 'Ahmad, Abu Dawud and at-Tirmidhi; Encyclopedia, Vol. II pp. 120 and 134',
        },
      },
      {
        id: 'R10.03',
        text: "Is the woman's own consent required?",
        format: 'knowledge',
        options: o(
          ['yes', 'Yes. A virgin\'s silence counts as consent; a previously married woman must say so clearly'],
          ['wali', 'No, the wali decides for her'],
          ['written', 'Only if she signs a form'],
        ),
        answer: ['yes'],
        gate: true,
        dims: ['FQ'],
        explain: {
          label: 'ruling',
          text: '"A previously married woman has more right to herself than her guardian, and a virgin\'s permission is sought, and her silence is her permission."',
          source: 'Muslim (hadith of Ibn \'Abbas); Encyclopedia, Vol. II p. 120',
        },
      },
      {
        id: 'R10.04',
        text: 'Who acts as wali for a woman who has no Muslim male guardian?',
        format: 'knowledge',
        options: o(
          ['authority', 'The Muslim authority or judge, or where there is none, an upright imam of her community acting in that role'],
          ['herself', 'She acts for herself'],
          ['friend', 'Any Muslim friend'],
          ['nonmuslim', 'Her non-Muslim father'],
        ),
        answer: ['authority'],
        dims: ['FQ'],
        explain: {
          label: 'ruling',
          text: 'The guardian is the father, then the nearest male relatives on the father\'s side, then the Muslim ruler or his judge. A non-Muslim cannot be wali for a Muslim woman. Where no Muslim authority exists, scholars allow an upright Muslim of standing in her community, such as the imam, to act.',
          source: 'Encyclopedia, Vol. II p. 120',
        },
      },
      {
        id: 'R10.05',
        text: 'What can a woman do if her wali refuses a suitable suitor without a valid reason?',
        format: 'knowledge',
        options: o(['judge', 'The judge may act as wali in his place'], ['elope', 'Marry without him'], ['nothing', 'Nothing at all'], ['next', 'Any relative may marry her off']),
        answer: ['judge'],
        dims: ['FQ'],
        explain: {
          label: 'ruling',
          text: 'A wali who blocks a suitable suitor for worldly reasons (waiting for a richer man, or wanting her salary) loses his right in that matter, and the judge may marry her off.',
          source: 'Encyclopedia, Vol. II p. 134',
        },
      },
      {
        id: 'R10.06',
        text: 'Who owns the mahr?',
        format: 'knowledge',
        options: o(['wife', 'The wife'], ['father', 'Her father'], ['family', 'Her family'], ['couple', 'The couple jointly']),
        answer: ['wife'],
        dims: ['FQ'],
        explain: {
          label: 'ruling',
          text: '"And give the women their mahr as a free gift" (An-Nisa 4:4). It is her property alone.',
          source: 'Qur\'an 4:4; Encyclopedia, Vol. II p. 121',
        },
      },
      {
        id: 'R10.07',
        text: 'Must a serious illness or defect be disclosed before the nikah?',
        format: 'knowledge',
        options: o(['yes', 'Yes, hiding it wrongs the other side'], ['no', 'No, it is private'], ['after', 'Only after the wedding']),
        answer: ['yes'],
        dims: ['FQ', 'PF'],
        explain: {
          label: 'ruling',
          text: '\'Umar ruled that a man who married a woman whose serious condition was hidden by her guardian could claim the mahr back from that guardian. Defects that affect the marriage must be disclosed. Past sins that Allah concealed and that were repented of are not to be exposed.',
          source: 'Malik, al-Muwatta; Encyclopedia, Vol. II p. 127',
        },
      },
      {
        id: 'R10.08',
        text: 'Who is responsible for nafaqah: housing, food and clothing?',
        format: 'knowledge',
        options: o(['husband', 'The husband, according to his means'], ['shared', 'Both equally'], ['wife', 'The wife, if she earns more'], ['parents', 'His parents']),
        answer: ['husband'],
        gate: 'male',
        dims: ['FQ', 'PF'],
        explain: {
          label: 'ruling',
          text: '"Let the man of wealth spend according to his means" (At-Talaq 65:7). Her own money remains hers; spending it on the home is her free choice.',
          source: 'Qur\'an 65:7 and 4:34; Rights of the Spouses (ar-Ruhaylee)',
        },
      },
      {
        id: 'R10.10',
        text: 'Is intercourse permitted during menstruation?',
        format: 'knowledge',
        options: o(['no', 'No, but other intimacy is permitted'], ['none', 'No intimacy of any kind'], ['yes', 'Yes, if both agree']),
        answer: ['no'],
        dims: ['FQ'],
        explain: {
          label: 'ruling',
          text: '"So keep away from women during menstruation" (Al-Baqarah 2:222), explained by the hadith "Do everything except intercourse."',
          source: 'Qur\'an 2:222; Muslim (hadith of Anas); Regulations of Worship During Menses (al-Jibaly)',
        },
      },
      {
        id: 'R10.11',
        text: 'What is required of a man who marries more than one wife?',
        format: 'knowledge',
        onlyFor: 'male',
        options: o(
          ['justice', 'Ability to provide, and justice between them in spending, housing and nights; four at most'],
          ['permission', 'The written permission of the first wife'],
          ['equal-love', 'Equal love in his heart'],
          ['none', 'Nothing in particular'],
        ),
        answer: ['justice'],
        dims: ['FQ'],
        explain: {
          label: 'ruling',
          text: '"Then marry two, three or four; but if you fear you will not be just, then only one" (An-Nisa 4:3). Justice is required in what he controls (spending, housing, time), not in the love of the heart.',
          source: 'Qur\'an 4:3 and 4:129; Polygamy in Islam',
        },
      },
      {
        id: 'R10.12',
        text: 'What is the Sunnah way of giving talaq?',
        format: 'knowledge',
        options: o(
          ['sunnah', 'One talaq during a period of purity in which there was no intercourse, then the \'iddah'],
          ['three', 'Three talaqs at once to make it final'],
          ['menses', 'Any time, including during her period'],
          ['text', 'By text message only'],
        ),
        answer: ['sunnah'],
        dims: ['FQ'],
        explain: {
          label: 'ruling',
          text: 'Ibn \'Umar divorced his wife during her period, and the Prophet ﷺ told him to take her back and, if he still wished, divorce her when she was pure and before touching her. Divorce in one pronouncement keeps the door of reconciliation open during the \'iddah.',
          source: 'al-Bukhari and Muslim; The Legislated Divorce; Rulings on Divorce',
        },
      },
      {
        id: 'R10.13',
        text: 'Can a wife end the marriage herself?',
        format: 'knowledge',
        options: o(
          ['khul', 'Through khul\' (usually returning the mahr), or by asking a judge to end it for harm'],
          ['talaq', 'Yes, she can pronounce talaq'],
          ['never', 'Never'],
        ),
        answer: ['khul'],
        dims: ['FQ'],
        explain: {
          label: 'ruling',
          text: 'The wife of Thabit ibn Qays came to the Prophet ﷺ and he accepted her khul\' in return for the garden that was her mahr. A judge may also dissolve a marriage for harm.',
          source: 'al-Bukhari (hadith of Ibn \'Abbas); Rulings on Divorce',
        },
      },
      {
        id: 'R10.14',
        text: 'Who must be present at a marriage meeting?',
        format: 'knowledge',
        options: o(['mahram', 'Her wali or a mahram; they must not be alone'], ['nobody', 'Nobody: it is between the two of them'], ['friend', 'A friend of either of them'], ['online', 'Nobody, if it is online']),
        answer: ['mahram'],
        gate: true,
        dims: ['FQ', 'PR'],
        explain: {
          label: 'ruling',
          text: 'Khalwah with a non-mahram is forbidden, and that includes a potential spouse. Private online chat carries the same harms.',
          source: 'al-Bukhari and Muslim; Stage 6 general report',
        },
      },
      {
        id: 'R10.15',
        text: 'What is the walimah, and whose duty is it?',
        format: 'knowledge',
        options: o(['husband', 'A marriage feast; the husband is told to hold it, even with one sheep'], ['bride', "The bride's family's party"], ['bidah', 'An innovation'], ['optional', 'A modern custom with no basis']),
        answer: ['husband'],
        dims: ['FQ'],
        explain: {
          label: 'ruling',
          text: 'The Prophet ﷺ told \'Abd ar-Rahman ibn \'Awf: "Hold a walimah, even if only with a sheep." Scholars differ on whether it is obligatory or a strong sunnah; either way it is the husband\'s.',
          source: 'al-Bukhari and Muslim; Encyclopedia, Vol. II p. 124',
        },
      },
      {
        id: 'R10.16',
        text: 'Does istikhara replace asking about the person?',
        format: 'knowledge',
        options: o(['both', 'No: pray istikhara and consult and ask about the person'], ['istikhara', 'Yes, istikhara is enough'], ['dream', 'Yes, if you see a dream']),
        answer: ['both'],
        dims: ['FQ', 'PR'],
        explain: {
          label: 'ruling',
          text: 'The Prophet ﷺ taught istikhara and also consulted others (istisharah). Neither replaces the other. A dream is not a condition of istikhara.',
          source: 'al-Bukhari (hadith of Jabir); The Marriage Guide According to the Sunnah (al-Albani)',
        },
      },
      {
        id: 'R10.17',
        text: "Is it permissible to tell someone a potential spouse's real faults when they ask for advice about marriage?",
        format: 'knowledge',
        options: o(['yes', 'Yes, it is sincere advice'], ['no', 'No, it is backbiting'], ['only-good', 'Only good things may be said']),
        answer: ['yes'],
        dims: ['FQ', 'PR'],
        explain: {
          label: 'ruling',
          text: 'When Fatimah bint Qays asked about two suitors, the Prophet ﷺ told her that one did not put his stick down from his shoulder and the other was poor. Advice to someone deciding on marriage is an exception to backbiting, limited to what is relevant.',
          source: 'Muslim; Brothers Marriage Workshop',
        },
      },
      {
        id: 'R10.18',
        text: "Does a wife need her husband's permission to leave the house?",
        format: 'knowledge',
        options: o(
          ['permission', 'Yes, except in necessity; and he should not unreasonably stop her visiting her parents'],
          ['no', 'No, never'],
          ['always', 'Yes, even in an emergency'],
        ),
        answer: ['permission'],
        dims: ['FQ'],
        explain: {
          label: 'ruling',
          text: 'The husband\'s right includes that she does not leave without his permission, except in necessity. His qiwamah is a trust: he should give permission for what is good, such as visiting her parents.',
          source: 'Rights of the Spouses (ar-Ruhaylee); Closer than a Garment (al-Jibaly)',
        },
      },
      {
        id: 'R10.19',
        text: 'What should be said before intimacy?',
        format: 'knowledge',
        options: o(
          ['dua', 'Bismillah, Allahumma jannibna ash-shaytan wa jannib ash-shaytana ma razaqtana'],
          ['nothing', 'Nothing in particular'],
          ['ayat', 'Ayat al-Kursi'],
        ),
        answer: ['dua'],
        dims: ['FQ'],
        explain: {
          label: 'ruling',
          text: '"In the name of Allah. O Allah, keep the shaytan away from us and from what You provide for us." If a child is decreed from that union, the shaytan will never harm him.',
          source: 'al-Bukhari and Muslim (hadith of Ibn \'Abbas); Closer than a Garment',
        },
      },
      {
        id: 'R10.20',
        text: 'Should a Muslim write a will (wasiyyah)?',
        format: 'knowledge',
        options: o(['yes', 'Yes, it is strongly recommended, and obligatory for anyone with debts or trusts'], ['old', 'Only when old or ill'], ['no', 'No, inheritance is fixed anyway']),
        answer: ['yes'],
        dims: ['PF'],
        explain: {
          label: 'ruling',
          text: '"It is not right for a Muslim who has something to bequeath to spend two nights without his will written down with him." The fixed shares cover inheritance; the will covers debts, trusts, guardianship of children and up to a third for others.',
          source: 'al-Bukhari and Muslim (hadith of Ibn \'Umar); The Islamic Will and Testament',
        },
      },
    ],
  },
]

// ---------------------------------------------------------------------------------------------
// Helpers for reading the bank for one gender.

export const pick = <T,>(value: Gendered<T> | undefined, gender: Gender): T | undefined => {
  if (value && typeof value === 'object' && !Array.isArray(value) && 'f' in value && 'm' in value) {
    return gender === 'female' ? value.f : value.m
  }
  return value as T | undefined
}

export type ResolvedItem = Omit<Item, 'text' | 'help' | 'options' | 'format'> & {
  text: string
  help?: string
  options?: Option[]
  format: Format
}

export function resolveItem(item: Item, gender: Gender): ResolvedItem {
  const format = pick(item.format, gender) as Format
  return {
    ...item,
    format,
    text: pick(item.text, gender) ?? '',
    help: pick(item.help, gender) || undefined,
    options: pick(item.options, gender),
    // A gendered "private" answer (R9.11 for men) is private for that gender only.
    privateAnswer: item.privateAnswer || (item.id === 'R9.11' && gender === 'male'),
  }
}

export function itemsFor(mod: Module, gender: Gender): ResolvedItem[] {
  return mod.items.filter((i) => !i.onlyFor || i.onlyFor === gender).map((i) => resolveItem(i, gender))
}

export const moduleById = (id: string) => MODULES.find((m) => m.id === id)
export const moduleIndex = (id: string) => MODULES.findIndex((m) => m.id === id)

export function findItem(id: string): Item | undefined {
  for (const m of MODULES) {
    const item = m.items.find((i) => i.id === id)
    if (item) return item
  }
  return undefined
}

export const isGate = (item: Pick<Item, 'gate'>, gender: Gender) => item.gate === true || item.gate === gender

// What the browser gets for a question: never the answer key, explanations or scoring.
export function clientItem(item: ResolvedItem): import('./shared').ClientItem {
  const { id, text, help, format, options, minWords, why, importance, optional, range } = item
  return JSON.parse(JSON.stringify({ id, text, help, format, options, minWords, why, importance, optional, range }))
}
