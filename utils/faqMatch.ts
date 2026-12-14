import type { FaqEntry } from '../types/faq'

/** Lowercase, drop apostrophes ("what's" -> "whats") and turn other punctuation into spaces. */
export function normalizeText(text: string) {
  return text
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

function words(text: string) {
  const normalized = normalizeText(text)
  return normalized ? normalized.split(' ') : []
}

/**
 * Finds the FAQ to auto-reply with. A trigger phrase matches when all of its words
 * appear as whole words in the message. When several entries match, the one whose
 * matching phrase has the most words wins, so "server password" beats "password".
 */
export function findAutoReply(faqs: FaqEntry[], message: string, channelId: string) {
  const messageWords = new Set(words(message))

  if (messageWords.size === 0) {
    return null
  }

  let best: { faq: FaqEntry; score: number } | null = null

  for (const faq of faqs) {
    if (!faq.enabled || !faq.autoReply) continue
    if (faq.channelIds.length > 0 && !faq.channelIds.includes(channelId)) continue

    for (const keyword of faq.keywords) {
      const keywordWords = words(keyword)

      if (keywordWords.length === 0 || !keywordWords.every((word) => messageWords.has(word))) continue

      if (!best || keywordWords.length > best.score) {
        best = { faq, score: keywordWords.length }
      }
    }
  }

  return best?.faq ?? null
}

/** Ranks entries for /faq autocomplete and free-text lookups. */
export function searchFaqs(faqs: FaqEntry[], query: string, limit = 25) {
  const enabled = faqs.filter((faq) => faq.enabled)
  const queryWords = words(query)

  if (queryWords.length === 0) {
    return enabled.slice(0, limit)
  }

  return enabled
    .map((faq) => {
      const question = normalizeText(faq.question)
      const haystack = new Set(words(`${faq.question} ${faq.keywords.join(' ')}`))
      // Prefix matching so "pass" finds "password" while the member is still typing.
      const hits = queryWords.filter((word) => [...haystack].some((candidate) => candidate.startsWith(word))).length
      const score = (question.includes(normalizeText(query)) ? 100 : 0) + hits
      return { faq, score }
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.faq)
}

/** Stops the bot repeating the same answer in a channel while people keep asking. */
export function createCooldown(windowMs: number, now = () => Date.now()) {
  const lastReply = new Map<string, number>()

  return (key: string) => {
    const time = now()
    const previous = lastReply.get(key)

    if (previous !== undefined && time - previous < windowMs) {
      return false
    }

    lastReply.set(key, time)
    return true
  }
}
