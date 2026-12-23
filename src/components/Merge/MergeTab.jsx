import { useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { open } from '@tauri-apps/plugin-dialog'
import { Loader2, X } from 'lucide-react'
import { cn } from '../../lib/utils'
import { FORMATS_OUT, CH_COLORS } from '../../constants'
import MERGE_FORMATS from '../../mergeFormats.json'
import { basename, fmtSize, fmtTime, sortRecordingChunks } from '../../utils'
import { addMergeSources, MAX_MERGE_MINUTES, MAX_MERGE_SOURCES, overLengthMessage } from './mergeSources'
import { Button } from '../ui/button'
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card'
import { Input } from '../ui/input'
import { Label } from '../ui/label'
import { Badge } from '../ui/badge'

const MERGE_CANCELLED = 'Merge cancelled'
const STAGE_LABELS = {
  preparing: 'Reading',
  matching: 'Matching',
  decoding: 'Decoding',
  merging: 'Merging',
  encoding: 'Saving',
  done: 'Saving',
}

export default function MergeTab() {
  const [sources, setSources] = useState([])
  // Next to the reference recording unless a folder is chosen; the merge
  // itself runs at 48 kHz.
  const [outDir, setOutDir] = useState('')
  const rate = '48000'
  const [outName, setOutName] = useState('')
  const [format, setFormat] = useState('wav')
  const [strategy, setStrategy] = useState('loudest')
  const [syncing, setSyncing] = useState(false)
  const [merging, setMerging] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [progress, setProgress] = useState(null)
  const [syncResults, setSyncResults] = useState([])
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const mounted = useRef(true)
  // A Cancel pressed between two sync checks, or before the merge reaches
  // the app, has no running job to stop yet; these let the next step see it.
  const cancelRequested = useRef(false)
  const running = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const tooLong = sources.filter(s => s.durationSecs > MAX_MERGE_MINUTES * 60)
  const atLimit = sources.length >= MAX_MERGE_SOURCES
  const busy = syncing || merging

  // Each recording's length, read before Start so one over the limit is
  // named here rather than refused after decoding has begun. A length that
  // can't be read is left for the merge itself to check.
  const checkLengths = async added => {
    for (const source of added) {
      let durationSecs = null
      try {
        const info = await invoke('probe_audio_streams_cmd', { path: source.path })
        durationSecs = info?.durationSecs ?? null
      } catch {
        durationSecs = null
      }
      if (!mounted.current) return
      setSources(prev => prev.map(s => (s.path === source.path ? { ...s, durationSecs } : s)))
    }
  }

  const browseFiles = async () => {
    try {
      const selected = await open({
        multiple: true,
        filters: [
          {
            name: 'Audio',
            extensions: [
              'wav',
              'mp3',
              'flac',
              'opus',
              'ogg',
              'm4a',
              'aac',
              'wma',
              'aif',
              'aiff',
              'caf',
              'amr',
              'sgmca',
              'trm',
              'ftr',
              'tll',
              'bwf',
            ],
          },
          { name: 'Video (audio extracted)', extensions: ['mp4', 'mov', 'mkv', 'avi', 'webm'] },
        ],
      })
      if (selected) {
        const paths = (Array.isArray(selected) ? selected : [selected]).map(p => (typeof p === 'string' ? p : p.path))
        const next = addMergeSources(sources, paths)
        // Order FTR session chunks chronologically ACROSS batches: source
        // order is load-bearing here — sources[0] becomes the sync Reference,
        // so a second "Add Files" must not leave a later chunk in front.
        // (Mixed/non-chunk source sets keep their order.)
        // Lengths read while the picker was open are kept.
        setSources(prev => {
          const known = new Map(prev.map(s => [s.path, s]))
          return sortRecordingChunks(
            next.sources.map(s => known.get(s.path) ?? s),
            s => s.path,
          )
        })
        setNotice(next.notice)
        setSyncResults([]) // sync is stale once the source set changes
        setResult(null)
        setError('')
        checkLengths(next.added)
      }
    } catch (error) {
      setError(`Could not open the audio picker: ${String(error)}`)
    }
  }

  const removeSource = idx => {
    setSources(prev => prev.filter((_, i) => i !== idx))
    setSyncResults([])
    setResult(null)
    setNotice('')
    setError('')
  }

  const chooseFolder = async () => {
    try {
      const folder = await open({ directory: true, multiple: false })
      if (typeof folder === 'string') setOutDir(folder)
    } catch (error) {
      setError(`Could not open the folder picker: ${String(error)}`)
    }
  }

  const cancel = async () => {
    cancelRequested.current = true
    setCancelling(true)
    try {
      // Until the job holds its slot there is nothing to stop; keep asking
      // while it is still on its way, and the next step checks the flag too.
      for (let tries = 0; tries < 50 && running.current; tries++) {
        if (await invoke('merge_cancel_cmd')) return
        await new Promise(resolve => setTimeout(resolve, 100))
      }
    } catch (e) {
      setError(String(e))
      setCancelling(false)
    }
  }

  const stopIfCancelled = () => {
    if (cancelRequested.current) throw new Error(MERGE_CANCELLED)
  }

  // "Merge cancelled" is the answer to Cancel, not an error.
  const showFailure = e => {
    const message = String(e)
    if (message.includes(MERGE_CANCELLED)) {
      setNotice('Cancelled. Nothing was saved.')
    } else {
      setError(message)
    }
  }

  const handleSync = async () => {
    if (sources.length < 2 || busy) return
    setSyncing(true)
    setCancelling(false)
    setError('')
    setNotice('')
    cancelRequested.current = false
    running.current = true
    try {
      const results = []
      for (let i = 1; i < sources.length; i++) {
        stopIfCancelled()
        const sync = await invoke('detect_sync_cmd', {
          sourceA: sources[0].path,
          sourceB: sources[i].path,
        })
        results.push(sync)
      }
      stopIfCancelled()
      setSyncResults(results)
    } catch (e) {
      showFailure(e)
    } finally {
      running.current = false
    }
    setSyncing(false)
    setCancelling(false)
  }

  const handleMerge = async () => {
    if (sources.length < 2 || busy || tooLong.length) return
    setMerging(true)
    setCancelling(false)
    setError('')
    setNotice('')
    setResult(null)
    setProgress({ stage: 'preparing', percent: 0 })
    cancelRequested.current = false
    running.current = true
    let unlisten = null
    try {
      unlisten = await listen('merge:progress', ({ payload }) => {
        if (mounted.current) setProgress(payload)
      })
      stopIfCancelled()
      const res = await invoke('merge_audio_cmd', {
        job: {
          sources: sources.map(s => s.path),
          outDir,
          outName: outName || 'merged',
          format,
          rate,
          strategy,
        },
      })
      setResult(res)
    } catch (e) {
      showFailure(e)
    } finally {
      running.current = false
      if (unlisten) unlisten()
    }
    setMerging(false)
    setCancelling(false)
    setProgress(null)
  }

  return (
    <>
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        <div className="w-full max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-6">
          {/* ── Source Files ──────────────────────────────── */}
          <Card>
            <CardHeader>
              <CardTitle>Recordings to merge</CardTitle>
              <Button size="sm" onClick={browseFiles} disabled={atLimit || busy}>
                Add Files
              </Button>
            </CardHeader>

            {sources.length === 0 ? (
              <div
                role="button"
                tabIndex={0}
                aria-label="Add recordings to merge: press Enter to browse"
                className="border border-dashed border-input bg-surface rounded-xl m-4 py-10 px-6 text-center cursor-pointer transition-colors hover:border-foreground"
                onClick={browseFiles}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    browseFiles()
                  }
                }}
              >
                <p className="type-heading mb-1">Add two or more recordings of the same event</p>
                <p className="text-ink-2 mb-8">
                  Two to four recordings, each up to 30 minutes: reporter mic, backup recorder, phone.
                </p>
                <div className="mx-auto grid max-w-[44rem] gap-6 text-left lg:grid-cols-3">
                  {[
                    ['1', 'Add recordings', 'Two to four captures of the same proceeding'],
                    ['2', 'Auto-sync', 'DepoAudio aligns them by sound, no timestamps needed'],
                    ['3', 'One file', 'The loudest source at each moment, or all of them mixed'],
                  ].map(([n, title, desc]) => (
                    <div key={n} className="flex items-start gap-3">
                      <span className="w-7 h-7 rounded-full border border-foreground text-foreground type-label flex items-center justify-center shrink-0">
                        {n}
                      </span>
                      <div className="flex flex-col">
                        <span className="font-semibold text-foreground">{title}</span>
                        <span className="mt-0.5 type-small text-ink-2">{desc}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="px-4">
                {sources.map((s, i) => (
                  <div
                    key={s.path}
                    className="flex min-h-14 items-center gap-3 border-t border-border first:border-t-0"
                  >
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ background: CH_COLORS[i % 4] }} />
                    <span className="type-small text-ink-2 min-w-[72px]">
                      {i === 0 ? 'Reference' : `Source ${i + 1}`}
                    </span>
                    <span className="flex-1 font-medium text-foreground truncate min-w-0" title={s.path}>
                      {s.name}
                    </span>
                    {s.durationSecs > 0 && (
                      <span
                        className={cn(
                          'type-time',
                          s.durationSecs > MAX_MERGE_MINUTES * 60 ? 'text-destructive' : 'text-ink-2',
                        )}
                      >
                        {fmtTime(s.durationSecs)}
                      </span>
                    )}
                    {syncResults[i - 1] && i > 0 && (
                      <Badge variant={syncResults[i - 1].isSameEvent ? 'done' : 'error'}>
                        {syncResults[i - 1].isSameEvent
                          ? `${syncResults[i - 1].offsetSeconds > 0 ? '+' : ''}${syncResults[i - 1].offsetSeconds.toFixed(1)}s offset`
                          : 'May not match'}
                      </Badge>
                    )}
                    <button
                      className="hit inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-2 hover:bg-secondary hover:text-destructive shrink-0"
                      aria-label={`Remove ${s.name}`}
                      disabled={busy}
                      onClick={() => removeSource(i)}
                    >
                      <X size={16} />
                    </button>
                  </div>
                ))}
                {atLimit && (
                  <p className="border-t border-border py-3 type-small text-ink-2">
                    Four recordings is the most one merge takes.
                  </p>
                )}
              </div>
            )}
          </Card>

          {tooLong.map(s => (
            <p key={s.path} role="alert" className="notice notice-error">
              {overLengthMessage(s.name)}
            </p>
          ))}

          {notice && (
            <p role="status" className="notice notice-info">
              {notice}
            </p>
          )}

          {/* ── Merge Options ────────────────────────────── */}
          {sources.length >= 2 && (
            <Card>
              <CardHeader>
                <CardTitle>Merge options</CardTitle>
              </CardHeader>

              <CardContent className="p-4">
                <div className="flex flex-col">
                  <label className="flex items-start min-h-11 gap-3 py-2.5 cursor-pointer">
                    <input
                      type="radio"
                      name="strategy"
                      value="loudest"
                      checked={strategy === 'loudest'}
                      onChange={() => setStrategy('loudest')}
                      className="mt-0.5 h-5 w-5 shrink-0 accent-foreground"
                    />
                    <div className="flex flex-col">
                      <span className="font-semibold text-foreground">Loudest source</span>
                      <span className="type-small text-ink-2">
                        Uses whichever recording is loudest for each half second, with a short crossfade when it
                        switches
                      </span>
                    </div>
                  </label>
                  <label className="flex items-start min-h-11 gap-3 py-2.5 cursor-pointer">
                    <input
                      type="radio"
                      name="strategy"
                      value="mix_all"
                      checked={strategy === 'mix_all'}
                      onChange={() => setStrategy('mix_all')}
                      className="mt-0.5 h-5 w-5 shrink-0 accent-foreground"
                    />
                    <div className="flex flex-col">
                      <span className="font-semibold text-foreground">Mix all</span>
                      <span className="type-small text-ink-2">
                        Averages every recording that is playing at each moment
                      </span>
                    </div>
                  </label>
                </div>

                <div className="flex flex-wrap items-end gap-4 pt-4 border-t border-border mt-3">
                  <div className="flex-1 min-w-[160px]">
                    <Label className="mb-1.5 block">Output name</Label>
                    <Input value={outName} placeholder="merged" onChange={e => setOutName(e.target.value)} />
                  </div>
                  <div>
                    <Label className="mb-1.5 block">Format</Label>
                    <div className="flex gap-1 bg-secondary rounded-full p-1">
                      {FORMATS_OUT.filter(f => MERGE_FORMATS.includes(f.id)).map(f => (
                        <button
                          key={f.id}
                          title={f.desc}
                          aria-pressed={format === f.id}
                          className={cn(
                            'hit h-9 min-w-11 px-3 rounded-full type-small font-medium transition-colors',
                            format === f.id
                              ? 'bg-card text-foreground ring-1 ring-inset ring-foreground'
                              : 'text-ink-2 hover:text-foreground',
                          )}
                          onClick={() => setFormat(f.id)}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-3 mt-4 border-t border-border">
                  <span className="flex-1 type-small text-ink-2 truncate min-w-0" title={outDir || ''}>
                    Saves to {outDir ? basename(outDir) : 'the folder of the reference recording'}
                  </span>
                  {outDir && (
                    <Button size="sm" variant="ghost" onClick={() => setOutDir('')} disabled={busy}>
                      Use reference folder
                    </Button>
                  )}
                  <Button size="sm" onClick={chooseFolder} disabled={busy}>
                    Choose folder
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* ── Sync & Result ────────────────────────────── */}
          {result && (
            <Card>
              <CardHeader>
                <CardTitle>Merged output</CardTitle>
              </CardHeader>
              <CardContent className="px-4 py-3">
                <span className="font-semibold text-foreground block">{result.outputName}</span>
                <span className="type-small text-ink-2 block mt-0.5">
                  {fmtTime(result.duration)} · {fmtSize(result.outputSize)} · {result.sourcesUsed} sources
                </span>
                {result.syncOffsets?.length > 1 && (
                  <span className="type-small text-ink-2 block mt-0.5">
                    Sync offsets:{' '}
                    {result.syncOffsets
                      .slice(1)
                      .map(o => `${o > 0 ? '+' : ''}${o.toFixed(1)}s`)
                      .join(', ')}
                  </span>
                )}
                {result.warning && <p className="notice mt-3">{result.warning}</p>}
              </CardContent>
            </Card>
          )}

          {error && <p className="notice notice-error">{error}</p>}
        </div>
      </div>

      <footer className="shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 py-3 border-t border-border bg-surface">
        <div className="flex items-center gap-2">
          {syncing && (
            <span className="flex items-center gap-2 type-small font-medium text-foreground">
              <span className="w-2 h-2 rounded-full bg-foreground animate-dot-pulse" />
              Detecting sync…
            </span>
          )}
          {merging && progress && (
            <span role="status" className="flex items-center gap-3 type-small font-medium tabular-nums text-foreground">
              <span>
                {STAGE_LABELS[progress.stage] ?? 'Merging'} {progress.percent}%
              </span>
              <span
                className="w-28 h-1.5 rounded-full bg-border overflow-hidden"
                role="progressbar"
                aria-label="Merge progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress.percent}
              >
                <span className="block h-full bg-foreground" style={{ width: `${progress.percent}%` }} />
              </span>
            </span>
          )}
          {result && !merging && (
            <span className="flex items-center gap-1.5 type-small font-medium text-success">Merge complete</span>
          )}
        </div>
        <div className="flex items-center gap-3">
          {busy && (
            <Button variant="ghost" onClick={cancel} disabled={cancelling}>
              {cancelling ? 'Cancelling…' : 'Cancel'}
            </Button>
          )}
          {sources.length >= 2 && !merging && (
            <Button onClick={handleSync} disabled={syncing}>
              {syncing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Syncing…
                </>
              ) : (
                'Check Sync'
              )}
            </Button>
          )}
          <Button variant="primary" onClick={handleMerge} disabled={busy || sources.length < 2 || tooLong.length > 0}>
            {merging ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Merging…
              </>
            ) : (
              'Merge'
            )}
          </Button>
        </div>
      </footer>
    </>
  )
}
