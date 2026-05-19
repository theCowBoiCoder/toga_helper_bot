import { randomUUID } from 'node:crypto'
import { createError, sendRedirect } from 'h3'
import { getAuthConfig, isAuthConfigured, setOauthState } from '../../../utils/auth'

export default defineEventHandler(async (event) => {
  if (!isAuthConfigured()) {
    throw createError({
      statusCode: 500,
      statusMessage: 'Discord OAuth is not configured',
    })
  }

  const config = getAuthConfig()
  const state = randomUUID()
  const params = new URLSearchParams({
    client_id: config.discordClientId,
    redirect_uri: config.discordRedirectUri,
    response_type: 'code',
    scope: 'identify',
    state,
  })

  setOauthState(event, state)
  return sendRedirect(event, `https://discord.com/oauth2/authorize?${params}`)
})
