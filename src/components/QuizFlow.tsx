'use client'

import { useState } from 'react'
import Link from 'next/link'

import { QUESTIONS, QUIZ, STYLES, TOTAL_QUESTIONS } from '@/data/questions'
import { normalizeEmail } from '@/lib/validate'
import type { AnalyzeError, AnalyzeSuccess } from '@/types/analyze'
import type { CreateLeadError } from '@/types/leads'

type Step = 'quiz' | 'email' | 'result'

/** 送出流程分成兩段：先分析、再存檔。失敗時要知道是哪一段壞掉，才能只重試那一段 */
type SubmitPhase = 'analyzing' | 'saving'

type SubmitState =
  | { status: 'idle' }
  | { status: 'loading'; phase: SubmitPhase }
  | { status: 'error'; phase: SubmitPhase; error: AnalyzeError | CreateLeadError }

type ApiResult<T> = { ok: true; data: T } | { ok: false; error: AnalyzeError | CreateLeadError }

/** 統一處理 fetch：網路斷線、非 JSON 回應都要變成看得懂的訊息，不能讓畫面空白 */
async function postJSON<T>(url: string, body: unknown): Promise<ApiResult<T>> {
  let response: Response

  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    return {
      ok: false,
      error: {
        code: 'NETWORK_ERROR',
        message: '連不上伺服器，請檢查網路後再試一次。',
        retryable: true,
      } as AnalyzeError,
    }
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    return {
      ok: false,
      error: {
        code: 'UNKNOWN',
        message: `伺服器回傳了非預期的內容（HTTP ${response.status}），請稍後再試。`,
        retryable: true,
      } as AnalyzeError,
    }
  }

  const parsed = payload as
    | { status: 'success'; data: T }
    | { status: 'error'; error: AnalyzeError | CreateLeadError }

  if (parsed?.status === 'success') {
    return { ok: true, data: parsed.data }
  }

  if (parsed?.status === 'error') {
    return { ok: false, error: parsed.error }
  }

  return {
    ok: false,
    error: {
      code: 'UNKNOWN',
      message: `伺服器回應格式不正確（HTTP ${response.status}）。`,
      retryable: true,
    } as AnalyzeError,
  }
}

