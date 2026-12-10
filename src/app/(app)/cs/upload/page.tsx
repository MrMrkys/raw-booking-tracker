import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireUser } from '@/lib/session'
import { UploadForm } from './UploadForm'

export default async function UploadPage() {
  const { perms } = await requireUser()
  if (!perms.has('cs.manage')) redirect('/no-access')
  return (
    <div className="grid max-w-3xl gap-4">
      <p><Link href="/cs" className="text-sm underline text-accent">Back to CS desk</Link></p>
      <h1 className="page-title">Upload sheet</h1>
      <p>Choose the CS tracker, downloaded from Google Sheets as Microsoft Excel (.xlsx). You see what would change before anything is saved. Uploading again is safe: rows edited in RAW are left alone and nothing is deleted.</p>
      <UploadForm />
    </div>
  )
}
