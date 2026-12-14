import { promises as fs } from 'node:fs'
import {
  ApplicationCommandOptionType,
  EmbedBuilder,
  MessageFlags,
  type AutocompleteInteraction,
  type ChatInputApplicationCommandData,
  type ChatInputCommandInteraction,
  type Message,
} from 'discord.js'
import type { FaqEntry } from '../types/faq'
import { createCooldown, findAutoReply, searchFaqs } from '../utils/faqMatch'

export const faqCommand: ChatInputApplicationCommandData = {
  name: 'faq',
  description: 'Get quick answers to common TOGA questions',
  options: [
    {
      type: ApplicationCommandOptionType.String,
      name: 'topic',
      description: 'What do you need help with?',
      required: true,
      autocomplete: true,
    },
    {
      type: ApplicationCommandOptionType.Boolean,
      name: 'share',
      description: 'Post the answer in the channel so everyone can see it (default: only you)',
    },
  ],
}

/** Reads data/faqs.json, re-reading only when the admin panel has changed it. */
export function createFaqLoader(path: string) {
  let cached: FaqEntry[] = []
  let cachedMtime = -1

  return async () => {
    try {
      const { mtimeMs } = await fs.stat(path)

      if (mtimeMs !== cachedMtime) {
        cached = JSON.parse(await fs.readFile(path, 'utf8')) as FaqEntry[]
        cachedMtime = mtimeMs
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        cached = []
        cachedMtime = -1
      } else {
        // Keep serving the last good copy if the file is mid-write or malformed.
        console.error('Unable to read FAQs:', error)
      }
    }

    return cached
  }
}

function answerEmbed(faq: FaqEntry, footer: string) {
  return new EmbedBuilder()
    .setTitle(faq.question)
    .setDescription(faq.answer)
    .setColor((faq.color ?? '#ff3d57') as `#${string}`)
    .setFooter({ text: footer })
}

function findFaq(faqs: FaqEntry[], topic: string) {
  // Autocomplete sends the entry id; a member who typed without picking sends free text.
  return faqs.find((faq) => faq.enabled && faq.id === topic) ?? searchFaqs(faqs, topic, 1)[0]
}

export function faqHandlers(guildId: string, loadFaqs: () => Promise<FaqEntry[]>, cooldownMs = 2 * 60 * 1000) {
  const allowReply = createCooldown(cooldownMs)

  async function autocomplete(interaction: AutocompleteInteraction) {
    if (interaction.commandName !== faqCommand.name || interaction.guildId !== guildId) return

    const query = interaction.options.getFocused()
    const matches = searchFaqs(await loadFaqs(), query)

    await interaction.respond(matches.map((faq) => ({ name: faq.question.slice(0, 100), value: faq.id })))
  }

  async function command(interaction: ChatInputCommandInteraction) {
    if (interaction.commandName !== faqCommand.name || interaction.guildId !== guildId || interaction.user.bot) return

    const topic = interaction.options.getString('topic', true)
    const share = interaction.options.getBoolean('share') ?? false
    const faq = findFaq(await loadFaqs(), topic)

    if (!faq) {
      await interaction.reply({
        content: `I couldn't find an answer for "${topic.slice(0, 100)}". Try another word, or ask a staff member.`,
        flags: MessageFlags.Ephemeral,
        allowedMentions: { parse: [] },
      })
      return
    }

    await interaction.reply({
      embeds: [answerEmbed(faq, share ? `Shared by ${interaction.user.username} · /faq` : 'Only you can see this · /faq')],
      flags: share ? undefined : MessageFlags.Ephemeral,
      allowedMentions: { parse: [] },
    })
  }

  async function message(msg: Message) {
    if (msg.author.bot || msg.guildId !== guildId || !msg.content) return

    const faq = findAutoReply(await loadFaqs(), msg.content, msg.channelId)

    if (!faq || !allowReply(`${msg.channelId}:${faq.id}`)) return

    await msg.reply({
      embeds: [answerEmbed(faq, 'Automatic answer · Use /faq for more help')],
      allowedMentions: { parse: [], repliedUser: false },
    })
    console.log(`FAQ auto-reply "${faq.question}" to ${msg.author.tag} in ${msg.channelId}`)
  }

  return { autocomplete, command, message }
}
