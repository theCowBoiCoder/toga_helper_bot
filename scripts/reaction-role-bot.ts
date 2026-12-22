import 'dotenv/config'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import {
  Client,
  DiscordAPIError,
  Events,
  GatewayIntentBits,
  Partials,
  RESTJSONErrorCodes,
  type Guild,
  type GuildMember,
  type MessageReaction,
  type PartialMessageReaction,
  type PartialUser,
  type User,
} from 'discord.js'
import type { ReactionRoleEmbed } from '../types/reaction-role'
import { emojiMatches, normalizeEmojiKey } from '../utils/discordEmoji'

import { createFaqLoader, faqCommand, faqHandlers } from './faq'
import { myRacesCommand, myRacesHandler } from './my-races'
import { staffRosterHandler } from './staff-roster'
import { checkInHandler } from './check-in'
import { createIracingClient, readIracingCredentials } from './iracing-client'
import { createLinkStore, linkCommand, linkHandler, unlinkCommand } from './iracing-links'
import { checkRaces } from './race-reports'

const token = process.env.DISCORD_BOT_TOKEN
const guildId = process.env.DISCORD_GUILD_ID
const storePath = join(process.cwd(), 'data', 'reaction-role-embeds.json')
const faqStorePath = join(process.cwd(), 'data', 'faqs.json')
// Reading message text needs the privileged Message Content intent. Discord refuses
// the login if it is requested without being enabled in the Developer Portal, so it
// stays off until FAQ_KEYWORD_REPLIES=true.
const keywordRepliesEnabled = process.env.FAQ_KEYWORD_REPLIES === 'true'

if (!token || !guildId) {
  throw new Error('DISCORD_BOT_TOKEN and DISCORD_GUILD_ID must be set before starting the bot.')
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.GuildMessages,
    ...(keywordRepliesEnabled ? [GatewayIntentBits.MessageContent] : []),
  ],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction, Partials.User],
})

async function loadEmbeds() {
  const raw = await fs.readFile(storePath, 'utf8')
  return JSON.parse(raw) as ReactionRoleEmbed[]
}

function reactionKey(reaction: MessageReaction | PartialMessageReaction) {
  return reaction.emoji.id ? `${reaction.emoji.name}:${reaction.emoji.id}` : reaction.emoji.name
}

async function resolveMember(guild: Guild, user: User | PartialUser): Promise<GuildMember | null> {
  if (user.bot) {
    return null
  }

  try {
    return await guild.members.fetch(user.id)
  } catch (error) {
    if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownMember) {
      return null
    }

    throw error
  }
}

async function assignRole(member: GuildMember, embed: ReactionRoleEmbed, optionLabel: string, roleId: string) {
  if (member.roles.cache.has(roleId)) {
    return
  }

  await member.roles.add(roleId, `Reaction role: ${embed.title}`)
  console.log(`Added ${optionLabel} to ${member.user.tag}`)
}

async function handleReaction(
  reaction: MessageReaction | PartialMessageReaction,
  user: User | PartialUser,
  action: 'add' | 'remove',
) {
  if (reaction.partial) {
    reaction = await reaction.fetch()
  }

  if (user.partial) {
    user = await user.fetch()
  }

  const embeds = await loadEmbeds()
  const embed = embeds.find((item) => item.messageId === reaction.message.id)

  if (!embed) {
    return
  }

  const key = reactionKey(reaction)
  const option = embed.roles.find((role) => emojiMatches(role.emoji, key))

  if (!option) {
    console.log(`No role mapped for ${normalizeEmojiKey(key)} on ${embed.title}`)
    return
  }

  const member = await resolveMember(await client.guilds.fetch(guildId), user)

  if (!member) {
    return
  }

  if (action === 'add') {
    await assignRole(member, embed, option.label, option.roleId)
    return
  }

  await member.roles.remove(option.roleId, `Reaction role removed: ${embed.title}`)
  console.log(`Removed ${option.label} from ${member.user.tag}`)
}

async function syncExistingReactions() {
  const guild = await client.guilds.fetch(guildId)
  const embeds = (await loadEmbeds()).filter((embed) => embed.messageId)

  for (const embed of embeds) {
    try {
      const channel = await guild.channels.fetch(embed.channelId)

      if (!channel?.isTextBased()) {
        console.log(`Cannot sync ${embed.title}: channel ${embed.channelId} is not text-based or was not found`)
        continue
      }

      const message = await channel.messages.fetch(embed.messageId!)
      console.log(`Syncing existing reactions for ${embed.title} (${message.id})`)

      for (const reaction of message.reactions.cache.values()) {
        const key = reactionKey(reaction)
        const option = embed.roles.find((role) => emojiMatches(role.emoji, key))

        if (!option) {
          continue
        }

        const users = await reaction.users.fetch()

        for (const user of users.values()) {
          const member = await resolveMember(guild, user)
          if (member) {
            await assignRole(member, embed, option.label, option.roleId)
          }
        }
      }
    } catch (error) {
      if (typeof error === 'object' && error && 'code' in error && error.code === 10008) {
        console.log(`Skipping ${embed.title}: saved message ${embed.messageId} no longer exists`)
        continue
      }

      throw error
    }
  }
}

