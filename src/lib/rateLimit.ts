import 'server-only'

/**
 * 很陽春的暴力破解防護：記在這個 process 的記憶體裡。
 *
 * 限制（一定要知道）：
 *   - 伺服器重啟就歸零
 *   - 部署到 serverless／多台機器時，每個 instance 各算各的
 * 要真正擋得住，得換成 Redis 這類共用儲存。這裡的目的只是讓
 * 單機環境下的密碼猜測沒那麼廉價。
 */
const attempts = new Map<string, { count: number; firstAt: number; blockedUntil: number }>()

const WINDOW_MS = 15 * 60 * 1000
const MAX_ATTEMPTS = 5
const BLOCK_MS = 15 * 60 * 1000

export type RateLimitResult = { allowed: true } | { allowed: false; retryAfterSeconds: number }

export function checkRateLimit(key: string, now: number): RateLimitResult {
  const record = attempts.get(key)

  if (!record) return { allowed: true }

  if (record.blockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((record.blockedUntil - now) / 1000),
    }
  }

  // 視窗過了就重新算
  if (now - record.firstAt > WINDOW_MS) {
    attempts.delete(key)
    return { allowed: true }
  }

  return { allowed: true }
}

export function recordFailure(key: string, now: number): void {
  const record = attempts.get(key)

  if (!record || now - record.firstAt > WINDOW_MS) {
    attempts.set(key, { count: 1, firstAt: now, blockedUntil: 0 })
    return
  }

  record.count += 1
  if (record.count >= MAX_ATTEMPTS) {
    record.blockedUntil = now + BLOCK_MS
  }
}

export function clearFailures(key: string): void {
  attempts.delete(key)
}
