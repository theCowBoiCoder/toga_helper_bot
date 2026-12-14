export type FaqEntry = {
  id: string
  /** Shown as the topic name in /faq and as the answer's embed title. */
  question: string
  answer: string
  /**
   * Trigger phrases for keyword auto-replies. A phrase matches when every one of
   * its words appears in a message, in any order ("server password").
   */
  keywords: string[]
  /** When false the entry is only available through /faq. */
  autoReply: boolean
  /** Channels where auto-replies may fire. Empty means every channel. */
  channelIds: string[]
  enabled: boolean
  color?: string
  createdAt: string
  updatedAt: string
}
