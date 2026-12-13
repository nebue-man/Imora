'use client'
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState } from 'react'
import { usePathname } from 'next/navigation'
import { basketReducer, resolveBasket, type BasketAction, type BasketLine, type ResolvedBasket } from '@/lib/services/basket'
import { catalog } from '@/lib/services/catalog'
import { todayInColombo } from '@/lib/services'

// Stage 3: the catalog comes from the database instead of the placeholder file.
const STORAGE_KEY = 'imora-basket-v1'

function parse(raw: string | null): BasketLine[] {
  try {
    const parsed = raw ? JSON.parse(raw) : null
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (l): l is BasketLine =>
        l && (l.kind === 'subService' || l.kind === 'package') && typeof l.id === 'string' && Number.isFinite(l.quantity),
    )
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
  isOpen: boolean
  open: () => void
  close: () => void
}

const BasketContext = createContext<BasketContextValue | null>(null)

export function BasketProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(basketReducer, { lines: [] })
  const [loaded, setLoaded] = useState(false)
  const [droppedNote, setDroppedNote] = useState(0)
  const [isOpen, setIsOpen] = useState(false)
  const pathname = usePathname()
  const [today, setToday] = useState(() => todayInColombo())

  // Re-check the date when the page changes, the panel opens, or the tab comes
  // back into view, so a Discount that ended overnight stops applying here too.
  useEffect(() => {
    setToday(todayInColombo())
  }, [pathname, isOpen])
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && setToday(todayInColombo())
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  // Load once, re-pricing against the current catalog and dropping anything no longer offered.
  useEffect(() => {
    const resolved = resolveBasket(load(), catalog, todayInColombo())
    if (resolved.dropped > 0) setDroppedNote(resolved.dropped)
    dispatch({ type: 'replace', lines: resolved.lines })
    setLoaded(true)
  }, [])

  // Another tab changed the Basket: take its version instead of overwriting it.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return
      dispatch({ type: 'replace', lines: parse(e.newValue) })
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    if (loaded) save(state.lines)
  }, [state.lines, loaded])

  const basket = useMemo(() => resolveBasket(state.lines, catalog, today), [state.lines, today])

  const open = useCallback(() => setIsOpen(true), [])
  const close = useCallback(() => setIsOpen(false), [])
  const dismissDropped = useCallback(() => setDroppedNote(0), [])

  const value = useMemo(
    () => ({ lines: state.lines, basket, dispatch, droppedNote, dismissDropped, isOpen, open, close }),
    [state.lines, basket, droppedNote, dismissDropped, isOpen, open, close],
  )
  return <BasketContext.Provider value={value}>{children}</BasketContext.Provider>
}

export function useBasket(): BasketContextValue {
  const ctx = useContext(BasketContext)
  if (!ctx) throw new Error('useBasket must be used inside <BasketProvider>')
  return ctx
}
