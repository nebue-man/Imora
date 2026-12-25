'use client'
import { MAX_QUANTITY, type LineKind } from '@/lib/services/basket'
import { useBasket } from './BasketProvider'

interface Props {
  kind: LineKind
  id: string
  name: string
  repeatable: boolean
}

/** "Add" for a Sub-service or Package; becomes a quantity control or "In basket" once added. */
export default function AddToBasket({ kind, id, name, repeatable }: Props) {
  const { lines, dispatch, open } = useBasket()
  const line = lines.find((l) => l.kind === kind && l.id === id)

  if (!line) {
    return (
      <button
        type="button"
        className="bk-add"
        onClick={() => dispatch({ type: 'add', kind, id, repeatable })}
        aria-label={`Add ${name} to basket`}
      >
        Add <span aria-hidden="true">+</span>
      </button>
    )
  }

  if (repeatable && kind === 'subService') {
    return (
      <div className="bk-qty" role="group" aria-label={`${name} quantity`}>
        <button
          type="button"
          onClick={() =>
            line.quantity > 1
              ? dispatch({ type: 'setQuantity', kind, id, quantity: line.quantity - 1 })
              : dispatch({ type: 'remove', kind, id })
          }
          aria-label={line.quantity > 1 ? 'One fewer' : `Remove ${name}`}
        >
          −
        </button>
        <span aria-live="polite">{line.quantity}</span>
        <button
          type="button"
          disabled={line.quantity >= MAX_QUANTITY}
          onClick={() => dispatch({ type: 'setQuantity', kind, id, quantity: line.quantity + 1 })}
          aria-label="One more"
        >
          +
        </button>
      </div>
    )
  }

  return (
    <button type="button" className="bk-add is-in" onClick={open} aria-label={`${name} is in your basket. Open basket`}>
      In basket <span aria-hidden="true">✓</span>
    </button>
  )
}
