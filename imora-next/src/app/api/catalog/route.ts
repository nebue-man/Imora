import { NextResponse } from 'next/server'
import { loadCatalog, publicCatalog } from '@/lib/services/repo'

// The Basket re-prices against this, so it must always be current.
export const dynamic = 'force-dynamic'

export async function GET() {
  const catalog = publicCatalog(await loadCatalog())
  return NextResponse.json(catalog, { headers: { 'Cache-Control': 'no-store' } })
}
