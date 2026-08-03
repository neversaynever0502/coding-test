import { getAdminSession } from '@/lib/auth'
import type { SessionResponse } from '@/types/auth'

export const runtime = 'nodejs'

/** 用來確認 cookie 是不是有效的登入狀態；之後後台頁面也可以拿來擋人 */
export async function GET(): Promise<Response> {
  try {
    const session = await getAdminSession()

    if (!session) {
      return Response.json(
        {
          status: 'success',
          data: { authenticated: false, email: null },
        } satisfies SessionResponse,
        { status: 200 }
      )
    }

    return Response.json({
      status: 'success',
      data: { authenticated: true, email: session.email },
    } satisfies SessionResponse)
  } catch (error) {
    console.error('[/api/admin/me]', error)

    return Response.json(
      {
        status: 'error',
        error: {
          code: 'NOT_CONFIGURED',
          message: '無法驗證登入狀態，請確認伺服器的 JWT_SECRET 設定。',
          detail:
            process.env.NODE_ENV === 'production'
              ? undefined
              : error instanceof Error
                ? error.message
                : String(error),
          retryable: false,
        },
      } satisfies SessionResponse,
      { status: 500 }
    )
  }
}
