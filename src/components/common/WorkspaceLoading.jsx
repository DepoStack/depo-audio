export default function WorkspaceLoading({ label }) {
  return (
    <section
      role="status"
      aria-live="polite"
      aria-label={label}
      className="w-full max-w-[1100px] flex-1 self-center px-4 py-6 sm:px-6 lg:px-8"
    >
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="animate-pulse motion-reduce:animate-none">
        <div className="mb-6">
          <div className="mb-2 h-2 w-24 rounded-full bg-muted" />
          <div className="mb-2 h-6 w-56 max-w-full rounded-md bg-muted" />
          <div className="h-3 w-[28rem] max-w-full rounded-full bg-muted" />
        </div>
        <div className="space-y-3">
          <div className="h-24 rounded-xl border border-border bg-surface" />
          <div className="h-36 rounded-xl border border-border bg-surface" />
        </div>
      </div>
    </section>
  )
}
