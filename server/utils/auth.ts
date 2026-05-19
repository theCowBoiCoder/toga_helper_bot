import { createHmac, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'
import { getCookie, setCookie } from 'h3'

export type AuthSession = {
  id: string
  username: string
  avatar?: string | null
  expiresAt: number
}

const sessionCookie = 'toga_admin_session'
const stateCookie = 'toga_oauth_state'
const sessionMaxAge = 60 * 60 * 24 * 7

function base64url(input: string) {
  return Buffer.from(input, 'utf8').toString('base64url')
}

function fromBase64url(input: string) {
  return Buffer.from(input, 'base64url').toString('utf8')
}

function sign(value: string) {
  const secret = useRuntimeConfig().authSessionSecret
  return createHmac('sha256', secret).update(value).digest('base64url')
}

function parseAllowedUsers() {
  const raw = useRuntimeConfig().authAllowedUserIds || ''
  return raw.split(',').map((id) => id.trim()).filter(Boolean)
}

export function isAuthConfigured() {
  const config = useRuntimeConfig()
  return Boolean(config.discordClientId && config.discordClientSecret && config.discordRedirectUri && config.authSessionSecret)
}

export function getDiscordAvatarUrl(session: AuthSession) {
  if (!session.avatar) {
    return null
  }

  return `https://cdn.discordapp.com/avatars/${session.id}/${session.avatar}.png?size=64`
}

export function isAllowedDiscordUser(id: string) {
  const allowedUsers = parseAllowedUsers()
  return allowedUsers.length === 0 || allowedUsers.includes(id)
}

export function createSessionToken(session: AuthSession) {
  const payload = base64url(JSON.stringify(session))
  return `${payload}.${sign(payload)}`
}

export function clearAuthCookies(event: H3Event) {
  setCookie(event, sessionCookie, '', {
    httpOnly: true,
    maxAge: 0,
    path: '/',
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  })
  setCookie(event, stateCookie, '', {
    httpOnly: true,
    maxAge: 0,
    path: '/',
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  })
}

export function setAuthSession(event: H3Event, session: AuthSession) {
  setCookie(event, sessionCookie, createSessionToken(session), {
    httpOnly: true,
    maxAge: sessionMaxAge,
    path: '/',
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  })
}

export function setOauthState(event: H3Event, state: string) {
  setCookie(event, stateCookie, state, {
    httpOnly: true,
    maxAge: 60 * 10,
    path: '/',
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  })
}

export function getOauthState(event: H3Event) {
  return getCookie(event, stateCookie)
}

export async function getAuthSession(event: H3Event): Promise<AuthSession | null> {
  const token = getCookie(event, sessionCookie)

  if (!token) {
    return null
  }

  const [payload, signature] = token.split('.')

  if (!payload || !signature) {
    return null
  }

  const expected = sign(payload)
  const actualBuffer = Buffer.from(signature)
  const expectedBuffer = Buffer.from(expected)

  if (actualBuffer.length !== expectedBuffer.length || !timingSafeEqual(actualBuffer, expectedBuffer)) {
    return null
  }

  const session = JSON.parse(fromBase64url(payload)) as AuthSession

  if (session.expiresAt < Date.now() || !isAllowedDiscordUser(session.id)) {
    return null
  }

  return session
}

export const authCookieNames = {
  session: sessionCookie,
  state: stateCookie,
}
