import { EmbedBuilder, Routes } from 'discord.js'
import { discordReactionParam } from '../../../../utils/discordEmoji'
import { assertAdminAccess } from '../../../utils/adminGuard'
import { createDiscordRest } from '../../../utils/discord'
import { readReactionRoleEmbeds, writeReactionRoleEmbeds } from '../../../utils/reactionRoleStore'

export default defineEventHandler(async (event) => {
  await assertAdminAccess(event)

  const id = getRouterParam(event, 'id')
  const embeds = await readReactionRoleEmbeds()
  const index = embeds.findIndex((embed) => embed.id === id)

  if (index < 0) {
    throw createError({ statusCode: 404, statusMessage: 'Reaction role embed not found' })
  }

  const reactionRoleEmbed = embeds[index]!
  const { rest } = await createDiscordRest()
  const fields = reactionRoleEmbed.roles.map((role) => ({
    name: `${role.emoji} ${role.label}`,
    value: role.description || `<@&${role.roleId}>`,
    inline: false,
  }))

  const discordEmbed = new EmbedBuilder()
    .setTitle(reactionRoleEmbed.title)
    .setDescription(reactionRoleEmbed.description)
    .setColor(Number.parseInt(reactionRoleEmbed.color.replace('#', ''), 16))
    .addFields(fields)
    .setFooter({ text: 'React below to toggle your roles.' })

  const body = { embeds: [discordEmbed.toJSON()] }
  let message: { id: string }

  if (reactionRoleEmbed.messageId) {
    try {
      message = await rest.patch(Routes.channelMessage(reactionRoleEmbed.channelId, reactionRoleEmbed.messageId), { body }) as { id: string }
    } catch (error) {
      if (typeof error === 'object' && error && 'code' in error && error.code === 10008) {
        message = await rest.post(Routes.channelMessages(reactionRoleEmbed.channelId), { body }) as { id: string }
      } else {
        throw error
      }
    }
  } else {
    message = await rest.post(Routes.channelMessages(reactionRoleEmbed.channelId), { body }) as { id: string }
  }

  for (const role of reactionRoleEmbed.roles) {
    await rest.put(Routes.channelMessageOwnReaction(reactionRoleEmbed.channelId, message.id, discordReactionParam(role.emoji)), {
      body: {},
    })
  }

  const updated = {
    ...reactionRoleEmbed,
    messageId: message.id,
    status: 'published' as const,
    updatedAt: new Date().toISOString(),
  }

  embeds[index] = updated
  await writeReactionRoleEmbeds(embeds)

  return updated
})
