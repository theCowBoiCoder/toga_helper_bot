import { ChannelType } from 'discord.js'
import { assertAdminAccess } from '../../utils/adminGuard'
import { fetchDiscordChannels } from '../../utils/discord'

export default defineEventHandler(async (event) => {
  await assertAdminAccess(event)
  const channels = await fetchDiscordChannels()

  return channels
    .filter((channel) => channel.type === ChannelType.GuildText || channel.type === ChannelType.GuildAnnouncement)
    .map((channel) => ({
      id: channel.id,
      name: 'name' in channel && typeof channel.name === 'string' ? channel.name : channel.id,
      type: channel.type,
    }))
    .sort((a, b) => a.name.localeCompare(b.name))
})
