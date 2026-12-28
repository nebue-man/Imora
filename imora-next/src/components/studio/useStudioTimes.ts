'use client'
import { useCallback, useEffect, useState } from 'react'
import type { StudioTimes } from '@/lib/calendar/times'

/** When the studio is free, fetched while `active` and again whenever the tab comes back into view. */
export function useStudioTimes(active: boolean) {
  const [loaded, setLoaded] = useState<{ times: StudioTimes; at: Date } | null>(null)
  const [failed, setFailed] = useState(false)
  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/studio-times', { cache: 'no-store' })
      if (!res.ok) throw new Error(String(res.status))
      setLoaded({ times: await res.json(), at: new Date() })
      setFailed(false)
    } catch {
      setFailed(true) // what was loaded before stays; the server checks the time again anyway
    }
  }, [])
  useEffect(() => {
    if (!active) return
    refresh()
    const onVisible = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [active, refresh])
  return { loaded, failed, refresh }
}
