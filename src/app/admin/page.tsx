import { redirect } from 'next/navigation'

import LeadsTable from '@/components/LeadsTable'
import { getAdminSession } from '@/lib/auth'

// 這頁會讀 cookie，不能被靜態預先產生
export const dynamic = 'force-dynamic'

export default async function AdminPage() {
  // 頁面本身也在伺服器端擋一次；真正的門鎖在 /api/admin/leads
  const session = await getAdminSession().catch(() => null)

  if (!session) {
    redirect('/admin/login')
  }

  return (
    <main className="flex-1">
      <LeadsTable adminEmail={session.email} />
    </main>
  )
}
