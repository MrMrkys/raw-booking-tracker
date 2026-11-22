import { signInWithGoogle } from './actions'

const MESSAGES: Record<string, string> = {
  domain: 'Only rawtravel.com accounts can sign in. Choose your company Google account.',
  start: 'Sign-in could not start. Try again.',
  failed: 'Sign-in did not complete. Try again.',
}

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  return (
    <main className="min-h-screen grid place-items-center px-4">
      <div className="card w-full max-w-sm p-6">
        <p className="text-xs text-muted tracking-wide uppercase">RAW Travel</p>
        <h1 className="text-xl font-semibold mt-1">Booking tracker</h1>
        <p className="text-muted mt-2">Sign in with your company Google account.</p>
        {error && <p role="alert" className="mt-4 chip chip-bad !rounded-md !px-3 !py-2 !text-sm">{MESSAGES[error] ?? MESSAGES.failed}</p>}
        <form action={signInWithGoogle} className="mt-5">
          <button className="btn btn-primary w-full justify-center">Sign in with Google</button>
        </form>
      </div>
    </main>
  )
}
