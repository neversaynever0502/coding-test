import { redirect } from 'next/navigation'

import LoginForm from '@/components/LoginForm'
import { getAdminSession } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export default async function AdminLoginPage(props: PageProps<'/admin/login'>) {
  // 已經登入就不用再看到登入畫面
  const session = await getAdminSession().catch(() => null)
  if (session) {
    redirect('/admin')
  }

  const searchParams = await props.searchParams

  return (
    <main className="flex-1">
      <LoginForm expired={searchParams.expired === '1'} />
    </main>
  )
}
