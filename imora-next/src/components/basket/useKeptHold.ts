'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { parseKept, type HoldStanding, type KeptHold } from '@/lib/bookings/send'
import { todayInColombo } from '@/lib/services/day'

const KEY = 'imora-held-v1'

/** Kept in the browser, for reloads and other tabs. Without storage it lasts for this visit. */
function store(kept: KeptHold | null) {
  try {
    if (kept) window.localStorage.setItem(KEY, JSON.stringify(kept))
    else window.localStorage.removeItem(KEY)
  } catch {
    /* private mode or storage blocked */
  }
}

/** The Booking this browser held last, and how it stands according to the server. */
export function useKeptHold() {
  const [kept, setKept] = useState<KeptHold | null>(null)
  /** Its time is up, but we couldn't ask whether it was Confirmed. */
  const [unsure, setUnsure] = useState(false)

  const keep = useCallback((next: KeptHold | null) => {
    setKept(next)
    setUnsure(false)
  }, [])

  const ref = kept?.send.ref
  const check = useCallback(async () => {
    if (!ref) return
    try {
      const res = await fetch(`/api/holds?ref=${ref}`, { cache: 'no-store' })
      if (!res.ok) throw new Error(String(res.status))
      const standing: HoldStanding = await res.json()
      const past = standing.state === 'confirmed' && standing.times.every((t) => t.day < todayInColombo())
      setKept((now) => {
        if (now?.send.ref !== ref) return now // replaced while we asked
        return past ? null : { ...now, standing }
      })
      setUnsure(false)
    } catch {
      setKept((now) => {
        if (now?.standing.state === 'held' && new Date(now.standing.until) <= new Date()) setUnsure(true)
        return now
      })
    }
  }, [ref])

  // Read it once, then follow the other tabs.
  const [loaded, setLoaded] = useState(false)
  const fromOtherTab = useRef<KeptHold | null | undefined>(undefined)
  useEffect(() => {
    try {
      setKept(parseKept(window.localStorage.getItem(KEY)))
    } catch {
      /* storage blocked */
    }
    setLoaded(true)
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEY) return
      fromOtherTab.current = parseKept(e.newValue)
      setKept(fromOtherTab.current)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])
  useEffect(() => {
    // Never write back what another tab just wrote: it may have moved on since.
    if (loaded && kept !== fromOtherTab.current) store(kept)
    fromOtherTab.current = undefined
  }, [kept, loaded])

  // Ask when it is first known, when the tab comes back into view, and when its time is up.
  const until = kept?.standing.state === 'held' ? kept.standing.until : null
  useEffect(() => {
    if (!ref) return
    check()
    const onVisible = () => document.visibilityState === 'visible' && check()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [ref, check])
  useEffect(() => {
    const left = until ? new Date(until).getTime() - Date.now() : 0
    if (left <= 0) return
    const timer = setTimeout(check, left + 1000)
    return () => clearTimeout(timer)
  }, [until, check])

  return { kept, keep, check, unsure }
}
