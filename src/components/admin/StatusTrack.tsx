'use client'

import { FieldDescription, FieldError, FieldLabel, useField } from '@payloadcms/ui'
import type { SelectFieldClientComponent } from 'payload'
import { useId } from 'react'

// The status as a track instead of a drop-down: every stage in order, joined by one stroke, with the
// ink drawn as far as this document has come. Outcomes that leave the path, such as declined or
// paused, stand apart beneath it. Choosing a stage takes effect when the page is saved.
const APART = new Set(['declined', 'cancelled', 'paused', 'cooldown', 'withdrawn', 'removed', 'not-yet'])
export const StatusTrack: SelectFieldClientComponent = ({ field, path: givenPath, readOnly }) => {
  const id = useId()
  const { path, value, initialValue, setValue, showError, disabled } = useField<string>({ potentiallyStalePath: givenPath })
  const locked = Boolean(readOnly || field.admin?.readOnly || disabled)
  const options = field.options.map((o) => (typeof o === 'string' ? { value: o, label: o } : { value: o.value, label: typeof o.label === 'string' ? o.label : o.value }))
  // "Closed" and "ended" finish a short path but leave a long one.
  const leaves = (v: string) => APART.has(v) || (v === 'closed' && options.length > 2) || (v === 'ended' && options.some((o) => o.value === 'nikah'))
  const stages = options.filter((o) => !leaves(o.value))
  const apart = options.filter((o) => leaves(o.value))
  const now = stages.findIndex((o) => o.value === value)
  const changed = initialValue !== undefined && value !== initialValue
  const stage = (o: { value: string; label: string }, past: boolean) => (
    <label key={o.value} className={`status-track__stage status-pill--${o.value}`} data-past={past || undefined}>
      <input type="radio" name={`${id}-status`} value={o.value} checked={o.value === value} disabled={locked} onChange={() => setValue(o.value)} />
      <span className="nuqta" aria-hidden="true" />
      <span>{o.label}</span>
    </label>
  )
  return (
    <div className={['field-type', 'status-track', showError && 'error', locked && 'read-only'].filter(Boolean).join(' ')} id={`field-${path}`}>
      <FieldLabel label={field.label} path={path} required={field.required} as="span" />
      <div className="field-type__wrap">
        <FieldError path={path} showError={showError} />
        <div role="radiogroup" aria-label="Status">
          <div className="status-track__stages" style={{ '--at': Math.max(now, 0), '--of': Math.max(stages.length - 1, 1) } as React.CSSProperties}>
            {stages.map((o, i) => stage(o, i < now))}
          </div>
          {apart.length ? <div className="status-track__apart">{apart.map((o) => stage(o, false))}</div> : null}
        </div>
        <p className="status-track__note" role="status">
          {changed ? 'Takes effect when you save.' : ''}
        </p>
      </div>
      {field.admin?.description ? <FieldDescription description={field.admin.description} path={path} /> : null}
    </div>
  )
}
