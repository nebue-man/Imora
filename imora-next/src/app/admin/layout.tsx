import type { Metadata } from 'next'
import { hasDatabase } from '@/lib/db/client'
import './admin.css'

// Not linked from the site and kept out of search engines.
export const metadata: Metadata = {
  title: 'Imora Admin',
  robots: { index: false, follow: false, nocache: true },
}

export const dynamic = 'force-dynamic'

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  // Same rule as the public pages: in production a missing database is an error.
  if (!hasDatabase() && process.env.NODE_ENV === 'production') throw new Error('DATABASE_URL is not set in production.')
  return (
    <div className="admin">
      {hasDatabase() ? (
        children
      ) : (
        <main className="ad-main">
          <h1>Admin isn’t connected yet</h1>
          <p>Add DATABASE_URL to <code>imora-next/.env.local</code>, then run <code>npm run db:setup</code>. See docs/service-pages-plan.md, stage 3.</p>
        </main>
      )}
    </div>
  )
}
