import { nanoid } from 'nanoid'
import { z } from 'zod'
import { assertAdminAccess } from '../utils/adminGuard'
import { upsertFaq } from '../utils/faqStore'

const faqSchema = z.object({
  id: z.string().optional(),
  // Discord limits: autocomplete choice names 100 chars, embed titles 256, descriptions 4096.
  question: z.string().trim().min(1).max(100),
  answer: z.string().trim().min(1).max(4000),
  keywords: z.array(z.string()).max(25).default([]),
  autoReply: z.boolean().default(false),
  channelIds: z.array(z.string().regex(/^\d+$/)).default([]),
  enabled: z.boolean().default(true),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  createdAt: z.string().optional(),
})

export default defineEventHandler(async (event) => {
  await assertAdminAccess(event)

  const payload = faqSchema.parse(await readBody(event))
  const now = new Date().toISOString()

  return upsertFaq({
    id: payload.id?.trim() || nanoid(),
    question: payload.question,
    answer: payload.answer,
    keywords: [...new Set(payload.keywords.map((keyword) => keyword.trim()).filter(Boolean))],
    autoReply: payload.autoReply,
    channelIds: [...new Set(payload.channelIds)],
    enabled: payload.enabled,
    color: payload.color,
    createdAt: payload.createdAt?.trim() || now,
    updatedAt: now,
  })
})
