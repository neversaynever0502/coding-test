import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import type { NextRequest } from 'next/server'

import {
  SESSION_COOKIE,
  sessionCookieOptions,
  signSession,
} from '@/lib/auth'
import { connectDB } from '@/lib/mongodb'
import { checkRateLimit, clearFailures, recordFailure } from '@/lib/rateLimit'
import { normalizeEmail } from '@/lib/validate'
import Admin from '@/models/Admin'
import type { AuthError, AuthErrorCode, LoginResponse } from '@/types/auth'

export const runtime = 'nodejs'

/**
 * 密碼錯和帳號不存在要回一模一樣的訊息，
 * 否則等於免費告訴攻擊者「這個 email 是管理員」。
 */
const GENERIC_CREDENTIALS_MESSAGE = 'Email 或密碼不正確。'

/** 帳號不存在時也要跑一次 bcrypt，讓兩種情況的回應時間差不多 */
const DUMMY_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKcEe.7Zt.LDsvJH0wSJXFHpDwXbmbfvIB7Wu'

function fail(
  status: number,
  code: AuthErrorCode,
  message: string,
  options: { detail?: string; retryable?: boolean; headers?: HeadersInit } = {}
) {
  const error: AuthError = {
    code,
    message,
    retryable: options.retryable ?? false,
    ...(options.detail ? { detail: options.detail } : {}),
  }
  return Response.json({ status: 'error', error } satisfies LoginResponse, {
    status,
    headers: options.headers,
  })
}

/** 用來當作限流的 key，取不到 IP 就退回 unknown */
function clientKey(request: NextRequest, email: string): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  const ip = forwarded || request.headers.get('x-real-ip') || 'unknown'
  return `${ip}:${email}`
}

export async function POST(request: NextRequest): Promise<Response> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return fail(400, 'INVALID_JSON', '請求內容不是合法的 JSON。')
  }

  const payload = (body ?? {}) as Record<string, unknown>

  const emailCheck = normalizeEmail(payload.email)
  const password = payload.password

  if (!emailCheck.ok || typeof password !== 'string' || !password) {
    return fail(400, 'MISSING_FIELDS', '請輸入 Email 和密碼。', {
      detail: emailCheck.ok ? 'password 必須是非空字串' : emailCheck.message,
    })
  }

  const now = Date.now()
  const key = clientKey(request, emailCheck.email)
  const limit = checkRateLimit(key, now)

  if (!limit.allowed) {
    const minutes = Math.ceil(limit.retryAfterSeconds / 60)
    return fail(429, 'TOO_MANY_ATTEMPTS', `登入失敗次數過多，請 ${minutes} 分鐘後再試。`, {
      retryable: true,
      headers: { 'Retry-After': String(limit.retryAfterSeconds) },
    })
  }

  try {
    await connectDB()

    const admin = await Admin.findOne({ email: emailCheck.email }).select('+passwordHash')

    // 找不到帳號也要比對一次假的 hash，避免用回應時間就能猜出帳號存不存在
    const matched = await bcrypt.compare(password, admin?.passwordHash ?? DUMMY_HASH)

    if (!admin || !matched) {
      recordFailure(key, now)
      return fail(401, 'INVALID_CREDENTIALS', GENERIC_CREDENTIALS_MESSAGE)
    }

    clearFailures(key)

    const token = await signSession({ sub: String(admin._id), email: admin.email })

    await Admin.updateOne({ _id: admin._id }, { $set: { lastLoginAt: new Date() } })

    const response = Response.json({
      status: 'success',
      data: { email: admin.email },
    } satisfies LoginResponse)

    // httpOnly cookie：瀏覽器的 JS 讀不到這個 token
    const options = sessionCookieOptions()
    response.headers.append(
      'Set-Cookie',
      [
        `${SESSION_COOKIE}=${token}`,
        `Path=${options.path}`,
        `Max-Age=${options.maxAge}`,
        `SameSite=Lax`,
        'HttpOnly',
        options.secure ? 'Secure' : '',
      ]
        .filter(Boolean)
        .join('; ')
    )

    return response
  } catch (error) {
    console.error('[/api/admin/login]', error)
    const devDetail = (message: string) =>
      process.env.NODE_ENV === 'production' ? undefined : message

    if (error instanceof Error && error.message.includes('JWT_SECRET')) {
      return fail(500, 'NOT_CONFIGURED', '伺服器尚未設定登入用的密鑰，請聯絡管理者。', {
        detail: devDetail(error.message),
      })
    }

    if (
      error instanceof mongoose.Error.MongooseServerSelectionError ||
      (error instanceof Error && error.name === 'MongooseServerSelectionError')
    ) {
      return fail(503, 'DB_UNAVAILABLE', '目前連不上資料庫，請稍後再試。', {
        detail: devDetail(error.message),
        retryable: true,
      })
    }

    return fail(500, 'UNKNOWN', '登入時發生未預期的錯誤。', {
      detail: devDetail(error instanceof Error ? error.message : String(error)),
      retryable: true,
    })
  }
}

export function GET(): Response {
  return fail(405, 'METHOD_NOT_ALLOWED', '這支 API 只接受 POST，body 需要 { email, password }。')
}
