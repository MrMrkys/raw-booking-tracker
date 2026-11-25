import { ThemeToggle } from '@/components/ThemeToggle'
import { signInWithGoogle, signInWithPassword } from './actions'

const MESSAGES: Record<string, string> = {
  domain: 'Only rawtravel.com accounts can sign in. Choose your company Google account.',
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
        <p className="text-muted mt-2">{process.env.PASSWORD_LOGIN === 'true' ? 'Sign in to try the tracker.' : 'Sign in with your company Google account.'}</p>
        {error && <p role="alert" className="mt-4 chip chip-bad !rounded-md !px-3 !py-2 !text-sm">{MESSAGES[error] ?? MESSAGES.failed}</p>}
        {process.env.PASSWORD_LOGIN === 'true' ? (
          <form action={signInWithPassword} className="mt-5 grid gap-3">
            <div><label className="label" htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="username" required className="input" /></div>
            <div><label className="label" htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required className="input" /></div>
            <button className="btn btn-primary w-full justify-center">Sign in</button>
            <p className="text-xs text-muted">Temporary trial sign-in. Google sign-in is switched off for now.</p>
          </form>
        ) : (
          <form action={signInWithGoogle} className="mt-5">
            <button className="btn btn-primary w-full justify-center">Sign in with Google</button>
          </form>
        )}
      </div>
    </main>
  )
}
