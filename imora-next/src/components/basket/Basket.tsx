'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { markSent, parseTried, pointsWithout, prepareAfterHold, saveBooking, takeHold, trackSave, unsavedRefs, type BookingSend, type Saves } from '@/lib/bookings/send'
import type { Contact } from '@/lib/bookings/validate'
import { whenText } from '@/lib/calendar/rules'
import { rewardLabel, type MemberSummary } from '@/lib/rewards/rules'
import { lineKey, pricedPart } from '@/lib/services/basket'
import { formatLKR } from '@/lib/services/pricing'
import { WA_NUMBER } from '@/lib/constants'
import { useStudioTimes } from '@/components/studio/useStudioTimes'
import { useBasket } from './BasketProvider'
import { HeldFoot, HoldFoot, type HoldProblem } from './HoldFoot'
import OtherTimes from './OtherTimes'
import QuantityControl from './QuantityControl'
import UsePoints from './UsePoints'

const TRIED_KEY = 'imora-tried-v1'

/** Kept in the browser, because reloading is what people do when the connection fails. */
function useTried() {
  const [tried, setTried] = useState<BookingSend[]>([])
  useEffect(() => {
    try {
      setTried(parseTried(window.localStorage.getItem(TRIED_KEY)))
    } catch {
      /* storage blocked */
    }
  }, [])
  const change = useCallback((next: BookingSend[]) => {
    setTried(next)
    try {
      if (next.length) window.localStorage.setItem(TRIED_KEY, JSON.stringify(next))
      else window.localStorage.removeItem(TRIED_KEY)
    } catch {
      /* private mode or storage blocked: it lasts for this visit */
    }
  }, [])
  return [tried, change] as const
}

