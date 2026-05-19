import { getAuthSession, getDiscordAvatarUrl, isAuthConfigured } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  const session = await getAuthSession(event)

  return {
    configured: isAuthConfigured(),
    authenticated: Boolean(session),
    user: session
      ? {
          id: session.id,
          username: session.username,
          avatarUrl: getDiscordAvatarUrl(session),
        }
      : null,
  }
})
