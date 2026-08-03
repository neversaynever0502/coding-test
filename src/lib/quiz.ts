import {
  QUESTIONS,
  STYLES,
  STYLE_KEYS,
  TOTAL_QUESTIONS,
  type Option,
  type Question,
  type StyleKey,
} from '@/data/questions'

export type ValidationResult =
  | { ok: true; picks: { question: Question; option: Option }[] }
  | { ok: false; message: string }

/** 檢查 answers 是不是合法的作答：長度正確、每個選項 id 都存在 */
export function validateAnswers(answers: unknown): ValidationResult {
  if (!Array.isArray(answers)) {
    return { ok: false, message: `answers 必須是陣列，收到的是 ${typeof answers}` }
  }

  if (answers.length !== TOTAL_QUESTIONS) {
    return {
      ok: false,
      message: `需要 ${TOTAL_QUESTIONS} 題答案，但收到 ${answers.length} 題`,
    }
  }

  const picks: { question: Question; option: Option }[] = []

  for (let i = 0; i < QUESTIONS.length; i++) {
    const question = QUESTIONS[i]
    const answer = answers[i]

    if (typeof answer !== 'string') {
      return {
        ok: false,
        message: `第 ${i + 1} 題的答案必須是字串，收到的是 ${typeof answer}`,
      }
    }

    const option = question.options.find((o) => o.id === answer)
    if (!option) {
      const valid = question.options.map((o) => o.id).join(', ')
      return {
        ok: false,
        message: `第 ${i + 1} 題沒有代號為 "${answer}" 的選項（可選：${valid}）`,
      }
    }

    picks.push({ question, option })
  }

  return { ok: true, picks }
}

/** 依照 data/questions.ts 的權重累加各風格分數 */
export function scoreAnswers(picks: { option: Option }[]): Record<StyleKey, number> {
  const scores = Object.fromEntries(STYLE_KEYS.map((k) => [k, 0])) as Record<StyleKey, number>

  for (const { option } of picks) {
    for (const [style, weight] of Object.entries(option.weights)) {
      scores[style as StyleKey] += weight ?? 0
    }
  }

  return scores
}

/** 取最高分的風格；同分時依 STYLES 的宣告順序決定，確保結果可重現 */
export function pickTopStyle(scores: Record<StyleKey, number>): StyleKey {
  return STYLE_KEYS.reduce((best, key) => (scores[key] > scores[best] ? key : best), STYLE_KEYS[0])
}

/**
 * 把作答內容整理成給模型看的文字。
 * 題目和選項全部來自 data/questions.ts，換測驗主題不用改這裡。
 */
export function buildAnswerSummary(picks: { question: Question; option: Option }[]): string {
  return picks
    .map(({ question, option }) => `Q${question.id}. ${question.text}\n→ ${option.text}`)
    .join('\n\n')
}

/** 把分數由高到低整理成文字，讓模型知道次要傾向，分析才不會太扁平 */
export function buildScoreSummary(scores: Record<StyleKey, number>): string {
  return [...STYLE_KEYS]
    .sort((a, b) => scores[b] - scores[a])
    .map((key) => `${STYLES[key].name} ${scores[key]} 分`)
    .join('、')
}
