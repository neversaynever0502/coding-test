import Link from 'next/link'

import { QUIZ, STYLES, TOTAL_QUESTIONS } from '@/data/questions'

export default function HomePage() {
  return (
    <main className="flex flex-1 items-center justify-center px-5 py-16 sm:px-8 sm:py-24">
      <div className="animate-fade w-full max-w-2xl">
        <p className="text-xs font-medium tracking-[0.2em] text-accent uppercase">
          Coding Style Test
        </p>

        <h1 className="text-balance-tight mt-5 text-[clamp(2.25rem,7vw,3.75rem)] leading-[1.12] font-semibold">
          {QUIZ.title}
        </h1>

        <p className="mt-5 max-w-lg text-[clamp(1rem,2.2vw,1.125rem)] leading-relaxed text-ink-2">
          {QUIZ.description}只要兩分鐘，AI 會依照你的作答寫一段專屬於你的分析。
        </p>

        <ul className="mt-10 grid gap-3 sm:grid-cols-2">
          {Object.values(STYLES).map((style) => (
            <li
              key={style.name}
              className="rounded-xl border border-line bg-card px-4 py-3.5"
            >
              <p className="font-medium">{style.name}</p>
              <p className="mt-1 text-sm leading-relaxed text-ink-muted">{style.tagline}</p>
            </li>
          ))}
        </ul>

        <div className="mt-10 flex flex-col gap-4 sm:flex-row sm:items-center">
          <Link
            href="/quiz"
            className="inline-flex items-center justify-center rounded-full bg-accent px-8 py-4 text-base font-medium text-accent-ink transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0"
          >
            開始測驗
          </Link>
          <p className="text-sm text-ink-muted">
            {TOTAL_QUESTIONS} 題 · 選完自動跳下一題
          </p>
        </div>
      </div>
    </main>
  )
}
