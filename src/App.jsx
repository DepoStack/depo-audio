import { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { openUrl } from '@tauri-apps/plugin-opener'
import { Sun, Moon, Monitor, Settings, AudioLines, Play, FolderOpen, GitMerge, X } from 'lucide-react'
import { DEPOSTACK_URL } from './constants'
import { rememberEngineInfo } from './lib/diagnostics'
import { shouldIgnoreNavigationShortcut } from './lib/utils'
import { reexportConfirmCopy } from './lib/queue'

import useTheme from './hooks/useTheme'
import { usePreferencesContext } from './hooks/PreferencesContext'
import useFileDrop from './hooks/useFileDrop'
import useConversion from './hooks/useConversion'
import useUpdater from './hooks/useUpdater'
import usePlaybackKeys from './hooks/usePlaybackKeys'
import { playbackKeysSidebarLabel } from './lib/playbackKeys'
import UpdateBanner from './components/UpdateBanner'
import EngineHealthBanner from './components/EngineHealthBanner'
import { engineProblem } from './lib/engineHealth'

import { LogoSvg } from './components/common/Icons'
import { DepoStackMark } from './components/common/DepoStackMark'
import { Wordmark } from './components/common/Wordmark'
import WorkspaceLoading from './components/common/WorkspaceLoading'
import { Tabs, TabsList, TabsTrigger, TabsContent } from './components/ui/tabs'
import { Badge } from './components/ui/badge'
import { Button } from './components/ui/button'
import ConvertTab from './components/Convert/ConvertTab'
import { ConfirmDialog } from './components/ui/confirm-dialog'

const LibraryTab = lazy(() => import('./components/Library/LibraryTab'))
const PlayerTab = lazy(() => import('./components/Player/PlayerTab'))
// Merge's commands (detect_sync_cmd, merge_audio_cmd, merge_cancel_cmd) are
// registered in src-tauri/src/lib.rs exactly while this tab is in NAV; the
// release contract (DA-06) checks the two together.
const MergeTab = lazy(() => import('./components/Merge/MergeTab'))
const SettingsPanel = lazy(() => import('./components/SettingsPanel'))

const themeIcons = {
  light: Sun,
  dark: Moon,
  system: Monitor,
}

// Sidebar navigation: tab id → icon, label, and its number-key shortcut
const NAV = [
  { id: 'convert', label: 'Convert', Icon: AudioLines },
  { id: 'player', label: 'Player', Icon: Play },
  { id: 'library', label: 'Library', Icon: FolderOpen },
  { id: 'merge', label: 'Merge', Icon: GitMerge },
]

export default function App() {
  const [tab, setTab] = useState('convert')
  const [mergeOpened, setMergeOpened] = useState(false)
  if (tab === 'merge' && !mergeOpened) setMergeOpened(true)

  // Custom hooks
  const prefs = usePreferencesContext()
  const { labels, outDir, prefsReady, prefsError } = prefs
  const { themePref, themeLabel, cycleTheme, setThemeDirect } = useTheme(prefs.themePref, prefs.setThemePref)
  const [settingsOpen, setSettingsOpen] = useState(false)

  // System-wide Player keys: registered only while the person has them on
  const playbackKeys = usePlaybackKeys(prefsReady ? prefs.playbackKeys : null)

  // Auto-update via GitHub Releases (checks once on launch)
  const updater = useUpdater()

  // While the Player tab is mounted it registers its own drop handler here,
  // so native drops land in the playlist instead of the convert queue
  const dropOverrideRef = useRef(null)
  const conversion = useConversion()
  const { jobs, converting, cancelling, cancelError, doneCount, failCount, cancelledCount } = conversion
  const queueLocked = converting || !prefsReady
  const fileDrop = useFileDrop(dropOverrideRef, queueLocked)
  const {
    files,
    audioStreams,
    dragOver,
    caseName,
    setCaseName,
    queueNotice,
    addFiles,
    onDragOver,
    onDragLeave,
    onDrop,
    browseFiles,
    browseOutDir,
    removeFile,
    clearAll,
  } = fileDrop

  const [systemError, setSystemError] = useState('')

  // Bundled audio engine check. Nothing is shown while it passes; a failure
  // puts a warning on Convert and Player, and Settings > About has the details.
  const [health, setHealth] = useState(null)
  const [healthError, setHealthError] = useState('')
  const [healthChecking, setHealthChecking] = useState(true)
  const [engineWarningDismissed, setEngineWarningDismissed] = useState(false)
  // Problem id already read out by screen readers, so tab switches and
  // re-checks do not announce the same warning again. Cleared on dismiss and
  // on a passing check, so a warning that comes back is announced once more.
  const [announcedEngineIssue, setAnnouncedEngineIssue] = useState(null)
  const checkHealth = useCallback(
    () =>
      invoke('health_check')
        .then(value => {
          rememberEngineInfo(value)
          setHealth(value)
          setHealthError('')
          // A re-check that still fails brings the warning back
          if (engineProblem(value, '')) setEngineWarningDismissed(false)
          else setAnnouncedEngineIssue(null)
        })
        .catch(error => {
          setHealthError(`Audio engine health could not be checked: ${String(error)}`)
          setEngineWarningDismissed(false)
        })
        .finally(() => setHealthChecking(false)),
    [],
  )
  const runHealthCheck = useCallback(() => {
    setHealthChecking(true)
    return checkHealth()
  }, [checkHealth])
  useEffect(() => {
    checkHealth()
  }, [checkHealth])
  const engineIssue = engineProblem(health, healthError)

  // Library state
  const [cases, setCases] = useState([])
  const [libSearch, setLibSearch] = useState('')
  const [libraryReadError, setLibraryReadError] = useState('')
  const [libraryOperationError, setLibraryOperationError] = useState('')
  const reportLibraryError = useCallback(error => {
    setLibraryOperationError(`${String(error)} Existing Library data was left unchanged.`)
  }, [])
  const loadLibrary = useCallback(() => {
    invoke('library_get')
      .then(value => {
        setCases(value)
        setLibraryReadError('')
        setLibraryOperationError('')
      })
      .catch(error => {
        setLibraryReadError(
          `Library storage could not be loaded: ${String(error)}. Library changes are blocked to protect the existing data file.`,
        )
      })
  }, [])

  // Load library on startup (nav badge count) and when opening the tab
  useEffect(() => {
    loadLibrary()
  }, [loadLibrary])
  useEffect(() => {
    if (tab === 'library') loadLibrary()
  }, [tab, loadLibrary])

  // Number keys switch tabs (ignored while typing or with modifiers held)
  useEffect(() => {
    const onKey = e => {
      if (shouldIgnoreNavigationShortcut(e)) return
      const idx = ['1', '2', '3', '4'].indexOf(e.key)
      if (idx >= 0 && idx < NAV.length) setTab(NAV[idx].id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const handleStartConversion = () => {
    if (!prefsReady || files.some(file => file.fmt?.status === 'unsupported')) return
    conversion.startConversion({
      files,
      outDir,
      ...prefs,
      autoLevel: prefs.mode !== 'keep' && prefs.autoLevel,
      caseName,
      setCases,
      onLibraryError: reportLibraryError,
    })
  }

  const queueFromLibrary = async (paths, sourceCaseName, replace) => {
    const result = await addFiles(paths, { replace })
    if (result?.locked) return false
    // Adding to an existing queue keeps the case name already chosen for it
    if (replace || !caseName) setCaseName(sourceCaseName || '')
    setTab('convert')
    return true
  }

  // Re-export from the Library replaces the Convert queue. When the queue
  // already holds files, ask first; an empty queue is filled without a prompt.
  const [reexportPending, setReexportPending] = useState(null)
  const handleQueueFromLibrary = async (sourcePaths, sourceCaseName) => {
    const paths = Array.isArray(sourcePaths) ? sourcePaths : [sourcePaths]
    if (files.length > 0) {
      setReexportPending({ paths, caseName: sourceCaseName, queued: files.length })
      return false
    }
    return queueFromLibrary(paths, sourceCaseName, true)
  }
  const reexportCopy = reexportPending
    ? reexportConfirmCopy({
        queued: files.length,
        queuedAtOpen: reexportPending.queued,
        incoming: reexportPending.paths.length,
      })
    : null

  // "Open in Player" on a converted row: the Player tab mounts on demand, so
  // hand it the paths as a request it consumes once.
  const [playerOpenRequest, setPlayerOpenRequest] = useState(null)
  const handleOpenInPlayer = paths => {
    setPlayerOpenRequest({ paths })
    setTab('player')
  }

  const ThemeIcon = themeIcons[themeLabel] || Monitor
  const libCount = cases.filter(c => !c.archived).length

  const storageSummary = [prefsError && 'preferences', libraryReadError && 'Library data'].filter(Boolean).join(' and ')
  const systemErrorSummary =
    'The DepoStack website could not be opened. Check your connection or open depostack.com in a browser.'
  const [settingsSection, setSettingsSection] = useState(undefined)
  const openSettings = section => {
    setSettingsSection(section)
    setSettingsOpen(true)
  }

  return (
    <Tabs
      value={tab}
      onValueChange={setTab}
      orientation="vertical"
      className="app-shell flex h-full min-h-0 overflow-hidden"
    >
      {/* ── Sidebar ── */}
      <aside
        className="app-sidebar w-16 sm:w-52 shrink-0 flex flex-col bg-surface border-r border-border select-none"
        data-tauri-drag-region
      >
        <div className="app-brand flex items-center gap-2 px-3 pt-4 pb-5">
          <LogoSvg />
          <div className="hidden sm:flex flex-col leading-none">
            <Wordmark name="DepoAudio" className="text-foreground" />
            <span className="mt-1.5 whitespace-nowrap type-label font-normal text-ink-2">Court-audio workbench</span>
          </div>
        </div>

        <TabsList
          aria-label="Main navigation"
          className="app-navigation flex-col items-stretch gap-1 rounded-none bg-transparent border-none p-0 px-2 sm:px-3 h-auto"
        >
          {NAV.map(({ id, label, Icon }, i) => (
            <TabsTrigger
              key={id}
              value={id}
              aria-label={label}
              className="relative h-11 w-full justify-start gap-3 rounded-lg px-3 data-[state=active]:border-transparent data-[state=active]:before:absolute data-[state=active]:before:inset-y-2.5 data-[state=active]:before:left-0 data-[state=active]:before:w-[3px] data-[state=active]:before:rounded-full data-[state=active]:before:bg-foreground"
            >
              <Icon size={18} aria-hidden="true" className="shrink-0" />
              <span className="hidden sm:inline">{label}</span>
              {id === 'library' && libCount > 0 && (
                <Badge variant="outline" className="hidden border-input sm:inline-flex">
                  {libCount}
                </Badge>
              )}
              <kbd aria-hidden="true" className="hidden sm:inline ml-auto type-time text-ink-2">
                {i + 1}
              </kbd>
            </TabsTrigger>
          ))}
        </TabsList>

        <div className="app-sidebar-spacer flex-1" />

        {/* Global playback keys status (shown only while they are on) */}
        {playbackKeys.settings.enabled && (
          <div
            role="status"
            aria-live="polite"
            aria-atomic="true"
            aria-label="Playback keys status"
            className="hidden sm:block mx-3 mb-2 border-y border-border/70 py-2.5"
          >
            <div className="type-small text-ink-2">{playbackKeysSidebarLabel(playbackKeys)}</div>
          </div>
        )}

        {/* DepoStack brand link: DepoAudio, powered by DepoStack */}
        <button
          type="button"
          onClick={() =>
            openUrl(DEPOSTACK_URL).catch(error => setSystemError(`Could not open DepoStack: ${String(error)}`))
          }
          title="DepoAudio, powered by DepoStack. Opens depostack.com"
          className="group hidden sm:flex flex-col items-start gap-3 mx-3 mb-2 py-2 text-left type-label font-normal text-ink-2 hover:text-foreground transition-colors"
        >
          <span>Powered by</span>{' '}
          {/* The DepoStack lockup: the mark (24px or larger) and the wordmark, at least ~140px wide
              (depo-stack/BRAND.md §2), with a plate height of clear space above it */}
          <span className="flex items-center gap-2 text-foreground">
            <DepoStackMark size={32} />
            <Wordmark name="DepoStack" className="text-[22px]" />
            <span aria-hidden="true" className="text-ink-2 group-hover:text-foreground">
              ↗
            </span>
          </span>
        </button>

        <div className="app-sidebar-actions flex sm:justify-start justify-center items-center gap-2 px-2 sm:px-3 pb-3">
          <Button
            variant="ghost"
            size="icon"
            title={prefsError ? 'Settings disabled because preference storage could not be loaded' : 'Settings'}
            aria-label="Settings"
            disabled={!prefsReady || !!prefsError}
            onClick={() => openSettings(undefined)}
          >
            <Settings size={18} aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            title={
              prefsError ? 'Theme changes disabled because preference storage is read-only' : `Theme: ${themePref}`
            }
            aria-label={`Switch theme (current: ${themePref})`}
            disabled={!!prefsError}
            onClick={cycleTheme}
          >
            <ThemeIcon size={18} aria-hidden="true" />
          </Button>
        </div>
      </aside>

      {/* ── Main column ── */}
      <main
        className="app-main flex-1 flex flex-col min-w-0 overflow-hidden"
        aria-labelledby="depoaudio-workspace-title"
      >
        <h1 id="depoaudio-workspace-title" className="sr-only">
          DepoAudio workspace
        </h1>
        <UpdateBanner updater={updater} />

        <div className="app-alert-stack shrink-0 overflow-y-auto">
          {(prefsError || libraryReadError) && (
            <div
              role="alert"
              className="mx-5 md:mx-8 mt-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 type-small text-foreground"
            >
              <span className="font-semibold">Storage protection active.</span> {storageSummary || 'Storage'} could not
              be loaded. Changes that could overwrite existing data are disabled.
              <details className="mt-1.5">
                <summary className="hit w-fit min-w-11 cursor-pointer py-1 font-semibold text-ink-2">
                  Technical details
                </summary>
                <p className="mt-1 whitespace-pre-wrap break-words type-small text-ink-2">
                  {[prefsError, libraryReadError].filter(Boolean).join(' ')}
                </p>
              </details>
            </div>
          )}

          {libraryOperationError && (
            <div
              role="alert"
              className="mx-5 md:mx-8 mt-3 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 type-small text-foreground"
            >
              <span className="font-semibold">Library change not saved.</span> Existing Library data remains unchanged.
              <details className="mt-1.5">
                <summary className="hit w-fit min-w-11 cursor-pointer py-1 font-semibold text-ink-2">
                  Technical details
                </summary>
                <p className="mt-1 whitespace-pre-wrap break-words type-small text-ink-2">{libraryOperationError}</p>
              </details>
            </div>
          )}

          {(tab === 'convert' || tab === 'player') && !engineWarningDismissed && (
            <EngineHealthBanner
              key={engineIssue?.id || 'none'}
              problem={engineIssue}
              rechecking={healthChecking}
              onRecheck={runHealthCheck}
              onOpenDetails={() => openSettings('about')}
              announce={announcedEngineIssue !== engineIssue?.id}
              onAnnounced={setAnnouncedEngineIssue}
              onDismiss={() => {
                setEngineWarningDismissed(true)
                setAnnouncedEngineIssue(null)
              }}
            />
          )}

          {systemError && (
            <div
              role="alert"
              className="mx-5 md:mx-8 mt-3 flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 type-small text-foreground"
            >
              <div className="flex-1">
                <span>{systemErrorSummary}</span>
                <details className="mt-1.5">
                  <summary className="hit w-fit min-w-11 cursor-pointer py-1 font-semibold text-ink-2">
                    Technical details
                  </summary>
                  <p className="mt-1 whitespace-pre-wrap break-words type-small text-ink-2">{systemError}</p>
                </details>
              </div>
              <button
                type="button"
                className="hit inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-secondary"
                aria-label="Dismiss system warning"
                onClick={() => setSystemError('')}
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {!prefsReady && <WorkspaceLoading label="Loading preferences" />}

        {prefsReady && (
          <>
            <TabsContent value="convert" forceMount={tab === 'convert' ? true : undefined}>
              {tab === 'convert' && (
                <ConvertTab
                  files={files}
                  audioStreams={audioStreams}
                  dragOver={dragOver}
                  caseName={caseName}
                  setCaseName={setCaseName}
                  onDragOver={onDragOver}
                  onDragLeave={onDragLeave}
                  onDrop={onDrop}
                  browseFiles={browseFiles}
                  onAddPaths={addFiles}
                  browseOutDir={browseOutDir}
                  removeFile={removeFile}
                  clearAll={clearAll}
                  jobs={jobs}
                  converting={converting}
                  cancelling={cancelling}
                  conversionError={cancelError}
                  queueLocked={queueLocked}
                  queueNotice={queueNotice}
                  startConversion={handleStartConversion}
                  cancelConversion={conversion.cancelConversion}
                  doneCount={doneCount}
                  failCount={failCount}
                  cancelledCount={cancelledCount}
                  onOpenInPlayer={handleOpenInPlayer}
                />
              )}
            </TabsContent>

            <TabsContent value="player">
              <Suspense fallback={<WorkspaceLoading label="Loading Player workspace" />}>
                <PlayerTab
                  dropHandlerRef={dropOverrideRef}
                  playbackKeys={playbackKeys}
                  openRequest={playerOpenRequest}
                  onOpenRequestHandled={request =>
                    setPlayerOpenRequest(current => (current === request ? null : current))
                  }
                  onConvertFiles={async paths => {
                    const result = await addFiles(paths)
                    if (!result?.locked) setTab('convert')
                    return !result?.locked
                  }}
                />
              </Suspense>
            </TabsContent>

            <TabsContent value="library">
              <Suspense fallback={<WorkspaceLoading label="Loading Library workspace" />}>
                <LibraryTab
                  cases={cases}
                  setCases={setCases}
                  search={libSearch}
                  setSearch={setLibSearch}
                  labels={labels}
                  conversionLocked={queueLocked}
                  readOnly={!!libraryReadError}
                  onStorageError={reportLibraryError}
                  onReload={loadLibrary}
                  onReexport={handleQueueFromLibrary}
                />
              </Suspense>
            </TabsContent>

            {/* Once opened, Merge stays mounted (hidden when another tab is
                showing) so a running merge keeps its progress, Cancel and
                result when the person looks at another tab. */}
            <TabsContent value="merge" forceMount={mergeOpened || undefined} className="data-[state=inactive]:hidden">
              <Suspense fallback={<WorkspaceLoading label="Loading Merge workspace" />}>
                <MergeTab />
              </Suspense>
            </TabsContent>
          </>
        )}
      </main>

      {/* The copy and the actions read the queue as it is now, not as it was
          when the dialog opened: Replace removes exactly what the title counts. */}
      <ConfirmDialog
        open={!!reexportPending}
        onOpenChange={next => {
          if (!next) setReexportPending(null)
        }}
        title={reexportCopy?.title ?? ''}
        description={reexportCopy?.description}
        confirmLabel={reexportCopy?.confirmLabel}
        destructive={reexportCopy?.destructive ?? false}
        secondaryLabel={reexportCopy?.secondaryLabel}
        initialFocus={reexportCopy?.secondaryLabel ? 'secondary' : 'confirm'}
        onSecondary={() => queueFromLibrary(reexportPending.paths, reexportPending.caseName, false)}
        onConfirm={() => queueFromLibrary(reexportPending.paths, reexportPending.caseName, true)}
      />

      <Suspense fallback={null}>
        <SettingsPanel
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          prefs={{ ...prefs, cycleThemeTo: setThemeDirect }}
          updater={updater}
          health={health}
          healthError={healthError}
          healthChecking={healthChecking}
          onRecheckHealth={runHealthCheck}
          initialSection={settingsSection}
          conversionActive={converting || cancelling}
          playbackKeys={playbackKeys}
        />
      </Suspense>
    </Tabs>
  )
}
