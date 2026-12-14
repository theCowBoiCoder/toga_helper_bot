import { assertAdminAccess } from '../utils/adminGuard'
import { readFaqs } from '../utils/faqStore'

export default defineEventHandler(async (event) => {
  await assertAdminAccess(event)
  return readFaqs()
})
