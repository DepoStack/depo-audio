import { ShieldCheck } from 'lucide-react'
import { cn } from '../../lib/utils'

export default function WorkspaceHeader({ eyebrow, title, description, note, status, actions, className }) {
  return (
    <header
      className={cn('workspace-header flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between', className)}
    >
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 type-label text-ink-2">{eyebrow}</p>}
        <h2 className="type-title text-foreground">{title}</h2>
        {note && (
          <p className="mt-1.5 flex items-center gap-1.5 type-small text-ink-2">
            <ShieldCheck aria-hidden="true" className="h-4 w-4 text-success" strokeWidth={1.8} />
            {note}
          </p>
        )}
        {description && <p className="mt-1.5 max-w-[65ch] text-ink-2">{description}</p>}
      </div>
      {(status || actions) && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">
          {status && (
            <span className="inline-flex items-center gap-1.5 type-small font-medium text-ink-2">
              <ShieldCheck aria-hidden="true" className="h-4 w-4 text-success" strokeWidth={1.8} />
              {status}
            </span>
          )}
          {actions}
        </div>
      )}
    </header>
  )
}
