import type { StyleKey } from '@/data/questions'

/** POST /api/analyze 的 request body */
export type AnalyzeRequest = {
  /** 每題選到的選項 id，順序對應 data/questions.ts 的 QUESTIONS */
  answers: string[]
}

export type AnalyzeSuccess = {
  /** AI 生成的個人化分析，300 字以內 */
  result: string
  /** 風格代號，對應 STYLES 的 key，也就是要存進 Lead.resultType 的值 */
  resultType: StyleKey
  /** 風格中文名稱，前端不用再自己查表 */
  styleName: string
  /** 各風格得分，方便之後畫圖表或除錯 */
  scores: Record<StyleKey, number>
}

/** 錯誤代碼，前端可以據此決定要不要顯示「重試」按鈕 */
export type AnalyzeErrorCode =
  | 'METHOD_NOT_ALLOWED'
  | 'INVALID_JSON'
  | 'INVALID_ANSWERS'
  | 'MISSING_API_KEY'
  | 'INVALID_API_KEY'
  | 'RATE_LIMITED'
  | 'INSUFFICIENT_QUOTA'
  | 'TIMEOUT'
  | 'NETWORK_ERROR'
  | 'UPSTREAM_ERROR'
  | 'EMPTY_RESULT'
  | 'UNKNOWN'

export type AnalyzeError = {
  code: AnalyzeErrorCode
  /** 可以直接顯示給使用者看的中文說明 */
  message: string
  /** 補充細節，例如是哪一題答案有問題 */
  detail?: string
  /** true 代表值得讓使用者按「再試一次」 */
  retryable: boolean
}

/** API 回傳的內容：成功或失敗 */
export type AnalyzeResponse =
  | { status: 'success'; data: AnalyzeSuccess }
  | { status: 'error'; error: AnalyzeError }

/**
 * 前端可以直接用的三種狀態（成功 / 等待中 / 失敗），
 * idle 是還沒送出的初始狀態。
 */
export type AnalyzeState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: AnalyzeSuccess }
  | { status: 'error'; error: AnalyzeError }
