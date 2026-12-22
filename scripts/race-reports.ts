import type { APIEmbed } from 'discord.js'
import { raceReportEmbed, type SubsessionResult } from '../utils/raceReport'
import { IracingUnavailableError, type IracingClient } from './iracing-client'
import type { IracingLink, LinkStore } from './iracing-links'

// Races that started longer ago than this are never posted, so an outage can't cause a
// flood of old reports. It is long enough for a 24 hour race.
const maxAgeMs = 48 * 60 * 60 * 1000

type Options = {
  store: Pick<LinkStore, 'read' | 'markReported'>
  iracing: Omit<IracingClient, 'memberName'>
  isMember: (discordId: string) => Promise<boolean>
  post: (embed: APIEmbed) => Promise<unknown>
  now?: () => number
}

/** Checks every linked driver once and posts a report for each newly finished race. */
export async function checkRaces({ store, iracing, isMember, post, now = Date.now }: Options) {
  const results = new Map<number, SubsessionResult>()

  async function checkDriver(link: IracingLink) {
    if (!await isMember(link.discordId)) return

    const since = Math.max(Date.parse(link.linkedAt), now() - maxAgeMs)
    const races = await iracing.recentRaces(link.custId)
    try {
      races.push(...await iracing.hostedRaces(link.custId, since))
    } catch (error) {
      if (error instanceof IracingUnavailableError) throw error
      console.error(`Hosted race search failed for ${link.custId}:`, error)
    }

    const fresh = new Map(races
      .filter((race) => Date.parse(race.startTime) >= since && !link.reported.includes(race.subsessionId))
      .sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime))
      .map((race) => [race.subsessionId, race]))

    for (const subsessionId of fresh.keys()) {
      const result = results.get(subsessionId) ?? await iracing.subsession(subsessionId)
      results.set(subsessionId, result)

      // Someone may have run /unlink or /link while we were waiting on iRacing.
      const current = (await store.read()).find((item) => item.discordId === link.discordId)
      if (current?.custId !== link.custId) return

      const embed = raceReportEmbed(result, link.custId, link.discordId)
      if (embed) await post(embed)
      await store.markReported(link.discordId, link.custId, subsessionId)
    }
  }

  for (const link of await store.read()) {
    try {
      await checkDriver(link)
    } catch (error) {
      if (error instanceof IracingUnavailableError) {
        console.error(`Race reports paused until ${new Date(error.retryAt).toISOString()}: ${error.message}`)
        return
      }
      console.error(`Race report check failed for ${link.custId}:`, error)
    }
  }
}
