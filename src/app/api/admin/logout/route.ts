import { SESSION_COOKIE, sessionCookieOptions } from '@/lib/auth'
import type { AuthResponse } from '@/types/auth'

export const runtime = 'nodejs'

export function POST(): Response {
  const response = Response.json({
    status: 'success',
    data: { email: null },
  } satisfies AuthResponse<{ email: null }>)

  // Max-Age=0 讓瀏覽器立刻刪掉 cookie
  const options = sessionCookieOptions(0)
  response.headers.append(
    'Set-Cookie',
    [
      `${SESSION_COOKIE}=`,
      `Path=${options.path}`,
      'Max-Age=0',
      'SameSite=Lax',
      'HttpOnly',
      options.secure ? 'Secure' : '',
    ]
      .filter(Boolean)
      .join('; ')
  )

  return response
}
