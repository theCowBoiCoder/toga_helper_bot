import { REST, Routes, type APIChannel, type APIRole } from 'discord.js'
import { createError } from 'h3'

function getDiscordConfig() {
  const config = useRuntimeConfig()

  if (!config.discordBotToken || !config.discordGuildId) {
    return null
  }

  return {
    token: config.discordBotToken,
    guildId: config.discordGuildId,
  }
}

export function requireDiscordConfig() {
  const config = getDiscordConfig()

  if (!config) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Discord environment variables are not configured',
    })
  }

  return config
}

export async function createDiscordRest() {
  const config = requireDiscordConfig()
  return {
    guildId: config.guildId,
    rest: new REST({ version: '10' }).setToken(config.token),
  }
}

export async function fetchDiscordChannels() {
  const { guildId, rest } = await createDiscordRest()
  return await rest.get(Routes.guildChannels(guildId)) as APIChannel[]
}

export async function fetchDiscordRoles() {
  const { guildId, rest } = await createDiscordRest()
  return await rest.get(Routes.guildRoles(guildId)) as APIRole[]
}
