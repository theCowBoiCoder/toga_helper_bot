import { EmbedBuilder, Routes } from 'discord.js'
import { assertAdminAccess } from '../../../utils/adminGuard'
import { createDiscordRest } from '../../../utils/discord'
import { readMessageEmbedSets, writeMessageEmbedSets } from '../../../utils/messageEmbedStore'

export default defineEventHandler(async (event) => {
  await assertAdminAccess(event)

  const id = getRouterParam(event, 'id')
  const sets = await readMessageEmbedSets()
  const index = sets.findIndex((set) => set.id === id)

  if (index < 0) {
    throw createError({ statusCode: 404, statusMessage: 'Message embed set not found' })
  }

  const set = sets[index]!
  const { rest } = await createDiscordRest()
  const body = {
    embeds: set.embeds.map((embed) => new EmbedBuilder()
      .setTitle(embed.title)
      .setDescription(embed.description)
      .setColor(Number.parseInt((embed.color || '#d727b8').replace('#', ''), 16))
      .toJSON()),
  }

  let message: { id: string }

  if (set.messageId) {
    try {
      message = await rest.patch(Routes.channelMessage(set.channelId, set.messageId), { body }) as { id: string }
    } catch (error) {
      if (typeof error === 'object' && error && 'code' in error && error.code === 10008) {
        message = await rest.post(Routes.channelMessages(set.channelId), { body }) as { id: string }
      } else {
        throw error
      }
    }
  } else {
    message = await rest.post(Routes.channelMessages(set.channelId), { body }) as { id: string }
  }

  const updated = {
    ...set,
    messageId: message.id,
    status: 'published' as const,
    updatedAt: new Date().toISOString(),
  }

  sets[index] = updated
  await writeMessageEmbedSets(sets)

  return updated
})
