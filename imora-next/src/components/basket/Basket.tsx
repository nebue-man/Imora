'use client'
import { useEffect, useRef, useState } from 'react'
import { newBookingRef } from '@/lib/bookings/record'
import { bookingMessage } from '@/lib/services/basket'
import { formatLKR } from '@/lib/services/pricing'
import { WA_NUMBER } from '@/lib/constants'
import { useBasket } from './BasketProvider'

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
        panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'),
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

  // One reference per Basket: a new one whenever its contents change, so sending
  // the same Basket twice saves one Booking, and a changed Basket saves a new one.
  const [ref, setRef] = useState<string | null>(null)
  const linesKey = JSON.stringify(basket.lines)
  useEffect(() => {
    setRef(newBookingRef())
  }, [linesKey])

  const href = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(bookingMessage(basket, ref ?? undefined))}`

  // Saves the Booking while WhatsApp opens. keepalive lets it finish even if this
  // tab is left. A failed save never blocks the WhatsApp message.
  const saveBooking = () => {
    if (!ref) return
    fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref, lines: basket.lines }),
      keepalive: true,
    }).catch(() => {})
  }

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
          <p className="bk-empty">Nothing here yet. Add packages or services from any service page.</p>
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

            <div className="bk-foot">
              <div className="bk-total">
                <span>Total</span>
                <b>{formatLKR(basket.total)}</b>
              </div>
              <a className="bk-send" href={href} target="_blank" rel="noopener noreferrer" onClick={saveBooking}>
                Send booking on WhatsApp ↗
              </a>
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
