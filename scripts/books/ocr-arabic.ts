// Reads the Arabic in every picture cut from the books (rendered by refine.ts into imports/crops/reread) and caches
// it in imports/crop-ocr-ar.json, so pictures can be matched letter by letter against the Qur'an and sunnah.com.
import { execFile } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import { IMPORTS } from './pages'

const run = promisify(execFile)
const dir = path.join(IMPORTS, 'crops', 'reread')
const out = path.join(IMPORTS, 'crop-ocr-ar.json')
const cache: Record<string, string> = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : {}
const todo = readdirSync(dir).filter((f) => f.endsWith('.png') && !(f in cache))
let done = 0
await Promise.all(Array.from({ length: 12 }, async (): Promise<void> => {
  while (todo.length) {
    const f = todo.pop()!
    try {
      const { stdout } = await run('tesseract', [path.join(dir, f), '-', '-l', 'ara', '--psm', '6'], { maxBuffer: 1 << 22, env: { ...process.env, OMP_THREAD_LIMIT: '1' } })
      cache[f] = stdout.replace(/\s+/g, ' ').trim()
    } catch {
      cache[f] = ''
    }
    if (++done % 50 === 0) {
      writeFileSync(out, JSON.stringify(cache))
      process.stdout.write(`\r  ${done} pictures`)
    }
  }
}))
writeFileSync(out, JSON.stringify(cache))
console.log(`\n${Object.keys(cache).length} pictures read in Arabic`)
