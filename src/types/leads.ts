import type { StyleKey } from '@/data/questions'

/** POST /api/leads 的 request body */
export type CreateLeadRequest = {
  email: string
  /** 每題選到的選項 id，順序對應 data/questions.ts 的 QUESTIONS */
  answers: string[]
  /** /api/analyze 回傳的分析全文 */
  result: string
  /** /api/analyze 回傳的風格代號 */
  resultType: StyleKey
}

export type CreateLeadSuccess = {
  id: string
  email: string
  resultType: StyleKey
  /** true 是新建立、false 是更新既有那一筆 */
  created: boolean
  /** 第一次填答的時間，重複填不會被覆蓋 */
  createdAt: string
}

export type CreateLeadErrorCode =
  | 'METHOD_NOT_ALLOWED'
  | 'INVALID_JSON'
  | 'INVALID_EMAIL'
  | 'INVALID_ANSWERS'
  | 'INVALID_RESULT'
  | 'INVALID_RESULT_TYPE'
  | 'PAYLOAD_TOO_LARGE'
  | 'DB_UNAVAILABLE'
  | 'DB_ERROR'
  | 'UNKNOWN'

export type CreateLeadError = {
  code: CreateLeadErrorCode
  /** 可以直接顯示給使用者看的中文說明 */
  message: string
  detail?: string
  retryable: boolean
}

export type CreateLeadResponse =
  | { status: 'success'; data: CreateLeadSuccess }
  | { status: 'error'; error: CreateLeadError }

/** 前端可以直接用的三種狀態 */
export type SaveLeadState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: CreateLeadSuccess }
  | { status: 'error'; error: CreateLeadError }
