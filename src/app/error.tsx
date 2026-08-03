'use client'

import { useEffect } from 'react'

/** 保底用的錯誤畫面：就算元件本身炸掉，也不會只留下一片空白 */
export default function AppError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string }
  unstable_retry: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <main
      className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-5 py-16"
      role="alert"
    >
      <h1 className="text-2xl font-semibold">頁面發生錯誤</h1>
      <p className="mt-3 leading-relaxed text-ink-2">
        {error.message || '發生了未預期的錯誤，你的作答可能沒有被保留。'}
      </p>
      {error.digest && <p className="mt-2 text-xs text-ink-muted">錯誤代碼：{error.digest}</p>}

      <button
        type="button"
        onClick={() => unstable_retry()}
        className="mt-8 self-start rounded-full bg-accent px-6 py-3 text-sm font-medium text-accent-ink"
      >
        重新載入
      </button>
    </main>
  )
}
