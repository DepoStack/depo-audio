import { Download, X, Loader2, RefreshCw } from 'lucide-react'
import { Button } from './ui/button'

// Slim banner shown under the title bar when an update is ready to install.
// 'available' and 'error' respect the per-session dismiss; download/restart
// always show. idle/uptodate/checking show nothing here (Settings surfaces those).
export default function UpdateBanner({ updater }) {
  const { update, status, progress, dismissed, installUpdate, dismiss } = updater
  const showAvailable = status === 'available' && !dismissed && !!update
  const showError = status === 'error' && !dismissed
  const progressPercent = Math.min(100, Math.max(0, Math.round((progress || 0) * 100)))
  if (!showAvailable && status !== 'downloading' && status !== 'ready' && !showError) return null

  return (
    <div
      role={showError ? 'alert' : undefined}
      aria-live={showError ? 'assertive' : undefined}
      aria-atomic={showError ? 'true' : undefined}
      className="shrink-0 flex items-center gap-3 px-5 py-1.5 bg-secondary border-b border-input type-small"
    >
      {showAvailable && (
        <>
          <RefreshCw size={14} className="text-foreground shrink-0" />
          <span role="status" aria-live="polite" aria-atomic="true" className="text-foreground">
            <strong className="font-semibold">DepoAudio {update.version}</strong> is available
            {update.currentVersion ? ` — you have ${update.currentVersion}` : ''}.
          </span>
          <div className="ml-auto flex items-center gap-2">
            <Button size="sm" variant="primary" onClick={installUpdate}>
              <Download size={15} /> Update &amp; restart
            </Button>
            <button
              onClick={dismiss}
              aria-label="Dismiss update notice"
              className="hit inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-card hover:text-foreground transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        </>
      )}

      {status === 'downloading' && (
        <>
          <Loader2
            aria-hidden="true"
            size={14}
            className="text-foreground animate-spin motion-reduce:animate-none shrink-0"
          />
          <span role="status" aria-live="polite" aria-atomic="true" className="text-foreground">
            Downloading update…
          </span>
          {progress > 0 && <span aria-hidden="true">{progressPercent}%</span>}
          <div
            role="progressbar"
            aria-label="Update download progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress > 0 ? progressPercent : undefined}
            aria-valuetext={progress > 0 ? `${progressPercent}% downloaded` : 'Downloading update'}
            className="ml-auto w-40 h-1.5 rounded-full bg-border overflow-hidden"
          >
            <div
              className={
                progress > 0
                  ? 'h-full bg-foreground transition-all motion-reduce:transition-none'
                  : 'h-full bg-foreground/60 animate-pulse motion-reduce:animate-none w-1/3'
              }
              style={progress > 0 ? { width: `${progressPercent}%` } : undefined}
            />
          </div>
        </>
      )}

      {status === 'ready' && (
        <>
          <Loader2
            aria-hidden="true"
            size={14}
            className="text-foreground animate-spin motion-reduce:animate-none shrink-0"
          />
          <span role="status" aria-live="polite" aria-atomic="true" className="text-foreground">
            Update installed — restarting…
          </span>
        </>
      )}

      {showError && (
        <>
          <X size={14} className="text-destructive shrink-0" />
          <span className="text-foreground">
            Update failed. Please try again or download the latest version manually.
          </span>
          <button
            onClick={dismiss}
            aria-label="Dismiss"
            className="ml-auto hit inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-card hover:text-foreground transition-colors"
          >
            <X size={16} />
          </button>
        </>
      )}
    </div>
  )
}
