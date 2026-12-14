import { promises as fs } from 'node:fs'
import { dirname, join } from 'node:path'
import type { FaqEntry } from '../../types/faq'

const storePath = join(process.cwd(), 'data', 'faqs.json')

async function ensureStore() {
  await fs.mkdir(dirname(storePath), { recursive: true })

  try {
    await fs.access(storePath)
  } catch {
    await fs.writeFile(storePath, '[]\n', 'utf8')
  }
}

export async function readFaqs(): Promise<FaqEntry[]> {
  await ensureStore()
  const raw = await fs.readFile(storePath, 'utf8')
  return JSON.parse(raw) as FaqEntry[]
}

async function writeFaqs(faqs: FaqEntry[]) {
  await ensureStore()
  // Write then rename so the bot never reads a half-written file.
  const tempPath = `${storePath}.tmp`
  await fs.writeFile(tempPath, `${JSON.stringify(faqs, null, 2)}\n`, 'utf8')
  await fs.rename(tempPath, storePath)
}

export async function upsertFaq(faq: FaqEntry) {
  const faqs = await readFaqs()
  const index = faqs.findIndex((item) => item.id === faq.id)

  if (index >= 0) {
    faqs[index] = faq
  } else {
    faqs.push(faq)
  }

  await writeFaqs(faqs)
  return faq
}

export async function deleteFaq(id: string) {
  const faqs = await readFaqs()
  const remaining = faqs.filter((item) => item.id !== id)

  if (remaining.length === faqs.length) {
    return false
  }

  await writeFaqs(remaining)
  return true
}
