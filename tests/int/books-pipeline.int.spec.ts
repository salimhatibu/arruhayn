import { describe, expect, it } from 'vitest'

import { checkBook, checkFatwa, setAside, verseText } from '../../scripts/books/check'
import { applyCorrections } from '../../scripts/books/corrections'
import { changedFields, decide, fromLexical, toDoc, toLexical } from '../../scripts/books/doc'
import type { Extracted } from '../../scripts/books/extract'
import { assignKeys } from '../../scripts/books/keys'
import { diffWords } from '../../scripts/books/report'

// Every text here is made up for the test: the books themselves are not in the repository.
const quran = { '112:1': 'قُلْ هُوَ اللَّهُ أَحَدٌ', '112:2': 'اللَّهُ الصَّمَدُ' }
const fatwa = (over: Partial<Extracted> = {}): Extracted => ({
  key: 'test:1',
  book: 'test',
  bookTitle: 'A Test Book',
  page: '12',
  title: 'Wiping over socks',
  question: ['Is it allowed to wipe over socks while travelling in winter?'],
  answer: ['Yes, it is allowed for the traveller for three days and nights, and for the resident for one day.'],
  scholar: 'Shaykh Test',
  sources: ['Test Collection, 4/20'],
  chapter: '',
  topics: ['purification'],
  ...over,
})
const rules = (over: Partial<Extracted>, level = 'hold') => checkFatwa(fatwa(over), quran).filter((f) => f.level === level).map((f) => f.rule)

describe('the check before publishing', () => {
  it('passes a clean fatwa, with diacritics, brackets, verses and Arabic', () => {
    expect(
      checkFatwa(
        fatwa({
          title: 'Zakāh and the Ḥadīth of Abū Dāwūd',
          answer: ['The Prophet ﷺ said:', '‹AR›«نَعَمْ»', '«Yes.» [Abu Dawood | 1/20]', '‹AYAH›112:1-2›هُوَ اللَّهُ أَحَدٌ ۝ اللَّهُ الصَّمَدُ', '{He is Allah, One.} So wear the hijaab [and be modest].'],
        }),
        quran,
      ),
    ).toEqual([])
  })

  it.each([
    ['code', 'It is allowed.⟦159,300,361,485,977,81,89⟧ And Allah knows best.'],
    ['code', 'He said: 4 ‹A›59,300,379,690,931,104 “Take care.”'],
    ['code', '@@BOT_9_9_1'],
    ['picture in place of text', '‹IMG›6,72,72,422,436,23'],
    ['misread ﷺ', 'The Prophet 3% said that it is allowed.'],
    ['misread ﷺ', 'The Messenger of Allaah # said that it is allowed.'],
    ['h read as b', 'He performed ‘umrab and then left.'],
    ['h read as b', 'The Noble Quraan - Soorab al-Israa'],
    ['scrambled text', 'He said, ((^Japl ^^3 p-liol wL*j l)IS" and then left.'],
    ['unreadable character', 'The Prophet \uF072 said that it is allowed.'],
    ['verse differs from the Qur’an', '‹AYAH›112:1›قُلْ هُوَ اللَّهُ وَاحِدٌ'],
    ['no such verse', '‹AYAH›115:1›قُلْ هُوَ اللَّهُ أَحَدٌ'],
  ])('holds back: %s', (rule, answer) => {
    expect(rules({ answer: [answer] })).toContain(rule)
  })

  it('holds back a fatwa with a part missing', () => {
    expect(rules({ question: [] })).toContain('no question')
    expect(rules({ answer: [' '] })).toContain('no answer')
    expect(rules({ scholar: null })).toEqual(['no scholar'])
  })

  it('holds back a second copy of the same fatwa and a key used twice', () => {
    expect(checkBook([fatwa(), fatwa({ key: 'test:2' })], quran).map((f) => [f.key, f.rule])).toEqual([['test:2', 'same as another fatwa']])
    expect(checkBook([fatwa(), fatwa({ question: ['Another?'], answer: ['No.'] })], quran).map((f) => f.rule)).toEqual(['key used twice'])
  })

  it('points out, without holding back, what may be damage', () => {
    expect(rules({ answer: ['It is allowed ina journey.'] }, 'look')).toContain('joined words')
    expect(rules({ answer: ['He said this and', 'then he left.'] }, 'look')).toContain('sentence broken between paragraphs')
  })

  it('lets through what was settled from the page, until the text changes', () => {
    const odd = checkFatwa(fatwa({ answer: ['‹AYAH›112:1›قُلْ هُوَ أَحَدٌ'] }), quran)
    const accepted = [{ ...odd[0], note: 'printed so' }]
    expect(setAside(odd, accepted)).toMatchObject({ findings: [], used: accepted })
    expect(setAside(checkFatwa(fatwa({ answer: ['‹AYAH›112:1›قُلْ أَحَدٌ'] }), quran), accepted).findings).toHaveLength(1)
  })

  it('accepts either spelling of a word in a verse', () => {
    expect(verseText('1:1', { '1:1': 'تَقْرَبُوا الزِّنَا' })).toEqual(verseText('1:1', { '1:1': 'تَقْرَبُوا الزِّنَىٰ' }))
  })
})

