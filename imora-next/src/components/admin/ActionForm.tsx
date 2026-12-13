'use client'
import { createContext, startTransition, useActionState, useContext } from 'react'
import type { FormState } from '@/lib/admin/actions'

const ErrorsContext = createContext<Record<string, string>>({})

/** A form bound to a server action, showing a message and per-field errors. */
export function ActionForm({
  action,
  submitLabel = 'Save',
  children,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>
  submitLabel?: string
  children: React.ReactNode
}) {
  const [state, formAction, pending] = useActionState(action, undefined)
  const errors = state?.errors ?? {}
  const hasErrors = Object.keys(errors).length > 0
  return (
    <ErrorsContext.Provider value={errors}>
      {/* Submitted via a transition, not <form action>, so React doesn't clear
          what the owner typed when a save is rejected. */}
      <form
        className="ad-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          const fd = new FormData(e.currentTarget)
          startTransition(() => formAction(fd))
        }}
      >
        {hasErrors && <p className="ad-alert" role="alert">Please fix the highlighted fields.</p>}
        {state?.error && <p className="ad-alert" role="alert">{state.error}</p>}
        {state?.message && !hasErrors && <p className="ad-note" role="status">{state.message}</p>}
        {children}
        <div className="ad-form-actions">
          <button type="submit" className="ad-btn ad-btn-primary" disabled={pending}>
            {pending ? 'Saving…' : submitLabel}
          </button>
        </div>
      </form>
    </ErrorsContext.Provider>
  )
}

/** The error message for one field, if the last save rejected it. */
export function FieldError({ name }: { name: string }) {
  const message = useContext(ErrorsContext)[name]
  return message ? <span className="ad-error">{message}</span> : null
}
