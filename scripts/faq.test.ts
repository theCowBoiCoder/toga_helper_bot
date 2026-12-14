import assert from 'node:assert/strict'
import test from 'node:test'
import { MessageFlags, type ChatInputCommandInteraction, type Message } from 'discord.js'
import type { FaqEntry } from '../types/faq'
import { createCooldown, findAutoReply, normalizeText, searchFaqs } from '../utils/faqMatch'
import { faqHandlers } from './faq'

const entry = (overrides: Partial<FaqEntry>): FaqEntry => ({
  id: 'id',
  question: 'Question',
  answer: 'Answer',
  keywords: [],
  autoReply: true,
  channelIds: [],
  enabled: true,
  createdAt: '',
  updatedAt: '',
  ...overrides,
})

const password = entry({ id: 'pw', question: "What's the server password?", keywords: ['password'] })
const serverPassword = entry({ id: 'spw', question: 'Practice server password', keywords: ['practice server password'] })
const serverName = entry({ id: 'name', question: "What's the server name?", keywords: ['server name', 'what server'] })
const faqs = [password, serverPassword, serverName]

test('normalizeText strips apostrophes and punctuation', () => {
  assert.equal(normalizeText("What's   the Server-Name?!"), 'whats the server name')
})

test('keyword phrases match whole words in any order, ignoring punctuation', () => {
  assert.equal(findAutoReply(faqs, 'whats the password', 'c'), password)
  assert.equal(findAutoReply(faqs, "What's the PASSWORD??", 'c'), password)
  assert.equal(findAutoReply(faqs, 'whats the server name', 'c'), serverName)
  assert.equal(findAutoReply(faqs, 'name of the server?', 'c'), serverName)
  assert.equal(findAutoReply(faqs, 'passwords are hard', 'c'), null)
  assert.equal(findAutoReply(faqs, 'nice race everyone', 'c'), null)
})

test('the most specific phrase wins', () => {
  assert.equal(findAutoReply(faqs, 'password for the practice server?', 'c'), serverPassword)
})

test('disabled, /faq-only and channel-restricted entries do not auto-reply', () => {
  assert.equal(findAutoReply([{ ...password, enabled: false }], 'password', 'c'), null)
  assert.equal(findAutoReply([{ ...password, autoReply: false }], 'password', 'c'), null)
  assert.equal(findAutoReply([{ ...password, channelIds: ['help'] }], 'password', 'general'), null)
  assert.equal(findAutoReply([{ ...password, channelIds: ['help'] }], 'password', 'help')?.id, 'pw')
})

test('searchFaqs finds partial words for autocomplete', () => {
  assert.deepEqual(searchFaqs(faqs, 'pass').map((faq) => faq.id).sort(), ['pw', 'spw'])
  assert.deepEqual(searchFaqs(faqs, 'server name')[0]?.id, 'name')
  assert.equal(searchFaqs(faqs, '').length, 3)
  assert.equal(searchFaqs([{ ...password, enabled: false }], '').length, 0)
})

test('cooldown blocks repeats inside the window', () => {
  let now = 0
  const allow = createCooldown(1000, () => now)
  assert.equal(allow('a'), true)
  assert.equal(allow('a'), false)
  assert.equal(allow('b'), true)
  now = 1000
  assert.equal(allow('a'), true)
})

test('/faq answers privately unless shared, and only in the configured guild', async () => {
  const replies: any[] = []
  const handlers = faqHandlers('toga', async () => faqs)
  const interaction = (topic: string, share: boolean | null, guildId = 'toga') => ({
    commandName: 'faq',
    guildId,
    user: { bot: false, username: 'driver' },
    options: { getString: () => topic, getBoolean: () => share },
    reply: async (payload: unknown) => { replies.push(payload) },
  }) as unknown as ChatInputCommandInteraction

  await handlers.command(interaction('name', null))
  assert.equal(replies[0].flags, MessageFlags.Ephemeral)
  assert.equal(replies[0].embeds[0].data.title, "What's the server name?")

  await handlers.command(interaction('whats the password', true))
  assert.equal(replies[1].flags, undefined)
  assert.equal(replies[1].embeds[0].data.title, "What's the server password?")

  await handlers.command(interaction('lap times', null))
  assert.equal(replies[2].flags, MessageFlags.Ephemeral)
  assert.match(replies[2].content, /couldn't find/)

  await handlers.command(interaction('name', null, 'other'))
  assert.equal(replies.length, 3)
})

test('auto-reply ignores bots and respects the cooldown', async () => {
  const replies: unknown[] = []
  const handlers = faqHandlers('toga', async () => faqs)
  const message = (content: string, bot = false) => ({
    content,
    guildId: 'toga',
    channelId: 'general',
    author: { bot, tag: 'driver' },
    reply: async (payload: unknown) => { replies.push(payload) },
  }) as unknown as Message

  await handlers.message(message('whats the password', true))
  assert.equal(replies.length, 0)
  await handlers.message(message('whats the password'))
  await handlers.message(message('what is the password again?'))
  assert.equal(replies.length, 1)
  await handlers.message(message('whats the server name'))
  assert.equal(replies.length, 2)
})
