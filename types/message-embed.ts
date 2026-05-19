export type MessageEmbedBlock = {
  id: string
  title: string
  description: string
  color?: string
}

export type MessageEmbedSet = {
  id: string
  name: string
  channelId: string
  messageId?: string
  status: 'draft' | 'published'
  createdAt: string
  updatedAt: string
  embeds: MessageEmbedBlock[]
}
