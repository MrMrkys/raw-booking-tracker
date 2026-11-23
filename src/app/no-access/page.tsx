import { redirect } from 'next/navigation'
import { ThemeToggle } from '@/components/ThemeToggle'
import { getSession } from '@/lib/session'
import { signOut } from '../login/actions'

export default async function NoAccess() {
  const s = await getSession()
  if (!s) redirect('/login')
  const disabled = s.me && !s.me.active
  return (
    <main className="min-h-screen grid place-items-center px-4">
      <div className="fixed top-3 right-3"><ThemeToggle /></div>
      <div className="card raised w-full max-w-md p-8">
        <h1 className="text-lg font-semibold">{disabled ? 'Your access has been turned off' : 'Waiting for access'}</h1>
        <p className="text-muted mt-2">
          {disabled ? 'Ask an admin if you think this is a mistake.' : `You are signed in as ${s.user.email}, but an admin has not given you a role yet. Ask an admin to assign one, then reload this page.`}
        </p>
        <form action={signOut} className="mt-5"><button className="btn">Sign out</button></form>
      </div>
    </main>
  )
}
