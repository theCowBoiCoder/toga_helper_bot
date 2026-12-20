import assert from 'node:assert/strict'
import test from 'node:test'
import { MessageFlags, type ButtonInteraction } from 'discord.js'
import { checkInHandler } from './check-in'

function setUp(status: number, body: unknown) {
  const replies: unknown[] = []
  const requests: RequestInit[] = []
  const request: typeof fetch = async (_url, options) => {
    requests.push(options as RequestInit)
    return new Response(body === null ? null : JSON.stringify(body), { status })
  }
  const interaction = {
    customId: 'toga-entry:42:check_in', applicationId: 'bot', guildId: 'toga',
    user: { id: 'driver' }, message: { author: { id: 'bot' } },
    deferReply: async (payload: unknown) => { replies.push(payload) },
    editReply: async (payload: unknown) => { replies.push(payload) },
  }

  return { handle: checkInHandler('toga', 'secret', request), interaction, replies, requests }
}

test('ignores other buttons, other servers, other bots\' posts and SimGrid withdrawals', async () => {
  const { handle, interaction, replies, requests } = setUp(200, { content: 'x' })
  for (const overrides of [
    { customId: 'toga-staff:42:steward:claim' }, { customId: 'toga-entry:0:check_in' },
    { customId: 'toga-entry:42:delete' }, { customId: 'simgrid-entry:42:withdraw' },
    { guildId: 'other' }, { user: { id: 'driver', bot: true } }, { message: { author: { id: 'other' } } },
  ]) {
    await handle({ ...interaction, ...overrides } as unknown as ButtonInteraction)
  }
  assert.deepEqual(replies, [])
  assert.deepEqual(requests, [])
})

test('forwards a TOGA press and replies privately with the website\'s answer and buttons', async () => {
  const components = [{ type: 1, components: [{ type: 2, custom_id: 'toga-entry:42:withdraw_confirm' }] }]
  const { handle, interaction, replies, requests } = setUp(200, { content: 'You are checked in.', components })
  await handle(interaction as unknown as ButtonInteraction)

  assert.deepEqual(JSON.parse(String(requests[0].body)), {
    guild_id: 'toga', discord_id: 'driver', round_id: '42', source: 'toga', action: 'check_in',
  })
  assert.equal((requests[0].headers as Record<string, string>).Authorization, 'Bearer secret')
  assert.deepEqual(replies, [
    { flags: MessageFlags.Ephemeral },
    { content: 'You are checked in.', components, allowedMentions: { parse: [] } },
  ])
})

test('forwards SimGrid presses with their source', async () => {
  const { handle, interaction, requests, replies } = setUp(200, { content: 'Marked as not attending.' })
  await handle({ ...interaction, customId: 'simgrid-entry:7:check_out' } as unknown as ButtonInteraction)

  assert.deepEqual(JSON.parse(String(requests[0].body)), {
    guild_id: 'toga', discord_id: 'driver', round_id: '7', source: 'simgrid', action: 'check_out',
  })
  assert.deepEqual(replies[1], { content: 'Marked as not attending.', allowedMentions: { parse: [] } })
})

test('website errors get a private fallback reply', async () => {
  for (const [status, content] of [
    [404, 'This race is no longer open for check-in.'],
    [500, 'Check-in is temporarily unavailable. Please try again shortly.'],
  ] as const) {
    const { handle, interaction, replies } = setUp(status, null)
    await handle(interaction as unknown as ButtonInteraction)
    assert.deepEqual(replies[1], { content, allowedMentions: { parse: [] } })
  }
})
