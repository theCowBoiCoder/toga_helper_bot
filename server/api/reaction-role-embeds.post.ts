import { nanoid } from 'nanoid'
import { z } from 'zod'
import { assertAdminAccess } from '../utils/adminGuard'
import { upsertReactionRoleEmbed } from '../utils/reactionRoleStore'

const roleSchema = z.object({
  id: z.string().optional(),
  emoji: z.string().min(1),
  roleId: z.string().min(1),
  label: z.string().min(1),
  description: z.string().optional(),
})

const embedSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1),
  description: z.string().min(1),
  channelId: z.string().min(1),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  messageId: z.string().optional(),
  status: z.enum(['draft', 'published']).optional(),
  createdAt: z.string().optional(),
  roles: z.array(roleSchema).min(1),
})

export default defineEventHandler(async (event) => {
  await assertAdminAccess(event)

  const payload = embedSchema.parse(await readBody(event))
  const now = new Date().toISOString()

  return upsertReactionRoleEmbed({
    id: payload.id?.trim() || nanoid(),
    title: payload.title,
    description: payload.description,
    channelId: payload.channelId,
    color: payload.color,
    messageId: payload.messageId,
    status: payload.status ?? 'draft',
    createdAt: payload.createdAt ?? now,
    updatedAt: now,
    roles: payload.roles.map((role) => ({
      id: role.id ?? nanoid(),
      emoji: role.emoji,
      roleId: role.roleId,
      label: role.label,
      description: role.description,
    })),
  })
})
