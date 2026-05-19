import { assertAdminAccess } from '../../utils/adminGuard'
import { fetchDiscordRoles } from '../../utils/discord'

export default defineEventHandler(async (event) => {
  await assertAdminAccess(event)
  const roles = await fetchDiscordRoles()

  return roles
    .filter((role) => !role.managed && role.name !== '@everyone')
    .map((role) => ({
      id: role.id,
      name: role.name,
      color: role.color,
      position: role.position,
    }))
    .sort((a, b) => b.position - a.position)
})
