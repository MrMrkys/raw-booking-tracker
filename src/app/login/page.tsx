import { ThemeToggle } from '@/components/ThemeToggle'
import { signInWithGoogle, signInWithPassword } from './actions'

const MESSAGES: Record<string, string> = {
  domain: 'Only rawtravel.com accounts, or addresses an admin has added, can sign in.',
  start: 'Sign-in could not start. Try again.',
  failed: 'Sign-in did not complete. Try again.',
  password: 'Email or password is not right.',
  timeout: 'You were signed out because of inactivity. Sign in again to continue.',
  maxsession: 'For security, your session reached its time limit. Sign in again to continue.',
}

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  return (
    <main className="min-h-screen grid place-items-center px-4">
      <div className="fixed top-3 right-3"><ThemeToggle /></div>
      <div className="card raised w-full max-w-sm p-8">
        <p className="text-xs text-muted tracking-wide uppercase">RAW Travel</p>
        <h1 className="text-xl font-semibold mt-1">Booking tracker</h1>
        <p className="text-muted mt-2">{process.env.PASSWORD_LOGIN === 'true' ? 'Sign in with Google, or with your trial password below.' : 'Sign in with your company Google account.'}</p>
        {error && <p role="alert" className="mt-4 chip chip-bad !rounded-md !px-3 !py-2 !text-sm">{MESSAGES[error] ?? MESSAGES.failed}</p>}
        <form action={signInWithGoogle} className="mt-5 grid gap-2">
          <button className="btn btn-primary w-full justify-center">Sign in with Google</button>
          <button name="other" value="1" className="text-xs text-muted underline justify-self-center cursor-pointer">Use a different Google account (only if an admin added it)</button>
        </form>
        {process.env.PASSWORD_LOGIN === 'true' && (
          <>
          <form action={signInWithPassword} className="mt-6 pt-5 border-t border-line grid gap-3">
            <div><label className="label" htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="username" required className="input" /></div>
            <div><label className="label" htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required className="input" /></div>
            <button className="btn btn-primary w-full justify-center">Sign in</button>
            <p className="text-xs text-muted">Temporary trial sign-in with a password. It will be removed once Google sign-in is in use.</p>
          </form>
          </>
        )}
      </div>
    </main>
  )
}
