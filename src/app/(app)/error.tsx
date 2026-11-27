'use client'
import Link from 'next/link'

/** Shown inside the app frame when a page fails to load, instead of a blank or framework error page. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="card p-6 max-w-xl">
      <h1 className="text-lg font-semibold">This page did not load</h1>
      <p className="mt-2 text-muted">Something went wrong on our side. Nothing has been changed. Try again, and if it keeps happening, tell an administrator{error.digest ? ` and quote code ${error.digest}` : ''}.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={reset}>Try again</button>
        <Link href="/dashboard" className="btn">Go to the dashboard</Link>
      </div>
    </div>
  )
}