/** The basket button (above the WhatsApp button) and the side panel it opens. */
export default function Basket() {
  const { lines, basket, dispatch, droppedNote, dismissDropped, ready, isOpen, open, close, hold } = useBasket()
  const panelRef = useRef<HTMLDivElement>(null)
  // Before live prices arrive, count the saved lines so the button doesn't flicker.
  const count = ready ? basket.items.reduce((n, i) => n + i.quantity, 0) : lines.reduce((n, l) => n + l.quantity, 0)

  // While open: focus the panel, keep Tab inside it, close on Escape.
  // On close: hand focus back to whatever opened it.
  useEffect(() => {
    if (!isOpen) return
    const opener = document.activeElement as HTMLElement | null
    const panel = panelRef.current
    panel?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return close()
      if (e.key !== 'Tab' || !panel) return
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), summary, input:not([disabled]), [tabindex]:not([tabindex="-1"])'),
      )
      if (focusables.length === 0) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const active = document.activeElement
      if (!panel.contains(active)) {
        // e.g. after Enter in a quantity box
        e.preventDefault()
        first.focus()
      } else if (e.shiftKey && (active === first || active === panel)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && active === last) {
        e.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      if (opener && document.contains(opener)) opener.focus()
      else document.querySelector<HTMLElement>('.bk-fab')?.focus()
    }
  }, [isOpen, close])

  // The Member's Points, fetched whenever the panel opens and again after sending.
  const [points, setPoints] = useState<MemberSummary | null>(null)
  const fetchPoints = useCallback(async (): Promise<MemberSummary | null> => {
    try {
      const res = await fetch('/api/rewards', { cache: 'no-store' })
      return res.ok ? await res.json() : null
    } catch {
      return null // offline: keep what we last knew; the server checks the Points anyway
    }
  }, [])
  const refreshPoints = useCallback(async () => {
    const fresh = await fetchPoints()
    if (fresh) setPoints(fresh)
  }, [fetchPoints])
  useEffect(() => {
    if (isOpen) refreshPoints()
  }, [isOpen, refreshPoints])
  const [pickedId, setPickedId] = useState<number | null>(null)

  // What the button sends: the message and the saved Booking, always as one (see send.ts).
  const [send, setSend] = useState<BookingSend | null>(null)
  const { kept, keep, check, unsure } = hold
  const [problem, setProblem] = useState<HoldProblem | null>(null)
  const [goneKeys, setGoneKeys] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  // Tries whose answer never came. They may be on record, so the next one replaces them.
  const [tried, setTried] = useTried()

  useEffect(() => {
    if (isOpen) check()
  }, [isOpen, check])
  // A Hold read back after a reload, or taken in another tab, brings its Reward along.
  const keptRef = kept?.send.ref
  const keptLevel = kept?.send.levelId ?? null
  useEffect(() => {
    if (keptRef) setPickedId(keptLevel)
  }, [keptRef, keptLevel])

  useEffect(() => {
    if (!ready) return
    const next = prepareAfterHold(kept, send, basket, points, pickedId)
    setSend(next)
    // A picked Reward that can't be used is unpicked, so it doesn't come back by itself later.
    if (next) setPickedId(next.levelId)
  }, [send, kept, basket, points, pickedId, ready])
  // An emptied Basket starts over. A Hold that still stands is kept, so the next time picked replaces it.
  const empty = ready && lines.length === 0
  const standing = kept?.standing.state
  useEffect(() => {
    if (!empty) return
    if (standing === 'ranOut' || standing === 'closed') keep(null)
    setProblem(null)
    setGoneKeys([])
  }, [empty, standing, keep])
  const [saves, setSaves] = useState<Saves>({})
  const unsaved = unsavedRefs(saves)

  const reward = send?.reward ?? null
  const level = (points?.signedIn && points.levels.find((l) => l.id === send?.levelId)) || null
  const href = `https://wa.me/${WA_NUMBER}${send ? `?text=${encodeURIComponent(send.message)}` : ''}`

  const priced = pricedPart(basket)
  const hires = basket.items.some((i) => i.slot)
  const isHeld = kept !== null && standing === 'held' && kept.send.ref === send?.ref
  const isConfirmed = standing === 'confirmed'
  const holding = kept?.standing.state === 'held' ? kept.standing.times : []
  const replaces = [kept?.send, ...tried].flatMap((s) => (s && s.ref !== send?.ref ? [s.ref] : []))
  /** Leaves the Booking that was held as it is, and keeps only what was added to the Basket since. */
  const startNew = () => {
    const sentKeys = kept?.send.lines.map(lineKey) ?? []
    dispatch({ type: 'replace', lines: lines.filter((l) => !sentKeys.includes(lineKey(l))) })
    keep(null)
    setTried([])
    setPickedId(null)
  }
  const heldFoot = kept && (isConfirmed || standing === 'held') && (
    <HeldFoot standing={kept.standing} unsure={unsure} href={`https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(kept.send.message)}`} onNew={startNew} />
  )
  const { loaded: studio, refresh: refreshTimes } = useStudioTimes(isOpen && goneKeys.length > 0)

  const onHold = async (contact: Contact) => {
    if (!send) return
    const times = basket.items.flatMap((i) => i.slot ?? [])
    setBusy(true)
    setProblem(null)
    const answer = await takeHold(send, contact, replaces)
    if (answer.kind === 'held') {
      // All at once: on their own, the new Points would drop the Reward they are now held for.
      const fresh = await fetchPoints()
      const done = markSent(send)
      if (fresh) setPoints(fresh)
      setSend((now) => (now?.ref === done.ref ? done : now))
      setGoneKeys([])
      setTried([])
      keep({ send: done, standing: { state: 'held', until: answer.until, times } })
    } else if (answer.kind === 'confirmed') {
      const own = [...tried, send].find((s) => s.ref === answer.ref)
      if (own) keep({ send: markSent(own), standing: { state: 'confirmed', times } })
      check()
    } else {
      setProblem(answer)
      if (answer.kind === 'failed') setTried([...tried.filter((s) => s.ref !== send.ref), send])
      if (answer.kind === 'taken') {
        setGoneKeys(answer.keys)
        refreshTimes()
      }
    }
    setBusy(false)
  }

  // Runs while the link opens WhatsApp, so a failed save never blocks the message.
  const onSend = async () => {
    if (!send) return
    setSend(markSent(send))
    // Its Points are taken now, so a quick change to the Basket can't use them twice.
    const { reward, sent } = send
    if (reward && !sent) setPoints((p) => (p?.signedIn ? { ...p, available: p.available - reward.points, held: p.held + reward.points } : p))
    const saved = await saveBooking(send, replaces)
    setSaves((s) => trackSave(s, send.ref, saved))
    if (saved) {
      setTried([])
      if (kept && kept.send.ref !== send.ref) keep(null)
    }
    refreshPoints()
  }

  const unsavedNote = unsaved.length > 0 && (
    <p className="bk-unsaved" role="alert">
      We couldn&rsquo;t save {unsaved.length === 1 ? 'booking' : 'bookings'} {unsaved.join(', ')} on our side. Please still
      send the WhatsApp message, and we&rsquo;ll add it from there.
    </p>
  )

  return (
    <>
      {(count > 0 || droppedNote > 0 || heldFoot) && (
        <button type="button" className="bk-fab" onClick={open} aria-label={`Open basket, ${count} item${count === 1 ? '' : 's'}`}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 7h12l-1 13H7L6 7Zm3 0V5a3 3 0 0 1 6 0v2" /></svg>
          {count > 0 && <span className="bk-count">{count}</span>}
        </button>
      )}

      <div className={`bk-overlay${isOpen ? ' is-open' : ''}`} onClick={close} aria-hidden="true" />
      <aside
        className={`bk-panel${isOpen ? ' is-open' : ''}`}
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Your basket"
        aria-hidden={!isOpen}
        inert={!isOpen}
        data-lenis-prevent
      >
        <div className="bk-head">
          <h2>Your basket</h2>
          <button type="button" className="bk-close" onClick={close} aria-label="Close basket">×</button>
        </div>

        {droppedNote > 0 && (
          <p className="bk-note">
            {droppedNote === 1 ? '1 item is' : `${droppedNote} items are`} no longer available and{' '}
            {droppedNote === 1 ? 'was' : 'were'} removed.
            <button type="button" onClick={dismissDropped}>OK</button>
          </p>
        )}

        {!ready && lines.length > 0 ? (
          <p className="bk-empty">Loading your basket…</p>
        ) : basket.items.length === 0 ? (
          <>
            <p className="bk-empty">Nothing here yet. Add services and packages, or pick a time in one of our studio Spaces.</p>
            {(heldFoot || unsavedNote) && <div className="bk-foot">{heldFoot}{unsavedNote}</div>}
          </>
        ) : (
          <>
            <ul className="bk-items">
              {basket.items.map((i) => (
                <li key={i.key} className="bk-item">
                  <div className="bk-item-top">
                    <span className="bk-name">{i.name}{i.slot && <small>{whenText(i.slot)}</small>}</span>
                    <button
                      type="button"
                      className="bk-remove"
                      onClick={() => dispatch({ type: 'remove', key: i.key })}
                      aria-label={`Remove ${i.name}${i.slot ? `, ${whenText(i.slot)}` : ''}`}
                    >
                      Remove
                    </button>
                  </div>
                  {(i.repeatable || i.lineFinal !== null) && <div className="bk-item-bottom">
                    {i.repeatable ? (
                      <QuantityControl
                        name={i.name}
                        quantity={i.quantity}
                        onChange={(quantity) => dispatch({ type: 'setQuantity', key: i.key, quantity })}
                      />
                    ) : (
                      <span />
                    )}
                    {i.lineOriginal !== null && i.lineFinal !== null && (
                      <span className="bk-line-price">
                        {i.discount && <s>{formatLKR(i.lineOriginal)}</s>}
                        {formatLKR(i.lineFinal)}
                        {i.discount && <em>{i.discount.name}</em>}
                      </span>
                    )}
                  </div>}
                  {i.slot && goneKeys.includes(i.key) && (
                    <OtherTimes
                      gone={i.slot}
                      loaded={studio}
                      holding={holding}
                      others={basket.items.flatMap((x) => (x.slot && x !== i ? [x.slot] : []))}
                      onPick={({ day, startHour, endHour }) => {
                        dispatch({ type: 'setTime', key: i.key, time: { day, startHour, endHour } })
                        setProblem(null)
                      }}
                      onLeave={close}
                    />
                  )}
                </li>
              ))}
            </ul>

            {/* A Reward is a percentage off, so it needs something with a Price. */}
            {points && !isConfirmed && priced !== 'none' && <UsePoints points={isHeld ? points : pointsWithout(kept, points) ?? points} total={basket.total} picked={level} onPick={setPickedId} onLeave={close} />}

            <div className="bk-foot">
              {reward && (
                <div className="bk-reward-line">
                  <span>{rewardLabel(reward)}</span>
                  <span>−{formatLKR(reward.off)}</span>
                </div>
              )}
              {priced !== 'none' && (
                <div className="bk-total">
                  <span>{priced === 'all' ? 'Total' : 'Studio total'}</span>
                  <b>{formatLKR(send?.total ?? basket.total)}</b>
                </div>
              )}
              {priced === 'some' && <p className="bk-small">We&rsquo;ll agree the price of the services on WhatsApp.</p>}
              {isHeld || isConfirmed ? (
                heldFoot
              ) : hires ? (
                <HoldFoot member={points?.contact ?? null} before={standing ?? null} busy={busy} problem={problem} onType={() => setProblem(null)} onHold={onHold} />
              ) : (
                <>
                  <a className="bk-send" href={href} target="_blank" rel="noopener noreferrer" onClick={onSend}>
                    Send booking on WhatsApp ↗
                  </a>
                  <p className="bk-small">
                    {standing === 'held' && 'This replaces the time we’re holding for you. '}
                    We&rsquo;ll agree the price, your date and how to pay on WhatsApp. Nothing is charged here.
                    {points?.signedIn && points.available > 0 && ' To use your Points, tell us there.'}
                  </p>
                </>
              )}
              {unsavedNote}
              {!isHeld && !isConfirmed && (
                <button type="button" className="bk-clear" onClick={() => dispatch({ type: 'clear' })}>
                  Clear basket
                </button>
              )}
            </div>
          </>
        )}
      </aside>
    </>
  )
}
