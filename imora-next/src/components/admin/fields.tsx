import { FieldError } from './ActionForm'

// Plain form fields for Admin pages, each with its error slot.

export function TextField({ name, label, defaultValue, hint, type = 'text', inputMode }: {
  name: string; label: string; defaultValue?: string | number; hint?: string; type?: string
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']
}) {
  return (
    <label className="ad-field">
      <span className="ad-label">{label}</span>
      <input name={name} type={type} inputMode={inputMode} defaultValue={defaultValue} />
      {hint && <span className="ad-hint">{hint}</span>}
      <FieldError name={name} />
    </label>
  )
}

export function TextArea({ name, label, defaultValue, hint, rows = 4 }: {
  name: string; label: string; defaultValue?: string; hint?: string; rows?: number
}) {
  return (
    <label className="ad-field">
      <span className="ad-label">{label}</span>
      <textarea name={name} rows={rows} defaultValue={defaultValue} />
      {hint && <span className="ad-hint">{hint}</span>}
      <FieldError name={name} />
    </label>
  )
}

export function SelectField({ name, label, defaultValue, options, hint }: {
  name: string; label: string; defaultValue?: string | number; options: { value: string | number; label: string }[]; hint?: string
}) {
  return (
    <label className="ad-field">
      <span className="ad-label">{label}</span>
      <select name={name} defaultValue={defaultValue}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {hint && <span className="ad-hint">{hint}</span>}
      <FieldError name={name} />
    </label>
  )
}

export function Checkbox({ name, label, defaultChecked, hint }: {
  name: string; label: string; defaultChecked?: boolean; hint?: string
}) {
  return (
    <label className="ad-check">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} />
      <span>
        {label}
        {hint && <span className="ad-hint">{hint}</span>}
      </span>
    </label>
  )
}

export function PriceField({ name = 'price', label = 'Price (LKR, tax included)', hint = 'Whole rupees, e.g. 25,000', defaultValue }: { name?: string; label?: string; hint?: string; defaultValue?: number }) {
  return (
    <TextField
      name={name}
      label={label}
      inputMode="numeric"
      defaultValue={defaultValue ? defaultValue.toLocaleString('en-US') : ''}
      hint={hint}
    />
  )
}
