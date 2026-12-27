import { useId } from 'react'
import { cn } from '../../lib/utils'
import { Switch } from '../ui/switch'
import { Label } from '../ui/label'

export default function ProcessingToggle({ name, desc, checked, onChange, detected, extra, disabled = false }) {
  const id = useId()
  const descriptionId = `${id}-description`
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-4 pr-3 py-3 border-b border-border hover:bg-secondary/50 transition-colors',
        // Unavailable rows are drawn in ink 2, never faded.
        disabled ? 'cursor-not-allowed text-ink-2' : 'cursor-pointer',
      )}
    >
      <div className="flex flex-col gap-0.5">
        <Label
          htmlFor={id}
          className={cn(
            'text-[0.9375rem] font-semibold flex items-center gap-1.5 flex-wrap',
            disabled ? 'cursor-not-allowed' : 'cursor-pointer text-foreground',
          )}
        >
          {name}
          {detected && (
            <span className="type-label rounded-full px-2 py-0.5 border border-success text-success" title={detected}>
              Recommended — {detected}
            </span>
          )}
        </Label>
        <span id={descriptionId} className="type-small text-ink-2">
          {desc}
        </span>
        {extra}
      </div>
      <Switch
        id={id}
        aria-describedby={descriptionId}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
      />
    </div>
  )
}
