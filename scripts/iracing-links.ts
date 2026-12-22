import { promises as fs } from 'node:fs'
import { dirname } from 'node:path'
import {
  ApplicationCommandOptionType,
  escapeMarkdown,
  MessageFlags,
  type ChatInputApplicationCommandData,
  type ChatInputCommandInteraction,
} from 'discord.js'
import type { IracingClient } from './iracing-client'

export type IracingLink = {
  discordId: string
  custId: number
  name: string | null
  /** Only races that start after this are reported. */
  linkedAt: string
  /** Subsessions already dealt with, newest last. */
  reported: number[]
}

export type LinkStore = ReturnType<typeof createLinkStore>

/** data/iracing-links.json. Only the bot writes it, one change at a time. */
export function createLinkStore(path: string) {
  let queue: Promise<unknown> = Promise.resolve()

  async function read(): Promise<IracingLink[]> {
    try {
      return JSON.parse(await fs.readFile(path, 'utf8'))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw error
    }
  }

  function update<T>(change: (links: IracingLink[]) => { links: IracingLink[]; result: T }): Promise<T> {
    const run = queue.then(async () => {
      const { links, result } = change(await read())
      await fs.mkdir(dirname(path), { recursive: true })
      await fs.writeFile(`${path}.tmp`, `${JSON.stringify(links, null, 2)}\n`, 'utf8')
      await fs.rename(`${path}.tmp`, path)
      return result
    })
    queue = run.catch(() => {})
    return run
  }

  return {
    read,

    /** Returns false when another member already uses this customer number. */
    link: (discordId: string, custId: number, name: string | null) => update((links) => {
      if (links.some((item) => item.custId === custId && item.discordId !== discordId)) {
        return { links, result: false }
      }
      const current = links.find((item) => item.discordId === discordId)
      const next: IracingLink = current?.custId === custId
        ? { ...current, name: name ?? current.name }
        : { discordId, custId, name, linkedAt: new Date().toISOString(), reported: [] }
      return { links: [...links.filter((item) => item.discordId !== discordId), next], result: true }
    }),

    unlink: (discordId: string) => update((links) => {
      const remaining = links.filter((item) => item.discordId !== discordId)
      return { links: remaining, result: remaining.length < links.length }
    }),

    markReported: (discordId: string, custId: number, subsessionId: number) => update((links) => ({
      links: links.map((item) => item.discordId === discordId && item.custId === custId
        ? { ...item, reported: [...item.reported, subsessionId].slice(-100) }
        : item),
      result: undefined,
    })),
  }
}

export const linkCommand: ChatInputApplicationCommandData = {
  name: 'link',
  description: 'Link your iRacing account so your race reports are posted in TOGA',
  options: [
    {
      type: ApplicationCommandOptionType.Integer,
      name: 'customer_number',
      description: 'Your iRacing customer number, shown on your iRacing account page',
      required: true,
      minValue: 1,
      maxValue: 2147483647,
    },
  ],
}

export const unlinkCommand: ChatInputApplicationCommandData = {
  name: 'unlink',
  description: 'Unlink your iRacing account and stop your race reports',
}

export function linkHandler(guildId: string, store: LinkStore, iracing: Pick<IracingClient, 'memberName'> | null) {
  async function link(interaction: ChatInputCommandInteraction) {
    const custId = interaction.options.getInteger('customer_number', true)
    let name: string | null = null

    if (iracing) {
      try {
        name = await iracing.memberName(custId)
        if (!name) return `iRacing has no member with customer number ${custId}. Check the number and try again.`
      } catch (error) {
        // An iRacing outage shouldn't stop anyone linking; the name is only a check.
        console.error('Unable to look up an iRacing member:', error)
      }
    }

    if (!await store.link(interaction.user.id, custId, name)) {
      return `Customer number ${custId} is already linked to another member. If it is yours, ask a staff member for help.`
    }
    return name
      ? `Linked to **${escapeMarkdown(name)}** (${custId}). Not you? Run /link again with the right number.`
      : `Linked to iRacing customer number ${custId}. I couldn't check the name, so make sure the number is right.`
  }

  return async (interaction: ChatInputCommandInteraction) => {
    if (interaction.guildId !== guildId || interaction.user.bot) return
    if (interaction.commandName !== linkCommand.name && interaction.commandName !== unlinkCommand.name) return

    await interaction.deferReply({ flags: MessageFlags.Ephemeral })
    let content: string
    try {
      if (interaction.commandName === linkCommand.name) {
        content = await link(interaction)
      } else {
        content = await store.unlink(interaction.user.id)
          ? 'Your iRacing account is unlinked and your race reports have stopped.'
          : 'You have no linked iRacing account.'
      }
    } catch (error) {
      console.error('Unable to update an iRacing link:', error)
      content = 'Something went wrong. Please try again shortly.'
    }
    await interaction.editReply({ content, allowedMentions: { parse: [] } })
  }
}
