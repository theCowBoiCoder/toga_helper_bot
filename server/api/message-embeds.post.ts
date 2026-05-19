import { nanoid } from 'nanoid'
import { z } from 'zod'
import { assertAdminAccess } from '../utils/adminGuard'
import { upsertMessageEmbedSet } from '../utils/messageEmbedStore'

const embedBlockSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1),
  description: z.string().min(1),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
})

const messageEmbedSetSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  channelId: z.string().min(1),
  messageId: z.string().optional(),
  status: z.enum(['draft', 'published']).optional(),
  createdAt: z.string().optional(),
  embeds: z.array(embedBlockSchema).min(1).max(10),
})

export default defineEventHandler(async (event) => {
  await assertAdminAccess(event)

  const payload = messageEmbedSetSchema.parse(await readBody(event))
  const now = new Date().toISOString()

  return upsertMessageEmbedSet({
    id: payload.id?.trim() || nanoid(),
    name: payload.name,
    channelId: payload.channelId,
    messageId: payload.messageId,
    status: payload.status ?? 'draft',
    createdAt: payload.createdAt?.trim() || now,
    updatedAt: now,
    embeds: payload.embeds.map((embed) => ({
      id: embed.id?.trim() || nanoid(),
      title: embed.title,
      description: embed.description,
      color: embed.color,
    })),
  })
})
