import { readReactionRoleEmbeds } from '../utils/reactionRoleStore'
import { assertAdminAccess } from '../utils/adminGuard'

export default defineEventHandler(async (event) => {
  await assertAdminAccess(event)
  return readReactionRoleEmbeds()
})
