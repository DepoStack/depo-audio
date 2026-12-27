import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva } from 'class-variance-authority'
import { cn } from '../../lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full type-button transition-colors duration-150 disabled:pointer-events-none disabled:opacity-45',
  {
    variants: {
      variant: {
        // Secondary: white fill, ink label, the control line.
        default: 'border border-input bg-card text-foreground hover:bg-secondary',
        primary:
          // Unavailable is drawn as a hidden line in ink 2, not faded gold.
          'border border-primary bg-primary text-primary-foreground hover:border-gold-hi hover:bg-gold-hi active:border-[hsl(var(--gold-press))] active:bg-[hsl(var(--gold-press))] disabled:border-dashed disabled:border-ink-2 disabled:bg-transparent disabled:text-ink-2 disabled:opacity-100',
        destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
        outline: 'border border-input bg-transparent text-foreground hover:bg-secondary',
        ghost: 'text-ink-2 hover:text-foreground hover:bg-secondary',
      },
      size: {
        default: 'h-11 px-5',
        // Drawn at 36px, and takes the pointer over 44px.
        sm: 'hit h-9 px-3.5',
        lg: 'h-12 px-7',
        icon: 'hit h-9 w-9 shrink-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

const Button = React.forwardRef(({ className, variant, size, asChild = false, ...props }, ref) => {
  const Comp = asChild ? Slot : 'button'
  return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
})
Button.displayName = 'Button'

export { Button }
