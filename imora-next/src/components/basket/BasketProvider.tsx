'use client'
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import type { BasketSession, SessionView } from '@/lib/bookings/session'
import { asLine, basketReducer, resolveBasket, type BasketAction, type BasketLine, type ResolvedBasket } from '@/lib/services/basket'
import { todayInColombo } from '@/lib/services/day'
import type { BasketCatalog } from '@/lib/services/types'
import { useBasketSession } from './useBasketSession'

const EMPTY: BasketCatalog = { services: [], subServices: [], packages: [], spaces: [], studioPackages: [], discounts: [] }
const STORAGE_KEY = 'imora-basket-v1'

function parse(raw: string | null): BasketLine[] {
  try {
    const parsed = raw ? JSON.parse(raw) : null
    if (!Array.isArray(parsed)) return []
    return parsed.flatMap((l) => asLine(l) ?? [])
  } catch {
    return []
  }
}

function load(): BasketLine[] {
  try {
    return parse(window.localStorage.getItem(STORAGE_KEY))
  } catch {
    return []
  }
}

function save(lines: BasketLine[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines))
  } catch {
    /* private mode or storage blocked: the Basket still works for this visit */
  }
}

interface BasketContextValue {
  lines: BasketLine[]
  basket: ResolvedBasket
  dispatch: (a: BasketAction) => void
  /** How many saved items were dropped because they're no longer offered. */
  droppedNote: number
  dismissDropped: () => void
  /** False until the live catalog has arrived; prices aren't shown before then. */
  ready: boolean
  isOpen: boolean
  open: () => void
  close: () => void
  /** What becomes of this Basket as a Booking, and what to tell it. */
  view: SessionView
  session: BasketSession
}

const BasketContext = createContext<BasketContextValue | null>(null)

export function BasketProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(basketReducer, { lines: [] })
  const [loaded, setLoaded] = useState(false)
  const [droppedNote, setDroppedNote] = useState(0)
  const [isOpen, setIsOpen] = useState(false)
  const pathname = usePathname()
  // The server prices by its own day, so a wrong clock on this device must not count.
  const clockOff = useRef(0)
  const siteToday = useCallback(() => todayInColombo(new Date(Date.now() + clockOff.current)), [])
  const [today, setToday] = useState(() => todayInColombo())
  const [catalog, setCatalog] = useState<BasketCatalog | null>(null)

  // Fetch the live catalog on load and whenever the panel opens, so prices,
  // hidden items and Discounts are current.
  const refreshCatalog = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch('/api/catalog', { cache: 'no-store', signal })
      if (!res.ok) return
      const serverTime = Date.parse(res.headers.get('date') ?? '')
      const fresh = await res.json()
      if (serverTime) clockOff.current = serverTime - Date.now()
      setToday(siteToday())
      setCatalog(fresh)
    } catch {
      /* offline: keep the last catalog we had */
    }
  }, [siteToday])
  /** For someone who is waiting for it, so not for long. */
  const refreshPrices = useCallback(() => refreshCatalog(AbortSignal.timeout(10_000)), [refreshCatalog])
  useEffect(() => {
    refreshCatalog()
  }, [refreshCatalog])
  useEffect(() => {
    if (isOpen) refreshCatalog()
  }, [isOpen, refreshCatalog])

  // Re-check the date when the page changes, the panel opens, or the tab comes
  // back into view, so a Discount that ended overnight stops applying here too.
  useEffect(() => {
    setToday(siteToday())
  }, [pathname, isOpen, siteToday])
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && setToday(siteToday())
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [siteToday])

  // Load the saved Basket once.
  useEffect(() => {
    dispatch({ type: 'replace', lines: load() })
    setLoaded(true)
  }, [])

  // Once the live catalog is here (and whenever it refreshes), drop anything
  // no longer offered. Never before it arrives, or a slow network would
  // empty the Basket.
  useEffect(() => {
    if (!loaded || !catalog) return
    const resolved = resolveBasket(state.lines, catalog, siteToday())
    if (resolved.dropped > 0) {
      setDroppedNote((n) => n + resolved.dropped)
      dispatch({ type: 'replace', lines: resolved.lines })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, loaded])

  // Another tab changed the Basket: take its version, and don't write it back. This tab may be
  // slow, and would then undo what the other one did since.
  const fromOtherTab = useRef<string | null>(null)
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return
      const lines = parse(e.newValue)
      fromOtherTab.current = JSON.stringify(lines)
      dispatch({ type: 'replace', lines })
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    if (!loaded || JSON.stringify(state.lines) === fromOtherTab.current) return
    fromOtherTab.current = null
    save(state.lines)
  }, [state.lines, loaded])

  const basket = useMemo(() => resolveBasket(state.lines, catalog ?? EMPTY, today), [state.lines, catalog, today])
  const ready = catalog !== null

  const open = useCallback(() => setIsOpen(true), [])
  const close = useCallback(() => setIsOpen(false), [])
  const dismissDropped = useCallback(() => setDroppedNote(0), [])

  const { session, view } = useBasketSession(refreshPrices)
  // Before the page is drawn, so the Basket never shows its items with the wrong button.
  useLayoutEffect(() => {
    if (ready) session.basketIs(basket)
  }, [session, ready, basket])
  useEffect(() => {
    if (isOpen) session.opened()
  }, [session, isOpen])
  const value = useMemo(
    () => ({ lines: state.lines, basket, dispatch, droppedNote, dismissDropped, ready, isOpen, open, close, view, session }),
    [state.lines, basket, droppedNote, dismissDropped, ready, isOpen, open, close, view, session],
  )
  return <BasketContext.Provider value={value}>{children}</BasketContext.Provider>
}

export function useBasket(): BasketContextValue {
  const ctx = useContext(BasketContext)
  if (!ctx) throw new Error('useBasket must be used inside <BasketProvider>')
  return ctx
}
