import * as React from 'react'
import { cn } from '../../lib/utils'

// Segmented control — for choosing one of a few exclusive
// options: a tinted pill track (bg-secondary) with the active segment framed in
// ink on a card surface (no shadow, no gold). Extracted from the Convert tab's
// output-mode/bitrate controls so every surface shares one recipe.
//
// options: [{ value, label, title?, icon? }]  (label may be a node)
// size: 'sm' (compact, transport/inline) | 'md' (default)

const Segmented = React.forwardRef(function Segmented(
  { options, value, onChange, size = 'md', 'aria-label': ariaLabel, className, ...props },
  ref,
) {
  return (
    <div
      ref={ref}
      role="tablist"
      aria-label={ariaLabel}
      className={cn('inline-flex items-center gap-1 rounded-full bg-secondary p-1', className)}
      {...props}
    >
      {options.map(o => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={cn(
              'hit inline-flex h-9 min-w-11 items-center justify-center gap-1.5 rounded-full type-small font-medium transition-colors cursor-pointer',
              size === 'sm' ? 'px-2.5' : 'px-4',
              active ? 'bg-card text-foreground ring-1 ring-inset ring-foreground' : 'text-ink-2 hover:text-foreground',
            )}
          >
            {o.icon}
            {o.label}
          </button>
        )
      })}
    </div>
  )
})

export { Segmented }
