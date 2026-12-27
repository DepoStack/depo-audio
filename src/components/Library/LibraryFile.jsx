import { useState, useRef } from 'react'
import { convertFileSrc } from '@tauri-apps/api/core'
import { Play, Pause } from 'lucide-react'
import { Badge } from '../ui/badge'
import { fmtSize, fmtTime, basename } from '../../utils'

export default function LibraryFile({ file }) {
  const audioRef = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(0)
  const [duration, setDuration] = useState(0)
  const src = convertFileSrc(file.path)

  const toggle = () => {
    const a = audioRef.current
    if (!a) return
    if (!a.paused) a.pause()
    else a.play().catch(() => setPlaying(false))
  }

  return (
    <div className="library-file flex min-h-11 items-center gap-3 border-t border-border">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={e => setDuration(e.target.duration)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setPlaying(false)}
        onTimeUpdate={e => setCurrent(e.target.currentTime)}
        onEnded={() => {
          setPlaying(false)
          setCurrent(0)
        }}
      />
      <Badge variant="tag" className="library-file-format">
        {file.format.toUpperCase()}
      </Badge>
      <span className="library-file-name type-small text-ink-2 flex-1 min-w-0 truncate" title={file.path}>
        {basename(file.path)}
      </span>
      <span className="library-file-size type-time text-ink-2 shrink-0">{fmtSize(file.size)}</span>
      <button
        type="button"
        className="library-file-play hit w-9 h-9 rounded-full bg-card border border-input text-foreground flex items-center justify-center shrink-0 transition-colors hover:bg-secondary"
        aria-label={playing ? `Pause ${basename(file.path)}` : `Play ${basename(file.path)}`}
        onClick={toggle}
      >
        {playing ? (
          <Pause size={13} fill="currentColor" aria-hidden="true" />
        ) : (
          <Play size={13} fill="currentColor" aria-hidden="true" />
        )}
      </button>
      {duration > 0 && (
        <div
          className="library-file-seek flex h-11 cursor-pointer items-center"
          style={{ width: '96px' }}
          role="slider"
          aria-label={`Seek ${basename(file.path)}`}
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(current)}
          aria-valuetext={`${fmtTime(current)} of ${fmtTime(duration)}`}
          tabIndex={0}
          onKeyDown={e => {
            if (!audioRef.current || !duration) return
            if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
              e.preventDefault()
              audioRef.current.currentTime = Math.max(0, current - 5)
            }
            if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
              e.preventDefault()
              audioRef.current.currentTime = Math.min(duration, current + 5)
            }
            if (e.key === 'Home') {
              e.preventDefault()
              audioRef.current.currentTime = 0
            }
            if (e.key === 'End') {
              e.preventDefault()
              audioRef.current.currentTime = duration
            }
          }}
          onClick={e => {
            const r = e.currentTarget.getBoundingClientRect()
            if (audioRef.current && duration) audioRef.current.currentTime = ((e.clientX - r.left) / r.width) * duration
          }}
        >
          <div className="h-2.5 w-full overflow-hidden rounded-full border border-input bg-card">
            <div className="h-full bg-foreground" style={{ width: `${(current / duration) * 100}%` }} />
          </div>
        </div>
      )}
      {duration > 0 && <span className="library-file-time type-time text-ink-2 shrink-0">{fmtTime(current)}</span>}
    </div>
  )
}
