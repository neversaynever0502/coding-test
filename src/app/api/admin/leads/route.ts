import mongoose from 'mongoose'
import type { NextRequest } from 'next/server'

import { getAdminSession } from '@/lib/auth'
import { connectDB } from '@/lib/mongodb'
import Lead from '@/models/Lead'
import type { AdminLeadsError, AdminLeadsErrorCode, AdminLeadsResponse } from '@/types/adminLeads'

export const runtime = 'nodejs'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 100

function fail(status: number, code: AdminLeadsErrorCode, message: string, detail?: string) {
  const error: AdminLeadsError = {
    code,
    message,
    retryable: code === 'DB_UNAVAILABLE' || code === 'UNKNOWN',
    ...(detail ? { detail } : {}),
  }
  return Response.json({ status: 'error', error } satisfies AdminLeadsResponse, { status })
}

/** 只接受正整數，其他一律當作沒帶 */
function parsePositiveInt(value: string | null, fallback: number): number | null {
  if (value === null) return fallback
  if (!/^\d+$/.test(value)) return null

  const parsed = Number(value)
  return parsed >= 1 ? parsed : null
}

export async function GET(request: NextRequest): Promise<Response> {
  // ── 這一段是整支 API 的門鎖：驗不過就到此為止，後面的查詢完全不會執行 ──
  const session = await getAdminSession().catch(() => null)
  if (!session) {
    return fail(401, 'UNAUTHORIZED', '請先登入。')
  }

  const params = request.nextUrl.searchParams
  const page = parsePositiveInt(params.get('page'), 1)
  const rawLimit = parsePositiveInt(params.get('limit'), DEFAULT_LIMIT)

  if (page === null || rawLimit === null) {
    return fail(400, 'INVALID_QUERY', '分頁參數不正確。', 'page 和 limit 必須是大於 0 的整數')
  }

  const limit = Math.min(rawLimit, MAX_LIMIT)

  try {
    await connectDB()

    const total = await Lead.countDocuments()
    const totalPages = Math.max(1, Math.ceil(total / limit))

    const items = await Lead.find()
      // 只撈列表要用的欄位，作答內容和分析全文不往外送
      .select('email resultType createdAt')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean()

    return Response.json({
      status: 'success',
      data: {
        items: items.map((lead) => ({
          id: String(lead._id),
          email: lead.email,
          resultType: lead.resultType,
          createdAt: new Date(lead.createdAt).toISOString(),
        })),
        page,
        limit,
        total,
        totalPages,
      },
    } satisfies AdminLeadsResponse)
  } catch (error) {
    console.error('[/api/admin/leads]', error)
    const devDetail =
      process.env.NODE_ENV === 'production'
        ? undefined
        : error instanceof Error
          ? error.message
          : String(error)

    if (
      error instanceof mongoose.Error.MongooseServerSelectionError ||
      (error instanceof Error && error.name === 'MongooseServerSelectionError')
    ) {
      return fail(503, 'DB_UNAVAILABLE', '目前連不上資料庫，請稍後再試。', devDetail)
    }

    return fail(500, 'UNKNOWN', '讀取名單時發生未預期的錯誤。', devDetail)
  }
}
