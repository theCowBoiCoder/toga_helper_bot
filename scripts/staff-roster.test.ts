import assert from 'node:assert/strict'
import test from 'node:test'
import { MessageFlags, type ButtonInteraction } from 'discord.js'
import { staffRosterHandler } from './staff-roster'

test('roster button replies privately and sends the original post and invoking member', async () => {
  const replies: unknown[] = []
  let requestOptions: RequestInit | undefined
  const request: typeof fetch = async (_url, options) => {
    requestOptions = options
    return new Response(null, { status: 409 })
  }
  const handle = staffRosterHandler('toga', 'secret', request)
  const interaction = {
    customId: 'toga-staff:42:steward:claim', applicationId: 'bot', guildId: 'toga',
    user: { id: 'steward' }, channelId: 'staff', message: { id: 'post', author: { id: 'bot' } },
    deferReply: async (payload: unknown) => { replies.push(payload) },
    editReply: async (payload: unknown) => { replies.push(payload) },
  }
  for (const overrides of [
    { customId: 'unrelated' }, { guildId: 'other' },
    { message: { id: 'post', author: { id: 'other' } } },
  ]) {
    await handle({ ...interaction, ...overrides } as unknown as ButtonInteraction)
  }
  assert.deepEqual(replies, [])
  assert.equal(requestOptions, undefined)

  await handle(interaction as unknown as ButtonInteraction)
  assert.deepEqual(JSON.parse(String((requestOptions as RequestInit | undefined)?.body)), {
    guild_id: 'toga', channel_id: 'staff', message_id: 'post', discord_id: 'steward',
    race_id: '42', duty: 'steward', action: 'claim',
  })
  assert.deepEqual(replies, [
    { flags: MessageFlags.Ephemeral },
    { content: 'That slot is already taken.', allowedMentions: { parse: [] } },
  ])
})
