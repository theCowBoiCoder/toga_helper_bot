import { readMessageEmbedSets } from '../utils/messageEmbedStore'
import { assertAdminAccess } from '../utils/adminGuard'

export default defineEventHandler(async (event) => {
  await assertAdminAccess(event)
  return readMessageEmbedSets()
})
