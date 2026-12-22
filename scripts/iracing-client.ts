import { createHash } from 'node:crypto'
import type { SubsessionResult } from '../utils/raceReport'

const tokenUrl = 'https://oauth.iracing.com/oauth2/token'
const dataUrl = 'https://members-ng.iracing.com'

export type IracingCredentials = { clientId: string; clientSecret: string; username: string; password: string }

/** iRacing asked us to stop for a while, or refused our credentials. Don't call again until `retryAt`. */
export class IracingUnavailableError extends Error {
  constructor(message: string, readonly retryAt: number) {
    super(message)
  }
}

/** iRacing never accepts the raw secret: it wants base64(sha256(secret + lowercased id)). */
export function maskSecret(secret: string, id: string) {
  return createHash('sha256').update(secret + id.trim().toLowerCase(), 'utf8').digest('base64')
}

export function readIracingCredentials(env: NodeJS.ProcessEnv): IracingCredentials | null {
  const { IRACING_CLIENT_ID, IRACING_CLIENT_SECRET, IRACING_USERNAME, IRACING_PASSWORD } = env
  if (!IRACING_CLIENT_ID || !IRACING_CLIENT_SECRET || !IRACING_USERNAME || !IRACING_PASSWORD) return null
  return {
    clientId: IRACING_CLIENT_ID,
    clientSecret: IRACING_CLIENT_SECRET,
    username: IRACING_USERNAME,
    password: IRACING_PASSWORD,
  }
}

type Token = { accessToken: string; expiresAt: number; refreshToken?: string }
type RaceRef = { subsessionId: number; startTime: string }

export type IracingClient = ReturnType<typeof createIracingClient>

export function createIracingClient(credentials: IracingCredentials, request: typeof fetch = fetch, now = Date.now) {
  let token: Token | null = null
  let pending: Promise<string> | null = null
  let blockedUntil = 0

  const send = (url: string, init: RequestInit = {}) => request(url, { ...init, signal: AbortSignal.timeout(20000) })

  function block(message: string, seconds: number) {
    blockedUntil = now() + seconds * 1000
    return new IracingUnavailableError(message, blockedUntil)
  }

  async function requestToken(grant: Record<string, string>) {
    const response = await send(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: credentials.clientId,
        client_secret: maskSecret(credentials.clientSecret, credentials.clientId),
        ...grant,
      }),
    })
    if (!response.ok) {
      const retryAfter = Number(response.headers.get('retry-after'))
      const body = await response.json().catch(() => ({}))
      return { ok: false as const, reason: `${response.status} ${body?.error ?? ''}`.trim(), retryAfter }
    }
    const body = await response.json()
    token = {
      accessToken: body.access_token,
      // Renew a little early so a token can't expire mid-request.
      expiresAt: now() + Math.max((body.expires_in ?? 600) - 30, 0) * 1000,
      refreshToken: body.refresh_token,
    }
    return { ok: true as const, accessToken: token.accessToken }
  }

  async function authenticate() {
    const refreshToken = token?.refreshToken
    // Refresh tokens are single use, so drop it before trying.
    token = null
    if (refreshToken) {
      const refreshed = await requestToken({ grant_type: 'refresh_token', refresh_token: refreshToken })
      if (refreshed.ok) return refreshed.accessToken
    }
    const signedIn = await requestToken({
      grant_type: 'password_limited',
      username: credentials.username,
      password: maskSecret(credentials.password, credentials.username),
      scope: 'iracing.auth',
    })
    if (signedIn.ok) return signedIn.accessToken
    // iRacing locks clients out for repeated failed logins, so wait at least 15 minutes.
    throw block(`iRacing login failed (${signedIn.reason})`, Math.max(signedIn.retryAfter || 0, 15 * 60))
  }

  function accessToken() {
    if (token && token.expiresAt > now()) return Promise.resolve(token.accessToken)
    pending ??= authenticate().finally(() => { pending = null })
    return pending
  }

  async function get(path: string, params: Record<string, string>) {
    if (blockedUntil > now()) throw new IracingUnavailableError('iRacing is paused after an earlier error', blockedUntil)

    const url = `${dataUrl}${path}?${new URLSearchParams(params)}`
    const call = async () => send(url, { headers: { Authorization: `Bearer ${await accessToken()}` } })
    let response = await call()
    if (response.status === 401) {
      if (token) token.expiresAt = 0
      response = await call()
      if (response.status === 401) throw block('iRacing rejected the access token', 15 * 60)
    }
    if (response.status === 429) {
      const reset = Number(response.headers.get('x-ratelimit-reset')) - now() / 1000
      throw block('iRacing rate limit reached', reset > 0 ? Math.min(reset, 15 * 60) : 60)
    }
    if (response.status === 503) throw block('iRacing is down for maintenance', 5 * 60)
    if (!response.ok) throw new Error(`iRacing ${path} failed (${response.status})`)

    const body = await response.json()
    // Most endpoints answer with a short-lived signed link to the real data.
    return typeof body.link === 'string' ? download(body.link) : body
  }

  async function download(url: string) {
    const response = await send(url)
    if (!response.ok) throw new Error(`iRacing data download failed (${response.status})`)
    return response.json()
  }

  return {
    /** The member's iRacing name, or null when the customer number doesn't exist. */
    async memberName(custId: number): Promise<string | null> {
      const body = await get('/data/member/get', { cust_ids: String(custId) })
      const member = body.members?.find((item: { cust_id: number }) => item.cust_id === custId)
      return member?.display_name ?? null
    },

    /** The member's latest official races. */
    async recentRaces(custId: number): Promise<RaceRef[]> {
      const body = await get('/data/stats/member_recent_races', { cust_id: String(custId) })
      return (body.races ?? []).map((race: { subsession_id: number; session_start_time: string }) => ({
        subsessionId: race.subsession_id,
        startTime: race.session_start_time,
      }))
    },

    /** Hosted and league sessions the member took part in. */
    async hostedRaces(custId: number, since: number): Promise<RaceRef[]> {
      const body = await get('/data/results/search_hosted', {
        cust_id: String(custId),
        start_range_begin: `${new Date(since).toISOString().slice(0, 16)}Z`,
      })
      const chunks = body.data?.chunk_info
      const races: RaceRef[] = []
      for (const file of chunks?.chunk_file_names ?? []) {
        for (const row of await download(chunks.base_download_url + file)) {
          races.push({ subsessionId: row.subsession_id, startTime: row.start_time })
        }
      }
      return races
    },

    subsession(subsessionId: number): Promise<SubsessionResult> {
      return get('/data/results/get', { subsession_id: String(subsessionId) })
    },
  }
}
