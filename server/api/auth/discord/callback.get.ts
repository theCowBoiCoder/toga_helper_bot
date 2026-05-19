import { createError, getQuery, sendRedirect } from 'h3'
import { clearAuthCookies, getAuthConfig, getOauthState, isAllowedDiscordUser, isAuthConfigured, setAuthSession } from '../../../utils/auth'

type DiscordTokenResponse = {
  access_token: string
  token_type: string
}

type DiscordUserResponse = {
  id: string
  username: string
  avatar?: string | null
}

export default defineEventHandler(async (event) => {
  if (!isAuthConfigured()) {
    throw createError({
      statusCode: 500,
      statusMessage: 'Discord OAuth is not configured',
    })
  }

  const query = getQuery(event)
  const code = typeof query.code === 'string' ? query.code : null
  const state = typeof query.state === 'string' ? query.state : null

  if (!code || !state || state !== getOauthState(event)) {
    clearAuthCookies(event)
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid Discord OAuth response',
    })
  }

  const config = getAuthConfig()
  const tokenResponse = await $fetch<DiscordTokenResponse>('https://discord.com/api/oauth2/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: config.discordClientId,
      client_secret: config.discordClientSecret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: config.discordRedirectUri,
    }),
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
    },
  })

  const user = await $fetch<DiscordUserResponse>('https://discord.com/api/users/@me', {
    headers: {
      authorization: `${tokenResponse.token_type} ${tokenResponse.access_token}`,
    },
  })

  if (!isAllowedDiscordUser(user.id)) {
    clearAuthCookies(event)
    throw createError({
      statusCode: 403,
      statusMessage: 'Your Discord account is not allowed to access this admin',
    })
  }

  setAuthSession(event, {
    id: user.id,
    username: user.username,
    avatar: user.avatar,
    expiresAt: Date.now() + 1000 * 60 * 60 * 24 * 7,
  })

  return sendRedirect(event, '/')
})
