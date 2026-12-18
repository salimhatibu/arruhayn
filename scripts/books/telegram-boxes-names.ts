// Fatawa Boxes posts spell the same Yemeni shaykhs many ways ("Abee Abdillaah Faysal Al-Hashidee", "Abu Abdillaah Faysal Al-Hashidee"):
// one name per shaykh, so each gets one scholar page. Run after telegram-uncited.ts for telegram-fatawa-boxes.
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { Extracted } from './extract'
import { IMPORTS } from './pages'
import { readExport } from './telegram-common'

const file = path.join(IMPORTS, 'extracted', 'telegram-fatawa-boxes.json')
const MAP: [RegExp, string][] = [
  [/ibnbaz|binbaz|ibnbaaz|binbaaz|abdulazeezibnbaz/, 'Imam Ibn Baz'],
  [/fawz/, 'Shaykh Salih al-Fawzan'],
  [/uthaym|uthaim|uthaymeen/, 'Shaykh Ibn ʿUthaymin'],
  [/madkhal/, 'Shaykh Zayd al-Madkhali'],
  [/jazair|jazaair|jazaʾir|jaza.?ir/, 'Shaykh Yusuf al-Jazaʾiri'],
  [/hashid/, 'Shaykh Faysal al-Hashidi'],
  [/bajamal/, 'Shaykh Muhammad Ba Jamal'],
  [/ansi/, 'Shaykh Muhammad al-ʿAnsi'],
  [/abdulghani|abdulghani|abdalghani|ʿabdalghani/, 'Shaykh ʿAbd al-Ghani al-ʿUmari'],
  [/zoukor|zukar|zoukry|zuʿkar|zukor/, 'Shaykh ʿAbd al-Hamid az-Zuʿkari'],
  [/qadasi|qadasee/, 'Shaykh Fath al-Qadasi'],
  [/masqar|masaqr|masqee/, 'Shaykh Adnan al-Masqari'],
  [/maj[ie]+d[ie]/, 'Shaykh Muhammad al-Majidi'],
  [/hadram/, 'Shaykh Khalid ibn ʿAmud al-Hadrami'],
  [/hilal|hill/, 'Shaykh Salim al-Hilali'],
  [/shar.?abee|sha.?rabee|sharab/, 'Shaykh Najib ash-Shaʿrabi'],
  [/jazaa?.?r|jaza.?ir/, 'Shaykh Yusuf al-Jazaʾiri'],
  [/yahyaibnali/, 'Shaykh Yahya al-Hajuri'],
  [/abdulkareem/, 'Shaykh ʿAbd al-Karim al-Hajuri'],
  [/ahmad.*omar|ahmad.*umar|omar.*ahmad/, 'Shaykh Ahmad al-ʿUmari'],
  [/rajih/, 'Shaykh ʿAbd al-ʿAziz ar-Rajihi'],
  [/muntasir/, 'Shaykh Muhsin al-Muntasir ad-Dhaliʿi'],
  [/maghlaf/, 'Shaykh Abu Zayd Muʿafa al-Maghlafi'],
  [/hubaysh/, 'Shaykh Radman al-Hubayshi'],
]
const fatwas = JSON.parse(readFileSync(file, 'utf8')) as Extracted[]
const posts = new Map(readExport('/home/kali/Documents/Fatawa/Telegram Desktop/1/result.json').map((p) => [p.id, p.text]))
// By hand: the post gives no "Answered by" header.
const BY_HAND: Record<number, string | null> = {
  111: 'Imam Ibn Baz', // ends "[Majmūʿ Fatāwā Ibn Bāz]"
  457: 'Shaykh Fath al-Qadasi', // the answer opens with his name
  95: null, // unattributed
  575: null, // unattributed
  480: null, // several questions and answers tangled in one post
}
const TRAILER = /^(?:https?:\/\/\S+|@\w+|Follow(?:ing)?\b.*(?:source|link).*|(?:Follow )?Link\b.*source.*|Audio source.*)$/i
const kept: Extracted[] = []
for (const f of fatwas) {
  const id = Number(f.key.split(':')[1])
  if (id in BY_HAND) {
    if (BY_HAND[id] === null) continue
    f.scholar = BY_HAND[id]
  } else {
    // The header names the answerer; a name inside the answer is usually a quoted scholar.
    const raw = posts.get(id)?.match(/Answered by[ \t]*:?\s*([^\n:]{3,140}?)\s*(?::|\n)/i)?.[1] ?? ''
    const name = raw.replace(/^Ash-/i, '').replace(/\s+/g, ' ').trim()
    const compact = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-zʿ]/g, '')
    const hit = MAP.find(([re]) => re.test(compact))
    if (hit) f.scholar = hit[1]
    else if (name) f.scholar = name.replace(/^Sh\w*kh\s+/i, 'Shaykh ').replace(/\bAbee\b/g, 'Abu').replace(/- /g, '-').replace(/\s+/g, ' ').trim()
  }
  const GREET = /^(?:‹AR›)?\s*(?:و\s*)?(?:السلام عليكم|عليكم السلام|Assalaamu? ?'?alaikum|Wa ?'?alaikum|And peace, mercy)[^\n]{0,90}$/i
  while (f.question.length > 1 && GREET.test(f.question[0].trim())) f.question.shift()
  while (f.answer.length > 1 && GREET.test(f.answer[0].trim())) f.answer.shift()
  while (f.answer.length > 1 && /^(?:‹AR›)?\s*(?:و\s*)?عليكم السلام[^\n]{0,40}$/.test(f.answer[0].trim())) f.answer.shift()
  while (f.answer.length > 1 && TRAILER.test(f.answer.at(-1)!.trim())) f.answer.pop()
  f.answer = f.answer.map((a) => a.replace(/\s*https?:\/\/t\.me\/EngFatawaboxes\S*/g, '').trim()).filter(Boolean)
  kept.push(f)
}
fatwas.splice(0, fatwas.length, ...kept)
writeFileSync(file, JSON.stringify(fatwas, null, 2))
const by = new Map<string, number>()
for (const f of fatwas) by.set(f.scholar!, (by.get(f.scholar!) ?? 0) + 1)
console.log([...by].sort((a, b) => b[1] - a[1]).map(([n, c]) => `${c} ${n}`).join('\n'))
