import { cn } from '../../lib/utils'
import { WORDMARKS } from './wordmarks'

// A product name, drawn. Its size follows the text size, as the letters did.
export function Wordmark({ name, className }) {
  const { viewBox, path } = WORDMARKS[name]
  const height = Number(viewBox.split(' ')[3]) / 100
  return (
    <span className={cn('inline-block leading-none', className)}>
      <span className="sr-only">{name}</span>
      <svg viewBox={viewBox} aria-hidden="true" className="block w-auto" style={{ height: `${height}em` }}>
        <path d={path} fill="currentColor" />
      </svg>
    </span>
  )
}
