import assert from 'node:assert/strict'
import test from 'node:test'
import { MessageFlags, type ChatInputCommandInteraction } from 'discord.js'
import { myRacesHandler } from './my-races'

test('my-races defers privately and sends only the invoking Discord identity', async () => {
  const calls: unknown[] = []
  const request: typeof fetch = async (_url, options) => {
    assert.deepEqual(JSON.parse(String(options?.body)), { guild_id: 'toga', discord_id: 'driver' })
    return Response.json({ content: 'Sign in with Discord', components: [] })
  }
  const handle = myRacesHandler('toga', 'secret', request)
  const interaction = {
    commandName: 'my-races', guildId: 'toga', user: { id: 'driver' },
    deferReply: async (payload: unknown) => { calls.push(payload) },
    editReply: async (payload: unknown) => { calls.push(payload) },
  }
  await handle(interaction as unknown as ChatInputCommandInteraction)
  assert.deepEqual(calls, [
    { flags: MessageFlags.Ephemeral },
    { content: 'Sign in with Discord', components: [], allowedMentions: { parse: [] } },
  ])
  calls.length = 0
  for (const name of ['help', 'dashboard']) {
    await handle({ ...interaction, commandName: name } as unknown as ChatInputCommandInteraction)
  }
  await handle({ ...interaction, guildId: 'other' } as unknown as ChatInputCommandInteraction)
  assert.deepEqual(calls, [])
})
