# TOGA Motorsport Tools

Nuxt-based admin tools for the TOGA Motorsport Discord community.

## Message Embed Manager

Use the Message Embeds tab to create editable Discord messages made from one or more embeds. This is useful for rules, race information, onboarding steps, SimGrid instructions, and other static server posts.

Each saved message can contain up to 10 embed blocks, which is Discord's limit for one message. Publishing a saved message updates the existing Discord message when possible, or creates a new one if the previous message was deleted.

## Reaction Role Embed Builder

This first tool lets you configure a Discord embed, map reactions to Discord role IDs, publish the embed into a channel, and run a bot that adds or removes roles when members react.

## FAQ & Auto-replies

Use the FAQ & Auto-replies tab so members can find answers without asking staff. Each entry has a question, an answer (Discord markdown, links and `<#channel>` mentions all work), and optional trigger phrases.

- **`/faq`**: members type `/faq`, start typing a topic and pick it from the suggestions. Only the member sees the answer, unless they set `share: True` to post it for the channel, for example when helping someone else.
- **Keyword auto-replies**: when a message contains every word of a trigger phrase, in any order and ignoring punctuation, the bot replies with the answer. For example, `server password` matches "what's the password for the server?". If several entries match, the phrase with the most words wins. The same answer is not repeated in a channel within 2 minutes.
  - Use phrases of two or more words where you can. A single word like `password` also fires on unrelated chat.
  - Use "Only auto-reply in these channels" for answers that only some members should see, such as server passwords. Leave it empty to allow every channel.
  - Untick auto-reply to keep an entry `/faq`-only.

Entries are saved to `data/faqs.json`, which is git-ignored because it may contain passwords. The bot reloads the file when it changes, so edits take effect without a restart.

To turn on keyword auto-replies:

1. In the Discord Developer Portal, open the bot application, go to **Bot → Privileged Gateway Intents** and enable **Message Content Intent**.
2. Set `FAQ_KEYWORD_REPLIES=true` in `.env` and restart `npm run bot`.

Do it in that order. If the variable is set but the intent is off, Discord refuses the bot's login. `/faq` works without either step.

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
   - Message Content Intent, only if you use FAQ keyword auto-replies (see above)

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
npm test
npm run typecheck
npm run build
```

## Private /my-races command

Deploy the TOGA website gateway endpoint first. Set the same dedicated secret of at least 32 characters as DISCORD_RACE_HUB_GATEWAY_SECRET on both production services. Restart the helper. When its token matches the Motorsport Bot application and its guild is TOGA, it upserts only /my-races. The response is private and uses the TOGA Race Hub. Verify a linked and unlinked account, then run /dashboard and /help from the test channel.

### Race staff roster buttons

The gateway handles staff roster buttons from the TOGA website using the existing Race Hub gateway secret. Deploy the website endpoint and migration first. Then update the helper checkout and restart `toga-reaction-role-bot`. Staff roles and the private channel are configured on the website. Button replies are private.

### Race check-in buttons

The gateway also forwards the **Check in**, **Not attending**, **My status** and withdrawal buttons on the website's race check-in posts (custom IDs `toga-entry:<round>:<action>` and `simgrid-entry:<race>:<action>`) to `POST /api/discord/toga-check-in`, using the same Race Hub gateway secret. The website checks the race, the member's own entry and whether check-in is still open; the bot only passes the press on and replies privately with the answer. Update the helper and restart `toga-reaction-role-bot` before setting `DISCORD_TOGA_CHECK_IN_BUTTONS=true` or `DISCORD_SIMGRID_CHECK_IN_BUTTONS=true` on the website.

## iRacing links and race reports

These run only in the TOGA Discord server.

- `/link customer_number:123456` links a member's iRacing account. The reply is private.
- `/unlink` removes the link and stops their reports.
- Every 5 minutes the bot checks each linked driver and posts a report for every race they have finished since linking: official, hosted and league. Races that started more than 48 hours ago are skipped, and so are league results the bot's iRacing account is not allowed to view.

A member can link any customer number that is not already taken, because iRacing gives the bot no way to prove who owns it. To correct a wrong claim, stop the bot, remove the entry from `data/iracing-links.json` and start it again. That file is git-ignored, so back it up with the rest of `data/`.

To turn on race reports:

1. Get a `password_limited` OAuth client ID and secret from iRacing. An old iRacing email and password login is not enough by itself. As of December 2026, iRacing's [registration page](https://oauth.iracing.com/oauth2/book/client_registration.html) says new client IDs are paused.
2. In Discord, give the bot View Channel, Send Messages and Embed Links in the report channel, then right-click the channel and choose **Copy Channel ID** (needs Developer Mode).
3. Fill in the five `IRACING_` values in `.env`, then restart `toga-reaction-role-bot`.

`/link` works before this is done. The bot just can't check the number or post reports yet.
