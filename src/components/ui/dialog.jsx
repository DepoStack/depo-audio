import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { cn } from '../../lib/utils'

const Dialog = DialogPrimitive.Root
const DialogTrigger = DialogPrimitive.Trigger
const DialogPortal = DialogPrimitive.Portal

// Close button with a visible icon and screen-reader name by default —
// a bare <DialogClose /> previously rendered an empty, invisible button.
// Usages with children or asChild are passed through untouched.
const DialogClose = React.forwardRef(({ className, children, asChild, ...props }, ref) => {
  if (asChild || children) {
    return (
      <DialogPrimitive.Close ref={ref} asChild={asChild} className={className} {...props}>
        {children}
      </DialogPrimitive.Close>
    )
  }
  return (
    <DialogPrimitive.Close
      ref={ref}
      className={cn(
        'hit inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-2 transition-colors hover:text-foreground hover:bg-secondary',
        className,
      )}
      {...props}
    >
      <X size={18} aria-hidden="true" />
      <span className="sr-only">Close</span>
    </DialogPrimitive.Close>
  )
})
DialogClose.displayName = 'DialogClose'

const DialogOverlay = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      'fixed inset-0 z-50 bg-black/60 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
      className,
    )}
    {...props}
  />
))
DialogOverlay.displayName = 'DialogOverlay'

const DialogContent = React.forwardRef(({ className, children, ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        'fixed left-[50%] top-[50%] z-50 w-full max-w-[480px] translate-x-[-50%] translate-y-[-50%]',
        'rounded-xl bg-card border border-border shadow-high max-h-[90vh] overflow-y-auto scroll-py-20',
        'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
        className,
      )}
      {...props}
    >
      {children}
    </DialogPrimitive.Content>
  </DialogPortal>
))
DialogContent.displayName = 'DialogContent'

// The title and the actions stay in view when a short window makes the dialog scroll.
const DialogHeader = ({ className, ...props }) => (
  <div
    className={cn(
      'sticky top-0 z-10 flex items-center justify-between min-h-16 bg-card gap-4 px-6 py-3 border-b border-border',
      className,
    )}
    {...props}
  />
)

const DialogTitle = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Title ref={ref} className={cn('type-title text-foreground', className)} {...props} />
))
DialogTitle.displayName = 'DialogTitle'

const DialogDescription = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Description ref={ref} className={cn('text-ink-2', className)} {...props} />
))
DialogDescription.displayName = 'DialogDescription'

const DialogFooter = ({ className, ...props }) => (
  <div
    className={cn(
      'sticky bottom-0 z-10 flex justify-end flex-wrap gap-2 bg-card px-6 py-4 border-t border-border mt-4',
      className,
    )}
    {...props}
  />
)

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
}
