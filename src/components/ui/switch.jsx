import * as React from 'react'
import * as SwitchPrimitives from '@radix-ui/react-switch'
import { cn } from '../../lib/utils'

const Switch = React.forwardRef(({ className, ...props }, ref) => (
  <SwitchPrimitives.Root
    className={cn(
      'peer hit inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border border-input transition-colors',
      'disabled:cursor-not-allowed disabled:opacity-50',
      'data-[state=checked]:border-foreground data-[state=checked]:bg-foreground data-[state=unchecked]:bg-muted',
      className,
    )}
    {...props}
    ref={ref}
  >
    <SwitchPrimitives.Thumb
      className={cn(
        'pointer-events-none block h-5 w-5 rounded-full transition-transform data-[state=checked]:bg-background data-[state=unchecked]:bg-ink-2',
        'data-[state=checked]:translate-x-[23px] data-[state=unchecked]:translate-x-[3px]',
      )}
    />
  </SwitchPrimitives.Root>
))
Switch.displayName = 'Switch'

export { Switch }
