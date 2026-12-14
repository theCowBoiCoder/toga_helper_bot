# TOGA Motorsport Tools

Nuxt-based admin tools for the TOGA Motorsport Discord community.

## Message Embed Manager

Use the Message Embeds tab to create editable Discord messages made from one or more embeds. This is useful for rules, race information, onboarding steps, SimGrid instructions, and other static server posts.

Each saved message can contain up to 10 embed blocks, which is Discord's limit for one message. Publishing a saved message updates the existing Discord message when possible, or creates a new one if the previous message was deleted.

## Reaction Role Embed Builder

This first tool lets you configure a Discord embed, map reactions to Discord role IDs, publish the embed into a channel, and run a bot that adds or removes roles when members react.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and fill in:

   ```bash
   DISCORD_BOT_TOKEN=
   DISCORD_GUILD_ID=
   DISCORD_CLIENT_ID=
   DISCORD_CLIENT_SECRET=
   DISCORD_REDIRECT_URI=
   AUTH_SESSION_SECRET=
   AUTH_ALLOWED_USER_IDS=
   ADMIN_API_KEY=
   ```

3. In the Discord Developer Portal, create an OAuth2 redirect URL for the web admin:

   ```text
   https://your-domain.example/api/auth/discord/callback
   ```

   Use the same value for `DISCORD_REDIRECT_URI`. Set `AUTH_SESSION_SECRET` to a long random string. Set `AUTH_ALLOWED_USER_IDS` to a comma-separated list of Discord user IDs that can access the admin. If you leave it blank, any Discord account that completes OAuth can log in.

4. In the Discord Developer Portal, enable these bot privileged/intents where needed:

   - Server Members Intent
   - Message Content is not required

5. Invite the bot with permissions for:

   - View Channels
   - Send Messages
   - Embed Links
   - Add Reactions
   - Manage Roles
   - Read Message History

The bot role must be higher than any roles it needs to assign.

## Draft Storage

Drafts are saved in JSON files under `data/`:

- `data/message-embeds.json`
- `data/reaction-role-embeds.json`

They persist indefinitely on the server as long as those files remain in place. For a VPS or dedicated server, that means they survive app restarts and redeploys if you keep the `data/` directory. For ephemeral hosts or container platforms, mount `data/` as persistent storage or replace this with a database before relying on it in production.

## Run Locally

Start the Nuxt admin app:

```bash
npm run dev
```

Start the reaction listener in a second terminal:

```bash
npm run bot
```

Open `http://127.0.0.1:3000/`, refresh Discord data, then choose either:

- Message Embeds: create/edit informational embed messages and publish them to a channel.
- Reaction Roles: choose the channel and roles, save the draft, publish it, and keep the bot running so reactions can manage roles.

## Verification

```bash
npm run typecheck
npm run build
```

## Private /my-races command

Deploy the TOGA website gateway endpoint first. Set the same dedicated secret of at least 32 characters as DISCORD_RACE_HUB_GATEWAY_SECRET on both production services. Restart the helper. When its token matches the Motorsport Bot application and its guild is TOGA, it upserts only /my-races. The response is private and uses the TOGA Race Hub. Verify a linked and unlinked account, then run /dashboard and /help from the test channel.

### Race staff roster buttons

The gateway handles staff roster buttons from the TOGA website using the existing Race Hub gateway secret. Deploy the website endpoint and migration first. Then update the helper checkout and restart `toga-reaction-role-bot`. Staff roles and the private channel are configured on the website. Button replies are private.
