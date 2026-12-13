import { MessageFlags, type ChatInputCommandInteraction } from 'discord.js'

export const myRacesCommand = {
  name: 'my-races',
  description: 'See your upcoming TOGA and SimGrid races privately',
}

export function myRacesHandler(guildId: string, secret: string, request = fetch) {
  return async (interaction: ChatInputCommandInteraction) => {
    if (interaction.commandName !== myRacesCommand.name || interaction.guildId !== guildId || interaction.user.bot) {
      return
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral })

    try {
      const response = await request('https://togamotorsport.co.uk/api/discord/my-races', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ guild_id: guildId, discord_id: interaction.user.id }),
        signal: AbortSignal.timeout(15000),
        redirect: 'error',
      })
      if (!response.ok) throw new Error('Race Hub request failed')
      const payload = await response.json()
      if (typeof payload.content !== 'string' || !Array.isArray(payload.components)) {
        throw new Error('Invalid Race Hub reply')
      }
      await interaction.editReply({
        content: payload.content,
        components: payload.components,
        allowedMentions: { parse: [] },
      })
    } catch {
      await interaction.editReply({
        content: 'Your races are temporarily unavailable. Please try again shortly.',
        allowedMentions: { parse: [] },
      })
    }
  }
}
