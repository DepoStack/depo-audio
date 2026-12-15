import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Source checks for three design rules a render test cannot see in jsdom:
// a progress bar must move, the Player has one gold action, and components
// keep the global 3px focus ring (globals.css, "components draw no rings").

function jsxFiles(dir) {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return jsxFiles(path)
    return path.endsWith('.jsx') ? [path] : []
  })
}

const css = readFileSync('src/globals.css', 'utf8')
const components = jsxFiles('src/components').map(path => [path, readFileSync(path, 'utf8')])
// Tailwind's own animations, plus animate-in/out from the tailwindcss-animate plugin.
const BUILT_IN_ANIMATIONS = new Set(['spin', 'ping', 'pulse', 'bounce', 'none', 'in', 'out'])

describe('design guards', () => {
  it('only animates with keyframes that globals.css defines', () => {
    const missing = []
    for (const [path, source] of components) {
      for (const [, name] of source.matchAll(/animate-\[([a-z][\w-]*)_/g)) {
        if (!new RegExp(`@keyframes\\s+${name}\\b`).test(css)) missing.push(`${path}: @keyframes ${name}`)
      }
      for (const [, name] of source.matchAll(/(?<![\w-])animate-([a-z][\w-]*)/g)) {
        if (BUILT_IN_ANIMATIONS.has(name)) continue
        if (!css.includes(`--animate-${name}:`)) missing.push(`${path}: --animate-${name}`)
      }
    }
    expect(missing).toEqual([])
  })

  it('shows one gold action in the Player view', () => {
    const gold = components
      .filter(([path]) => path.includes(join('components', 'Player')))
      .flatMap(([path, source]) =>
        [...source.matchAll(/variant="primary"|(?<![\w-])bg-primary(?![\w-])/g)].map(() => path),
      )
    expect(gold).toEqual([join('src', 'components', 'Player', 'PlayerTab.jsx')])
  })

  it('keeps the global focus ring on every component', () => {
    const overrides = components.flatMap(([path, source]) =>
      [...source.matchAll(/focus(?:-visible)?:(?:outline-(?:hidden|none)|ring-\d)/g)].map(([hit]) => `${path}: ${hit}`),
    )
    expect(overrides).toEqual([])
  })
})
