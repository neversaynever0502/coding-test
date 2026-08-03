/**
 * 測驗題庫（唯一需要維護的檔案）
 *
 * 換測驗主題時只要改這個檔案：
 *   1. 改 QUIZ 的標題與說明
 *   2. 改 STYLES 的風格代號與文案（代號會存進 Lead.resultType）
 *   3. 改 QUESTIONS 的題目與選項權重
 * 其他地方都是從這裡推導出來的，不需要跟著動。
 */

/** 測驗本身的文案 */
export const QUIZ = {
  title: '你是哪一種 Coding 風格的人？',
  description: '8 題，測出你寫程式時的真實習慣。',
} as const

/**
 * 所有風格。key 就是風格代號（存進資料庫的 resultType）。
 * 增減風格時，QUESTIONS 裡的權重會自動跟著做型別檢查。
 */
export const STYLES = {
  PLANNER: {
    name: '規劃派',
    tagline: '沒想清楚之前，一行都不寫',
    description:
      '你動手前習慣先把流程、資料結構、邊界條件想過一輪。別人還在試錯的時候，你已經知道路怎麼走。缺點是有時候想太久，簡單的事情也會被你設計得很完整。',
  },
  INTUITIVE: {
    name: '直覺派',
    tagline: '先跑起來，再說其他的',
    description:
      '你靠手感寫程式，想到什麼就先寫下去，跑一次看結果再修。你的優勢是啟動速度極快、不怕動手；代價是回頭看常常忘記自己當初在想什麼。',
  },
  CRAFTER: {
    name: '工藝派',
    tagline: '會動不夠，要好看才行',
    description:
      '命名、結構、重複的邏輯，你一個都放不過。你寫的程式別人接手起來最舒服，但你也最容易在「其實可以更好」的細節上停留太久。',
  },
  SHIPPER: {
    name: '出貨派',
    tagline: '沒上線的功能等於沒寫',
    description:
      '你的判斷標準很單純：能不能交付。你擅長在期限內把東西推出去，也很清楚哪些問題可以先欠著。風險是技術債累積的速度，通常比你還債的速度快。',
  },
} as const

/** 風格代號，例如 'PLANNER' | 'INTUITIVE' | ... */
export type StyleKey = keyof typeof STYLES

/** 一個選項帶的風格權重，沒寫到的風格視為 0 */
export type StyleWeights = Partial<Record<StyleKey, number>>

export type Option = {
  /** 同一題內唯一 */
  id: string
  text: string
  weights: StyleWeights
}

export type Question = {
  /** 全題庫唯一，作答結果依這個順序存進 Lead.answers */
  id: number
  text: string
  options: Option[]
}