describe('permanent keys', () => {
  const texts = [
    'May a traveller combine the noon and afternoon prayers when the bus does not stop?',
    'What is the ruling on paying charity to a brother who is in debt and has no work?',
    'Does sleeping while sitting on a chair break the ablution of an old man?',
  ]
  const old = texts.map((q, i) => fatwa({ key: `test:${i + 1}`, question: [q], answer: [`Answer number ${'one two three'.split(' ')[i]}: ${q.split(' ').reverse().join(' ')}`], page: String(10 + i) }))

  it('follows the text when a fatwa is found or lost earlier in the book', () => {
    const fresh = fatwa({ question: ['Who should lead the funeral prayer in a small village?'], answer: ['The one appointed as imam there.'] })
    const next = [fresh, old[1], old[2]].map((f, i) => ({ ...f, key: `test:${i + 1}` }))
    const m = assignKeys('test', old, next)
    expect(m.fatwas.map((f) => f.key)).toEqual(['test:4', 'test:2', 'test:3'])
    expect(m.added).toEqual(['test:4'])
    expect(m.missing).toEqual(['test:1'])
  })

  it('recognises a fatwa through OCR damage', () => {
    const clean = { ...old[1], question: [old[1].question[0].replace('charity', 'cbarity').replace('brother', 'brotber')] }
    expect(assignKeys('test', old, [clean]).fatwas[0].key).toBe('test:2')
  })

  it('never uses a retired number again', () => {
    const m = assignKeys('test', [...old, { ...fatwa({ key: 'test:9' }), retired: true }], [fatwa({ question: ['Something entirely different about trade?'], answer: ['It is allowed if both agree on the price.'] })])
    expect(m.added).toEqual(['test:10'])
  })

  it('does not guess between twins', () => {
    const twins = [fatwa({ key: 'test:1' }), fatwa({ key: 'test:2' })]
    expect(assignKeys('test', twins, [fatwa()]).unsure.size).toBe(1)
  })
})

describe('what staff changed stays', () => {
  const base = toDoc(fatwa())
  const next = toDoc(fatwa({ title: 'Wiping over the socks', answer: ['Yes, it is allowed.'] }))

  it('updates what staff did not touch and keeps what they did', () => {
    expect(decide(base, base, next, false)).toEqual({ write: ['title', 'answer'], kept: [] })
    expect(decide(base, { ...base, title: 'Socks in winter' }, next, false)).toEqual({ write: ['answer'], kept: ['title'] })
  })
  it('never changes a reviewed fatwa, or one with no record of what was published', () => {
    expect(decide(base, base, next, true)).toEqual({ write: [], kept: ['title', 'answer'], why: 'reviewed' })
    expect(decide(undefined, base, next, false)).toEqual({ write: [], kept: ['title', 'answer'], why: 'no record' })
  })
  it('does nothing when the site is already right', () => {
    expect(decide(undefined, next, next, true)).toEqual({ write: [], kept: [] })
  })
})

describe('to the site and back', () => {
  it('reads back exactly what was written', () => {
    const answer = ['Plain.', '‹AR›«نَعَمْ»', '‹AYAH›112:1›قُلْ هُوَ اللَّهُ أَحَدٌ', '‹F›And in summer?']
    expect(fromLexical(toLexical(answer))).toEqual(answer)
  })
  it('notices formatting added by staff', () => {
    const doc = toLexical(['One word'])
    doc.root.children[0].children = [{ ...doc.root.children[0].children[0], text: 'One ' }, { ...doc.root.children[0].children[0], text: 'word', format: 1 }]
    const d = toDoc(fatwa({ answer: ['One word'] }))
    expect(changedFields(d, { ...d, answer: fromLexical(doc) })).toEqual(['answer'])
  })
})

describe('corrections by hand', () => {
  it('applies one, leaves one already made, and reports one that finds nothing', () => {
    const f = fatwa({ answer: ['First.', 'Second, wrnog.', 'Third.'] })
    const r = applyCorrections([f], [
      { key: 'test:1', field: 'answer', from: ['Second, wrnog.'], to: ['Second,', 'right.'] },
      { key: 'test:1', field: 'title', from: ['Old title'], to: [f.title] },
      { key: 'test:1', field: 'answer', from: ['Not there'], to: ['Anything'] },
    ])
    expect(r.fatwas[0].answer).toEqual(['First.', 'Second,', 'right.', 'Third.'])
    expect(r.applied).toBe(1)
    expect(r.unused.map((c) => c.from[0])).toEqual(['Not there'])
    expect(f.answer).toHaveLength(3)
  })
  it('does not add a paragraph twice', () => {
    const add = [{ key: 'test:1', field: 'answer' as const, from: ['First.'], to: ['First.', 'Added.'] }]
    const once = applyCorrections([fatwa({ answer: ['First.', 'Last.'] })], add).fatwas
    expect(applyCorrections(once, add)).toMatchObject({ applied: 0, unused: [], fatwas: [{ answer: ['First.', 'Added.', 'Last.'] }] })
  })
})

it('marks only the words that differ, and escapes the text', () => {
  expect(diffWords('He went ina car <b>', 'He went in a car <b>')).toEqual(['He went <del>ina </del>car &lt;b&gt;', 'He went <ins>in </ins><ins>a </ins>car &lt;b&gt;'])
})