export default function QuizFlow() {
  const [step, setStep] = useState<Step>('quiz')
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<string[]>([])

  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState<string | null>(null)

  const [submit, setSubmit] = useState<SubmitState>({ status: 'idle' })
  // 分析成功後先留著，存檔失敗時重試就不用再花錢呼叫一次 AI
  const [analysis, setAnalysis] = useState<AnalyzeSuccess | null>(null)

  const question = QUESTIONS[index]
  const isLoading = submit.status === 'loading'

  function handleSelect(optionId: string) {
    const next = [...answers]
    next[index] = optionId
    setAnswers(next)

    // 答案改了，之前那份分析就不算數，不然會把舊分析配上新答案存進資料庫
    if (next[index] !== answers[index]) {
      setAnalysis(null)
      setSubmit({ status: 'idle' })
    }

    if (index + 1 < TOTAL_QUESTIONS) {
      setIndex(index + 1)
    } else {
      setStep('email')
    }
  }

  function handleBack() {
    if (step === 'email') {
      setStep('quiz')
      setIndex(TOTAL_QUESTIONS - 1)
      return
    }
    if (index > 0) setIndex(index - 1)
  }

  /** 存檔成功才切到結果頁 —— 沒有走完 email 這一關就不會有結果可看 */
  async function saveLead(data: AnalyzeSuccess, normalizedEmail: string) {
    setSubmit({ status: 'loading', phase: 'saving' })

    const saved = await postJSON('/api/leads', {
      email: normalizedEmail,
      answers,
      result: data.result,
      resultType: data.resultType,
    })

    if (!saved.ok) {
      setSubmit({ status: 'error', phase: 'saving', error: saved.error })
      return
    }

    setSubmit({ status: 'idle' })
    setStep('result')
  }

  async function runSubmit() {
    const check = normalizeEmail(email)
    if (!check.ok) {
      setEmailError(check.message)
      return
    }
    setEmailError(null)

    // 已經分析過（代表上次是存檔失敗），就只重跑存檔
    if (analysis) {
      await saveLead(analysis, check.email)
      return
    }

    setSubmit({ status: 'loading', phase: 'analyzing' })
    const analyzed = await postJSON<AnalyzeSuccess>('/api/analyze', { answers })

    if (!analyzed.ok) {
      setSubmit({ status: 'error', phase: 'analyzing', error: analyzed.error })
      return
    }

    setAnalysis(analyzed.data)
    await saveLead(analyzed.data, check.email)
  }

  function restart() {
    setStep('quiz')
    setIndex(0)
    setAnswers([])
    setEmail('')
    setEmailError(null)
    setAnalysis(null)
    setSubmit({ status: 'idle' })
  }

  // ---------- 結果頁 ----------
  if (step === 'result' && analysis) {
    const maxScore = Math.max(...Object.values(analysis.scores), 1)
    const ranked = Object.entries(analysis.scores).sort(([, a], [, b]) => b - a)

    return (
      <section className="mx-auto w-full max-w-2xl px-5 py-12 sm:px-8 sm:py-20">
        <article className="animate-rise overflow-hidden rounded-3xl border border-line bg-card">
          <div className="px-6 pt-10 pb-8 text-center sm:px-12 sm:pt-14">
            <p className="text-xs font-medium tracking-[0.2em] text-ink-muted uppercase">
              Your Coding Style
            </p>

            <h1 className="text-balance-tight mt-4 text-[clamp(2.5rem,10vw,4.5rem)] leading-[1.05] font-semibold text-accent">
              {analysis.styleName}
            </h1>

            <p className="mt-4 text-[clamp(1rem,3vw,1.25rem)] text-ink-2">
              「{STYLES[analysis.resultType].tagline}」
            </p>
          </div>

          <div className="border-t border-line px-6 py-8 sm:px-12 sm:py-10">
            <p className="mx-auto max-w-[34em] text-[1.0625rem] leading-[1.9] whitespace-pre-wrap text-ink">
              {analysis.result}
            </p>
          </div>

          {/* 四種風格的得分：單一序列，只強調最高分那條，其餘用灰階 */}
          <div className="border-t border-line px-6 py-8 sm:px-12">
            <p className="text-xs font-medium tracking-[0.15em] text-ink-muted uppercase">
              Score
            </p>

            <ul className="mt-5 flex flex-col gap-4">
              {ranked.map(([key, score], rank) => {
                const isTop = rank === 0
                return (
                  <li key={key} className="grid grid-cols-[5.5rem_1fr_2rem] items-center gap-3">
                    <span
                      className={`text-sm ${isTop ? 'font-medium text-ink' : 'text-ink-2'}`}
                    >
                      {STYLES[key as keyof typeof STYLES].name}
                    </span>
                    {/* 底軌統一用中性灰，只有最高分那條填主色，其餘用灰色 */}
                    <span className="h-2.5 w-full overflow-hidden rounded-[4px] bg-line">
                      <span
                        className={`block h-full rounded-r-[4px] ${
                          isTop ? 'bg-accent' : 'bg-ink-muted'
                        }`}
                        style={{ width: `${Math.round((score / maxScore) * 100)}%` }}
                      />
                    </span>
                    <span
                      className={`text-right text-sm tabular-nums ${
                        isTop ? 'text-ink' : 'text-ink-muted'
                      }`}
                    >
                      {score}
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>

          <div className="border-t border-line px-6 py-5 text-center sm:px-12">
            <p className="text-xs text-ink-muted">{QUIZ.title}</p>
          </div>
        </article>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={restart}
            className="rounded-full border border-line-strong px-6 py-3 text-sm transition-colors hover:border-ink"
          >
            再測一次
          </button>
          <Link
            href="/"
            className="rounded-full px-6 py-3 text-center text-sm text-ink-2 transition-colors hover:text-ink"
          >
            回首頁
          </Link>
        </div>
      </section>
    )
  }

  // ---------- Email 輸入 ----------
  if (step === 'email') {
    return (
      <section className="mx-auto w-full max-w-lg px-5 py-12 sm:px-8 sm:py-20">
        <div className="animate-rise">
          <p className="text-xs font-medium tracking-[0.2em] text-accent uppercase">
            Last step
          </p>
          <h1 className="text-balance-tight mt-4 text-[clamp(1.75rem,5.5vw,2.5rem)] leading-tight font-semibold">
            最後一步
          </h1>
          <p className="mt-3 leading-relaxed text-ink-2">
            8 題都答完了，留下 Email 就可以看到你的分析結果。
          </p>

          <form
            className="mt-8"
            onSubmit={(event) => {
              event.preventDefault()
              void runSubmit()
            }}
          >
            <label htmlFor="email" className="block text-sm font-medium">
              Email
            </label>
            <input
              id="email"
              type="email"
              value={email}
              disabled={isLoading}
              onChange={(event) => {
                setEmail(event.target.value)
                if (emailError) setEmailError(null)
              }}
              placeholder="you@example.com"
              className="mt-2 w-full rounded-xl border border-line bg-card px-4 py-3.5 text-base transition-colors outline-none placeholder:text-ink-muted focus:border-accent disabled:opacity-50"
              aria-invalid={emailError ? true : undefined}
              aria-describedby={emailError ? 'email-error' : undefined}
            />
            {emailError && (
              <p id="email-error" className="mt-2 text-sm text-danger">
                {emailError}
              </p>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="mt-5 w-full rounded-full bg-accent px-6 py-4 text-base font-medium text-accent-ink transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 disabled:translate-y-0 disabled:opacity-50"
            >
              {isLoading ? '處理中…' : '看我的分析結果'}
            </button>
            <button
              type="button"
              onClick={handleBack}
              disabled={isLoading}
              className="mt-3 w-full py-2 text-sm text-ink-muted transition-colors hover:text-ink disabled:opacity-50"
            >
              回上一題
            </button>
          </form>

          {/* 等待中 */}
          {submit.status === 'loading' && (
            <div
              className="mt-6 flex items-center gap-3 rounded-xl border border-line bg-card px-4 py-3.5"
              role="status"
              aria-live="polite"
            >
              <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-accent" />
              <p className="text-sm text-ink-2">
                {submit.phase === 'analyzing'
                  ? 'AI 分析中，大約需要 5 秒，請不要關掉頁面…'
                  : '正在儲存你的結果…'}
              </p>
            </div>
          )}

          {/* 失敗 */}
          {submit.status === 'error' && (
            <div
              role="alert"
              className="mt-6 rounded-xl border border-danger/40 bg-card px-4 py-4"
            >
              <p className="text-sm font-medium text-danger">
                {submit.phase === 'analyzing' ? '分析失敗' : '結果儲存失敗'}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
                {submit.error.message}
              </p>
              {submit.error.detail && (
                <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                  技術細節：{submit.error.detail}
                </p>
              )}
              {submit.error.retryable ? (
                <button
                  type="button"
                  onClick={() => void runSubmit()}
                  className="mt-3 rounded-full border border-line-strong px-4 py-2 text-sm transition-colors hover:border-ink"
                >
                  再試一次
                </button>
              ) : (
                <p className="mt-2 text-xs text-ink-muted">
                  這個問題重試也不會好，請先處理上面的原因。
                </p>
              )}
            </div>
          )}
        </div>
      </section>
    )
  }

  // ---------- 答題 ----------
  const answered = index
  const percent = Math.round((answered / TOTAL_QUESTIONS) * 100)

  return (
    <section className="mx-auto w-full max-w-2xl px-5 py-10 sm:px-8 sm:py-16">
      <div className="flex items-baseline justify-between">
        <span className="text-sm tabular-nums text-ink-2">
          <span className="text-base font-medium text-ink">{index + 1}</span>
          <span className="text-ink-muted"> / {TOTAL_QUESTIONS}</span>
        </span>
        <span className="text-xs tracking-[0.18em] text-ink-muted uppercase">Question</span>
      </div>

      <div
        className="mt-3 h-1 w-full overflow-hidden rounded-full bg-line"
        role="progressbar"
        aria-valuenow={answered}
        aria-valuemin={0}
        aria-valuemax={TOTAL_QUESTIONS}
        aria-label="作答進度"
      >
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-400 ease-out"
          style={{ width: `${percent}%` }}
        />
      </div>

      {/* key 綁在題號上，換題時整塊重掛載，進場動畫才會重播 */}
      <div key={question.id} className="animate-rise mt-10">
        <h1 className="text-balance-tight text-[clamp(1.5rem,4.5vw,2.125rem)] leading-[1.35] font-semibold">
          {question.text}
        </h1>

        <ul className="stagger mt-7 flex flex-col gap-2.5">
          {question.options.map((option) => {
            const selected = answers[index] === option.id
            return (
              <li key={option.id}>
                <button
                  type="button"
                  onClick={() => handleSelect(option.id)}
                  className={`w-full rounded-xl border px-5 py-4 text-left text-[0.9375rem] leading-relaxed transition-all duration-150 sm:text-base ${
                    selected
                      ? 'border-accent bg-accent-soft text-ink'
                      : 'border-line bg-card text-ink-2 hover:border-line-strong hover:text-ink'
                  }`}
                >
                  {option.text}
                </button>
              </li>
            )
          })}
        </ul>
      </div>

      {index > 0 && (
        <button
          type="button"
          onClick={handleBack}
          className="mt-6 text-sm text-ink-muted transition-colors hover:text-ink"
        >
          ← 回上一題
        </button>
      )}
    </section>
  )
}
