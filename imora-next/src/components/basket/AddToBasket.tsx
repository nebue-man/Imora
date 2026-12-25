'use client'
import type { LineKind } from '@/lib/services/basket'
import { useBasket } from './BasketProvider'
import QuantityControl from './QuantityControl'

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
      <QuantityControl
        name={name}
        quantity={line.quantity}
        onChange={(quantity) => dispatch({ type: 'setQuantity', kind, id, quantity })}
        onRemove={() => dispatch({ type: 'remove', kind, id })}
      />
    )
  }

  return (
    <button type="button" className="bk-add is-in" onClick={open} aria-label={`${name} is in your basket. Open basket`}>
      In basket <span aria-hidden="true">✓</span>
    </button>
  )
}
