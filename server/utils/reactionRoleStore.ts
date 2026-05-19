import { promises as fs } from 'node:fs'
import { dirname, join } from 'node:path'
import type { ReactionRoleEmbed } from '../../types/reaction-role'

const storePath = join(process.cwd(), 'data', 'reaction-role-embeds.json')

async function ensureStore() {
  await fs.mkdir(dirname(storePath), { recursive: true })

  try {
    await fs.access(storePath)
  } catch {
    await fs.writeFile(storePath, '[]', 'utf8')
  }
}

export async function readReactionRoleEmbeds(): Promise<ReactionRoleEmbed[]> {
  await ensureStore()
  const raw = await fs.readFile(storePath, 'utf8')
  return JSON.parse(raw) as ReactionRoleEmbed[]
}

export async function writeReactionRoleEmbeds(embeds: ReactionRoleEmbed[]) {
  await ensureStore()
  await fs.writeFile(storePath, `${JSON.stringify(embeds, null, 2)}\n`, 'utf8')
}

export async function upsertReactionRoleEmbed(embed: ReactionRoleEmbed) {
  const embeds = await readReactionRoleEmbeds()
  const index = embeds.findIndex((item) => item.id === embed.id)

  if (index >= 0) {
    embeds[index] = embed
  } else {
    embeds.unshift(embed)
  }

  await writeReactionRoleEmbeds(embeds)
  return embed
}
