<script setup lang="ts">
import { computed, ref } from 'vue'
import { FileText, HelpCircle, LogIn, LogOut, Plus, RefreshCcw, Save, Send, ShieldCheck, Trash2 } from '@lucide/vue'
import type { FaqEntry } from '../types/faq'
import type { MessageEmbedBlock, MessageEmbedSet } from '../types/message-embed'
import type { ReactionRoleEmbed, ReactionRoleOption } from '../types/reaction-role'

type DiscordChannel = { id: string; name: string }
type DiscordRole = { id: string; name: string; color: number }
type ToolMode = 'message' | 'reaction' | 'faq'
type AuthMe = {
  configured: boolean
  authenticated: boolean
  user: null | {
    id: string
    username: string
    avatarUrl: string | null
  }
}

const mode = ref<ToolMode>('message')
const adminKey = ref('')
const status = ref('')
const loading = ref(false)

function localId() {
  if (globalThis.crypto && 'randomUUID' in globalThis.crypto) {
    return globalThis.crypto.randomUUID()
  }

  return `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

const blankRole = (): ReactionRoleOption => ({
  id: localId(),
  emoji: '🏁',
  roleId: '',
  label: '',
  description: '',
})

const blankReactionEmbed = (): ReactionRoleEmbed => ({
  id: '',
  title: 'TOGA Motorsport Race Notifications',
  description: 'Choose the race alerts you want to receive. React below to toggle each role.',
  channelId: '',
  color: '#ff3d57',
  status: 'draft',
  createdAt: '',
  updatedAt: '',
  roles: [
    { ...blankRole(), emoji: '🏎️', label: 'Assetto Corsa Competizione' },
    { ...blankRole(), emoji: '🏁', label: 'iRacing' },
  ],
})

const blankMessageBlock = (): MessageEmbedBlock => ({
  id: localId(),
  title: '',
  description: '',
  color: '#d727b8',
})

const blankMessageSet = (): MessageEmbedSet => ({
  id: '',
  name: 'Race Information',
  channelId: '',
  status: 'draft',
  createdAt: '',
  updatedAt: '',
  embeds: [
    {
      ...blankMessageBlock(),
      title: 'How To Join A TOGA Race / Championship',
      description: 'Toga Motorsport hosts lots of events on SimGrid. Please follow our SimGrid page to be able to browse and register to our races and championships. Link below 👇\n\nBoosting our SimGrid page will give you free entry to some of our events.\n\nhttps://www.thesimgrid.com/hosts/toga-motorsport\n\n*Please note some races / championships have criteria, information will be provided in the event information.',
    },
    {
      ...blankMessageBlock(),
      title: 'How To Get Race / Championship Role',
      description: 'Each Race / Championship with have its own category & channels in the discord server, without the event role you will NOT have access to the Race / Championship channels and all the information needed to gain access to the practice server, race server, listen to the race brief, be notified when the race server goes live or any changes to the event or be able to talk to other drivers taking part in the event.\n\nOnce registered to a race the role should be automatically assigned to you, if not please follow the step below.\n\nTo gain access is simple, once registered to an event you will see "Assign Discord Role" button in the event communications section on Sim Grid. Once you have clicked on that button your now have the correct role and access to the registered event dedicated channel.',
    },
  ],
})

const blankFaq = (): FaqEntry => ({
  id: '',
  question: '',
  answer: '',
  keywords: [],
  autoReply: true,
  channelIds: [],
  enabled: true,
  color: '#ff3d57',
  createdAt: '',
  updatedAt: '',
})

const reactionForm = ref<ReactionRoleEmbed>(blankReactionEmbed())
const messageForm = ref<MessageEmbedSet>(blankMessageSet())
const faqForm = ref<FaqEntry>(blankFaq())

// Keywords are edited as one phrase per line.
const faqKeywordsText = computed({
  get: () => faqForm.value.keywords.join('\n'),
  set: (value: string) => {
    faqForm.value.keywords = value.split('\n')
  },
})

const { data: auth, refresh: refreshAuth } = await useFetch<AuthMe>('/api/auth/me', {
  default: () => ({ configured: false, authenticated: false, user: null }),
})

const { data: reactionEmbeds, refresh: refreshReactionEmbeds } = await useFetch<ReactionRoleEmbed[]>('/api/reaction-role-embeds', {
  default: () => [],
})

const { data: messageEmbeds, refresh: refreshMessageEmbeds } = await useFetch<MessageEmbedSet[]>('/api/message-embeds', {
  default: () => [],
})

const { data: channels, refresh: refreshChannels } = await useFetch<DiscordChannel[]>('/api/discord/channels', {
  default: () => [],
  server: false,
  lazy: true,
})

const { data: roles, refresh: refreshRoles } = await useFetch<DiscordRole[]>('/api/discord/roles', {
  default: () => [],
  server: false,
  lazy: true,
})

const { data: faqs, refresh: refreshFaqs } = await useFetch<FaqEntry[]>('/api/faqs', {
  default: () => [],
})

const savedFaqs = computed(() => faqs.value ?? [])
const faqKeywordPreview = computed(() => faqForm.value.keywords.map((keyword) => keyword.trim()).filter(Boolean))
const savedReactionEmbeds = computed(() => reactionEmbeds.value ?? [])
const savedMessageEmbeds = computed(() => messageEmbeds.value ?? [])
const loginRequired = computed(() => Boolean(auth.value?.configured && !auth.value.authenticated))

function headers() {
  return adminKey.value ? { 'x-admin-key': adminKey.value } : undefined
}

function loginWithDiscord() {
  window.location.href = '/api/auth/discord/login'
}

async function logout() {
  await $fetch('/api/auth/logout', { method: 'POST' })
  await refreshAuth()
  window.location.href = '/'
}

function editReactionEmbed(embed: ReactionRoleEmbed) {
  reactionForm.value = JSON.parse(JSON.stringify(embed))
  mode.value = 'reaction'
}

function newReactionEmbed() {
  reactionForm.value = blankReactionEmbed()
  mode.value = 'reaction'
}

function addRole() {
  reactionForm.value.roles.push(blankRole())
}

function removeRole(id: string) {
  reactionForm.value.roles = reactionForm.value.roles.filter((role) => role.id !== id)
}

async function saveReactionEmbed() {
  loading.value = true
  status.value = 'Saving reaction role embed...'

  try {
    const saved = await $fetch<ReactionRoleEmbed>('/api/reaction-role-embeds', {
      method: 'POST',
      headers: headers(),
      body: reactionForm.value,
    })

    reactionForm.value = JSON.parse(JSON.stringify(saved))
    await refreshReactionEmbeds()
    status.value = 'Reaction role embed saved.'
    return saved
  } catch (error) {
    status.value = error instanceof Error ? error.message : 'Save failed.'
    return null
  } finally {
    loading.value = false
  }
}

async function publishReactionEmbed() {
  const saved = await saveReactionEmbed()

  if (!saved) {
    return
  }

  loading.value = true
  status.value = 'Publishing reaction role embed...'

  try {
    const published = await $fetch<ReactionRoleEmbed>(`/api/reaction-role-embeds/${saved.id}/publish`, {
      method: 'POST',
      headers: headers(),
    })

    reactionForm.value = JSON.parse(JSON.stringify(published))
    await refreshReactionEmbeds()
    status.value = 'Reaction role embed published.'
  } catch (error) {
    status.value = error instanceof Error ? error.message : 'Publish failed.'
  } finally {
    loading.value = false
  }
}

function editMessageEmbed(set: MessageEmbedSet) {
  messageForm.value = JSON.parse(JSON.stringify(set))
  mode.value = 'message'
}

function newMessageEmbed() {
  messageForm.value = blankMessageSet()
  mode.value = 'message'
}

function addMessageBlock() {
  if (messageForm.value.embeds.length >= 10) {
    status.value = 'Discord allows up to 10 embeds in one message.'
    return
  }

  messageForm.value.embeds.push(blankMessageBlock())
}

function removeMessageBlock(id: string) {
  messageForm.value.embeds = messageForm.value.embeds.filter((embed) => embed.id !== id)
}

async function saveMessageEmbed() {
  loading.value = true
  status.value = 'Saving message embeds...'

  try {
    const saved = await $fetch<MessageEmbedSet>('/api/message-embeds', {
      method: 'POST',
      headers: headers(),
      body: messageForm.value,
    })

    messageForm.value = JSON.parse(JSON.stringify(saved))
    await refreshMessageEmbeds()
    status.value = 'Message embeds saved.'
    return saved
  } catch (error) {
    status.value = error instanceof Error ? error.message : 'Save failed.'
    return null
  } finally {
    loading.value = false
  }
}

async function publishMessageEmbed() {
  const saved = await saveMessageEmbed()

  if (!saved) {
    return
  }

  loading.value = true
  status.value = 'Publishing message embeds...'

  try {
    const published = await $fetch<MessageEmbedSet>(`/api/message-embeds/${saved.id}/publish`, {
      method: 'POST',
      headers: headers(),
    })

    messageForm.value = JSON.parse(JSON.stringify(published))
    await refreshMessageEmbeds()
    status.value = 'Message embeds published.'
  } catch (error) {
    status.value = error instanceof Error ? error.message : 'Publish failed.'
  } finally {
    loading.value = false
  }
}

function editFaq(faq: FaqEntry) {
  faqForm.value = JSON.parse(JSON.stringify(faq))
  mode.value = 'faq'
}

function newFaq() {
  faqForm.value = blankFaq()
  mode.value = 'faq'
}

async function saveFaq() {
  loading.value = true
  status.value = 'Saving FAQ...'

  try {
    const saved = await $fetch<FaqEntry>('/api/faqs', {
      method: 'POST',
      headers: headers(),
      body: faqForm.value,
    })

    faqForm.value = JSON.parse(JSON.stringify(saved))
    await refreshFaqs()
    status.value = 'FAQ saved. The bot picks up changes automatically.'
  } catch (error) {
    status.value = error instanceof Error ? error.message : 'Save failed.'
  } finally {
    loading.value = false
  }
}

async function deleteFaqEntry() {
  if (!faqForm.value.id || !window.confirm(`Delete the FAQ "${faqForm.value.question}"?`)) {
    return
  }

  loading.value = true
  status.value = 'Deleting FAQ...'

  try {
    await $fetch(`/api/faqs/${faqForm.value.id}`, {
      method: 'DELETE',
      headers: headers(),
    })

    faqForm.value = blankFaq()
    await refreshFaqs()
    status.value = 'FAQ deleted.'
  } catch (error) {
    status.value = error instanceof Error ? error.message : 'Delete failed.'
  } finally {
    loading.value = false
  }
}

function channelName(id: string) {
  const channel = channels.value?.find((item) => item.id === id)
  return channel ? `#${channel.name}` : id
}

