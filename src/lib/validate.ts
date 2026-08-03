/** 一般表單用的 email 驗證：一個 @、前後都有內容、網域至少有一個點 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/

/** 資料庫欄位的長度上限，這支 API 任何人都能打，先擋住異常大的輸入 */
export const LIMITS = {
  email: 254,
  result: 5000,
} as const

export type EmailCheck = { ok: true; email: string } | { ok: false; message: string }

/** 驗證並正規化 email（去空白、轉小寫，和 Lead schema 的處理一致） */
export function normalizeEmail(value: unknown): EmailCheck {
  if (typeof value !== 'string') {
    return { ok: false, message: `email 必須是字串，收到的是 ${typeof value}` }
  }

  const email = value.trim().toLowerCase()

  if (!email) {
    return { ok: false, message: 'email 不能空白' }
  }

  if (email.length > LIMITS.email) {
    return { ok: false, message: `email 太長，上限 ${LIMITS.email} 個字元` }
  }

  if (!EMAIL_PATTERN.test(email)) {
    return { ok: false, message: `「${value}」看起來不是有效的 email 格式` }
  }

  return { ok: true, email }
}
