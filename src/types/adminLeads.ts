import type { StyleKey } from '@/data/questions'

/** 名單列表的一列，只回前端需要的欄位，不含作答內容和分析全文 */
export type LeadListItem = {
  id: string
  email: string
  resultType: StyleKey | string
  /** 填答時間 */
  createdAt: string
}

export type LeadListData = {
  items: LeadListItem[]
  page: number
  limit: number
  total: number
  totalPages: number
}

export type AdminLeadsErrorCode =
  | 'UNAUTHORIZED'
  | 'INVALID_QUERY'
  | 'DB_UNAVAILABLE'
  | 'UNKNOWN'

export type AdminLeadsError = {
  code: AdminLeadsErrorCode
  message: string
  detail?: string
  retryable: boolean
}

export type AdminLeadsResponse =
  | { status: 'success'; data: LeadListData }
  | { status: 'error'; error: AdminLeadsError }

/** 前端可以直接用的三種狀態 */
export type AdminLeadsState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: LeadListData }
  | { status: 'error'; error: AdminLeadsError }
