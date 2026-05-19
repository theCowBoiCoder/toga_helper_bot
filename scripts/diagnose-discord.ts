import 'dotenv/config'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import {
  ChannelType,
  Client,
  GatewayIntentBits,
  PermissionsBitField,
  type GuildBasedChannel,
} from 'discord.js'
import type { ReactionRoleEmbed } from '../types/reaction-role'

const token = process.env.DISCORD_BOT_TOKEN
const guildId = process.env.DISCORD_GUILD_ID
const storePath = join(process.cwd(), 'data', 'reaction-role-embeds.json')

if (!token || !guildId) {
  throw new Error('DISCORD_BOT_TOKEN and DISCORD_GUILD_ID must be set.')
}

const requiredChannelPermissions = [
  PermissionsBitField.Flags.ViewChannel,
  PermissionsBitField.Flags.SendMessages,
  PermissionsBitField.Flags.EmbedLinks,
  PermissionsBitField.Flags.AddReactions,
  PermissionsBitField.Flags.ReadMessageHistory,
]

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
})

function permissionNames(channel: GuildBasedChannel) {
  const permissions = channel.permissionsFor(channel.guild.members.me!)

  if (!permissions) {
    return ['Cannot resolve permissions']
  }

  return requiredChannelPermissions
    .filter((permission) => !permissions.has(permission))
    .map((permission) => new PermissionsBitField(permission).toArray()[0])
}

client.once('ready', async () => {
  const guild = await client.guilds.fetch(guildId)
  await guild.members.fetch()
  await guild.roles.fetch()
  await guild.channels.fetch()

  const botMember = await guild.members.fetchMe()
  const embeds = JSON.parse(await fs.readFile(storePath, 'utf8')) as ReactionRoleEmbed[]

  console.log(`Bot: ${botMember.user.tag}`)
  console.log(`Guild: ${guild.name}`)
  console.log(`Bot highest role: ${botMember.roles.highest.name} (${botMember.roles.highest.position})`)
  console.log('')

  for (const embed of embeds) {
    const channel = guild.channels.cache.get(embed.channelId)
    console.log(`Embed: ${embed.title}`)
    console.log(`Message ID: ${embed.messageId || 'not published'}`)

    if (!channel) {
      console.log(`Channel: ${embed.channelId} was not found`)
    } else {
      const typeName = ChannelType[channel.type] ?? String(channel.type)
      const missing = permissionNames(channel)
      console.log(`Channel: ${'name' in channel ? channel.name : channel.id} (${typeName})`)
      console.log(`Channel permissions: ${missing.length ? `missing ${missing.join(', ')}` : 'ok'}`)
    }

    for (const option of embed.roles) {
      const role = guild.roles.cache.get(option.roleId)

      if (!role) {
        console.log(`- ${option.label}: role ${option.roleId} was not found`)
        continue
      }

      const assignable = botMember.roles.highest.position > role.position
      console.log(`- ${option.emoji} ${option.label}: ${role.name} (${role.position}) ${assignable ? 'assignable' : 'NOT assignable, move bot role higher'}`)
    }

    console.log('')
  }

  await client.destroy()
})

await client.login(token)
