// The fatwa books to take apart, and how each one marks its questions, answers and scholars.
// The PDFs live outside the repository (see BOOKS_DIR); only these settings are committed.
import path from 'node:path'

import type { StyleRules } from './pages'

// Fatawa Islamiyah's running headers name each part of a volume.
const FI_SECTIONS: [RegExp, string[]][] = [
  // Vol. 8
  [/^Jihad, Da.?wah and Commanding Good$/i, ['knowledge-and-dawah']],
  [/^Rulings For (Employees|Teachers)/i, ['transactions']],
  [/^Bribery and its Effects$|^The Orphan.?s Wealth$|^The Lottery$/i, ['transactions']],
  [/^Dreams and Visions$|^Mental Illness and Whisperings|^The Evil Eye and Possession|^Some False Beliefs$/i, ['aqeedah']],
  [/^Pictures, the Media|^Cosmetic Surgery|^Rulings Regarding the Beard$|^Rulings on Sports and Games$|^Rulings Regarding Animals$/i, ['food-dress-and-lifestyle']],
  [/^Issues Regarding Circumcision$/i, ['purification']],
  [/^Child Rearing and/i, ['family']],
  [/^Backbiting, Slander|^Masturbation$|^Concerning Some Words|^Collection of Various Topics$|^Resolutions From the Fiqh Council$/i, ['manners-and-society']],
  [/Qur.?an|Tafsir/i, ['quran']],
  [/Hadith/i, ['hadith']],
  [/Tawheed|Tawhid|Creed|Belief|Faith|Aqeedah|Aqidah|Shirk|Kufr|Disbelie|Innovation|Bid|Names|Attributes|Unseen|Prophet|Angels|'Isa|Messiah|Sects|Movements/i, ['aqeedah']],
  [/Knowledge|Da.?wah|Calling/i, ['knowledge-and-dawah']],
  [/Purification|Taharah|Fitrah|Ablution|Wudu|Menstruation/i, ['purification']],
  [/Prayer|Salah|Salat|Masjid|Mosque|Friday|Jumu/i, ['prayer']],
  [/Funeral|Jana.?iz|Dead|Deceased|Grave|Burial|Shroud|Condolence/i, ['funerals']],
  [/Zakah|Zakat|Charity/i, ['zakat']],
  [/Fasting|Siyam|Ramadan/i, ['fasting']],
  [/Hajj|Umrah/i, ['hajj-and-umrah']],
  [/Sacrifice|Udhiyah|Oath|Vow/i, ['sacrifice-oaths-vows']],
  [/Marriage|Nikah|Wedding|Breast.?feeding|Rada/i, ['marriage']],
  [/Divorce|Talaq|Khul|Iddah|Custody|Zihar|Li.?an\b|Iyla/i, ['divorce']],
  [/Women|Hijab/i, ['women']],
  [/Clothes|Adornment|Dress|Food|Eating|Drink|Slaughter|Hunting|Medicine|Pictures|Images|Music|Smoking/i, ['food-dress-and-lifestyle']],
  [/Transaction|Insurance|Trade|Business|Sale|Buying|Usury|Riba|Interest|Loan|Debt|Inheritance|Will|Waqf|Endowment/i, ['transactions']],
  [/Jihad|Rul(er|ing)s?\b.*Govern|Judg|Crimes|Criminal|Offen[cs]e|Diyah|Blood.?Money|Punishment|Hudud/i, ['governance-and-jihad']],
  [/Supplication|Dhikr|Remembrance|Du.?a/i, ['adhkar-and-dua']],
  [/Repentance/i, ['repentance-and-sins']],
  [/Birr|Relations|Kinship|Parents|Children|Family/i, ['family']],
  [/Manners|Etiquette|Character|Neighbo|Greeting|Salam|Social|Miscellaneous/i, ['manners-and-society']],
]

export const BOOKS_DIR = process.env.BOOKS_DIR ?? path.join(process.env.HOME ?? '', 'Documents/Fatawa')

export type Book = {
  slug: string
  file: string
  title: string // the book as it is cited in the source line
  volume?: number
  section: string // the category its fatwas fall under unless a rule says otherwise
  ocr?: boolean // force OCR (for a text layer that is unusable)
  pages?: [number, number] // PDF pages holding the fatwas
  pageOffset?: number // for pages with no printed number: PDF page minus this
  header?: RegExp[] // running headers to drop
  question: RegExp // the start of a question
  answer: RegExp // the start of an answer
  attribution?: RegExp // a line naming the scholar at the end of the answer; capture 1 = name
  signature?: RegExp // the last paragraph of the answer as a scholar's name; capture 1 = name
  scholar?: string // the scholar of every fatwa in the book, if one
  chapter?: RegExp // a chapter heading; capture 1 = its name (empty: the name is on the next line)
  chapterTopics?: [RegExp, string[]][] // chapter name -> topics
  chapterSections?: [RegExp, string[]][] // chapter name -> the categories to pick a topic from
  toc?: { pages: [number, number]; line: RegExp } // contents page: capture 1 = number, 2 = title
  sourceLine?: RegExp // a line after the answer giving its original source; capture 1 = the source
  symbols?: [RegExp, string][] // fixes for honorific symbols as the text layer or OCR reads them
  splitLine?: RegExp // OCR sometimes joins two printed lines into one; captures 1 and 2 are the two lines
  chapterScholars?: [RegExp, string][] // the scholar named by the chapter a fatwa is in
  headerChapter?: RegExp // a running header naming the page's chapter; capture 1 = the chapter
  noteMark?: RegExp // looseFootnotes: how a footnote line starts; capture 1 = its mark, 2 = its text
  answerScholar?: RegExp // the answer opens with who answered, e.g. "Shaykh X responded:"; capture 1 = the scholar
  implicitQuestions?: boolean // OCR lost many question marks: a question is the paragraph before an answer mark
  breakAt?: RegExp // a line that closes the fatwa being read, e.g. the author's own section headings
  signedBlocks?: boolean // no question/answer words: each fatwa runs up to its signature, as heading, question paragraph, answer
  questionIcon?: RegExp // signedBlocks: how the printed question icon comes out of OCR
  answerIcon?: RegExp // signedBlocks: how the printed answer icon comes out of OCR (it may sit mid-line)
  trailingHeadings?: boolean // one scholar, no attribution: the next fatwa's heading ends the answer, so take it back
  contentsPages?: [number, number] // signedBlocks: the contents pages, whose titles mark where each fatwa starts
  looseFootnotes?: boolean
  notesAreSources?: false // the footnotes are translator's notes, not the fatwa's sources: leave them out // OCR books: footnotes found by their place at the foot of the page
  styled?: StyleRules // read fonts: questions are bold body text (lines come prefixed ‹Q›, ‹H›, ‹N›)
  inlineSource?: RegExp // a source cited at the end of the answer, e.g. [Al-Asaalah, Issue #3]
  rules?: [RegExp, string[]][] // title or question -> topics, before the keyword match
  stop?: RegExp // a line after which text is not part of a fatwa (until the next question)
  endOfAnswer?: [RegExp, string | null] // a line that closes an answer, and the scholar it implies
  headingScholars?: [RegExp, string | null][] // unsigned pieces whose scholar the book names elsewhere (e.g. a section banner): title -> scholar; null keeps a piece unsigned
  defaultChapter?: string
  headings?: boolean // false: never use the text before a question as its title
  dropArabic?: boolean
}

const f = (name: string) => path.join(BOOKS_DIR, name)

export const BOOKS: Book[] = [
  {
    slug: 'family-deceased',
    file: f('Fatawa-for-the-Family-of-the-Deceased.pdf'),
    title: 'Fataawa for the Family of the Deceased',
    section: 'funerals',
    pages: [12, 105],
    header: [/^‘?Fataawa for the Family of the Deceased$/],
    question: /^Q\.\s?\d+\s*[.:]\s*/,
    answer: /^Ans\.?\s?\d+\s*[.:]\s*/,
    attribution: /^\[(?!(?:related|narrated|reported|collected|agreed|transmitted|recorded|graded|declared)\b)([^\]\d:]{3,60})\]\s*(\(\d+\))?\s*\.?$/i,
    stop: /^Valuable advice that should not be ignored$/,
    // The Permanent Committee closes its answers this way, and the book sometimes leaves out its name.
    endOfAnswer: [/his family and companions\.?$/i, 'The Permanent Committee'],
    rules: [
      [/aqeeqah|'aqiqah|al-'aqiqah/i, ['udhiyah-and-aqiqah']],
      [/miscarriage|foetus|fetus/i, ['contraception-and-pregnancy']],
      [/mourn|condolence|wail|visit(ing)? (the )?grave|salaam .*grave|cemeter/i, ['mourning-and-condolences']],
      [/charity on behalf|supplicat.* (for|on behalf of) the deceased|reward .* deceased|recit.* for the dead|best deeds .* deceased|benefit the deceased/i, ['benefiting-the-deceased']],
      [/funeral prayer|bur(y|ial)|grave|exhum/i, ['funeral-prayer-and-burial']],
      [/wash|shroud|dying|death bed|agony/i, ['dying-and-washing']],
      [/iddah|ihdaad|widow/i, ['iddah']],
    ],
  },
  {
    slug: 'albani-asaalah',
    file: f('Fataawaa-of-Sh.-Al-Albaanee-Al-Asaalah-Magazine-Issues-1-21.pdf'),
    title: "Fataawaa of Shaikh Al-Albaanee (Al-Asaalah Magazine, Issues 1–21), translated by Isma'eel Alarcon",
    section: 'fiqh',
    scholar: 'Shaykh al-Albani',
    pages: [13, 80],
    // Numbered articles without a question ([32], [54]) are not fatwas.
    stop: /^\[\d+\]\s+(?!Question)/,
    header: [/^Fataawaa of Shaikh Al-Albaanee$/, /^Al-Manhaj E-Books$/, /^www\.al-manhaj\.com$/],
    question: /^\[(\d+)\]\s*Question\s*[:.]\s*/,
    answer: /^Answer:\s*/,
    chapter: /^QUESTIONS ON (.+)$/,
    toc: { pages: [3, 4], line: /^(\d+)\.\s+(.+?)[.…\s]*$/ },
    inlineSource: /\[(Al-?\s?Asaalah,?\s*Issues?\s*#?\s*\d+(?:\s*(?:[-–,&]|and)\s*#?\d+)?)\]/i,
    headings: false,
    chapterSections: [
      [/AQEEDAH/i, ['aqeedah']],
      [/MANHAJ/i, ['aqeedah', 'knowledge-and-dawah', 'governance-and-jihad']],
      [/HADEETH/i, ['hadith']],
      [/PRAYER/i, ['prayer']],
      [/RAMADAAN|FASTING/i, ['fasting']],
      [/IBAADAH/i, ['fiqh']],
      [/WOMEN/i, ['women', 'family', 'marriage']],
    ],
  },
  {
    slug: 'uthaymin-hijab',
    file: f('A-Treatise-On-Hijab-Sh.-Muhammad-al-Uthaimeen-High-Quality.pdf'),
    title: 'A Treatise on Hijab and a Compilation of Questions Pertaining to Family Matters',
    section: 'women',
    scholar: 'Shaykh Ibn ʿUthaymin',
    // The treatise itself (an essay) comes first; only the questions after it are fatwas.
    pages: [42, 154],
    styled: { body: 10, footnoteMax: 8, headingMin: 13 },
    header: [/^Questions Pertaining To Family Matters$/i, /^X?\s*\d{1,3}\s*X?$/],
    question: /^‹Q›/,
    answer: /^$/,
    chapter: /^(Personal Questions|Questions Pertaining to Children.s (?:Games|Clothes))$/i,
    chapterSections: [[/Children/i, ['family', 'women', 'food-dress-and-lifestyle']]],
  },
  {
    slug: 'uthaymin-children-masjid',
    file: f('Bringing-Children-to-the-Masjid-Muhammad-Ibn-Saleh-al-Uthaymeen.pdf'),
    title: 'Bringing Children to the Masjid (Dar PDFs, 1447 AH)',
    section: 'prayer',
    scholar: 'Shaykh Ibn ʿUthaymin',
    header: [/^Bringing Children to the Masjid$/],
    question: /^Question:\s*/,
    answer: /^He replied:\s*/,
    stop: /^Dar PDFs$/,
    headings: false,
    rules: [[/masjid/i, ['congregation-and-masjid', 'children-and-upbringing']]],
  },
  {
    slug: 'muslim-child',
    file: f('Islamic-Fataawa-Regarding-The-Muslim-Child.pdf'),
    title: "Islamic Fataawa Regarding the Muslim Child, compiled by Yahya ibn Sa'eed Aale Shalwaan (Invitation to Islam, 2007)",
    section: 'family',
    ocr: true,
    pages: [17, 238],
    header: [/^Isl?aa?mic Fataawa Regarding the Muslim Child$/i],
    question: /^[_~—\-.\s]*Q[\s.,]*[\dSIlOo]{1,3}\s*[:;.]\s*[.\-—_ ]*/,
    answer: /^[_~—\-.\s]*The answer\s*[:;.]?\s*[—\-._ ]*/i,
    attribution: /^[~_\-\s‘'’.,|]*(?:Sh[a-z]{2,4}kh)\s+((?:(?!states|said|says|mentioned)[^:]){3,45}?)\.?\s*[|—\-_ ]*$|^[~_\-\s‘'’.,|]*(The Permanent Committee)\.?.*$/,
    sourceLine: /^[~_\-\s]*[[{(]\s*([A-Z][^\]}]{3,80}?:\s*\d+\s*\/\s*\d+)\s*[\])}|]?\.?$/,
    chapter: /^Chapter\s*[A-Za-z]*\s*:?\s*()$/,
    symbols: [
      [/\b((?:Prophet|Messenger)(?: of Allaah)?|Prophet's|Muhammad)\s*\(\s*[9g]\s*\)/g, '$1 ﷺ'],
      [/\s*\(\s*8\s*\)/g, ''],
    ],
    chapterSections: [
      [/belief/i, ['aqeedah']],
      [/naming/i, ['family']],
      [/Aqeeqah|Ageeqah/i, ['sacrifice-oaths-vows']],
      [/purification/i, ['purification']],
      [/Prayer/i, ['prayer']],
      [/Zakaat/i, ['zakat']],
      [/fasting/i, ['fasting']],
      [/Hajj/i, ['hajj-and-umrah']],
      [/breast/i, ['marriage', 'family']],
      [/grievous|crimes/i, ['governance-and-jihad', 'family']],
      [/upbringing|education/i, ['family']],
      [/clothing/i, ['food-dress-and-lifestyle', 'women']],
      [/toys/i, ['food-dress-and-lifestyle']],
    ],
    rules: [[/\bnam(e|es|ing)\b/i, ['children-and-upbringing']]],
  },
  {
    slug: 'hajj-umrah',
    file: f('Islamic-Legal-Rulings-Related-To-Hajj-‘Umrah.pdf'),
    title: "Islaamic Legal Rulings Related to Hajj & 'Umrah",
    section: 'hajj-and-umrah',
    ocr: true,
    pages: [40, 232],
    looseFootnotes: true,
    splitLine: /^(.*\b(?:S[hb]ayk[hb]|Committee)\b.{3,60}?)\s+(\d{1,3}\.\s+[A-Z‘'].*)$/,
    question: /^Question\s*\d*\s*[:;.]\s*/,
    answer: /^Response\s*[:;.]\s*/,
    attribution: /^(Shaykh\s+(?:(?!asked|said|was|accompanied|passed|faced)[^.:;?]){4,60}|The Permanent Committee(?: for Isl?aa?mic Research and Verdicts)?)\s*[.;,]?\s*$/,
    chapter: /^Chapter\s+(?:One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Eleven|Twelve|Thirteen|Fourteen|Fifteen)\.?\s*()$/,
    chapterTopics: [
      [/Ihraam|Talbiy|Mawaa?qee?t|beware/i, ['ihram-and-miqat']],
      [/behalf/i, ['hajj-obligation']],
      [/Menses|bleeding/i, ['rites-of-hajj', 'menstruation-and-postnatal-bleeding']],
      [/Mina|Mitaa|Arafa|Muzdalif|Jamaraat|Stoning|Tawaaf|Sa.ee/i, ['rites-of-hajj']],
      [/Sacrifice/i, ['hajj-mistakes-and-expiations']],
      [/Mistakes|Innovation/i, ['hajj-mistakes-and-expiations']],
    ],
    // This scan reads the italic h as b.
    symbols: [
      [/\b(All|Ins?h?aa?.?All|Baara-?kAll|rahima-?hAll|rahima-?bAll|Subh?aa?nah?|Ta.?aala)aab(u?)\b/g, '$1aah$2'],
      [/\bAllaab\b/g, 'Allaah'],
      [/\bAllaabu\b/g, 'Allaahu'],
      [/\b‘alay[bh]e\b/g, '‘alayhe'],
      [/\bSub[bh]aana[bh]u\b/g, 'Subhaanahu'],
      [/\bS[hb]ayk[bh]\b/g, 'Shaykh'],
      [/\b(?:bajj|bagj|haji|hajji)\b/g, 'hajj'],
      [/\b(?:ibraam|#braam|ibram)\b/g, 'ihraam'],
      [/\b(Sunn|aay|‘umr|‘Umr|Ablus-Sunn|Talbiy|‘Araf|Muzdalif|Thaaniy|Makk|Madeen|Ka.?b)ab\b/g, '$1ah'],
      [/\bAblus\b/g, 'Ahlus'],
      [/\bTbn\b/g, 'Ibn'],
      [/\bbe\b(?= (?:said|says|is|was|should|must|would|will|has|had|did|does|performs|walks|worships))/g, 'he'],
    ],
  },  {
    slug: 'dawah',
    file: f('Islaamic-Legal-Rulings-Related-to-Dawah.pdf'),
    title: "Islaamic Legal Rulings Related to Da'wah",
    section: 'knowledge-and-dawah',
    ocr: true,
    pages: [50, 312],
    looseFootnotes: true,
    splitLine: /^(.*\b(?:S[hb]ayk[hb]|Committee)\b.{3,60}?)\s+(\d{1,3}\.\s+[A-Z‘'].*)$/,
    question: /^Question\s*\d*\s*[:;.]\s*/,
    answer: /^Response\s*[:;.]\s*/,
    attribution: /^(Shaykh\s+(?:(?!asked|said|was|accompanied|passed|faced)[^.:;?]){4,60}|The Permanent Committee(?: for Isl?aa?mic Research and Verdicts)?)\s*[.;,]?\s*$/,
    chapter: /^Chapter\s*\d{0,2}\s*()$/,
    chapterTopics: [
      [/Women/i, ['women']],
      [/Knowledge/i, ['seeking-knowledge']],
      [/Minorities/i, ['muslims-in-non-muslim-lands']],
      [/Non-Muslims|Converts/i, ['dealing-with-non-muslims']],
      [/Opposing|Groups|Sects/i, ['sects-and-groups']],
    ],
    chapterSections: [[/./, ['knowledge-and-dawah']]],
    // This scan reads the italic h as b.
    symbols: [
      [/\b(All|Ins?h?aa?.?All|Baara-?kAll|rahima-?hAll|rahima-?bAll|Subh?aa?nah?|Ta.?aala)aab(u?)\b/g, '$1aah$2'],
      [/\bAllaab\b/g, 'Allaah'],
      [/\bAllaabu\b/g, 'Allaahu'],
      [/\b‘alay[bh]e\b/g, '‘alayhe'],
      [/\bSub[bh]aana[bh]u\b/g, 'Subhaanahu'],
      [/\bS[hb]ayk[bh]\b/g, 'Shaykh'],
      [/\b(?:bajj|bagj|haji|hajji)\b/g, 'hajj'],
      [/\b(?:ibraam|#braam|ibram)\b/g, 'ihraam'],
      [/\b(Sunn|aay|‘umr|‘Umr|Ablus-Sunn|Talbiy|‘Araf|Muzdalif|Thaaniy|Makk|Madeen|Ka.?b)ab\b/g, '$1ah'],
      [/\bAblus\b/g, 'Ahlus'],
      [/\bTbn\b/g, 'Ibn'],
      [/\bbe\b(?= (?:said|says|is|was|should|must|would|will|has|had|did|does|performs|walks|worships))/g, 'he'],
    ],
  },
  {
    slug: 'tasweer',
    file: f('The-Islamic-Ruling-Concerning-Tasweer.pdf'),
    title: 'The Islamic Ruling Concerning Tasweer (Image-Making)',
    section: 'food-dress-and-lifestyle',
    ocr: true,
    pages: [165, 218],
    looseFootnotes: true,
    notesAreSources: false,
    header: [/^Saalih al-Uthaimeen”?\)?$/i, /^Ibn Baa?z$/i],
    question: /^Question\s*[:;.]\s*/,
    answer: /^(?:Answer|The ruling)\s*[:;.]\s*/,
    chapter: /^[A-E]\.\s+Islamic Legal Rulings,\s*(.+)$/,
    chapterScholars: [
      [/Uthaimeen|Saalih Al-?$/i, 'Shaykh Ibn ʿUthaymin'],
      [/Abdul-?.?Azeez|Abdullah/i, 'Imam Ibn Baz'],
      [/Fawzaan|Saalih Ibn F/i, 'Shaykh Salih al-Fawzan'],
      [/Senior Scholars/i, 'The Council of Senior Scholars'],
      [/Ibraa?hee?m/i, 'Shaykh Muhammad ibn Ibrahim Al ash-Shaykh'],
    ],
    rules: [[/./, ['images-and-photography']]],
  },
  {
    slug: 'women',
    file: f('Islamic-Fatawa-Regarding-Women.pdf'),
    title: 'Islamic Fatawa Regarding Women, compiled by Muhammad bin Abdul-Aziz al-Musnad, translated by Jamaal al-Din Zarabozo (Darussalam)',
    section: 'women',
    ocr: true,
    pages: [28, 387],
    looseFootnotes: true,
    notesAreSources: false,
    noteMark: /^(\d{1,3}|[!'])\s+(\S.*)$/,
    headerChapter: /^Questions (?:[Rr]elated to|(of a Miscellaneous Nature))\s*(.*?)[\s.:;|_\-—]*\d*$/,
    header: [/^\d{1,2}\.\s+Questions Related to/i, /^\([A-Za-z ]+\)\.?$/],
    question: /^Question\s*\d+\s*[:;.]\s*/,
    answer: /^Response\s*[:;.]\s*/,
    attribution: /^[‘'.,|\s]*(Shaikh (?:ibn|bin) (?:Baz|Jibreen|Jibrin|Uthaimin|Uthaimeen))\s*[.,;]?\s*[.,]?\s*$/i,
    // The printed ﷺ glyph, read by OCR as a few short scraps after the Prophet's name.
    symbols: [
      [/\b(Prophet|Messenger of Allah|Muhammad)\s*\((?:(?![a-z]{4})[^()]|\)(?=(?:(?![a-z]{4})[^()]){0,18}\)))*\)/g, '$1 ﷺ'],
      [/\b(Prophet|Messenger of Allah|Muhammad)\s*\(?\s*(?=[^\s]*\s*(?:[^\s]{0,4}\s+){0,4})((?:[(«»+!.?\-,;:'"]*(?:Le|Lo|Ll|Lil|Ui|ade|ate|ale|ati|ail|aU|Ley|ley|pl|pL|al|ais|aly|al\.|i|y|s|ot|Ls|LS|Lo»|lo|ole|aul|ul)[(«»+!.?\-,;:'")]*\s*){2,6})(?=[\s”"]|$)/g, '$1 ﷺ '],
      [/\s*\((?=[^()]{2,24}\))(?![^()]*\b[a-z]{4,}\b)[^()]*\b(?:ate|ale|aU|Ui|Lo|Ll|Lil|ati|ail|alll?)\b[^()]*\)/g, ' ﷺ'],
      [/ﷺ\s+(?=[”",.;:?])/g, 'ﷺ'],
    ],
    chapterTopics: [
      [/Menstruation/i, ['menstruation-and-postnatal-bleeding']],
      [/Waiting Period/i, ['iddah']],
      [/Oaths|Vows|Expiation/i, ['sacrifice-oaths-vows']],
      [/Spouses/i, ['rights-of-spouses']],
      [/Funerals/i, ['funerals']],
      [/Divorce/i, ['talaq']],
      [/Parents/i, ['parents-and-kinship']],
      [/Sacrifice/i, ['sacrifice-oaths-vows']],
      [/Supplications/i, ['adhkar-and-dua']],
      [/Crimes/i, ['governance-and-jihad']],
      [/Breast/i, ['family']],
    ],
    chapterSections: [
      [/Aqidah/i, ['aqeedah']],
      [/Prayer/i, ['prayer']],
      [/purification/i, ['purification']],
      [/Zakat/i, ['zakat']],
      [/Fasting/i, ['fasting']],
      [/Hajj/i, ['hajj-and-umrah']],
      [/Knowledge/i, ['knowledge-and-dawah']],
      [/Marriage/i, ['marriage']],
      [/Hijab|Dress|Adornment/i, ['women']],
    ],
  },
  {
    slug: 'incarcerated',
    implicitQuestions: true,
    file: f('Islamic-Rulings-for-Incarcerated-Muslims.pdf'),
    title: 'Islaamic Rulings for Incarcerated Muslims: Volume One, by various Ulamaa of Ahlis-Sunnah',
    section: 'muslims-in-prison',
    ocr: true,
    pages: [9, 97],
    looseFootnotes: true,
    notesAreSources: false,
    header: [/^Islaamic Rulings for Incarcerated Muslims/i, /^C[EBM]{1,2}M?\)$/],
    question: /^(?:[‘'"]?(?:O[FsSwou.,:]{0,3}|Q[Os:.,]{0,3}|OF)[»>.]?|-?\d{1,2}\))\s+(?=[A-Z‘'“"])/,
    answer: /^\S{0,4}\s*(?=Shaykh [^:]{3,60}? (?:responded|replied|answered|said)\s*:)/,
    answerScholar: /^(Shaykh [^:]{3,60}?) (?:responded|replied|answered|said)\s*:\s*/,
    chapter: /^CHAPTER\s*\d+\s*()$/,
    symbols: [[/\b(Prophet|Messenger(?: of Allaah)?)\s*(?:3%|#%|%|8%|&%|=)(?=[\s,.;:]|$)/g, '$1 ﷺ']],
  },
  {
    slug: 'sickness-medical',
    file: f('Guidelines-Fataawa-Related-to-Sickness-and-Medical-Practice-1.pdf'),
    title: 'Guidelines and Fataawa Related to Sickness and Medical Practice',
    section: 'medicine-and-health',
    ocr: true,
    pages: [53, 355],
    looseFootnotes: true,
    notesAreSources: false,
    noteMark: /^(\d{1,3}|[!'*>°»]{1,2}\d{0,2})\s+(\S.*)$/,
    header: [/^Guidelines and Fataawa Related to Sickness/i],
    question: /^Question\s*\d*\s*[:;.]\s*/,
    answer: /^Answer\s*[:;.]\s*/,
    attribution: /^\(\s*((?:The )?[Pp]ermanent Committee|(?:Committee|Board|Council) [Oo]f (?:Eminent|Senior) Scholars|Shaik?h? (?:[^—–,()\-]|-(?! ))+?)\s*(?:(?:\s[—\-–]\s?|,)\s*(?<src>[^()]{3,60}?))?\s*\.?\s*\)\.?$/,
    sourceLine: /^\((?!\s*(?:The )?(?:Shaik|[Pp]ermanent|Committee|Board|Council|Dr\.))\s*([A-Z][^()]{5,80}?)\s*\)\.?$/,
    breakAt: /^[A-Z][A-Z ’'?!,\-]{8,}$/,
    symbols: [[/\b(Prophet|Messenger(?: of Allaah)?|Muhammad)\s*[&#%@]+(?=[\s,.;:)]|$)/g, '$1 ﷺ']],
  },
  // Each volume opens with a title page, the publisher's note and the contents.
  ...([[1, 17], [2, 18], [3, 20], [4, 22], [5, 20], [6, 20], [7, 16], [8, 20]] as const).map(
    ([vol, first]): Book => ({
      slug: `fatawa-islamiyah-${vol}`,
      file: f(`Fatawa Islamiyyah/Fatawa-Islamiyah-Islamic-Verdicts-Vol.-${vol}.pdf`),
      title: 'Fatawa Islamiyah (Islamic Verdicts), compiled by Muhammad bin ʿAbdul-ʿAziz al-Musnad (Darussalam)',
      volume: vol,
      pages: [first, 9999],
      contentsPages: [3, first - 1],
      section: 'fiqh',
      ocr: true,
      signedBlocks: true,
      noteMark: /^[\[(]?(\d{1,2})[\])}|]\s*(\S.*)$/,
      answerIcon: /^A:\s+(?=\d)|(?:^A:|^\\?\)[,.]?|(?:^|(?<=[?.”"’)]\s))(?:[“"*4¥'‘]{0,2}[Gg4][\\),}\]|M]{1,2}[,.]?|4?a\)[,.]?|o?ny|=,))\s+(?=[A-Z‘'“"(])/,
      questionIcon: /^(?:Q:\s+(?=\d)|(?:[“"*4¥'‘]?[AfQ4@][\\),}\]|]{1,2}[,.]?|Q:?)\s+(?=[A-Z‘'“"(]))/,
      looseFootnotes: true,
      notesAreSources: false,
      // A source in square brackets under some fatwas.
      header: [/^.{0,12}Fatawa Islamiyah.{0,6}$/i],
      headerChapter: /^(?!Contents|Fatawa Islamiyah)(['‘’]?[A-Z][A-Za-z’'‘ ,&\-]{3,48}?)\s*[_\-—.;:|]*\s*\d{1,3}$/,
      question: /^\0/,
      answer: /^\0/,
      attribution: /^[\s.:_,;|‘'"]*(?:Ash-?\s?Shaykh\s+|Shaikh\s+)?(The Chairman ['‘]?Abdullah bin Humaid\b.*|Ibn [‘'“"]{0,2}Uthai?m(?:ee|i)n|Muhammad (?:bin )?As-Salih Al-['‘]?Uthai?m(?:ee|i)n|Ibn Baa?z|['‘]?Abdul-['‘]?Aziz (?:bin ['‘]?Abdullah )?bin Baz|Ibn Jibree?n|The\.? Permanent:? Committee(?: for [A-Za-z ]{0,50})?|The Senior Scholars Board|(?:The )?(?:Council|Board) of (?:the )?Senior Scholars|Shaykh (?:(?!\b(?:may|to|give|asked|said|was|is|the|us|[Cc]larifies|[Aa]ddresses)\b)[^,—]){4,60}|Ibn Taymiyyah|Al-?Albani|Al-?Fawzan|(?:Shaykh )?Salih Al-Fawzan|Muhammad bin Ibraa?hee?m)\s*[.,]?$/,
      symbols: [[/\b(Prophet|Messenger(?: of Allah)?|Muhammad)\s*(?:[#2&%@]{1,2}[¢g]?|#%|3%|&%|#¢|3g)(?=[\s,.;:)”"]|$)/g, '$1 ﷺ']],
      chapterSections: FI_SECTIONS,
      // Vol. 5: a resolution printed under the banner "One of the Resolutions of the Fiqh Academy", with no signature.
      // Vol. 6: an unsigned Fiqh Council resolution in the Book of Oaths.
      headingScholars: [
        [/^The Ruling on the Marriage of a Disbeliever to a Muslim Woman and the Marriage of a Muslim Man to a Disbelieving Woman$/i, 'The Islamic Fiqh Council'],
        [/^Resolutions of the Fiqh Council on Placing the Hand on the Tawrah/i, 'The Islamic Fiqh Council'],
        // Vol. 6: the answer quotes the Mufti's reply in full; the book signs nothing after it.
        [/^The Islamic Method of Slaughtering Animals$/i, 'Shaykh Muhammad ibn Ibrahim Al ash-Shaykh'],
        // Vol. 6: unsigned in the book.
        [/^The Ruling on Eating Stolen Food$/i, null],
        // Vol. 8: a journalism seminar answered by Ibn Baz; its questions run on to the last one and the book signs none of them.
        [/^'Abdul-'Aziz bin Baz Addresses Students/i, 'Imam Ibn Baz'],
        [/^What is the ruling of using a pseudonym/i, 'Imam Ibn Baz'],
        // Vol. 8: Ibn Baz's statement on television, unsigned; the next question goes to Ibn 'Uthaimin.
        [/^The Islamic Ruling on Television$/i, 'Imam Ibn Baz'],
        // Vol. 8: the answer to the "'Abdul-Qawi" question carries no signature of its own.
        [/^'Abdul-Qawi$/i, null],
      ],
    }),
  ),
  {
    slug: 'muslim-minorities',
    file: f('Muslim-Minorities-Fatawa-Regarding-Muslims-Living-as-Minorities-Sh.-Ibn-Baz-Sh.-al-‘Uthaymeen.pdf'),
    title: 'Muslim Minorities: Fatawa Regarding Muslims Living as Minorities',
    section: 'manners-and-society',
    ocr: true,
    pages: [6, 44],
    scholar: 'Imam Ibn Baz',
    looseFootnotes: true,
    question: /^Question\s*\d{1,3}\s*[:;.]\s*/,
    answer: /^Answer\s*\d{1,3}\s*[:;.]\s*/,
  },
  {
    slug: 'muslim-minorities-uthaymin',
    file: f('Muslim-Minorities-Fatawa-Regarding-Muslims-Living-as-Minorities-Sh.-Ibn-Baz-Sh.-al-‘Uthaymeen.pdf'),
    title: 'Muslim Minorities: Fatawa Regarding Muslims Living as Minorities',
    section: 'manners-and-society',
    ocr: true,
    pages: [45, 9999],
    scholar: 'Shaykh Ibn ʿUthaymin',
    looseFootnotes: true,
    question: /^Question\s*\d{1,3}\s*[:;.]\s*/,
    answer: /^Answer\s*\d{1,3}\s*[:;.]\s*/,
  },
  {
    slug: 'traveler',
    file: f('Rulings-Related-To-The-Traveler-Sh.-Abdul-Azeez-Ibn-Baaz.pdf'),
    title: 'Rulings Related to the Traveler',
    section: 'fiqh',
    ocr: true,
    pages: [14, 97],
    looseFootnotes: true,
    scholar: 'Imam Ibn Baz',
    header: [/^Rulings for the T\s?ra\s?v\s?e\s?ler$/i, /^Shaykh .Abdul-.Azeez ibn Baaz\s+Page\s+\d+$/i],
    trailingHeadings: true,
    question: /^Question\s*[:;.]\s*/,
    answer: /^Answer\s*[:;.]\s*/,
    rules: [
      [/\b(shorten|combin|qasr|jam.)/i, ['travel-and-sickness-prayer']],
      [/\bfast/i, ['who-must-fast']],
    ],
  },
  {
    slug: 'sick-muslim',
    file: f('Rulings-of-the-Sick-Muslim-Sh.-Abdul-Aziz-bin-Baaz-1.pdf'),
    title: 'Rulings of the Sick Muslim regarding the Purification, Prayer and the Fast',
    section: 'fiqh',
    ocr: true,
    pages: [25, 79],
    pageOffset: 2,
    looseFootnotes: true,
    scholar: 'Imam Ibn Baz',
    header: [/^Rulings of the Sick Muslim\W*$/i],
    // The scan reads the marks loosely: "Q. 5:" as "0.5:", "025:" or "Q6:", and "A. 9:" as "4.9:" or "A.l4:".
    trailingHeadings: true,
    question: /^(?:Q|\(L|0|O)\s?[.,]?\s?\d{1,2}\s*[:;.]?\s+(?=[A-Z‘'“"])/,
    answer: /^(?:A\s?[.,]?\s?[\dlOI?}]{1,2}|A[}\]]|4\.\d{1,2}(?=:))\s*[:;.]?\s+(?=[A-Z‘'“"])/,
    // The book's own lectures sit between the sets of verdicts; only the questions and answers are fatwas.
    stop: /^(?:The Ruling of the Sick Regarding|The Characteristics? of the|A Brief Biography)/i,
    rules: [
      [/\b(salat|prayer|pray)/i, ['travel-and-sickness-prayer']],
      [/\b(fast|ramadan|ramadhan)/i, ['who-must-fast']],
      [/\b(tayam+um)/i, ['ghusl-and-tayammum']],
    ],
  },
  {
    slug: 'christmas-new-year',
    file: f('The-Ruling-on-Celebrating-Christmas-and-New-Years-Abdul-Aziz-al-Rayyis.pdf'),
    title: "The Ruling on Celebrating Christmas and New Year's",
    section: 'aqeedah',
    pages: [1, 9999],
    scholar: 'Shaykh ʿAbd al-ʿAziz ar-Rayyis',
    question: /^The Question\s*:\s*/,
    answer: /^It is said in answer to this question\s*:\s*/,
    rules: [[/christmas|new year/i, ['dealing-with-non-muslims']]],
    stop: /^Translated by Ab/,
  },
]

// Biographies of scholars printed in the books, for the scholar pages.
export type Bio = { scholar: string; book: string; pages: [number, number]; start: RegExp; end?: RegExp; drop?: RegExp; credit: string }

export const BIOS: Bio[] = [
  {
    scholar: 'Shaykh al-Albani',
    book: 'albani-asaalah',
    pages: [6, 9],
    start: /^A BRIEF BIOGRAPHY OF IMAAM AL-ALBAANEE/,
    end: /^PART OF THE SHAIKH'S LAST WILL/,
    credit:
      "From the biography by Shaykh 'Ali Hasan al-Halabi, translated in Fataawaa of Shaikh Al-Albaanee (Al-Asaalah Magazine, Issues 1–21) by Isma'eel Alarcon.",
  },


  {
    scholar: 'Shaykh Muhammad ibn Ibrahim Al ash-Shaykh',
    book: 'tasweer',
    pages: [257, 258],
    start: /^Shaikh Muhammad ibn Ibraaheem Aali Shaikh$/,
    end: /^APPENDIX D/,
    drop: /^\*\S*\s*[A-Z][a-z]+:/,
    credit: "From \"A Biographical Sketch of Some of the Scholars Who Contributed Essays\" in The Islamic Ruling Concerning Tasweer (Image-Making), Appendix C.",
  },
  {
    scholar: 'Imam Ibn Baz',
    book: 'dawah',
    pages: [18, 20],
    start: /^Shaykh ‘Abdul-’Azeez ibn ‘Abdullaah ibn Baaz$/,
    end: /^Biography of|official website|^Chapter\b/,
    credit: "From the Scholars' Biographies in Islaamic Legal Rulings Related to Da'wah.",
  },
  {
    scholar: 'Shaykh Ibn ʿUthaymin',
    book: 'dawah',
    pages: [23, 25],
    start: /^Shaykh Muhammad ibn Saalih al-.Uthaymeen/,
    end: /^Biography of|official website|^Chapter\b/,
    credit: "From the Scholars' Biographies in Islaamic Legal Rulings Related to Da'wah.",
  },
  {
    scholar: 'Shaykh Muqbil al-Wadiʿi',
    book: 'dawah',
    pages: [25, 40],
    start: /^Shaykh Mu[gq]p?bil ibn Haadee al-Waadi/,
    end: /^Biography of|official website|^Chapter\b/,
    credit: "From the Scholars' Biographies in Islaamic Legal Rulings Related to Da'wah.",
  },
  {
    scholar: 'Shaykh Ahmad an-Najmi',
    book: 'dawah',
    pages: [40, 47],
    start: /^Shaykh Ahmad ibn Yahyaa an-Najmee/,
    end: /^Biography of|official website|^Chapter\b/,
    credit: "From the Scholars' Biographies in Islaamic Legal Rulings Related to Da'wah.",
  },
  {
    scholar: 'Shaykh Salih al-Fawzan',
    book: 'dawah',
    pages: [47, 51],
    start: /^Shaykh Dr\. Saalih ibn Fowzaan al-Fowzaan/,
    end: /^Biography of|official website|^Chapter\b/,
    credit: "From the Scholars' Biographies in Islaamic Legal Rulings Related to Da'wah.",
  },
  {
    scholar: 'Shaykh Ibn Jibrin',
    book: 'hajj-umrah',
    pages: [33, 35],
    start: /^Shaykh Dr\. ‘Abdullaah ibn ‘Abdur-Rahmaan Jibreen/,
    end: /^Biography of|official website|^Chapter\b/,
    credit: "From the Scholars' Biographies in Islaamic Legal Rulings Related to Hajj & 'Umrah.",
  },
  {
    scholar: 'Shaykh ʿAbd al-ʿAziz Al ash-Shaykh',
    book: 'hajj-umrah',
    pages: [35, 37],
    start: /^Shaykh ‘Abdul-’Azeez ibn ‘Abdullaah Aal ash-Shaykh/,
    end: /^Biography of|official website|^Chapter\b/,
    credit: "From the Scholars' Biographies in Islaamic Legal Rulings Related to Hajj & 'Umrah.",
  },
]
