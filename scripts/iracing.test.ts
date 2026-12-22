import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { MessageFlags, type APIEmbed, type ChatInputCommandInteraction } from 'discord.js'
import { formatLap, raceReportEmbed, type ResultRow, type SubsessionResult } from '../utils/raceReport'
import { createIracingClient, IracingUnavailableError, maskSecret } from './iracing-client'
import { createLinkStore, linkHandler } from './iracing-links'
import { checkRaces } from './race-reports'

const credentials = { clientId: 'client', clientSecret: 'secret', username: 'bot@example.com', password: 'pw' }
const tempStore = async () => createLinkStore(join(await mkdtemp(join(tmpdir(), 'links-')), 'links.json'))

const row = (overrides: Partial<ResultRow>): ResultRow => ({
  cust_id: 1, finish_position: 8, finish_position_in_class: 8, car_class_id: 5, car_name: 'Ford Mustang',
  laps_complete: 16, best_lap_time: 490489, average_lap: 513986, oldi_rating: 1956, newi_rating: 1997,
  old_license_level: 18, new_license_level: 18, old_sub_level: 251, new_sub_level: 240, incidents: 4,
  reason_out: 'Running', country_code: 'GB', ...overrides,
})

const result = (rows: ResultRow[]): SubsessionResult => ({
  subsession_id: 100, series_name: 'Draft Master', start_time: '2026-12-21T15:30:00Z', event_strength_of_field: 2894,
  track: { track_name: 'Talladega Superspeedway', config_name: 'N/A' },
  weather: { skies: 3, temp_units: 1, temp_value: 19, wind_dir: 2, wind_units: 1, wind_value: 9 },
  session_splits: [{ subsession_id: 100 }, { subsession_id: 101 }, { subsession_id: 102 }],
  car_classes: [{ car_class_id: 5, name: 'DraftMaster' }],
  session_results: [
    { simsession_number: -1, simsession_name: 'QUALIFY', simsession_type_name: 'Lone Qualifying', results: [row({ finish_position: 7 })] },
    { simsession_number: 0, simsession_name: 'RACE', simsession_type_name: 'Race', results: rows },
  ],
})

test('secrets are masked the way the iRacing docs specify', () => {
  assert.equal(maskSecret('Anagram-tactics-FOOTING-OPACITY-SHONE-keenly', ' John.West@iracing.com '),
    'KIhAi2ynNPWvJsebdluGaBaPTRaUACqTPDCfyUuv46Y=')
})

test('the client signs in once, refreshes with a single-use token and follows data links', async () => {
  let time = 0
  const grants: string[] = []
  const request = (async (url: string, options: RequestInit) => {
    if (url.includes('/oauth2/token')) {
      const body = options.body as URLSearchParams
      grants.push(`${body.get('grant_type')}:${body.get('refresh_token')}`)
      assert.notEqual(body.get('client_secret'), 'secret')
      return Response.json({ access_token: 'a', expires_in: 600, refresh_token: `r${grants.length}` })
    }
    if (url === 'https://signed') {
      assert.equal(options.headers, undefined)
      return Response.json({ members: [{ cust_id: 7, display_name: 'Driver' }] })
    }
    return Response.json({ link: 'https://signed' })
  }) as typeof fetch
  const client = createIracingClient(credentials, request, () => time)
  assert.deepEqual(await Promise.all([client.memberName(7), client.memberName(8)]), ['Driver', null])
  time = 600_000
  await client.memberName(7)
  assert.deepEqual(grants, ['password_limited:null', 'refresh_token:r1'])
})

test('a failed login is not retried until the lockout window passes', async () => {
  let time = 0
  let calls = 0
  const request = (async () => {
    calls++
    return Response.json({ error: 'unauthorized_client' }, { status: 400 })
  }) as typeof fetch
  const client = createIracingClient(credentials, request, () => time)
  await assert.rejects(client.memberName(7), IracingUnavailableError)
  await assert.rejects(client.memberName(7), IracingUnavailableError)
  assert.equal(calls, 1)
  time = 15 * 60 * 1000
  await assert.rejects(client.memberName(7), IracingUnavailableError)
  assert.equal(calls, 2)
})

