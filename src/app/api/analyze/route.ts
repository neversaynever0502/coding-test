import OpenAI from 'openai'
import type { NextRequest } from 'next/server'

import { QUIZ, STYLES, type StyleKey } from '@/data/questions'
import { getOpenAI, OPENAI_MODEL } from '@/lib/openai'
import {
  buildAnswerSummary,
  buildScoreSummary,
  pickTopStyle,
  scoreAnswers,
  validateAnswers,
} from '@/lib/quiz'
import type { AnalyzeError, AnalyzeErrorCode, AnalyzeResponse } from '@/types/analyze'

export const runtime = 'nodejs'

/** 分析文字的字數上限 */
const MAX_CHARS = 300

function fail(
  status: number,
  code: AnalyzeErrorCode,
  message: string,
  options: { detail?: string; retryable?: boolean } = {}
) {
  const error: AnalyzeError = {
    code,
    message,
    retryable: options.retryable ?? false,
    ...(options.detail ? { detail: options.detail } : {}),
  }
  return Response.json({ status: 'error', error } satisfies AnalyzeResponse, { status })
}

/** 把模型的錯誤翻成使用者看得懂的原因，而不是只回「失敗」 */
function describeOpenAIError(error: unknown): {
  status: number
  code: AnalyzeErrorCode
  message: string
  detail?: string
  retryable: boolean
} {
  if (error instanceof OpenAI.APIConnectionTimeoutError) {
    return {
      status: 504,
      code: 'TIMEOUT',
      message: 'AI 分析超過 30 秒還沒完成，請再試一次。',
      retryable: true,
    }
  }

  if (error instanceof OpenAI.APIConnectionError) {
    return {
      status: 502,
      code: 'NETWORK_ERROR',
      message: '連不上 OpenAI，請確認網路連線後再試一次。',
      detail: error.message,
      retryable: true,
    }
  }

  if (error instanceof OpenAI.APIError) {
    const openaiCode = typeof error.code === 'string' ? error.code : undefined
    const detail = `OpenAI ${error.status ?? ''} ${openaiCode ?? error.name}: ${error.message}`.trim()

    if (error.status === 401) {
      return {
        status: 500,
        code: 'INVALID_API_KEY',
        message: 'OPENAI_API_KEY 無效或已被撤銷，請更新 .env.local 後重啟伺服器。',
        detail,
        retryable: false,
      }
    }

    if (openaiCode === 'insufficient_quota') {
      return {
        status: 402,
        code: 'INSUFFICIENT_QUOTA',
        message: 'OpenAI 帳戶額度不足，請先儲值後再試。',
        detail,
        retryable: false,
      }
    }

    if (error.status === 429) {
      return {
        status: 429,
        code: 'RATE_LIMITED',
        message: 'OpenAI 目前請求量過大，請等幾秒後再試一次。',
        detail,
        retryable: true,
      }
    }

    // model_not_found 目前回的是 400，不是 404，所以用 code 判斷
    if (openaiCode === 'model_not_found' || error.status === 404) {
      return {
        status: 500,
        code: 'UPSTREAM_ERROR',
        message: `找不到模型「${OPENAI_MODEL}」或這組金鑰沒有權限使用，請確認 OPENAI_MODEL 設定。`,
        detail,
        retryable: false,
      }
    }

    if (error.status && error.status >= 500) {
      return {
        status: 502,
        code: 'UPSTREAM_ERROR',
        message: 'OpenAI 服務暫時異常，請稍後再試一次。',
        detail,
        retryable: true,
      }
    }

    return {
      status: 500,
      code: 'UPSTREAM_ERROR',
      message: 'OpenAI 拒絕了這次請求，請稍後再試。',
      detail,
      retryable: false,
    }
  }

  return {
    status: 500,
    code: 'UNKNOWN',
    message: '產生分析時發生未預期的錯誤。',
    detail: error instanceof Error ? error.message : String(error),
    retryable: true,
  }
}

