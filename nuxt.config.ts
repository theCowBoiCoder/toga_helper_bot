export default defineNuxtConfig({
  compatibilityDate: '2026-05-18',
  devtools: { enabled: true },
  css: ['~/assets/css/main.css'],
  runtimeConfig: {
    discordBotToken: process.env.DISCORD_BOT_TOKEN,
    discordGuildId: process.env.DISCORD_GUILD_ID,
    discordClientId: process.env.DISCORD_CLIENT_ID,
    discordClientSecret: process.env.DISCORD_CLIENT_SECRET,
    discordRedirectUri: process.env.DISCORD_REDIRECT_URI,
    authSessionSecret: process.env.AUTH_SESSION_SECRET,
    authAllowedUserIds: process.env.AUTH_ALLOWED_USER_IDS,
    adminApiKey: process.env.ADMIN_API_KEY,
  },
})
