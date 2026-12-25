'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { markSent, prepareSend, saveBooking, trackSave, unsavedRefs, type BookingSend, type Saves } from '@/lib/bookings/send'
import { rewardLabel, type MemberPoints } from '@/lib/rewards/rules'
import { MAX_QUANTITY } from '@/lib/services/basket'
import { formatLKR } from '@/lib/services/pricing'
import { WA_NUMBER } from '@/lib/constants'
import { useBasket } from './BasketProvider'
import UsePoints from './UsePoints'

/** The basket button (above the WhatsApp button) and the side panel it opens. */
export default function Basket() {
  const { lines, basket, dispatch, droppedNote, dismissDropped, ready, isOpen, open, close } = useBasket()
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
      if (e.shiftKey && (active === first || active === panel)) {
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
  const [points, setPoints] = useState<MemberPoints | null>(null)
  const refreshPoints = useCallback(async () => {
    try {
      const res = await fetch('/api/rewards', { cache: 'no-store' })
      if (res.ok) setPoints(await res.json())
    } catch {
      /* offline: keep what we last knew; the server checks the Points anyway */
    }
  }, [])
  useEffect(() => {
    if (isOpen) refreshPoints()
  }, [isOpen, refreshPoints])
  const [pickedId, setPickedId] = useState<number | null>(null)

  // What the button sends: the message and the saved Booking, always as one (see send.ts).
  const [send, setSend] = useState<BookingSend | null>(null)
  useEffect(() => {
    const next = prepareSend(send, basket, points, pickedId)
    setSend(next)
    // A picked Reward that can't be used is unpicked, so it doesn't come back by itself later.
    if (next) setPickedId(next.levelId)
  }, [send, basket, points, pickedId])
  const [saves, setSaves] = useState<Saves>({})
  const unsaved = unsavedRefs(saves)

  const reward = send?.reward ?? null
  const level = (points?.signedIn && points.levels.find((l) => l.id === send?.levelId)) || null
  const href = `https://wa.me/${WA_NUMBER}${send ? `?text=${encodeURIComponent(send.message)}` : ''}`

  // Runs while the link opens WhatsApp, so a failed save never blocks the message.
  const onSend = async () => {
    if (!send) return
    setSend(markSent(send))
    // Its Points are taken now, so a quick change to the Basket can't use them twice.
    const { reward, sent } = send
    if (reward && !sent) setPoints((p) => (p?.signedIn ? { ...p, available: p.available - reward.points, held: p.held + reward.points } : p))
    const saved = await saveBooking(send)
    setSaves((s) => trackSave(s, send.ref, saved))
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
      {(count > 0 || droppedNote > 0) && (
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
          <p className="bk-empty">Loading today’s prices…</p>
        ) : basket.items.length === 0 ? (
          <>
            <p className="bk-empty">Nothing here yet. Add packages or services from any service page.</p>
            {unsavedNote && <div className="bk-foot">{unsavedNote}</div>}
          </>
        ) : (
          <>
            <ul className="bk-items">
              {basket.items.map((i) => (
                <li key={`${i.kind}:${i.id}`} className="bk-item">
                  <div className="bk-item-top">
                    <span className="bk-name">{i.name}</span>
                    <button
                      type="button"
                      className="bk-remove"
                      onClick={() => dispatch({ type: 'remove', kind: i.kind, id: i.id })}
                      aria-label={`Remove ${i.name}`}
                    >
                      Remove
                    </button>
                  </div>
                  <div className="bk-item-bottom">
                    {i.repeatable ? (
                      <div className="bk-qty" role="group" aria-label={`${i.name} quantity`}>
                        <button
                          type="button"
                          disabled={i.quantity <= 1}
                          onClick={() => dispatch({ type: 'setQuantity', kind: i.kind, id: i.id, quantity: i.quantity - 1 })}
                          aria-label="One fewer"
                        >
                          −
                        </button>
                        <span>{i.quantity}</span>
                        <button
                          type="button"
                          disabled={i.quantity >= MAX_QUANTITY}
                          onClick={() => dispatch({ type: 'setQuantity', kind: i.kind, id: i.id, quantity: i.quantity + 1 })}
                          aria-label="One more"
                        >
                          +
                        </button>
                      </div>
                    ) : (
                      <span />
                    )}
                    <span className="bk-line-price">
                      {i.discount && <s>{formatLKR(i.lineOriginal)}</s>}
                      {formatLKR(i.lineFinal)}
                      {i.discount && <em>{i.discount.name}</em>}
                    </span>
                  </div>
                </li>
              ))}
            </ul>

            {points && <UsePoints points={points} total={basket.total} picked={level} onPick={setPickedId} onLeave={close} />}

            <div className="bk-foot">
              {reward && (
                <div className="bk-reward-line">
                  <span>{rewardLabel(reward)}</span>
                  <span>−{formatLKR(reward.off)}</span>
                </div>
              )}
              <div className="bk-total">
                <span>Total</span>
                <b>{formatLKR(send?.total ?? basket.total)}</b>
              </div>
              <a className="bk-send" href={href} target="_blank" rel="noopener noreferrer" onClick={onSend}>
                Send booking on WhatsApp ↗
              </a>
              {unsavedNote}
              <p className="bk-small">
                We&rsquo;ll confirm your date and how to pay on WhatsApp. Nothing is charged here.
              </p>
              <button type="button" className="bk-clear" onClick={() => dispatch({ type: 'clear' })}>
                Clear basket
              </button>
            </div>
          </>
        )}
      </aside>
    </>
  )
}
