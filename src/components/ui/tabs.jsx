import * as React from 'react'
import * as TabsPrimitive from '@radix-ui/react-tabs'
import { cn } from '../../lib/utils'

const Tabs = TabsPrimitive.Root

const TabsList = React.forwardRef(({ className, ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    // Radix hides the list's own outline, but the list can hold focus for one Tab stop.
    className={cn(
      'inline-flex items-center gap-1 rounded-full bg-surface border border-input p-1 focus-visible:outline-solid! focus-visible:outline-[3px]! focus-visible:outline-ring!',
      className,
    )}
    {...props}
  />
))
TabsList.displayName = 'TabsList'

const TabsTrigger = React.forwardRef(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      'inline-flex items-center justify-center gap-1.5 whitespace-nowrap hit rounded-full h-9 min-w-11 px-4',
      'border border-transparent type-label text-ink-2 transition-colors duration-150',
      'hover:text-foreground',
      // Active = an ink frame on the quiet fill, in ink. Gold is kept for the
      // one primary action per view, never a selection.
      'data-[state=active]:border-foreground data-[state=active]:bg-secondary data-[state=active]:text-foreground',
      className,
    )}
    {...props}
  />
))
TabsTrigger.displayName = 'TabsTrigger'

const TabsContent = React.forwardRef(({ className, ...props }, ref) => (
  <TabsPrimitive.Content ref={ref} className={cn('flex min-h-0 flex-1 flex-col', className)} {...props} />
))
TabsContent.displayName = 'TabsContent'

export { Tabs, TabsList, TabsTrigger, TabsContent }
