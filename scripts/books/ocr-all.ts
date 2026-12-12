// Runs OCR over every scanned book in the books folder ahead of extraction (it takes a while; the
// text is cached under imports/ocr/, so this only has to run once).
//
//   pnpm exec tsx scripts/books/ocr-all.ts
import { readdirSync, statSync } from 'node:fs'
import path from 'node:path'

import { BOOKS_DIR } from './books'
import { hasUsableText, readPages } from './pages'

const FORCE_OCR = [/Incarcerated/i] // the text layer is spaced out letter by letter
const SKIP = [/Treatise-On-Hijab/i, /Bringing-Children/i, /Rulings-Pertaining-to-Muslim-Women/i] // read from their text layer, or not fatwas

const files: string[] = []
const walk = (dir: string) => {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f)
    if (statSync(p).isDirectory()) walk(p)
    else if (f.toLowerCase().endsWith('.pdf')) files.push(p)
  }
}
walk(BOOKS_DIR)

export const slugFor = (file: string) =>
  path
    .basename(file, '.pdf')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

const scanned = files.filter((f) => !SKIP.some((r) => r.test(f))).filter((f) => FORCE_OCR.some((r) => r.test(f)) || !hasUsableText(f)).sort((a, b) => statSync(a).size - statSync(b).size)
console.log(`${scanned.length} scanned books`)
for (const file of scanned) {
  const started = Date.now()
  await readPages(file, slugFor(file), {
    ocr: true,
    onProgress: (d, t) => {
      if (d % 50 === 0 || d === t) console.log(`${slugFor(file)}: ${d}/${t}`)
    },
  })
  console.log(`done ${slugFor(file)} in ${Math.round((Date.now() - started) / 60000)} min`)
}
