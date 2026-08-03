'use client'

import { useCallback, useEffect, useState, useTransition } from 'react'

import { STYLES } from '@/data/questions'
import type { AdminLeadsResponse, AdminLeadsState, LeadListItem } from '@/types/adminLeads'

const PAGE_SIZE = 20

type DownloadState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }

function styleName(resultType: string): string {
  return resultType in STYLES ? STYLES[resultType as keyof typeof STYLES].name : resultType
}

function formatTime(iso: string): string {
  const date = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`
}

export default function LeadsTable({ adminEmail }: { adminEmail: string }) {
  const [page, setPage] = useState(1)
  const [state, setState] = useState<AdminLeadsState>({ status: 'idle' })
  // 讀取中的狀態交給 transition，effect 裡就不用直接 setState
  const [isLoading, startTransition] = useTransition()
  const [download, setDownload] = useState<DownloadState>({ status: 'idle' })

  const fetchPage = useCallback(
    async (targetPage: number) => {
      let response: Response
      try {
        response = await fetch(`/api/admin/leads?page=${targetPage}&limit=${PAGE_SIZE}`)
      } catch {
        setState({
          status: 'error',
          error: { code: 'UNKNOWN', message: '連不上伺服器，請檢查網路。', retryable: true },
        })
        return
      }

      // 憑證過期或被清掉，回登入頁重新登入
      if (response.status === 401) {
        window.location.assign('/admin/login?expired=1')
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

      const parsed = payload as AdminLeadsResponse

      if (parsed?.status === 'success') {
        setState({ status: 'success', data: parsed.data })
        return
      }

      setState({
        status: 'error',
        error:
          parsed?.status === 'error'
            ? parsed.error
            : { code: 'UNKNOWN', message: '讀取名單失敗。', retryable: true },
      })
    },
    []
  )

  const load = useCallback(
    (targetPage: number) => {
      startTransition(async () => {
        await fetchPage(targetPage)
      })
    },
    [fetchPage]
  )

  useEffect(() => {
    load(page)
  }, [load, page])

  /** 檔案在後端產生，這裡只負責把回傳的檔案存下來 */
  async function downloadExcel() {
    setDownload({ status: 'loading' })

    let response: Response
    try {
      response = await fetch('/api/admin/leads/export')
    } catch {
      setDownload({ status: 'error', message: '連不上伺服器，請檢查網路。' })
      return
    }

    if (response.status === 401) {
      window.location.assign('/admin/login?expired=1')
      return
    }

    if (!response.ok) {
      // 失敗時後端回的是 JSON，把裡面的原因拿出來顯示
      let message = `下載失敗（HTTP ${response.status}）。`
      try {
        const payload = (await response.json()) as AdminLeadsResponse
        if (payload?.status === 'error') message = payload.error.message
      } catch {
        // 回應不是 JSON 就沿用上面的預設訊息
      }
      setDownload({ status: 'error', message })
      return
    }

    // 檔名以後端 Content-Disposition 為準
    const disposition = response.headers.get('Content-Disposition') ?? ''
    const matched = disposition.match(/filename="([^"]+)"/)
    const fileName = matched?.[1] ?? 'leads.xlsx'

    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = fileName
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)

    setDownload({ status: 'idle' })
  }

  async function logout() {
    await fetch('/api/admin/logout', { method: 'POST' }).catch(() => {})
    // 同樣用整頁載入，確保登出後不會讀到登入時的快取畫面
    window.location.assign('/admin/login')
  }

  const data = state.status === 'success' ? state.data : null
  const items: LeadListItem[] = data?.items ?? []

  return (
    <section className="mx-auto w-full max-w-4xl px-5 py-10 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h1 className="text-xl font-semibold">名單列表</h1>
        <div className="flex items-center gap-2 text-sm">
          <span className="hidden text-ink-muted sm:inline">{adminEmail}</span>
          <button
            type="button"
            onClick={() => void downloadExcel()}
            // 沒有資料就不給下載，避免產生一個只有標題列的空檔案
            disabled={!data || data.total === 0 || download.status === 'loading'}
            className="rounded-lg border border-line-strong px-3 py-1.5 transition-colors hover:border-ink disabled:opacity-40 disabled:hover:border-line-strong"
          >
            {download.status === 'loading' ? '產生中…' : '下載 Excel'}
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="rounded-lg px-3 py-1.5 text-ink-muted transition-colors hover:text-ink"
          >
            登出
          </button>
        </div>
      </div>

      {download.status === 'error' && (
        <div role="alert" className="mt-4 rounded-lg border border-danger/40 px-4 py-3 text-sm text-danger">
          {download.message}
        </div>
      )}

      {isLoading && (
        <p className="mt-8 text-sm text-ink-muted" role="status" aria-live="polite">
          讀取中…
        </p>
      )}

      {state.status === 'error' && !isLoading && (
        <div role="alert" className="mt-8 rounded-lg border border-danger/40 px-4 py-4">
          <p className="text-sm font-medium text-danger">讀取失敗</p>
          <p className="mt-1.5 text-sm text-ink-2">{state.error.message}</p>
          {state.error.detail && (
            <p className="mt-2 text-xs leading-relaxed text-ink-muted">
              技術細節：{state.error.detail}
            </p>
          )}
          {state.error.retryable && (
            <button
              type="button"
              onClick={() => load(page)}
              className="mt-3 rounded-lg border border-line-strong px-3 py-1.5 text-sm transition-colors hover:border-ink"
            >
              再試一次
            </button>
          )}
        </div>
      )}

      {data && (
        <>
          <p className="mt-6 text-sm text-ink-muted">
            共 {data.total} 筆 · 第 {data.page} / {data.totalPages} 頁
          </p>

          {items.length === 0 ? (
            <p className="mt-8 text-sm text-ink-2">目前還沒有任何名單。</p>
          ) : (
            <div className="mt-4 overflow-x-auto rounded-xl border border-line">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-line bg-card text-left">
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Email</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">風格</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">填答時間</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((lead) => (
                    <tr key={lead.id} className="border-b border-line last:border-b-0">
                      <td className="px-4 py-3">{lead.email}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {styleName(lead.resultType)}
                        <span className="ml-1.5 text-xs text-ink-muted">{lead.resultType}</span>
                      </td>
                      <td className="px-4 py-3 tabular-nums whitespace-nowrap text-ink-2">
                        {formatTime(lead.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-6 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={data.page <= 1 || isLoading}
              className="rounded-lg border border-line-strong px-3 py-1.5 text-sm transition-colors hover:border-ink disabled:opacity-40 disabled:hover:border-line-strong"
            >
              上一頁
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => p + 1)}
              disabled={data.page >= data.totalPages || isLoading}
              className="rounded-lg border border-line-strong px-3 py-1.5 text-sm transition-colors hover:border-ink disabled:opacity-40 disabled:hover:border-line-strong"
            >
              下一頁
            </button>
          </div>
        </>
      )}
    </section>
  )
}
