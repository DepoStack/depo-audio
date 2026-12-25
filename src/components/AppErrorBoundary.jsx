import { Component, createRef } from 'react'

import { Button } from './ui/button'
import DiagnosticsCopy from './common/DiagnosticsCopy'
import { APP_VERSION, buildDiagnostics, errorTypeOf, rememberedEngineInfo } from '../lib/diagnostics'

export default class AppErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { failed: false, errorType: null }
    this.fallbackRef = createRef()
  }

  // Only the error's class is kept; its message can name files or folders.
  static getDerivedStateFromError(error) {
    return { failed: true, errorType: errorTypeOf(error) }
  }

  componentDidCatch() {
    this.fallbackRef.current?.focus()
  }

  reload = () => {
    if (this.props.onReload) {
      this.props.onReload()
      return
    }

    window.location.reload()
  }

  render() {
    if (!this.state.failed) return this.props.children

    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-background p-6 text-foreground">
        <section
          ref={this.fallbackRef}
          role="alert"
          tabIndex={-1}
          aria-labelledby="app-error-title"
          className="w-full max-w-lg rounded-xl border border-border bg-card p-8 outline-none"
        >
          <p className="mb-2 type-label text-ink-2">Interface recovery</p>
          <h1 id="app-error-title" className="type-title">
            DepoAudio needs to reload
          </h1>
          <p className="mt-1 type-time text-ink-2">DepoAudio {APP_VERSION}</p>
          <p className="mt-4 text-ink-2">
            The current screen stopped unexpectedly. Reload the interface, then verify any output from a conversion that
            was in progress before trying it again.
          </p>
          <p className="mt-2 text-ink-2">No diagnostic information is sent automatically.</p>
          <Button type="button" variant="primary" size="lg" className="mt-5" onClick={this.reload}>
            Reload DepoAudio
          </Button>
          <div className="mt-5 border-t border-border pt-4">
            <p className="mb-3 type-small text-ink-2">
              If this keeps happening, copy the diagnostics into a GitHub issue. They hold the app version, operating
              system, FFmpeg version and error type, with no file names or folders.
            </p>
            <DiagnosticsCopy text={buildDiagnostics({ ...rememberedEngineInfo(), errorType: this.state.errorType })} />
          </div>
        </section>
      </main>
    )
  }
}
