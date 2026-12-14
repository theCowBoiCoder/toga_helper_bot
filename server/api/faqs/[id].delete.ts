import { assertAdminAccess } from '../../utils/adminGuard'
import { deleteFaq } from '../../utils/faqStore'

export default defineEventHandler(async (event) => {
  await assertAdminAccess(event)

  const id = getRouterParam(event, 'id')

  if (!id || !(await deleteFaq(id))) {
    throw createError({ statusCode: 404, statusMessage: 'FAQ not found' })
  }

  return { deleted: true }
})