async function refreshDiscordData() {
  status.value = 'Refreshing Discord channels and roles...'
  await Promise.all([refreshChannels(), refreshRoles()])
  status.value = 'Discord data refreshed.'
}
</script>

<template>
  <main class="app-shell">
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark">
          TM
        </div>
        <div>
          <p class="eyebrow">
            TOGA Motorsport
          </p>
          <h1>Discord Tools</h1>
        </div>
      </div>
      <button v-if="!loginRequired" class="button ghost" type="button" title="Refresh Discord data" @click="refreshDiscordData">
        <RefreshCcw :size="18" />
        Refresh Discord
      </button>
    </header>

    <section v-if="loginRequired" class="auth-shell">
      <div class="auth-card">
        <div class="auth-copy">
          <span class="auth-kicker">Private Admin</span>
          <h2>Manage TOGA Discord tools</h2>
          <p>
            Sign in with Discord to edit information embeds, publish server messages, and manage reaction-role panels.
          </p>
          <div class="auth-features">
            <span>OAuth protected</span>
            <span>Saved drafts</span>
            <span>Discord publishing</span>
          </div>
        </div>
        <div class="auth-action">
          <div class="discord-badge">
            <ShieldCheck :size="20" />
            TOGA Motorsport
          </div>
          <button class="button primary discord-login" type="button" @click="loginWithDiscord">
            <LogIn :size="18" />
            Continue With Discord
          </button>
        </div>
      </div>
    </section>

    <div v-else-if="auth?.configured" class="account-bar">
      <div class="account-user">
        <img v-if="auth.user?.avatarUrl" :src="auth.user.avatarUrl" alt="">
        <span>{{ auth.user?.username }}</span>
      </div>
      <button class="button ghost" type="button" @click="logout">
        <LogOut :size="18" />
        Logout
      </button>
    </div>

    <div v-if="!loginRequired" class="tool-tabs" role="tablist" aria-label="Discord tools">
      <button class="tab-button" :class="{ active: mode === 'message' }" type="button" @click="mode = 'message'">
        <FileText :size="18" />
        Message Embeds
      </button>
      <button class="tab-button" :class="{ active: mode === 'reaction' }" type="button" @click="mode = 'reaction'">
        <ShieldCheck :size="18" />
        Reaction Roles
      </button>
      <button class="tab-button" :class="{ active: mode === 'faq' }" type="button" @click="mode = 'faq'">
        <HelpCircle :size="18" />
        FAQ &amp; Auto-replies
      </button>
    </div>

    <div v-if="!loginRequired" class="layout">
      <section class="panel">
        <div class="panel-inner">
          <div class="form-grid">
            <div class="field full">
              <label for="adminKey">Admin key</label>
              <input id="adminKey" v-model="adminKey" type="password" autocomplete="off" placeholder="Optional unless ADMIN_API_KEY is set">
            </div>
          </div>

          <template v-if="mode === 'message'">
            <div class="section-heading">
              <h2>Message Embed Setup</h2>
              <button class="button ghost" type="button" @click="newMessageEmbed">
                <Plus :size="18" />
                New
              </button>
            </div>

            <div class="form-grid">
              <div class="field">
                <label for="messageName">Name</label>
                <input id="messageName" v-model="messageForm.name" type="text">
              </div>

              <div class="field">
                <label for="messageChannel">Channel</label>
                <select id="messageChannel" v-model="messageForm.channelId">
                  <option value="">
                    Select channel
                  </option>
                  <option v-for="channel in channels" :key="channel.id" :value="channel.id">
                    #{{ channel.name }}
                  </option>
                </select>
              </div>

              <div class="field full">
                <label for="messageChannelId">Manual channel ID</label>
                <input id="messageChannelId" v-model="messageForm.channelId" type="text" placeholder="Discord channel ID">
              </div>
            </div>

            <div class="section-heading">
              <h2>Embeds</h2>
              <button class="button ghost" type="button" @click="addMessageBlock">
                <Plus :size="18" />
                Add Embed
              </button>
            </div>

            <div class="embed-editor-list">
              <div v-for="(embed, index) in messageForm.embeds" :key="embed.id" class="embed-editor">
                <div class="section-heading compact">
                  <h3>Embed {{ index + 1 }}</h3>
                  <button class="icon-button" type="button" title="Remove embed" @click="removeMessageBlock(embed.id)">
                    <Trash2 :size="18" />
                  </button>
                </div>

                <div class="form-grid">
                  <div class="field">
                    <label :for="`message-title-${embed.id}`">Title</label>
                    <input :id="`message-title-${embed.id}`" v-model="embed.title" type="text">
                  </div>

                  <div class="field">
                    <label :for="`message-color-${embed.id}`">Accent</label>
                    <input :id="`message-color-${embed.id}`" v-model="embed.color" type="color">
                  </div>

                  <div class="field full">
                    <label :for="`message-description-${embed.id}`">Description</label>
                    <textarea :id="`message-description-${embed.id}`" v-model="embed.description" />
                  </div>
                </div>
              </div>
            </div>

            <div class="actions">
              <button class="button" type="button" :disabled="loading" @click="saveMessageEmbed">
                <Save :size="18" />
                Save Draft
              </button>
              <button class="button primary" type="button" :disabled="loading" @click="publishMessageEmbed">
                <Send :size="18" />
                Publish
              </button>
            </div>
          </template>

          <template v-else-if="mode === 'faq'">
            <div class="section-heading">
              <h2>FAQ Entry</h2>
              <button class="button ghost" type="button" @click="newFaq">
                <Plus :size="18" />
                New
              </button>
            </div>

            <p class="meta">
              Members can look up any enabled entry with <strong>/faq</strong>. With auto-reply on, the bot also answers messages that contain one of the trigger phrases.
            </p>

            <div class="form-grid">
              <div class="field">
                <label for="faqQuestion">Question / topic</label>
                <input id="faqQuestion" v-model="faqForm.question" type="text" maxlength="100" placeholder="What's the server password?">
              </div>

              <div class="field">
                <label for="faqColor">Accent</label>
                <input id="faqColor" v-model="faqForm.color" type="color">
              </div>

              <div class="field full">
                <label for="faqAnswer">Answer</label>
                <textarea id="faqAnswer" v-model="faqForm.answer" maxlength="4000" placeholder="Supports Discord markdown, links and channel mentions like <#123456789>." />
              </div>

              <div class="field full">
                <label for="faqKeywords">Trigger phrases (one per line)</label>
                <textarea id="faqKeywords" v-model="faqKeywordsText" class="short" placeholder="server password&#10;server name&#10;how do i join" />
                <span class="meta">A phrase matches when all of its words appear in a message, in any order and ignoring punctuation. "server password" matches "what's the password for the server?". Prefer two or more words so normal chat doesn't set it off.</span>
              </div>

              <label class="check-row">
                <input v-model="faqForm.enabled" type="checkbox">
                Enabled
              </label>

              <label class="check-row">
                <input v-model="faqForm.autoReply" type="checkbox">
                Auto-reply to matching messages
              </label>

              <div v-if="faqForm.autoReply" class="field full">
                <label for="faqChannels">Only auto-reply in these channels</label>
                <select id="faqChannels" v-model="faqForm.channelIds" multiple>
                  <option v-for="channel in channels" :key="channel.id" :value="channel.id">
                    #{{ channel.name }}
                  </option>
                </select>
                <span class="meta">Leave empty to allow every channel. Hold Ctrl to pick several. Pick channels only members who should know the answer can see, for example for server passwords.</span>
              </div>
            </div>

            <div class="actions">
              <button v-if="faqForm.id" class="button ghost" type="button" :disabled="loading" @click="deleteFaqEntry">
                <Trash2 :size="18" />
                Delete
              </button>
              <button class="button primary" type="button" :disabled="loading" @click="saveFaq">
                <Save :size="18" />
                Save
              </button>
            </div>
          </template>

          <template v-else>
            <div class="section-heading">
              <h2>Reaction Role Setup</h2>
              <button class="button ghost" type="button" @click="newReactionEmbed">
                <Plus :size="18" />
                New
              </button>
            </div>

            <div class="form-grid">
              <div class="field">
                <label for="title">Title</label>
                <input id="title" v-model="reactionForm.title" type="text">
              </div>

              <div class="field">
                <label for="color">Accent</label>
                <input id="color" v-model="reactionForm.color" type="color">
              </div>

              <div class="field">
                <label for="channel">Channel</label>
                <select id="channel" v-model="reactionForm.channelId">
                  <option value="">
                    Select channel
                  </option>
                  <option v-for="channel in channels" :key="channel.id" :value="channel.id">
                    #{{ channel.name }}
                  </option>
                </select>
              </div>

              <div class="field">
                <label for="channelId">Manual channel ID</label>
                <input id="channelId" v-model="reactionForm.channelId" type="text" placeholder="Discord channel ID">
              </div>

              <div class="field full">
                <label for="description">Description</label>
                <textarea id="description" v-model="reactionForm.description" />
              </div>
            </div>

            <div class="section-heading">
              <h2>Roles</h2>
              <button class="button ghost" type="button" @click="addRole">
                <Plus :size="18" />
                Add Role
              </button>
            </div>

            <div class="role-list">
              <div v-for="role in reactionForm.roles" :key="role.id" class="role-row">
                <div class="field">
                  <label :for="`emoji-${role.id}`">Emoji</label>
                  <input :id="`emoji-${role.id}`" v-model="role.emoji" type="text">
                </div>

                <div class="field">
                  <label :for="`label-${role.id}`">Label</label>
                  <input :id="`label-${role.id}`" v-model="role.label" type="text">
                </div>

                <div class="field">
                  <label :for="`role-${role.id}`">Role</label>
                  <select :id="`role-${role.id}`" v-model="role.roleId">
                    <option value="">
                      Select role
                    </option>
                    <option v-for="discordRole in roles" :key="discordRole.id" :value="discordRole.id">
                      {{ discordRole.name }}
                    </option>
                  </select>
                </div>

                <button class="icon-button" type="button" title="Remove role" @click="removeRole(role.id)">
                  <Trash2 :size="18" />
                </button>

                <div class="field full">
                  <label :for="`desc-${role.id}`">Role description</label>
                  <input :id="`desc-${role.id}`" v-model="role.description" type="text" placeholder="Optional field text in the Discord embed">
                </div>
              </div>
            </div>

            <div class="actions">
              <button class="button" type="button" :disabled="loading" @click="saveReactionEmbed">
                <Save :size="18" />
                Save Draft
              </button>
              <button class="button primary" type="button" :disabled="loading" @click="publishReactionEmbed">
                <Send :size="18" />
                Publish
              </button>
            </div>
          </template>

          <p v-if="status" class="status">
            {{ status }}
          </p>
        </div>
      </section>

      <aside class="preview">
        <section class="panel">
          <div class="panel-inner">
            <h2>Discord Preview</h2>

            <template v-if="mode === 'message'">
              <div v-for="embed in messageForm.embeds" :key="embed.id" class="discord-card" :style="{ borderLeftColor: embed.color || '#d727b8' }">
                <div class="discord-title">
                  {{ embed.title || 'Embed title' }}
                </div>
                <div class="discord-description">
                  {{ embed.description || 'Embed description' }}
                </div>
              </div>
            </template>

            <template v-else-if="mode === 'faq'">
              <div class="discord-card" :style="{ borderLeftColor: faqForm.color || '#ff3d57' }">
                <div class="discord-title">
                  {{ faqForm.question || 'Question' }}
                </div>
                <div class="discord-description">
                  {{ faqForm.answer || 'Answer' }}
                </div>
              </div>
              <p class="meta">
                <template v-if="faqForm.autoReply && faqKeywordPreview.length">
                  Auto-replies to messages containing:
                  <span v-for="keyword in faqKeywordPreview" :key="keyword" class="reaction-pill">{{ keyword }}</span>
                  <br>
                  In {{ faqForm.channelIds.length ? faqForm.channelIds.map(channelName).join(', ') : 'every channel' }}.
                </template>
                <template v-else-if="faqForm.autoReply">
                  Add trigger phrases to turn on auto-replies.
                </template>
                <template v-else>
                  Only available through /faq.
                </template>
              </p>
            </template>

            <template v-else>
              <div class="discord-card" :style="{ borderLeftColor: reactionForm.color }">
                <div class="discord-title">
                  {{ reactionForm.title || 'Embed title' }}
                </div>
                <div class="discord-description">
                  {{ reactionForm.description || 'Embed description' }}
                </div>
                <div>
                  <span v-for="role in reactionForm.roles" :key="role.id" class="reaction-pill">
                    <span>{{ role.emoji }}</span>
                    <span>{{ role.label || 'Role label' }}</span>
                  </span>
                </div>
              </div>
            </template>
          </div>
        </section>

        <section v-if="mode === 'faq'" class="panel">
          <div class="panel-inner">
            <h2>Saved FAQs</h2>
            <div class="saved-list">
              <button v-for="faq in savedFaqs" :key="faq.id" class="saved-item" type="button" @click="editFaq(faq)">
                <strong>{{ faq.question }}</strong>
                <span class="meta">{{ faq.keywords.length }} trigger{{ faq.keywords.length === 1 ? '' : 's' }} · {{ faq.autoReply ? 'Auto-reply on' : '/faq only' }}</span>
                <span v-if="faq.enabled" class="tag">Live</span>
                <span v-else class="tag off">Disabled</span>
              </button>
              <p v-if="savedFaqs.length === 0" class="meta">
                No FAQs yet.
              </p>
            </div>
          </div>
        </section>

        <section class="panel">
          <div class="panel-inner">
            <h2>Saved Message Embeds</h2>
            <div class="saved-list">
              <button v-for="set in savedMessageEmbeds" :key="set.id" class="saved-item" type="button" @click="editMessageEmbed(set)">
                <strong>{{ set.name }}</strong>
                <span class="meta">{{ set.embeds.length }} embed{{ set.embeds.length === 1 ? '' : 's' }} · Channel {{ set.channelId || 'not set' }}</span>
                <span v-if="set.status === 'published'" class="tag">Published</span>
              </button>
              <p v-if="savedMessageEmbeds.length === 0" class="meta">
                No saved message embeds yet.
              </p>
            </div>
          </div>
        </section>

        <section class="panel">
          <div class="panel-inner">
            <h2>Saved Reaction Roles</h2>
            <div class="saved-list">
              <button v-for="embed in savedReactionEmbeds" :key="embed.id" class="saved-item" type="button" @click="editReactionEmbed(embed)">
                <strong>{{ embed.title }}</strong>
                <span class="meta">{{ embed.roles.length }} role{{ embed.roles.length === 1 ? '' : 's' }} · Channel {{ embed.channelId || 'not set' }}</span>
                <span v-if="embed.status === 'published'" class="tag">Published</span>
              </button>
              <p v-if="savedReactionEmbeds.length === 0" class="meta">
                No saved reaction roles yet.
              </p>
            </div>
          </div>
        </section>
      </aside>
    </div>
  </main>
</template>
