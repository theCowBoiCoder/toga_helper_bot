const variationSelectorPattern = /\uFE0F/g
const customEmojiPattern = /^<a?:([a-zA-Z0-9_]+):(\d+)>$/

export function normalizeEmojiKey(emoji: string | null | undefined) {
  return (emoji ?? '').trim().replace(variationSelectorPattern, '')
}

export function discordReactionParam(emoji: string) {
  const normalized = emoji.trim()
  const customEmoji = normalized.match(customEmojiPattern)
  const reaction = customEmoji ? `${customEmoji[1]}:${customEmoji[2]}` : normalized

  return encodeURIComponent(reaction)
}

export function emojiMatches(storedEmoji: string, reactedEmoji: string | null | undefined) {
  return normalizeEmojiKey(storedEmoji) === normalizeEmojiKey(reactedEmoji)
}