client.once(Events.ClientReady, () => {
  console.log(`TOGA reaction-role bot signed in as ${client.user?.tag}`)
  console.log(`Watching guild ${guildId}; reaction role data: ${storePath}`)
  syncExistingReactions().catch((error) => console.error('Startup reaction sync failed:', error))
})

client.on('messageReactionAdd', (reaction, user) => {
  console.log(`Reaction add received from ${user.id} on message ${reaction.message.id}`)
  handleReaction(reaction, user, 'add').catch((error) => console.error('Reaction add failed:', error))
})

client.on('messageReactionRemove', (reaction, user) => {
  console.log(`Reaction remove received from ${user.id} on message ${reaction.message.id}`)
  handleReaction(reaction, user, 'remove').catch((error) => console.error('Reaction remove failed:', error))
})

client.on('error', (error) => {
  console.error('Discord client error:', error)
})

const faq = faqHandlers(guildId, createFaqLoader(faqStorePath))

client.on('interactionCreate', (interaction) => {
  if (interaction.isAutocomplete()) {
    faq.autocomplete(interaction).catch((error) => console.error('FAQ autocomplete failed:', error))
  } else if (interaction.isChatInputCommand()) {
    faq.command(interaction).catch((error) => console.error('FAQ command failed:', error))
  }
})

if (keywordRepliesEnabled) {
  client.on('messageCreate', (message) => {
    faq.message(message).catch((error) => console.error('FAQ auto-reply failed:', error))
  })
}

client.once('ready', async () => {
  console.log(`FAQ keyword auto-replies ${keywordRepliesEnabled ? 'on' : 'off (set FAQ_KEYWORD_REPLIES=true to enable)'}`)
  try {
    // Creating one guild command upserts it without touching the app's other commands.
    const guild = await client.guilds.fetch(guildId)
    await guild.commands.create(faqCommand)
  } catch (error) {
    console.error('Unable to register the guild faq command:', error)
  }
})

const raceGatewaySecret = process.env.DISCORD_RACE_HUB_GATEWAY_SECRET
const expectedRaceApp = '1091322288017784852'
const expectedRaceGuild = '979311046487605269'

if (raceGatewaySecret && raceGatewaySecret.length >= 32 && guildId === expectedRaceGuild) {
  const handleMyRaces = myRacesHandler(expectedRaceGuild, raceGatewaySecret)
  const handleStaffRoster = staffRosterHandler(expectedRaceGuild, raceGatewaySecret)
  const handleCheckIn = checkInHandler(expectedRaceGuild, raceGatewaySecret)
  client.on('interactionCreate', (interaction) => {
    if (interaction.applicationId !== expectedRaceApp) return
    if (interaction.isButton()) {
      handleStaffRoster(interaction).catch(() => console.error('Unable to respond to staff roster button.'))
      handleCheckIn(interaction).catch(() => console.error('Unable to respond to race check-in button.'))
      return
    }
    if (!interaction.isChatInputCommand()) return
    handleMyRaces(interaction).catch(() => console.error('Unable to respond to my-races.'))
  })
  client.once(Events.ClientReady, async () => {
    if (client.application?.id !== expectedRaceApp) {
      console.error('Skipping my-races registration for a different Discord application.')
      return
    }
    try {
      const guild = await client.guilds.fetch(guildId)
      await guild.commands.create(myRacesCommand)
    } catch {
      console.error('Unable to register the guild my-races command.')
    }
  })
}

// iRacing linking and race reports only ever run in the TOGA server.
if (guildId === expectedRaceGuild) {
  const credentials = readIracingCredentials(process.env)
  const iracing = credentials && createIracingClient(credentials)
  const reportChannelId = process.env.IRACING_REPORT_CHANNEL_ID
  const links = createLinkStore(join(process.cwd(), 'data', 'iracing-links.json'))
  const handleLink = linkHandler(expectedRaceGuild, links, iracing)

  client.on('interactionCreate', (interaction) => {
    if (!interaction.isChatInputCommand()) return
    handleLink(interaction).catch((error) => console.error('Unable to respond to link command:', error))
  })

  client.once(Events.ClientReady, async () => {
    try {
      const guild = await client.guilds.fetch(guildId)
      await guild.commands.create(linkCommand)
      await guild.commands.create(unlinkCommand)
    } catch (error) {
      console.error('Unable to register the guild link commands:', error)
    }

    if (!iracing || !reportChannelId) {
      console.log('iRacing race reports off (set the IRACING_ variables in .env to enable)')
      return
    }
    console.log(`iRacing race reports on, posting to ${reportChannelId}`)

    const poll = async () => {
      try {
        const guild = await client.guilds.fetch(guildId)
        const channel = await guild.channels.fetch(reportChannelId)
        if (!channel?.isSendable()) throw new Error(`Channel ${reportChannelId} is not a text channel`)
        await checkRaces({
          store: links,
          iracing,
          isMember: async (discordId) => {
            try {
              await guild.members.fetch(discordId)
              return true
            } catch (error) {
              if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownMember) return false
              throw error
            }
          },
          post: (embed) => channel.send({ embeds: [embed], allowedMentions: { parse: [] } }),
        })
      } catch (error) {
        console.error('Race report check failed:', error)
      }
      // Scheduled after each check finishes, so checks never overlap.
      setTimeout(poll, 5 * 60 * 1000)
    }
    await poll()
  })
}

await client.login(token)
