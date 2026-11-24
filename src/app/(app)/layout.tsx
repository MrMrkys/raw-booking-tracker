import { cookies } from 'next/headers'
import { Shell } from '@/components/Shell'
import { requireUser } from '@/lib/session'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { me, perms } = await requireUser()
  const collapsed = (await cookies()).get('nav')?.value === 'collapsed'
  return <Shell name={me.display_name} perms={perms} collapsed={collapsed}>{children}</Shell>
}