/** 模型偶爾會超字數，超過就在句號處截斷，不要把句子切一半 */
function trimToLimit(text: string, limit: number): string {
  const clean = text.trim()
  if (clean.length <= limit) return clean

  const head = clean.slice(0, limit)
  const lastStop = Math.max(head.lastIndexOf('。'), head.lastIndexOf('！'), head.lastIndexOf('？'))

  return lastStop > limit * 0.5 ? head.slice(0, lastStop + 1) : `${head.slice(0, limit - 1)}…`
}

function buildPrompt(
  answerSummary: string,
  scoreSummary: string,
  topStyle: StyleKey
): { instructions: string; input: string } {
  const style = STYLES[topStyle]

  return {
    instructions: [
      '你是一位資深的軟體工程師，也很會寫性格分析。',
      `使用者剛做完「${QUIZ.title}」這份測驗，請根據他的作答寫一段個人化分析。`,
      '規則：',
      `1. 用繁體中文，${MAX_CHARS} 字以內，這是硬性上限。`,
      '2. 用「你」稱呼使用者，語氣像同事聊天，具體、不要空泛的稱讚。',
      '3. 至少引用兩個他實際選到的選項當證據。',
      '4. 依序寫三件事：他的工作風格、這種風格的盲點、一個今天就能做的小建議。',
      '5. 直接輸出分析內容，不要標題、不要條列、不要 Markdown 語法。',
    ].join('\n'),
    input: [
      `測驗結果的風格是：${style.name}（${style.tagline}）`,
      `各風格得分：${scoreSummary}`,
      '',
      '他的作答如下：',
      answerSummary,
    ].join('\n'),
  }
}

export async function POST(request: NextRequest): Promise<Response> {
  // 1. 解析 body
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return fail(400, 'INVALID_JSON', '請求內容不是合法的 JSON。')
  }

  // 2. 驗證答案
  const answers = (body as { answers?: unknown })?.answers
  const validation = validateAnswers(answers)
  if (!validation.ok) {
    return fail(400, 'INVALID_ANSWERS', '作答內容格式不正確。', {
      detail: validation.message,
    })
  }

  // 3. 算分（不靠 AI，結果可重現）
  const scores = scoreAnswers(validation.picks)
  const resultType = pickTopStyle(scores)

  // 4. 確認金鑰存在
  const openai = getOpenAI()
  if (!openai) {
    return fail(
      500,
      'MISSING_API_KEY',
      '伺服器沒有設定 OPENAI_API_KEY，請在 .env.local 補上後重新啟動。'
    )
  }

  // 5. 請 AI 寫分析
  const { instructions, input } = buildPrompt(
    buildAnswerSummary(validation.picks),
    buildScoreSummary(scores),
    resultType
  )

  try {
    const response = await openai.responses.create({
      model: OPENAI_MODEL,
      instructions,
      input,
      reasoning: { effort: 'low' },
      max_output_tokens: 2000,
    })

    const result = trimToLimit(response.output_text ?? '', MAX_CHARS)

    if (!result) {
      return fail(502, 'EMPTY_RESULT', 'AI 沒有回傳任何內容，請再試一次。', {
        detail: `status=${response.status ?? 'unknown'}`,
        retryable: true,
      })
    }

    return Response.json({
      status: 'success',
      data: {
        result,
        resultType,
        styleName: STYLES[resultType].name,
        scores,
      },
    } satisfies AnalyzeResponse)
  } catch (error) {
    const described = describeOpenAIError(error)
    // 完整原因一律留在伺服器 log
    console.error('[/api/analyze]', described.code, described.detail ?? described.message)

    return fail(described.status, described.code, described.message, {
      // 上游的原始訊息可能含有設定細節，只在開發時回給前端方便除錯
      detail: process.env.NODE_ENV === 'production' ? undefined : described.detail,
      retryable: described.retryable,
    })
  }
}

/** 用瀏覽器直接開會看到這個，提醒要用 POST */
export function GET(): Response {
  return fail(
    405,
    'METHOD_NOT_ALLOWED',
    '這支 API 只接受 POST，request body 需要 { answers: string[] }。'
  )
}
