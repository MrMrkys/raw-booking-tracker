import { NextResponse } from 'next/server'

/** The browser pings this while someone is actively typing or reading, so the server-side idle clock (set in the proxy) stays in step. */
export function POST() { return NextResponse.json({ ok: true }) }
