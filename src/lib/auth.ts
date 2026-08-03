// 只能在伺服器端使用：這裡碰得到 JWT_SECRET
import 'server-only'

import { cookies } from 'next/headers'
import { SignJWT, jwtVerify } from 'jose'

export const SESSION_COOKIE = 'admin_session'

/** 管理員的登入有效時間 */
export const SESSION_MAX_AGE_SECONDS = 8 * 60 * 60

export type AdminSession = {
  /** Admin 文件的 _id */
  sub: string
  email: string
}

/**
 * 密鑰太短等於沒有加密，所以這裡直接擋掉。
 * 產生一組：openssl rand -base64 48
 */
function getSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET

  if (!secret) {
    throw new Error('缺少 JWT_SECRET，請在 .env.local 設定後重新啟動伺服器')
  }

  if (secret.length < 32) {
    throw new Error('JWT_SECRET 太短，請至少 32 個字元（openssl rand -base64 48）')
  }

  return new TextEncoder().encode(secret)
}

/** 啟動時就能檢查密鑰有沒有設定好，不用等到有人登入才爆炸 */
export function assertAuthConfigured(): void {
  getSecret()
}

export async function signSession(session: AdminSession): Promise<string> {
  return new SignJWT({ email: session.email })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(session.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getSecret())
}

/** 驗不過就回 null（過期、被竄改、密鑰換掉都算） */
export async function verifySession(token: string): Promise<AdminSession | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret(), { algorithms: ['HS256'] })

    if (typeof payload.sub !== 'string' || typeof payload.email !== 'string') {
      return null
    }

    return { sub: payload.sub, email: payload.email }
  } catch {
    return null
  }
}

/** 從 cookie 讀出目前登入的管理員，沒登入回 null */
export async function getAdminSession(): Promise<AdminSession | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  if (!token) return null

  return verifySession(token)
}

/** cookie 設定：JS 讀不到、跨站不會帶、正式環境只走 HTTPS */
export function sessionCookieOptions(maxAge: number = SESSION_MAX_AGE_SECONDS) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge,
  }
}
