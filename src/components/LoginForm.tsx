'use client'

import { useState } from 'react'

import type { AuthError, LoginResponse } from '@/types/auth'

type State =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; error: AuthError }

export default function LoginForm({ expired }: { expired: boolean }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [state, setState] = useState<State>({ status: 'idle' })

  const isLoading = state.status === 'loading'

  async function submit() {
    setState({ status: 'loading' })

    let response: Response
    try {
      response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
    } catch {
      setState({
        status: 'error',
        error: { code: 'UNKNOWN', message: '連不上伺服器，請檢查網路。', retryable: true },
      })
      return
    }

    let payload: unknown
    try {
      payload = await response.json()
    } catch {
      setState({
        status: 'error',
        error: {
          code: 'UNKNOWN',
          message: `伺服器回傳了非預期的內容（HTTP ${response.status}）。`,
          retryable: true,
        },
      })
      return
    }

    const parsed = payload as LoginResponse

    if (parsed?.status === 'success') {
      setPassword('')
      // 用整頁載入而不是 router.replace：登入前瀏覽過的 /admin 會被 client router
      // 快取成「導回登入頁」，走 client 導頁會拿到那份舊結果，看起來就像登入沒生效。
      window.location.assign('/admin')
      return
    }

    setState({
      status: 'error',
      error:
        parsed?.status === 'error'
          ? parsed.error
          : { code: 'UNKNOWN', message: '登入失敗。', retryable: true },
    })
  }

  return (
    <section className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-5 py-16">
      <h1 className="text-2xl font-semibold">管理員登入</h1>

      {expired && state.status === 'idle' && (
        <p className="mt-2 text-sm text-ink-2">登入狀態已失效，請重新登入。</p>
      )}

      <form
        className="mt-8"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <label htmlFor="email" className="block text-sm font-medium">
          Email
        </label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          value={email}
          disabled={isLoading}
          onChange={(event) => setEmail(event.target.value)}
          className="mt-2 w-full rounded-lg border border-line bg-card px-3.5 py-2.5 outline-none transition-colors focus:border-accent disabled:opacity-50"
        />

        <label htmlFor="password" className="mt-5 block text-sm font-medium">
          密碼
        </label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          disabled={isLoading}
          onChange={(event) => setPassword(event.target.value)}
          className="mt-2 w-full rounded-lg border border-line bg-card px-3.5 py-2.5 outline-none transition-colors focus:border-accent disabled:opacity-50"
        />

        <button
          type="submit"
          disabled={isLoading}
          className="mt-7 w-full rounded-lg bg-accent px-5 py-3 font-medium text-accent-ink disabled:opacity-50"
        >
          {isLoading ? '登入中…' : '登入'}
        </button>
      </form>

      {state.status === 'error' && (
        <div role="alert" className="mt-6 rounded-lg border border-danger/40 px-4 py-3">
          <p className="text-sm text-danger">{state.error.message}</p>
          {state.error.detail && (
            <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
              技術細節：{state.error.detail}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
