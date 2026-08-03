/**
 * 一次性建立管理員帳號。
 *
 *   npm run create-admin              互動輸入 email 和密碼（密碼不會顯示）
 *   npm run create-admin -- --force   已經有帳號時，用來重設密碼
 *
 * 密碼只會以 bcrypt hash 存進資料庫，明碼不會被寫進任何檔案。
 */
import { createInterface } from 'node:readline'
import { stdin, stdout } from 'node:process'
import { Writable } from 'node:stream'

import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { loadEnvConfig } from '@next/env'

// 這支不是跑在 Next.js 裡，要自己載入 .env.local
loadEnvConfig(process.cwd())

const BCRYPT_ROUNDS = 12
const MIN_PASSWORD_LENGTH = 12
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/

// 整個流程共用同一個 readline。每題各開一個的話，第一題會把後面的輸入
// 一起吃進緩衝區，導致後面的問題永遠等不到答案。
let muted = false

const output = new Writable({
  write(chunk, _encoding, callback) {
    if (!muted) stdout.write(chunk)
    callback()
  },
})

const rl = createInterface({ input: stdin, output, terminal: true })

function ask(question: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(question, (answer) => resolve(answer.trim()))
  })
}

/** 讀密碼時不回顯，避免明碼留在畫面上 */
function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      muted = false
      stdout.write('\n')
      resolve(answer.trim())
    })
    // rl.question 會先同步印出提示字，印完才開始遮蔽使用者的輸入
    muted = true
  })
}

function exit(message: string, code: number): never {
  console.error(message)
  process.exit(code)
}

type Credentials = { email: string; password: string; confirm: string }

/** 非互動模式（用管線餵資料）：一次讀完 stdin，一行 email、一行密碼、一行再確認 */
async function readPipedCredentials(): Promise<Credentials> {
  const chunks: Buffer[] = []
  for await (const chunk of stdin) chunks.push(Buffer.from(chunk))

  const lines = Buffer.concat(chunks)
    .toString('utf8')
    .split('\n')
    .map((line) => line.trim())

  if (lines.length < 2 || !lines[0] || !lines[1]) {
    exit('✗ 非互動模式需要兩行輸入：第一行 email、第二行密碼。', 1)
  }

  return { email: lines[0], password: lines[1], confirm: lines[2] || lines[1] }
}

async function readInteractiveCredentials(): Promise<Credentials> {
  const email = await ask('管理員 Email: ')
  const password = await askHidden(`密碼（至少 ${MIN_PASSWORD_LENGTH} 個字元）: `)
  const confirm = await askHidden('再輸入一次密碼: ')
  rl.close()
  return { email, password, confirm }
}

async function main() {
  const force = process.argv.includes('--force')

  const uri = process.env.MONGODB_URI
  if (!uri) exit('✗ 找不到 MONGODB_URI，請確認 .env.local 已經設定。', 1)

  if (!process.env.JWT_SECRET) {
    console.warn('⚠ 目前沒有設定 JWT_SECRET，帳號可以建立，但登入時會失敗。')
    console.warn('  產生一組：openssl rand -base64 48\n')
  }

  const input = stdin.isTTY ? await readInteractiveCredentials() : await readPipedCredentials()

  const email = input.email.toLowerCase()
  if (!EMAIL_PATTERN.test(email)) exit('✗ Email 格式不正確。', 1)

  if (input.password.length < MIN_PASSWORD_LENGTH) {
    exit(`✗ 密碼太短，至少要 ${MIN_PASSWORD_LENGTH} 個字元。`, 1)
  }

  if (input.password !== input.confirm) exit('✗ 兩次輸入的密碼不一樣。', 1)

  const password = input.password

  await mongoose.connect(uri)
  // 直接操作 collection，不經過 src/models（那些檔案有 server-only 限制）
  const admins = mongoose.connection.collection('admins')
  await admins.createIndex({ email: 1 }, { unique: true })

  const existing = await admins.findOne({})

  if (existing && !force) {
    await mongoose.disconnect()
    exit(
      `✗ 已經有一個管理員帳號了（${existing.email}）。\n` +
        '  要重設密碼請執行：npm run create-admin -- --force',
      1
    )
  }

  if (existing && existing.email !== email) {
    await mongoose.disconnect()
    exit(
      `✗ 現有的管理員是 ${existing.email}，和你輸入的 ${email} 不同。\n` +
        '  這個專案設計為只有一個管理員，要換帳號請先手動刪除 admins collection。',
      1
    )
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS)

  await admins.updateOne(
    { email },
    {
      $set: { email, passwordHash },
      $setOnInsert: { createdAt: new Date(), lastLoginAt: null },
    },
    { upsert: true }
  )

  await mongoose.disconnect()

  console.log(existing ? `\n✓ 已重設 ${email} 的密碼。` : `\n✓ 已建立管理員帳號 ${email}。`)
  console.log('  現在可以用這組帳密打 POST /api/admin/login。')
}

main().catch(async (error) => {
  console.error('\n✗ 建立失敗：', error instanceof Error ? error.message : error)
  await mongoose.disconnect().catch(() => {})
  process.exit(1)
})
