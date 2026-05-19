import type { H3Event } from 'h3'
import { createError, getHeader } from 'h3'
import { getAuthSession, isAuthConfigured } from './auth'

export async function assertAdminAccess(event: H3Event) {
  const key = useRuntimeConfig().adminApiKey

  if (key && getHeader(event, 'x-admin-key') === key) {
    return
  }

  if (!isAuthConfigured()) {
    if (!key) {
      return
    }

    throw createError({
      statusCode: 401,
      statusMessage: 'Missing or invalid admin key',
    })
  }

  const session = await getAuthSession(event)

  if (!session) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Discord login required',
    })
  }
}