export const QUESTIONS: Question[] = [
  {
    id: 1,
    text: '拿到一個全新的需求，你的第一件事是？',
    options: [
      {
        id: 'a',
        text: '打開白紙或 Notion，先把流程跟資料結構畫出來',
        weights: { PLANNER: 2 },
      },
      {
        id: 'b',
        text: '先開一個檔案隨便寫寫，跑起來再說',
        weights: { INTUITIVE: 2 },
      },
      {
        id: 'c',
        text: '先找有沒有現成的套件或範例可以直接用',
        weights: { SHIPPER: 2, INTUITIVE: 1 },
      },
      {
        id: 'd',
        text: '先把資料夾結構跟命名規則定好再動手',
        weights: { CRAFTER: 2, PLANNER: 1 },
      },
    ],
  },
  {
    id: 2,
    text: '一個 bug 卡了三十分鐘，你會？',
    options: [
      {
        id: 'a',
        text: '停下來，把可能的原因一條一條列出來排除',
        weights: { PLANNER: 2 },
      },
      {
        id: 'b',
        text: '到處加 console.log，狂改狂試',
        weights: { INTUITIVE: 2 },
      },
      {
        id: 'c',
        text: '乾脆把那段寫得很亂的程式整個重寫一遍',
        weights: { CRAFTER: 2 },
      },
      {
        id: 'd',
        text: '先用 try/catch 包起來擋住，之後有空再回來看',
        weights: { SHIPPER: 2 },
      },
    ],
  },
  {
    id: 3,
    text: '幫一個變數命名時，你通常？',
    options: [
      {
        id: 'a',
        text: '願意花兩分鐘想一個精準的名字',
        weights: { CRAFTER: 2 },
      },
      {
        id: 'b',
        text: 'data、temp、x 先用著，反正自己看得懂',
        weights: { INTUITIVE: 2, SHIPPER: 1 },
      },
      {
        id: 'c',
        text: '照專案既有的命名規則走，保持一致',
        weights: { PLANNER: 2, CRAFTER: 1 },
      },
      {
        id: 'd',
        text: '隨便取，等功能確定了再統一改',
        weights: { SHIPPER: 2 },
      },
    ],
  },
  {
    id: 4,
    text: '對於寫測試這件事，你的態度是？',
    options: [
      {
        id: 'a',
        text: '功能寫完一定補上測試才算做完',
        weights: { CRAFTER: 2 },
      },
      {
        id: 'b',
        text: '先把測試寫好，再照著它把功能寫出來',
        weights: { PLANNER: 2, CRAFTER: 1 },
      },
      {
        id: 'c',
        text: '手動點一點沒問題就好，時間要留給功能',
        weights: { SHIPPER: 2 },
      },
      {
        id: 'd',
        text: '出事再說，出事再補',
        weights: { INTUITIVE: 2, SHIPPER: 1 },
      },
    ],
  },
  {
    id: 5,
    text: 'Review 別人的 PR 時，你最常做的是？',
    options: [
      {
        id: 'a',
        text: '逐行看，命名、重複邏輯、格式都會提出來',
        weights: { CRAFTER: 2 },
      },
      {
        id: 'b',
        text: '先確認整體架構有沒有走偏，細節其次',
        weights: { PLANNER: 2 },
      },
      {
        id: 'c',
        text: '確認功能能動、不會炸掉，就 approve',
        weights: { SHIPPER: 2 },
      },
      {
        id: 'd',
        text: '快速掃過去，只在覺得怪怪的地方留言',
        weights: { INTUITIVE: 2 },
      },
    ],
  },
  {
    id: 6,
    text: '半夜要上線，你發現還有一個小瑕疵，你會？',
    options: [
      {
        id: 'a',
        text: '先上線，開一張 issue 記著，明天再修',
        weights: { SHIPPER: 2 },
      },
      {
        id: 'b',
        text: '修完才上線，不然回家也睡不著',
        weights: { CRAFTER: 2 },
      },
      {
        id: 'c',
        text: '先評估影響範圍跟風險，再決定上不上',
        weights: { PLANNER: 2 },
      },
      {
        id: 'd',
        text: '當場改改看，改得掉就上，改不掉就算了',
        weights: { INTUITIVE: 2 },
      },
    ],
  },
  {
    id: 7,
    text: '要學一個沒碰過的新框架，你的做法是？',
    options: [
      {
        id: 'a',
        text: '官方文件從頭讀一遍，先建立整體概念',
        weights: { PLANNER: 2 },
      },
      {
        id: 'b',
        text: '直接開一個專案，邊做邊查',
        weights: { INTUITIVE: 2 },
      },
      {
        id: 'c',
        text: '找 best practice 跟優質範例專案來研究寫法',
        weights: { CRAFTER: 2, PLANNER: 1 },
      },
      {
        id: 'd',
        text: '複製貼上能跑的程式碼，先把東西做出來再說',
        weights: { SHIPPER: 2 },
      },
    ],
  },
  {
    id: 8,
    text: '看到自己三個月前寫的程式碼，你的反應是？',
    options: [
      {
        id: 'a',
        text: '手很癢，忍不住開始重構',
        weights: { CRAFTER: 2 },
      },
      {
        id: 'b',
        text: '還好，當時有寫註解跟文件，看得懂',
        weights: { PLANNER: 2 },
      },
      {
        id: 'c',
        text: '能動就不要動它，動了會出事',
        weights: { SHIPPER: 2 },
      },
      {
        id: 'd',
        text: '完全忘記自己當初在想什麼，笑一笑關掉',
        weights: { INTUITIVE: 2 },
      },
    ],
  },
]

/** 以下由上面的資料推導，換主題時不需要修改 */
export const STYLE_KEYS = Object.keys(STYLES) as StyleKey[]
export const TOTAL_QUESTIONS = QUESTIONS.length
