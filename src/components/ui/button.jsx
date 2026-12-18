import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva } from 'class-variance-authority'
import { cn } from '../../lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full type-button transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out active:translate-y-px disabled:pointer-events-none disabled:translate-y-0 disabled:opacity-45',
  {
    variants: {
      variant: {
        // Stone's secondary: sheet fill, ink label, the control line.
        default: 'border border-input bg-card text-foreground hover:bg-secondary',
        primary:
          // Unavailable is drawn as a hidden line in ink 2 (depo-stack/DESIGN.md Buttons), not faded gold.
          'border border-primary bg-primary text-primary-foreground hover:border-gold-hi hover:bg-gold-hi active:border-[hsl(var(--gold-press))] active:bg-[hsl(var(--gold-press))] disabled:border-dashed disabled:border-[hsl(var(--sub))] disabled:bg-transparent disabled:text-[hsl(var(--sub))] disabled:opacity-100',
        destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
        outline: 'border border-input bg-transparent hover:bg-accent hover:text-accent-foreground',
        ghost: 'text-[hsl(var(--sub))] hover:text-foreground hover:bg-secondary/70',
        scan: 'border border-[hsl(var(--blue))] text-[hsl(var(--blue))] bg-[hsl(var(--blue)/0.08)] hover:bg-[hsl(var(--blue)/0.18)] disabled:opacity-40',
      },
      size: {
        default: 'h-8 px-3.5 py-1.5',
        sm: 'h-7 px-2.5',
        lg: 'h-10 px-6',
        icon: 'h-8 w-8',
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
