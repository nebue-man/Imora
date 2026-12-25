'use client'
import { useId, useRef, useState } from 'react'
import { MAX_QUANTITY, typedQuantity } from '@/lib/services/basket'

interface Props {
  /** The item's name, for screen readers. */
  name: string
  quantity: number
  onChange: (quantity: number) => void
  /** Lets − take the item out at 1. Without it, − is off at 1. */
  onRemove?: () => void
}

/** − [ 100 ] +: how many of a repeatable item, by buttons or by typing. */
export default function QuantityControl({ name, quantity, onChange, onRemove }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const noteId = useId()
  // While someone is in the box: what it shows, and the quantity to go back to.
  const [editing, setEditing] = useState<{ text: string; before: number } | null>(null)
  const [capped, setCapped] = useState(false)
  if (capped && quantity < MAX_QUANTITY) setCapped(false)

  // A box left empty or at 0 goes back to the quantity from before.
  const settled = editing && typedQuantity(editing.text).quantity === null ? editing.before : quantity
  const removesAtOne = settled <= 1 && !!onRemove

  const onType = (input: string) => {
    const typed = typedQuantity(input)
    setEditing({ text: typed.text, before: editing?.before ?? quantity })
    setCapped(typed.capped)
    if (typed.quantity !== null) onChange(typed.quantity)
  }
  const onLeave = () => {
    if (settled !== quantity) onChange(settled)
    setEditing(null)
  }
  const step = (by: number) => {
    // Safari keeps the box focused when a button is tapped, so leave it here.
    inputRef.current?.blur()
    onChange(settled + by)
  }

  const note = capped ? `The most you can add here is ${MAX_QUANTITY}. For more, tell us on WhatsApp.` : null
  return (
    <div className="bk-qty-wrap">
      <div className="bk-qty" role="group" aria-label={`${name} quantity`}>
        <button
          type="button"
          disabled={settled <= 1 && !onRemove}
          onClick={() => (removesAtOne ? onRemove?.() : step(-1))}
          aria-label={removesAtOne ? `Remove ${name}` : 'One fewer'}
        >
          −
        </button>
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          aria-label={`${name} quantity, up to ${MAX_QUANTITY}`}
          aria-describedby={note ? noteId : undefined}
          value={editing?.text ?? quantity}
          onFocus={(e) => {
            setEditing({ text: String(quantity), before: quantity })
            e.currentTarget.select()
          }}
          // Again on tap: iPhones place the caret after focusing.
          onClick={(e) => e.currentTarget.select()}
          onChange={(e) => onType(e.target.value)}
          onBlur={onLeave}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        <button type="button" disabled={settled >= MAX_QUANTITY} onClick={() => step(1)} aria-label="One more">
          +
        </button>
      </div>
      {note && <p className="bk-qty-note" id={noteId}>{note}</p>}
      {/* Always there, so screen readers hear the note, and the new number after − or +. */}
      <span className="bk-sr" aria-live="polite">{note ?? (editing ? '' : quantity)}</span>
    </div>
  )
}
