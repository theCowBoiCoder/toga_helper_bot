import { sendRedirect } from 'h3'
import { clearAuthCookies } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  clearAuthCookies(event)
  return sendRedirect(event, '/')
})
