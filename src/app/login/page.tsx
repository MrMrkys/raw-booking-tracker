import { ThemeToggle } from '@/components/ThemeToggle'
import { signInWithGoogle, signInWithPassword } from './actions'

// One message for every failed sign-in, whatever the reason, so the page gives nothing away about which accounts or domains exist.
const SIGN_IN_FAILED = 'Incorrect email or password. Please try again or contact your administrator.'
const MESSAGES: Record<string, string> = {
  timeout: 'You were signed out because of inactivity. Sign in again to continue.',
  maxsession: 'For security, your session reached its time limit. Sign in again to continue.',
}

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden className="shrink-0">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string; alt?: string }> }) {
  const { error, alt } = await searchParams
  return (
    <main className="min-h-screen grid place-items-center px-4">
      <div className="fixed top-3 right-3"><ThemeToggle /></div>
      <div className="card raised w-full max-w-sm p-8">
        <p className="text-xs text-muted tracking-wide uppercase">RAW Travel</p>
        <h1 className="text-xl font-semibold mt-1">Booking tracker</h1>
        <p className="text-muted mt-2">{process.env.PASSWORD_LOGIN === 'true' ? 'Sign in with Google, or with your trial password below.' : 'Sign in with your company Google account.'}</p>
        {error && <p role="alert" className="mt-4 chip chip-bad !rounded-md !px-3 !py-2 !text-sm">{MESSAGES[error] ?? SIGN_IN_FAILED}</p>}
        <form action={signInWithGoogle} className="mt-6">
          {alt === '1' && <input type="hidden" name="other" value="1" />}
          <button className="google-btn"><GoogleLogo />Continue with Google</button>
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
        <p className="mt-6 text-xs text-muted">By signing in you agree to the <a href="/terms" className="underline">Terms of Service</a> and <a href="/privacy" className="underline">Privacy Policy</a>.</p>
      </div>
    </main>
  )
}
