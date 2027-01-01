'use client'
import { useEffect, useRef } from 'react'
import type { Contact } from '@/lib/bookings/validate'
import { whenText } from '@/lib/calendar/rules'
import { rewardLabel } from '@/lib/rewards/rules'
import { lineKey, pricedPart } from '@/lib/services/basket'
import { formatLKR } from '@/lib/services/pricing'
import { WA_NUMBER } from '@/lib/constants'
import { useStudioTimes } from '@/components/studio/useStudioTimes'
import { useBasket } from './BasketProvider'
import { HeldFoot, HoldFoot } from './HoldFoot'
import OtherTimes from './OtherTimes'
import QuantityControl from './QuantityControl'
import UsePoints from './UsePoints'

/** The basket button (above the WhatsApp button) and the side panel it opens. */
export default function Basket() {
  const { lines, basket, dispatch, droppedNote, dismissDropped, ready, isOpen, open, close, view, session } = useBasket()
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

  const { message, reward, points, booking, goneKeys, unsaved, holding } = view
  const standing = booking?.standing.state
  const wa = (text: string | null) => `https://wa.me/${WA_NUMBER}${text ? `?text=${encodeURIComponent(text)}` : ''}`
  const priced = pricedPart(basket)
  const isBooked = view.stage === 'held' || view.stage === 'confirmed'
  const { loaded: studio, refresh: refreshTimes } = useStudioTimes(isOpen && goneKeys.length > 0)

  /** Keeps only what was added to the Basket since the Booking was held. */
  const startNew = () => {
    const gone = session.startNew()
    dispatch({ type: 'replace', lines: lines.filter((l) => !gone.includes(lineKey(l))) })
  }
  const onHold = async (contact: Contact) => {
    await session.hold(contact)
    if (session.view().problem?.kind === 'taken') refreshTimes()
  }
  const heldFoot = booking && <HeldFoot standing={booking.standing} unsure={booking.unsure} href={wa(booking.message)} onNew={startNew} />

  const unsavedNote = unsaved.length > 0 && (
    <p className="bk-unsaved" role="alert">
      We couldn&rsquo;t save {unsaved.length === 1 ? 'booking' : 'bookings'} {unsaved.join(', ')} on our side. Please still
      send the WhatsApp message, and we&rsquo;ll add it from there.
    </p>
  )

  const apartNote = view.apart && (
    <p className="bk-unsaved" role="status">
      Your studio time is already confirmed, so it stays. We&rsquo;ve saved this as a separate booking.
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
            {(heldFoot || apartNote || unsavedNote) && <div className="bk-foot">{heldFoot}{apartNote}{unsavedNote}</div>}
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
                        session.clearProblem()
                      }}
                      onLeave={close}
                    />
                  )}
                </li>
              ))}
            </ul>

            {/* A Reward is a percentage off, so it needs something with a Price. */}
            {points && view.stage !== 'confirmed' && priced !== 'none' && <UsePoints points={points} total={basket.total} picked={view.level} onPick={session.pickReward} onLeave={close} />}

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
                  <b>{formatLKR(view.total ?? basket.total)}</b>
                </div>
              )}
              {priced === 'some' && <p className="bk-small">We&rsquo;ll agree the price of the services on WhatsApp.</p>}
              {isBooked ? (
                heldFoot
              ) : view.stage === 'hold' ? (
                <HoldFoot member={points?.contact ?? null} before={view.keptState} busy={view.busy} problem={view.problem} onType={session.clearProblem} onHold={onHold} />
              ) : (
                <>
                  <a className="bk-send" href={wa(message)} target="_blank" rel="noopener noreferrer" onClick={session.sendServices}>
                    Send booking on WhatsApp ↗
                  </a>
                  <p className="bk-small">
                    {standing === 'held' && 'This replaces the time we’re holding for you. '}
                    We&rsquo;ll agree the price, your date and how to pay on WhatsApp. Nothing is charged here.
                    {points?.signedIn && points.available > 0 && ' To use your Points, tell us there.'}
                  </p>
                </>
              )}
              {apartNote}
              {unsavedNote}
              {!isBooked && (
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
