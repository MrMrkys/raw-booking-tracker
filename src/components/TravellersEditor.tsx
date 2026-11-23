'use client'
import { useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'

/** Traveller entry for a new booking: any number of travellers, one marked as lead (radio). Fields are named t_<n>_<field>. */
export function TravellersEditor() {
  const next = useRef(1)
  const [rows, setRows] = useState<number[]>([0])
  const [lead, setLead] = useState(0)
  const add = () => setRows((r) => [...r, next.current++])
  const remove = (n: number) => setRows((r) => {
    const left = r.filter((x) => x !== n)
    if (lead === n) setLead(left[0])
    return left
  })
  return (
    <div className="grid gap-4">
      {rows.map((n, i) => (
        <fieldset key={n} className="border border-line rounded-md p-3">
          <legend className="px-1 text-sm font-medium">Traveller {i + 1}</legend>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <div><label className="label" htmlFor={`t_${n}_first_name`}>First name</label><input id={`t_${n}_first_name`} name={`t_${n}_first_name`} required className="input" /></div>
            <div><label className="label" htmlFor={`t_${n}_surname`}>Surname</label><input id={`t_${n}_surname`} name={`t_${n}_surname`} required className="input" /></div>
            <div><label className="label" htmlFor={`t_${n}_room_type`}>Room</label>
              <select id={`t_${n}_room_type`} name={`t_${n}_room_type`} className="input"><option value="">Not set</option><option value="single">Single</option><option value="double_twin">Double or twin</option></select></div>
            <div className="col-span-2"><label className="label" htmlFor={`t_${n}_dietary_medical`}>Dietary and medical</label><input id={`t_${n}_dietary_medical`} name={`t_${n}_dietary_medical`} className="input" /></div>
            <div><label className="label" htmlFor={`t_${n}_bike_height`}>Height for bike trips</label><input id={`t_${n}_bike_height`} name={`t_${n}_bike_height`} className="input" /></div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-sm cursor-pointer min-h-9">
              <input type="radio" name="lead" value={n} checked={lead === n} onChange={() => setLead(n)} /> Lead passenger
            </label>
            {rows.length > 1 && (
              <button type="button" onClick={() => remove(n)} className="btn btn-danger" aria-label={`Remove traveller ${i + 1}`}><Trash2 size={14} aria-hidden /> Remove</button>
            )}
          </div>
        </fieldset>
      ))}
      <div><button type="button" onClick={add} className="btn"><Plus size={14} aria-hidden /> Add traveller</button></div>
    </div>
  )
}
