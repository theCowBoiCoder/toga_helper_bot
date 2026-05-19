import { promises as fs } from 'node:fs'
import { dirname, join } from 'node:path'
import type { MessageEmbedSet } from '../../types/message-embed'

const storePath = join(process.cwd(), 'data', 'message-embeds.json')

async function ensureStore() {
  await fs.mkdir(dirname(storePath), { recursive: true })

  try {
    await fs.access(storePath)
  } catch {
    await fs.writeFile(storePath, '[]', 'utf8')
  }
}

export async function readMessageEmbedSets(): Promise<MessageEmbedSet[]> {
  await ensureStore()
  const raw = await fs.readFile(storePath, 'utf8')
  return JSON.parse(raw) as MessageEmbedSet[]
}

export async function writeMessageEmbedSets(sets: MessageEmbedSet[]) {
  await ensureStore()
  await fs.writeFile(storePath, `${JSON.stringify(sets, null, 2)}\n`, 'utf8')
}

export async function upsertMessageEmbedSet(set: MessageEmbedSet) {
  const sets = await readMessageEmbedSets()
  const index = sets.findIndex((item) => item.id === set.id)

  if (index >= 0) {
    sets[index] = set
  } else {
    sets.unshift(set)
  }

  await writeMessageEmbedSets(sets)
  return set
}
