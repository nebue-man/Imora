'use client'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { createBasketSession, type Outside } from '@/lib/bookings/session'

const browser: Omit<Outside, 'refreshPrices'> = {
  fetch: (url, init) => fetch(url, init),
  read(key) {
    try {
      return window.localStorage.getItem(key)
    } catch {
      return null
    }
  },
  write(key, value) {
    try {
      if (value === null) window.localStorage.removeItem(key)
      else window.localStorage.setItem(key, value)
    } catch {
      /* private mode or storage blocked: it lasts for this visit */
    }
  },
  now: () => new Date(),
  wait: (ms) => new Promise((done) => setTimeout(done, ms)),
}

/** The Basket session of this page (lib/bookings/session.ts), told what the browser notices by itself. */
export function useBasketSession(refreshPrices: Outside['refreshPrices']) {
  const [session] = useState(() => createBasketSession({ ...browser, refreshPrices }))
  const view = useSyncExternalStore(session.subscribe, session.view, session.view)

  useEffect(() => {
    session.start()
    const onStorage = (e: StorageEvent) => e.key && session.storageChanged(e.key, e.newValue)
    const onVisible = () => document.visibilityState === 'visible' && session.checkHold()
    window.addEventListener('storage', onStorage)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('storage', onStorage)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [session])

  // Ask again when the time of a Hold is up.
  const standing = view.booking?.standing
  const until = standing?.state === 'held' ? standing.until : null
  useEffect(() => {
    const left = until ? new Date(until).getTime() - Date.now() : 0
    if (left <= 0) return
    const timer = setTimeout(session.checkHold, left + 1000)
    return () => clearTimeout(timer)
  }, [until, session])

  return { session, view }
}
