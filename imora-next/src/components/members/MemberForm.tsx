'use client'
import { createContext, startTransition, useActionState, useContext } from 'react'
import type { MemberFormState } from '@/lib/members/actions'

const ErrorsContext = createContext<Record<string, string>>({})

/** A Member form bound to a server action, with one message per field. Same idea as the Admin's ActionForm. */
export function MemberForm({
  action,
  submitLabel,
  pendingLabel = 'One moment…',
  danger = false,
  hideOnSuccess = false,
  children,
}: {
  action: (prev: MemberFormState, fd: FormData) => Promise<MemberFormState>
  submitLabel: string
  pendingLabel?: string
  danger?: boolean
  /** Replace the form with its success message (join, forgot password). */
  hideOnSuccess?: boolean
  children: React.ReactNode
}) {
  const [state, formAction, pending] = useActionState(action, undefined)
  const errors = state?.errors ?? {}
  if (hideOnSuccess && state?.message) {
    return <p className="mb-note" role="status">{state.message}</p>
  }
  return (
    <ErrorsContext.Provider value={errors}>
      {/* Submitted in a transition, so a rejected form keeps what was typed. */}
      <form
        className="mb-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          const fd = new FormData(e.currentTarget)
          startTransition(() => formAction(fd))
        }}
      >
        {state?.error && <p className="mb-alert" role="alert">{state.error}</p>}
        {state?.message && <p className="mb-note" role="status">{state.message}</p>}
        {children}
        <button type="submit" className={`mb-btn${danger ? ' mb-btn-danger' : ''}`} disabled={pending}>
          {pending ? pendingLabel : submitLabel}
        </button>
      </form>
    </ErrorsContext.Provider>
  )
}

/** A labelled input with its error message underneath. */
export function Field({
  name,
  label,
  hint,
  ...input
}: { name: string; label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const error = useContext(ErrorsContext)[name]
  const id = `f-${name}`
  return (
    <div className="mb-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} name={name} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined} {...input} />
      {hint && !error && <span className="mb-hint" id={`${id}-hint`}>{hint}</span>}
      {error && <span className="mb-error" id={`${id}-err`}>{error}</span>}
    </div>
  )
}
