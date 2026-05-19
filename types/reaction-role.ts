export type ReactionRoleOption = {
  id: string
  emoji: string
  roleId: string
  label: string
  description?: string
}

export type ReactionRoleEmbed = {
  id: string
  title: string
  description: string
  channelId: string
  color: string
  messageId?: string
  status: 'draft' | 'published'
  createdAt: string
  updatedAt: string
  roles: ReactionRoleOption[]
}
