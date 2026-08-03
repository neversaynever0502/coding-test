// 這支檔案只能在伺服器端 import；被 client component 引用時會直接編譯失敗，
// 確保 OPENAI_API_KEY 不會有機會被打包進瀏覽器。
import 'server-only'

import OpenAI from 'openai'

export const OPENAI_MODEL = process.env.OPENAI_MODEL ?? 'gpt-5.4-mini'

/** 呼叫超過這個時間就放棄，避免前端一直卡在等待中 */
export const OPENAI_TIMEOUT_MS = 30_000

let client: OpenAI | null = null

/** 沒設定金鑰時回傳 null，由呼叫端決定要回什麼錯誤 */
export function getOpenAI(): OpenAI | null {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) return null

  if (!client) {
    client = new OpenAI({
      apiKey,
      timeout: OPENAI_TIMEOUT_MS,
      // 連線錯誤、429、5xx 會自動重試兩次
      maxRetries: 2,
    })
  }

  return client
}
