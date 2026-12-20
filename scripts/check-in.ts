import { MessageFlags, type ButtonInteraction } from 'discord.js'

// Buttons on race check-in posts made by the website: toga-entry:<round>:<action> and simgrid-entry:<race>:<action>.
// The website checks the race, the member's own entry and whether check-in is still open.
const BUTTON = /^(toga|simgrid)-entry:([1-9]\d{0,9}):(details|check_in|check_out|withdraw|withdraw_confirm)$/
const SIMGRID_ACTIONS = ['details', 'check_in', 'check_out']

export function checkInHandler(guildId: string, secret: string, request = fetch) {
  return async (interaction: ButtonInteraction) => {
    const match = BUTTON.exec(interaction.customId)
    if (!match || interaction.guildId !== guildId || interaction.user.bot
      || interaction.message.author.id !== interaction.applicationId) return
    const [, source, raceId, action] = match
    if (source === 'simgrid' && !SIMGRID_ACTIONS.includes(action)) return

    await interaction.deferReply({ flags: MessageFlags.Ephemeral })

    let reply: { content: string, components?: unknown[] } = {
      content: 'Check-in is temporarily unavailable. Please try again shortly.',
    }
    try {
      const response = await request('https://togamotorsport.co.uk/api/discord/toga-check-in', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ guild_id: guildId, discord_id: interaction.user.id, round_id: raceId, source, action }),
        signal: AbortSignal.timeout(20000),
        redirect: 'error',
      })
      if (response.ok) {
        const payload = await response.json()
        if (typeof payload.content === 'string') {
          reply = { content: payload.content }
          if (Array.isArray(payload.components)) reply.components = payload.components
        }
      } else if (response.status === 404) {
        reply = { content: 'This race is no longer open for check-in.' }
      }
    } catch {
      // Keep the fallback reply private.
    }
    await interaction.editReply({ ...reply, allowedMentions: { parse: [] } } as Parameters<ButtonInteraction['editReply']>[0])
  }
}
