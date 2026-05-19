import { getAuthConfig, isAuthConfigured } from '../../utils/auth'

function present(value: string) {
  return Boolean(value && value.trim())
}

export default defineEventHandler(() => {
  const config = getAuthConfig()

  return {
    configured: isAuthConfigured(),
    env: {
      DISCORD_CLIENT_ID: present(config.discordClientId),
      DISCORD_CLIENT_SECRET: present(config.discordClientSecret),
      DISCORD_REDIRECT_URI: present(config.discordRedirectUri),
      AUTH_SESSION_SECRET: present(config.authSessionSecret),
      AUTH_ALLOWED_USER_IDS: present(config.authAllowedUserIds),
    },
    redirectUri: config.discordRedirectUri || null,
  }
})
