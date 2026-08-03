import mongoose from 'mongoose'
import * as XLSX from 'xlsx'

import { STYLES } from '@/data/questions'
import { getAdminSession } from '@/lib/auth'
import { connectDB } from '@/lib/mongodb'
import Lead from '@/models/Lead'
import type { AdminLeadsError, AdminLeadsErrorCode, AdminLeadsResponse } from '@/types/adminLeads'

export const runtime = 'nodejs'

const SHEET_NAME = '名單'
const HEADERS = ['Email', '風格', '填答時間'] as const

function fail(status: number, code: AdminLeadsErrorCode, message: string, detail?: string) {
  const error: AdminLeadsError = {
    code,
    message,
    retryable: code === 'DB_UNAVAILABLE' || code === 'UNKNOWN',
    ...(detail ? { detail } : {}),
  }
  return Response.json({ status: 'error', error } satisfies AdminLeadsResponse, { status })
}

function styleName(resultType: string): string {
  return resultType in STYLES ? STYLES[resultType as keyof typeof STYLES].name : resultType
}

/** 檔名用的日期，例如 leads-2026-08-03.xlsx */
function fileNameForToday(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `leads-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.xlsx`
}

export async function GET(): Promise<Response> {
  // 和名單 API 一樣，先驗登入，驗不過什麼都不做
  const session = await getAdminSession().catch(() => null)
  if (!session) {
    return fail(401, 'UNAUTHORIZED', '請先登入。')
  }

  try {
    await connectDB()

    const leads = await Lead.find()
      .select('email resultType createdAt')
      .sort({ createdAt: -1 })
      .lean()

    const rows = leads.map((lead) => ({
      Email: lead.email,
      風格: styleName(lead.resultType),
      // 用真正的日期型別寫入，Excel 才能正確排序和篩選
      填答時間: new Date(lead.createdAt),
    }))

    const worksheet = XLSX.utils.json_to_sheet(rows, {
      header: [...HEADERS],
      cellDates: true,
    })

    // 讓日期欄顯示成 2026-08-03 19:13 而不是流水號
    for (let row = 1; row <= rows.length; row++) {
      const address = XLSX.utils.encode_cell({ c: 2, r: row })
      const cell = worksheet[address]
      if (cell) cell.z = 'yyyy-mm-dd hh:mm'
    }

    worksheet['!cols'] = [{ wch: 32 }, { wch: 10 }, { wch: 20 }]

    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, SHEET_NAME)

    const buffer: Buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })
    const fileName = fileNameForToday(new Date())

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Content-Length': String(buffer.byteLength),
        // 這是會變動的個資，不要被任何一層快取住
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    console.error('[/api/admin/leads/export]', error)
    const devDetail =
      process.env.NODE_ENV === 'production'
        ? undefined
        : error instanceof Error
          ? error.message
          : String(error)

    if (
      error instanceof mongoose.Error.MongooseServerSelectionError ||
      (error instanceof Error && error.name === 'MongooseServerSelectionError')
    ) {
      return fail(503, 'DB_UNAVAILABLE', '目前連不上資料庫，請稍後再試。', devDetail)
    }

    return fail(500, 'UNKNOWN', '產生 Excel 檔時發生錯誤。', devDetail)
  }
}
