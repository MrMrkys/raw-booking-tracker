import { Shell } from '@/components/Shell'
import { requireUser } from '@/lib/session'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { me, perms } = await requireUser()
  return <Shell name={me.display_name} perms={perms}>{children}</Shell>
}