test('the report shows result, class and rating changes', () => {
  const embed = raceReportEmbed(result([row({ cust_id: 2, finish_position: 0 }), row({})]), 1, '42')!
  const text = [embed.description, ...embed.fields!.map((field) => field.value)].join('\n')
  for (const expected of [
    '<@42> — P9 (Quali P8) 🇬🇧', 'Draft Master @ Talladega Superspeedway*', 'Overcast • 19 °C • Wind 9 km/h E',
    'Split: 1/3', 'Race length: 13 minutes', 'SoF: 2894', 'Best Lap: 0:49.0489',
    'iRating: 1956 → 1997 (+41)', 'Safety Rating: A 2.51 → A 2.40 (-0.11)', 'Incident points: 4',
  ]) assert.ok(text.includes(expected), `missing ${expected}\n${text}`)
  assert.equal(raceReportEmbed(result([row({})]), 99, '42'), null)
  assert.equal(formatLap(-1), '—')
})

test('team events and multi-class races use the driver row and class position', () => {
  const driver = row({ finish_position: 30, finish_position_in_class: 2 })
  const embed = raceReportEmbed(result([
    row({ cust_id: undefined, car_class_id: 9, finish_position: 0 }),
    row({ cust_id: undefined, driver_results: [driver] }),
  ]), 1, '42')!
  assert.match(embed.description!, /P3 in class/)
})

test('/link is private, TOGA only, validates the number and stops duplicates', async () => {
  const store = await tempStore()
  const handle = linkHandler('toga', store, { memberName: async (id) => id === 404 ? null : 'Driver' })
  const run = async (commandName: string, user: string, custId = 0, guildId = 'toga') => {
    let reply = ''
    await handle({
      commandName, guildId, user: { id: user, bot: false }, options: { getInteger: () => custId },
      deferReply: async (payload: any) => assert.equal(payload.flags, MessageFlags.Ephemeral),
      editReply: async (payload: any) => { reply = payload.content },
    } as unknown as ChatInputCommandInteraction)
    return reply
  }
  assert.equal(await run('link', 'a', 7, 'other'), '')
  assert.match(await run('link', 'a', 404), /no member/)
  assert.deepEqual(await store.read(), [])
  assert.match(await run('link', 'a', 7), /Driver/)
  assert.match(await run('link', 'b', 7), /already linked/)
  assert.match(await run('unlink', 'a'), /unlinked/)
  assert.match(await run('link', 'b', 7), /Driver/)
  assert.deepEqual((await store.read()).map((item) => item.discordId), ['b'])
})

test('simultaneous links are all saved', async () => {
  const store = await tempStore()
  await Promise.all([1, 2, 3, 4].map((id) => store.link(String(id), id, null)))
  assert.equal((await store.read()).length, 4)
})

test('each new race is posted once, retried if posting fails, and old races are skipped', async () => {
  const store = await tempStore()
  await store.link('42', 1, null)
  const later = new Date(Date.now() + 60_000).toISOString()
  const race = (subsessionId: number, startTime: string) => ({ subsessionId, startTime })
  const posts: APIEmbed[] = []
  let failing = true
  const options = {
    store,
    iracing: {
      recentRaces: async () => [race(100, later), race(50, '2020-01-01T00:00:00Z')],
      hostedRaces: async () => [race(100, later), race(101, later)],
      subsession: async (id: number) => ({ ...result([row({})]), subsession_id: id }),
    },
    isMember: async () => true,
    post: async (embed: APIEmbed) => {
      if (failing) throw new Error('Discord is down')
      posts.push(embed)
    },
  }
  const log = console.error
  console.error = () => {}
  await checkRaces(options)
  console.error = log
  failing = false
  await checkRaces({ ...options, isMember: async () => false })
  assert.equal(posts.length, 0)
  await checkRaces(options)
  await checkRaces(options)
  assert.equal(posts.length, 2)
})
