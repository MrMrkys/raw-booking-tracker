import Link from 'next/link'
import { signInWithGoogle } from '@/app/login/actions'
import { ThemeToggle } from '@/components/ThemeToggle'
import { APP_NAME, BrandLogo } from '@/components/LegalPage'
import { GoogleButton } from '@/components/GoogleButton'

// One message for every failed sign-in, whatever the reason, so the page gives nothing away about which accounts or domains exist.
export const SIGN_IN_FAILED = 'Sign-in did not work. Check that you chose your RAW Travel Google account, then try again. If it still does not work, ask your manager or an administrator.'
const MESSAGES: Record<string, string> = {
  timeout: 'You were signed out because of inactivity. Sign in again to continue.',
  maxsession: 'For security, your session reached its time limit. Sign in again to continue.',
}

/** The sign-in screen. The public home page and /login both show it, so staff sign in from the first page they see. */
export function SignInCard({ error, alt }: { error?: string; alt?: string }) {
  const other = alt === '1'
  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-6 px-4 py-10">
      <div className="card raised w-full max-w-sm p-8">
        <BrandLogo />
        <h1 className="text-xl font-semibold mt-6">{APP_NAME}</h1>
        <p className="text-muted mt-1">{other ? 'Sign in with the Google account you were added with.' : 'Sign in with your RAW Travel Google account.'}</p>
        {error && <p role="alert" className="mt-4 chip chip-bad !rounded-md !px-3 !py-2 !text-sm">{MESSAGES[error] ?? SIGN_IN_FAILED}</p>}
        <form action={signInWithGoogle} className="mt-6">
          {other && <input type="hidden" name="other" value="1" />}
          <GoogleButton />
        </form>
        <p className="mt-4 text-sm text-muted">
          {other
            ? <Link href="/login" className="underline">Use your RAW Travel account instead</Link>
            : <>Added with a different Google account? <Link href="/login?alt=1" className="underline">Use that account</Link></>}
        </p>
      </div>
      <footer className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3 text-sm text-muted">
        <nav aria-label="Legal" className="flex gap-x-5">
          <Link href="/privacy" className="underline inline-flex min-h-6 items-center">Privacy Policy</Link>
          <Link href="/terms" className="underline inline-flex min-h-6 items-center">Terms of Service</Link>
        </nav>
        <ThemeToggle />
      </footer>
    </main>
  )
}
