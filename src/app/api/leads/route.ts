import mongoose from 'mongoose'
import type { NextRequest } from 'next/server'

import { STYLES, type StyleKey } from '@/data/questions'
import { connectDB } from '@/lib/mongodb'
import { validateAnswers } from '@/lib/quiz'
import { LIMITS, normalizeEmail } from '@/lib/validate'
import Lead from '@/models/Lead'
import type { CreateLeadError, CreateLeadErrorCode, CreateLeadResponse } from '@/types/leads'

export const runtime = 'nodejs'

function fail(
  status: number,
  code: CreateLeadErrorCode,
  message: string,
  options: { detail?: string; retryable?: boolean } = {}
) {
  const error: CreateLeadError = {
    code,
    message,
    retryable: options.retryable ?? false,
    ...(options.detail ? { detail: options.detail } : {}),
  }
  return Response.json({ status: 'error', error } satisfies CreateLeadResponse, { status })
}

function isStyleKey(value: unknown): value is StyleKey {
  return typeof value === 'string' && value in STYLES
}

export async function POST(request: NextRequest): Promise<Response> {
  // 1. 解析 body
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return fail(400, 'INVALID_JSON', '請求內容不是合法的 JSON。')
  }

  const payload = (body ?? {}) as Record<string, unknown>

  // 2. email
  const emailCheck = normalizeEmail(payload.email)
  if (!emailCheck.ok) {
    return fail(400, 'INVALID_EMAIL', 'Email 格式不正確，請再確認一次。', {
      detail: emailCheck.message,
    })
  }

  // 3. answers（和 /api/analyze 用同一套驗證）
  const answersCheck = validateAnswers(payload.answers)
  if (!answersCheck.ok) {
    return fail(400, 'INVALID_ANSWERS', '作答內容格式不正確。', {
      detail: answersCheck.message,
    })
  }

  // 4. result
  if (typeof payload.result !== 'string' || !payload.result.trim()) {
    return fail(400, 'INVALID_RESULT', '缺少分析結果內容。', {
      detail: `result 必須是非空字串，收到的是 ${typeof payload.result}`,
    })
  }

  if (payload.result.length > LIMITS.result) {
    return fail(413, 'PAYLOAD_TOO_LARGE', '分析結果內容過長。', {
      detail: `result 上限 ${LIMITS.result} 個字元，收到 ${payload.result.length} 個`,
    })
  }

  // 5. resultType 必須是 data/questions.ts 裡真的存在的風格代號
  if (!isStyleKey(payload.resultType)) {
    return fail(400, 'INVALID_RESULT_TYPE', '風格代號不正確。', {
      detail: `resultType 必須是 ${Object.keys(STYLES).join(' / ')} 其中之一，收到「${String(
        payload.resultType
      )}」`,
    })
  }

  const doc = {
    answers: answersCheck.picks.map(({ option }) => option.id),
    result: payload.result.trim(),
    resultType: payload.resultType,
  }

  // 6. 寫入資料庫：同一個 email 就更新，不新增第二筆
  try {
    await connectDB()

    const outcome = await Lead.findOneAndUpdate(
      { email: emailCheck.email },
      {
        $set: doc,
        // 只有第一次建立時才寫入，重複填答不會覆蓋原本的填答時間
        $setOnInsert: { createdAt: new Date() },
      },
      {
        upsert: true,
        new: true,
        runValidators: true,
        includeResultMetadata: true,
      }
    )

    const lead = outcome.value
    if (!lead) {
      return fail(500, 'DB_ERROR', '資料儲存後讀不回來，請再試一次。', { retryable: true })
    }

    return Response.json({
      status: 'success',
      data: {
        id: String(lead._id),
        email: lead.email,
        // updatedExisting 為 false 代表這次是新建立的
        created: !outcome.lastErrorObject?.updatedExisting,
        resultType: lead.resultType as StyleKey,
        createdAt: lead.createdAt.toISOString(),
      },
    } satisfies CreateLeadResponse)
  } catch (error) {
    // 完整原因一律留在伺服器 log；資料庫錯誤訊息可能含連線細節，只在開發時回給前端
    console.error('[/api/leads]', error)
    const devDetail = (message: string) =>
      process.env.NODE_ENV === 'production' ? undefined : message

    // 兩個請求同時用同一個 email upsert 時，會有一個撞到唯一索引
    if (
      error instanceof mongoose.mongo.MongoServerError &&
      error.code === 11000
    ) {
      return fail(409, 'DB_ERROR', '這個 email 正在被另一個請求寫入，請再送出一次。', {
        detail: 'E11000 duplicate key on email',
        retryable: true,
      })
    }

    if (error instanceof mongoose.Error.ValidationError) {
      return fail(400, 'INVALID_ANSWERS', '資料內容不符合欄位規則。', {
        detail: error.message,
      })
    }

    // 連不上資料庫（URI 錯、Atlas IP 未放行、網路斷線）
    if (
      error instanceof mongoose.Error.MongooseServerSelectionError ||
      (error instanceof Error && error.name === 'MongooseServerSelectionError')
    ) {
      return fail(503, 'DB_UNAVAILABLE', '目前連不上資料庫，請稍後再送出一次。', {
        detail: devDetail(error.message),
        retryable: true,
      })
    }

    return fail(500, 'UNKNOWN', '儲存資料時發生未預期的錯誤。', {
      detail: devDetail(error instanceof Error ? error.message : String(error)),
      retryable: true,
    })
  }
}

export function GET(): Response {
  return fail(
    405,
    'METHOD_NOT_ALLOWED',
    '這支 API 只接受 POST，request body 需要 { email, answers, result, resultType }。'
  )
}
