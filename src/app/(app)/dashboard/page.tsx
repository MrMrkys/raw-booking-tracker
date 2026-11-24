import { LayoutDashboard } from 'lucide-react'
import { requireUser } from '@/lib/session'

export default async function Dashboard() {
  await requireUser()
  return (
    <div className="max-w-3xl">
      <h1 className="text-xl font-semibold">Dashboard</h1>
      <div className="card card-strong mt-4 p-8 text-center">
        <LayoutDashboard size={28} aria-hidden className="mx-auto text-muted" />
        <p className="mt-3 chip chip-warn">Coming soon</p>
        <p className="mt-3 text-muted">A team overview is planned here. Until then, everything you need is under Bookings, Client issues and Tasks.</p>
      </div>
    </div>
  )
}
