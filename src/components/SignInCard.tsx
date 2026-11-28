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
      {/* One centred column: the logo leads (larger here than on other pages), then the title, then the action. */}
      <div className="card raised w-full max-w-sm p-8 text-center">
        <BrandLogo className="block mx-auto !h-auto w-[min(15.25rem,100%)]" />
        <h1 className="text-xl font-semibold mt-7">{APP_NAME}</h1>
        <p className="text-muted mt-1">{other ? 'Sign in with the Google account you were added with.' : 'Sign in with your RAW Travel Google account.'}</p>
        {/* Multi-line message stays left-aligned and full width, even in the centred card. */}
        {error && <p role="alert" className="mt-5 block w-full text-left rounded-[var(--radius-md)] bg-bad-soft text-bad px-3.5 py-2.5 text-sm">{MESSAGES[error] ?? SIGN_IN_FAILED}</p>}
        <form action={signInWithGoogle} className="mt-6">
          {other && <input type="hidden" name="other" value="1" />}
          <GoogleButton />
        </form>
        {/* The outside-account sign-in is no longer offered here; /login?alt=1 still works as a link to send people invited with another Google account. */}
        {other && <p className="mt-4 text-sm text-muted"><Link href="/login" className="underline">Use your RAW Travel account instead</Link></p>}
      </div>
      {/* Privacy and Terms links are hidden for now (MJ, 27 Nov). /privacy and /terms stay public for Google's branding check. */}
      <ThemeToggle />
    </main>
  )
}
