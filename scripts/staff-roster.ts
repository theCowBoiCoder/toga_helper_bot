import { MessageFlags, type ButtonInteraction } from 'discord.js'

export function staffRosterHandler(guildId: string, secret: string, request = fetch) {
  return async (interaction: ButtonInteraction) => {
    const match = /^toga-staff:([1-9]\d{0,9}):(director|steward|commentator):(claim|release)$/.exec(interaction.customId)
    if (!match || interaction.guildId !== guildId || interaction.user.bot
      || interaction.message.author.id !== interaction.applicationId) return

    await interaction.deferReply({ flags: MessageFlags.Ephemeral })

    let message = 'The roster is temporarily unavailable. Please try again.'
    try {
      const response = await request('https://togamotorsport.co.uk/api/discord/staff-roster', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          guild_id: guildId, channel_id: interaction.channelId, message_id: interaction.message.id,
          discord_id: interaction.user.id, race_id: match[1], duty: match[2], action: match[3],
        }),
        signal: AbortSignal.timeout(20000),
        redirect: 'error',
      })
      if (response.ok) {
        const payload = await response.json()
        if (typeof payload.message === 'string') message = payload.message
      } else if (response.status === 403) {
        message = 'You do not have the staff role for that duty.'
      } else if (response.status === 409) {
        message = match[3] === 'claim' ? 'That slot is already taken.' : 'You can only release your own slot.'
      } else if (response.status === 404) {
        message = 'This race roster is no longer open.'
      }
    } catch {
      // Keep the fallback reply private.
    }
    await interaction.editReply({ content: message, allowedMentions: { parse: [] } })
  }
}
