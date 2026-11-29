import { cookies } from 'next/headers'
import { Suspense } from 'react'
import { Autosave } from '@/components/Autosave'
import { Toaster } from '@/components/Toaster'
import { PendingForms } from '@/components/PendingForms'
import { Shortcuts } from '@/components/Shortcuts'
import { Shell } from '@/components/Shell'
import { requireUser } from '@/lib/session'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { me, perms, user } = await requireUser()
  const collapsed = (await cookies()).get('nav')?.value === 'collapsed'
  return <Shell name={me.display_name} perms={perms} collapsed={collapsed} signedAt={Date.parse(user.last_sign_in_at ?? '') || null}>{children}<Suspense><Toaster /><PendingForms /></Suspense><Shortcuts /><Autosave /></Shell>
}
