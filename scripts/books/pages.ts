// Reads a book PDF page by page. Books with a text layer are read directly; scanned books are read
// with OCR (tesseract), and the OCR text is cached under imports/ocr/ so it only runs once.
import { execFile, execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
export const IMPORTS = path.resolve(process.cwd(), 'imports')
// Where the stages keep the fatwas they are working on. What is on the site is kept apart, in imports/published.
export const EXTRACTED = path.resolve(process.env.BOOKS_DIR ?? path.join(IMPORTS, 'staged'))

export function pageCount(pdf: string): number {
  const info = execFileSync('pdfinfo', [pdf], { encoding: 'utf8' })
  return Number(info.match(/^Pages:\s+(\d+)/m)?.[1] ?? 0)
}

const unescape = (t: string) =>
  t
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&')

function textLayer(pdf: string): string[] {
  const html = execFileSync('pdftotext', ['-enc', 'UTF-8', '-bbox-layout', pdf, '-'], { encoding: 'utf8', maxBuffer: 1 << 30 })
  return html
    .split(/<page\b/)
    .slice(1)
    .map((page, i) =>
      [...page.matchAll(/<line xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([\s\S]*?)<\/line>/g)]
        .map((m) => {
          const text = [...m[5].matchAll(/<word[^>]*>([\s\S]*?)<\/word>/g)].map((w) => unescape(w[1])).join(' ')
          const [x0, y0, x1, y1] = [m[1], m[2], m[3], m[4]].map(Number)
          return text + boxTag(i + 1, 72, x0, y0, x1 - x0, y1 - y0)
        })
        .join('\n'),
    )
}

// A text layer is usable when most pages have real words, not letter-by-letter spacing.
export function hasUsableText(pdf: string): boolean {
  const pages = textLayer(pdf).map((p) => p.replace(/⟦[^⟧]*⟧/g, ''))
  const words = pages.join(' ').match(/[A-Za-z]{3,}/g)?.length ?? 0
  const singles = pages.join(' ').match(/\b[A-Za-z]\b/g)?.length ?? 0
  return words > pages.length * 40 && singles < words * 0.5
}

// Each line read from a page carries where it sits, so passages that can't be read as text (Arabic
// in an English book) can be cut out of the page as images: "text⟦page,dpi,x,y,w,h⟧".
// OCR lines also carry tesseract's average confidence (0–100): Arabic read as English scores low.
export const boxTag = (page: number, dpi: number, x: number, y: number, w: number, h: number, conf?: number) =>
  `⟦${page},${dpi},${Math.round(x)},${Math.round(y)},${Math.round(w)},${Math.round(h)}${conf === undefined ? '' : `,${Math.round(conf)}`}⟧`

const OCR_DPI = 300

async function ocrPage(pdf: string, page: number, cacheFile: string): Promise<string> {
  if (!existsSync(cacheFile)) {
    const base = `${cacheFile}.img`
    await run('pdftoppm', ['-r', String(OCR_DPI), '-gray', '-f', String(page), '-l', String(page), '-singlefile', '-png', pdf, base])
    // One thread each: the pages already run in parallel.
    const { stdout } = await run('tesseract', [`${base}.png`, '-', '-l', 'eng', '--psm', '4', 'tsv'], { maxBuffer: 1 << 26, env: { ...process.env, OMP_THREAD_LIMIT: '1' } })
    writeFileSync(cacheFile, stdout)
    execFileSync('rm', ['-f', `${base}.png`])
  }
  // Tesseract's TSV lists words with their line and box; put the lines back together.
  const lines = new Map<string, { words: string[]; confs: number[]; x0: number; y0: number; x1: number; y1: number }>()
  for (const row of readFileSync(cacheFile, 'utf8').split('\n').slice(1)) {
    const c = row.split('\t')
    if (c.length < 12 || c[0] !== '5' || !c[11]?.trim()) continue
    const key = `${c[2]}.${c[3]}.${c[4]}`
    const [x, y, w, h] = [Number(c[6]), Number(c[7]), Number(c[8]), Number(c[9])]
    const l = lines.get(key) ?? { words: [], confs: [], x0: x, y0: y, x1: x + w, y1: y + h }
    l.words.push(c[11])
    l.confs.push(Number(c[10]))
    l.x0 = Math.min(l.x0, x)
    l.y0 = Math.min(l.y0, y)
    l.x1 = Math.max(l.x1, x + w)
    l.y1 = Math.max(l.y1, y + h)
    lines.set(key, l)
  }
  return [...lines.values()]
    .map((l) => {
      // Weighted by word length, so one long well-read word outweighs a stray mark.
      const weight = l.words.map((w) => w.length)
      const conf = l.confs.reduce((s, c, i) => s + c * weight[i], 0) / weight.reduce((a, b) => a + b, 0)
      // A speck read as a letter or two at either end of a line is dropped.
      // ...but a speck at the start may be a printed question or answer icon, so it is kept marked.
      let lead = ''
      while (l.words.length > 1 && l.confs[0] < 40 && l.words[0].length <= 2) (lead = l.words.shift()!), l.confs.shift()
      while (l.words.length > 1 && l.confs.at(-1)! < 40 && l.words.at(-1)!.length <= 2) (l.words.pop(), l.confs.pop())
      return (lead ? `‹s›${lead} ` : '') + l.words.join(' ') + boxTag(page, OCR_DPI, l.x0, l.y0, l.x1 - l.x0, l.y1 - l.y0, conf)
    })
    .join('\n')
}

// The OCR cache folder is named after the PDF, so every script finds the same pages.
export const cacheName = (pdf: string) =>
  path
    .basename(pdf, '.pdf')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

export async function readPages(pdf: string, _slug: string, opts: { ocr?: boolean; onProgress?: (done: number, total: number) => void } = {}) {
  const useOcr = opts.ocr ?? !hasUsableText(pdf)
  if (!useOcr) return { pages: textLayer(pdf), ocr: false }
  const dir = path.join(IMPORTS, 'ocr', cacheName(pdf))
  mkdirSync(dir, { recursive: true })
  const total = pageCount(pdf)
  const pages: string[] = new Array(total)
  let next = 1
  let done = 0
  const workers = Array.from({ length: Math.max(2, (await import('node:os')).cpus().length - 2) }, async () => {
    while (next <= total) {
      const p = next++
      const read = path.join(IMPORTS, 'transcribed', path.basename(pdf, '.pdf'), `${p}.txt`)
      // A page read by Claude from the scan (scripts/books/transcribe.ts or by hand) replaces the OCR.
      pages[p - 1] = existsSync(read) ? readFileSync(read, 'utf8') : await ocrPage(pdf, p, path.join(dir, `${String(p).padStart(4, '0')}.tsv`))
      opts.onProgress?.(++done, total)
    }
  })
  await Promise.all(workers)
  return { pages, ocr: true }
}

// For books that mark questions by font rather than by a label: each line comes back prefixed with
// what its font says it is. ‹Q› question (bold body text), ‹H› heading (larger text), ‹N› footnote
// (small text); body text has no prefix.
export type StyleRules = { body: number; footnoteMax: number; headingMin: number; symbolFonts?: RegExp }

export function readStyledPages(pdf: string, rules: StyleRules): string[] {
  const xml = execFileSync('mutool', ['draw', '-q', '-F', 'stext', '-o', '-', pdf], { encoding: 'utf8', maxBuffer: 1 << 30 })
  const pages: string[] = []
  for (const page of xml.split(/<page\b/).slice(1)) {
    const out: string[] = []
    for (const line of page.split(/<line\b/).slice(1)) {
      const spans = [...line.matchAll(/<font name="([^"]*)" size="([\d.]+)">([\s\S]*?)<\/font>/g)].map((m) => ({
        font: m[1],
        size: Number(m[2]),
        text: [...m[3].matchAll(/c="([^"]*)"/g)]
          .map((c) => c[1])
          .join('')
          .replace(/&quot;/g, '"')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&apos;/g, "'")
          .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
          .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d))),
      }))
      // The Prophet's ﷺ printed with a symbol font comes out as a lone letter such as "M" or "%".
      const text = spans
        .map((s) => {
          const m = /italic/i.test(s.font) ? s.text.match(/^\s*[M%&#^]([,.;:)\-]?)\s*$/) : null
          return m ? ` ﷺ${m[1] === '-' ? ' -' : m[1]} ` : s.text
        })
        .join('')
        .replace(/\s+/g, ' ')
        .trim()
      if (!text) continue
      const main = spans.filter((s) => s.text.trim()).sort((a, b) => b.text.length - a.text.length)[0]
      if (!main) continue
      const bb = line.match(/bbox="([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+)"/)
      const box = bb ? boxTag(pages.length + 1, 72, Number(bb[1]), Number(bb[2]), Number(bb[3]) - Number(bb[1]), Number(bb[4]) - Number(bb[2])) : ''
      const tag =
        main.size <= rules.footnoteMax ? '‹N›' : main.size >= rules.headingMin ? '‹H›' : /bold/i.test(main.font) && Math.abs(main.size - rules.body) < 0.6 ? '‹Q›' : ''
      out.push(tag + text + box)
    }
    pages.push(out.join('\n'))
  }
  return pages
}
