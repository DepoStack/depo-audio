import { useState, useRef } from 'react'
import { convertFileSrc } from '@tauri-apps/api/core'
import { fmtSize, fmtTime } from '../../utils'
import { Play, Pause } from 'lucide-react'

export default function MiniPlayer({ out, color, multi }) {
  const audioRef = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(0)
  const [duration, setDuration] = useState(0)
  const src = convertFileSrc(out.path)

  const toggle = () => {
    const a = audioRef.current
    if (!a) return
    if (!a.paused) a.pause()
    else a.play().catch(() => setPlaying(false))
  }

  return (
    <div className="flex min-h-11 items-center gap-3">
      {multi && (
        <span className="type-small shrink-0" style={{ color }}>
          ▮
        </span>
      )}
      <span className="type-small text-ink-2 flex-1 min-w-0 truncate" title={out.path}>
        {out.name}
      </span>
      <span className="type-time text-ink-2 shrink-0">{fmtSize(out.size)}</span>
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
      <div className="flex items-center gap-2 shrink-0">
        <button
          className="hit h-9 w-9 rounded-full border border-input flex items-center justify-center shrink-0 hover:bg-secondary"
          aria-label={playing ? `Pause ${out.name}` : `Play ${out.name}`}
          onClick={toggle}
        >
          {playing ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
        </button>
        <div
          className="flex h-11 w-24 shrink-0 cursor-pointer items-center"
          role="slider"
          aria-label={`Seek ${out.name}`}
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(current)}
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
          }}
          onClick={e => {
            if (!audioRef.current || !duration) return
            const r = e.currentTarget.getBoundingClientRect()
            audioRef.current.currentTime = ((e.clientX - r.left) / r.width) * duration
          }}
        >
          <div className="h-2.5 w-full overflow-hidden rounded-full border border-input bg-card">
            <div
              className="h-full bg-foreground"
              style={{ width: duration ? `${(current / duration) * 100}%` : '0%' }}
            />
          </div>
        </div>
        {duration > 0 && (
          <span className="type-time text-ink-2 shrink-0 text-right whitespace-nowrap">
            {fmtTime(current)}/{fmtTime(duration)}
          </span>
        )}
      </div>
    </div>
  )
}
