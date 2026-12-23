import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EXT, createResolver, cssValue, hexToRgb, parseChannels } from '../../scripts/lib/tokens.mjs'

// DepoAudio's brand rules for the app's tokens. These checks read the token
// source (design/tokens.json) through the same resolver that writes
// src/styles/tokens.css; `npm run tokens` and CI keep the CSS in sync.
const tokens = JSON.parse(readFileSync('design/tokens.json', 'utf8'))
const resolver = createResolver(tokens)

// DepoAudio's palette. A color added to design/tokens.json is added here too,
// so no color arrives by accident.
const PALETTE = {
  'vellum.0': '#FFFFFF',
  'stone.100': '#F0F0F7',
  'stone.200': '#E2E2E8',
  'stone.450': '#8B8B92',
  'stone.500': '#848489',
  'stone.750': '#36363E',
  'stone.800': '#32323A',
  'stone.850': '#25252A',
  'stone.900': '#1B1B21',
  'stone.950': '#101018',
  'ink.800': '#453B51',
  'ink.950': '#20182A',
  'pale.50': '#EEEAF2',
  'pale.250': '#C9C1D3',
  'gold.300': '#F0B456',
  'gold.400': '#E8A33A',
  'gold.500': '#D6912A',
  'redline.300': '#FF9E91',
  'redline.800': '#8E1C15',
  'plum.700': '#3E2A4E',
  'violet.600': '#5C3F70',
  'cream.100': '#F4F2ED',
  'lilac.300': '#CBBFDB',
}

const THEMES = ['dark', 'light']

/** A semantic token as [r, g, b] plus its alpha. */
function color(theme, name) {
  const value = cssValue(name, tokens.semantic[theme][name], resolver)
  if (name.startsWith('color-')) {
    const rgba = /^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/.exec(value)
    if (rgba) return { rgb: rgba.slice(1, 4).map(Number), alpha: Number(rgba[4]) }
    return { rgb: hexToRgb(value), alpha: 1 }
  }
  const [channels, alpha] = value.split(' / ')
  return { rgb: parseChannels(channels), alpha: alpha ? Number(alpha) : 1 }
}

const over = (layer, ground) => layer.rgb.map((c, i) => Math.round(c * layer.alpha + ground[i] * (1 - layer.alpha)))

function luminance(rgb) {
  const [r, g, b] = rgb.map(v => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const PLUM_BLACK = '#20182A'
const BRAND_GOLD = '#E8A33A'
const BRAND_GOLD_HOVER = '#F0B456'

describe('DepoAudio palette', () => {
  it('carries the listed hex for every tier-1 color', () => {
    for (const [path, hex] of Object.entries(PALETTE)) {
      expect(resolver.raw(`{ref.color.${path}}`), path).toBe(hex)
    }
  })

  it('has no tier-1 color outside the list', () => {
    const listed = []
    for (const [family, steps] of Object.entries(tokens.ref.color)) {
      if (family.startsWith('$')) continue
      for (const step of Object.keys(steps)) listed.push(`${family}.${step}`)
    }
    expect(listed.sort()).toEqual(Object.keys(PALETTE).sort())
  })

  it('renders every palette alias exactly (no rounding drift through HSL)', () => {
    for (const theme of THEMES) {
      for (const [name, token] of Object.entries(tokens.semantic[theme])) {
        if (token.$type !== 'color' || name.startsWith('color-') || token.$extensions?.[EXT]) continue
        const raw = resolver.raw(token.$value)
        if (!/^#[0-9a-f]{6}$/i.test(raw)) continue
        expect(color(theme, name).rgb, `${theme} ${name}`).toEqual(hexToRgb(raw))
      }
    }
  })

  it('sets titles and reading text in the serif, controls in the system font and times in the mono', () => {
    const family = role => cssValue('family', tokens.base.type[role].family, resolver)
    expect(cssValue('font-sans', tokens.base['font-sans'], resolver)).toMatch(
      /^-apple-system, BlinkMacSystemFont, "Segoe UI", Inter,/,
    )
    for (const role of ['title', 'heading', 'reading']) expect(family(role), role).toMatch(/^"Source Serif 4", Georgia/)
    // These inherit the interface font: they name no family of their own.
    for (const role of ['body', 'small', 'label', 'button']) expect(tokens.base.type[role].family, role).toBeUndefined()
    expect(cssValue('font-mono', tokens.base['font-mono'], resolver)).toMatch(
      /^"Fragment Mono", "Fragment Mono Fallback"/,
    )
  })

  it('sets no type below 13px', () => {
    for (const [role, roleTokens] of Object.entries(tokens.base.type)) {
      if (role.startsWith('$')) continue
      const size = cssValue('size', roleTokens.size, resolver)
      const px = size.endsWith('rem') ? parseFloat(size) * 16 : parseFloat(size)
      expect(px, role).toBeGreaterThanOrEqual(13)
    }
  })

  it('keeps one corner scale and three soft shadows', () => {
    const radius = Object.fromEntries(
      ['inner', 'element', 'container', 'page', 'full'].map(n => [n, cssValue(n, tokens.base.radius[n], resolver)]),
    )
    expect(radius).toEqual({
      inner: '0.25rem',
      element: '0.5rem',
      container: '0.75rem',
      page: '1.5rem',
      full: '9999px',
    })
    const shadow = Object.fromEntries(
      ['low', 'med', 'high'].map(n => [n, cssValue(n, tokens.base.shadow[n], resolver).toLowerCase()]),
    )
    expect(shadow).toEqual({
      low: '0 2px 4px #25252a0d, 0 4px 8px #25252a1a',
      med: '0 2px 4px #25252a0d, 0 4px 12px #25252a1a',
      high: '0 4px 6px #25252a1a, 0 12px 24px #25252a26',
    })
  })
})

describe('on-gold ink', () => {
  for (const theme of THEMES) {
    const ink = color(theme, 'primary-foreground').rgb

    it(`${theme}: is the brand plum-black`, () => {
      expect(ink).toEqual(hexToRgb(PLUM_BLACK))
    })

    it(`${theme}: clears 7:1 on the gold fill and on every hover gold`, () => {
      for (const name of ['primary', 'gold', 'gold-hi', 'color-gold', 'color-gold-hi']) {
        expect(contrast(ink, color(theme, name).rgb), `${theme} primary-foreground on ${name}`).toBeGreaterThanOrEqual(
          7,
        )
      }
    })

    it(`${theme}: clears the large-text bar on the momentary pressed gold`, () => {
      expect(contrast(ink, color(theme, 'gold-press').rgb)).toBeGreaterThanOrEqual(4.5)
    })

    it(`${theme}: the golds are the brand golds exactly`, () => {
      expect(color(theme, 'gold').rgb).toEqual(hexToRgb(BRAND_GOLD))
      expect(color(theme, 'primary').rgb).toEqual(hexToRgb(BRAND_GOLD))
      expect(color(theme, 'color-gold').rgb).toEqual(hexToRgb(BRAND_GOLD))
      expect(color(theme, 'gold-hi').rgb).toEqual(hexToRgb(BRAND_GOLD_HOVER))
      expect(color(theme, 'color-gold-hi').rgb).toEqual(hexToRgb(BRAND_GOLD_HOVER))
    })
  }

  it('documents no contrast exception', () => {
    expect(tokens.$description).not.toMatch(/5\.9|exception/i)
  })

  it('computes WCAG contrast correctly', () => {
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5)
    expect(contrast(hexToRgb('#20182A'), hexToRgb('#E8A33A'))).toBeCloseTo(7.94, 2)
  })
})

describe('WCAG AAA text pairs', () => {
  const SURFACES = ['background', 'card', 'popover', 'secondary', 'muted', 'accent', 'surface', 'panel2']
  const QUIET = ['secondary', 'muted', 'accent', 'panel2']
  const TEXT = ['foreground', 'muted-foreground', 'sub', 'text2', 'destructive', 'success', 'warning', 'blue']
  // Status hues also sit on their own 10% tint (badges, chips); redline does not
  // (error notices use a redline rule, not a tint).
  const TINTED = ['success', 'warning', 'blue']
  // Pairs under the bar on the quiet fill, with the floor each one measures, so error
  // text and a control's only boundary stay off it. A pair that changes fails.
  const BELOW_AAA = {
    light: Object.fromEntries(QUIET.map(s => [`destructive on ${s}`, 6.99])),
    dark: Object.fromEntries(QUIET.map(s => [`destructive on ${s}`, 6.38])),
  }
  const BELOW_3 = {
    light: Object.fromEntries(QUIET.map(s => [`input on ${s}`, 2.88])),
    dark: {},
  }

  function expectBar(theme, pair, ratio, bar, below) {
    if (pair in below[theme]) {
      expect(ratio, `${theme} ${pair}`).toBeGreaterThanOrEqual(below[theme][pair])
      expect(ratio, `${theme} ${pair} now clears the bar: drop it from the list`).toBeLessThan(bar)
    } else {
      expect(ratio, `${theme} ${pair}`).toBeGreaterThanOrEqual(bar)
    }
  }

  for (const theme of THEMES) {
    it(`${theme}: every text color clears 7:1 on every surface, except the listed pairs`, () => {
      for (const text of TEXT) {
        for (const surface of SURFACES) {
          const ratio = contrast(color(theme, text).rgb, color(theme, surface).rgb)
          expectBar(theme, `${text} on ${surface}`, ratio, 7, BELOW_AAA)
        }
      }
    })

    it(`${theme}: status text clears 7:1 on its own tint`, () => {
      for (const surface of ['background', 'card', 'popover']) {
        const ground = color(theme, surface).rgb
        for (const text of TINTED) {
          const fg = color(theme, text)
          expect(
            contrast(fg.rgb, over({ ...fg, alpha: 0.1 }, ground)),
            `${theme} ${text} on its tint over ${surface}`,
          ).toBeGreaterThanOrEqual(7)
        }
      }
    })

    it(`${theme}: the destructive fill carries AAA text`, () => {
      expect(
        contrast(color(theme, 'destructive-foreground').rgb, color(theme, 'destructive').rgb),
      ).toBeGreaterThanOrEqual(7)
    })

    it(`${theme}: focus ring and control line clear 3:1 on every surface, except the listed pairs`, () => {
      for (const surface of SURFACES) {
        expect(contrast(color(theme, 'ring').rgb, color(theme, surface).rgb)).toBeGreaterThanOrEqual(3)
        const ratio = contrast(color(theme, 'input').rgb, color(theme, surface).rgb)
        expectBar(theme, `input on ${surface}`, ratio, 3, BELOW_3)
      }
    })
  }
})

describe('increased contrast', () => {
  for (const theme of THEMES) {
    it(`${theme}: secondary text clears 10:1 and every outline 3:1 on every surface`, () => {
      const layer = { ...tokens.semantic[theme], ...tokens.contrast[theme] }
      const at = name => {
        const [channels] = cssValue(name, layer[name], resolver).split(' / ')
        return parseChannels(channels)
      }
      for (const surface of ['background', 'card', 'popover', 'surface']) {
        expect(contrast(at('text2'), at(surface)), `text2 on ${surface}`).toBeGreaterThanOrEqual(10)
        for (const line of ['input', 'border']) {
          expect(contrast(at(line), at(surface)), `${line} on ${surface}`).toBeGreaterThanOrEqual(3)
        }
      }
    })
  }
})

describe('DTCG value shapes', () => {
  function leaves(group, path = []) {
    return Object.entries(group).flatMap(([name, node]) => {
      if (name.startsWith('$') || !node || typeof node !== 'object') return []
      if ('$value' in node) return [[[...path, name].join('.'), node]]
      return leaves(node, [...path, name])
    })
  }
  const all = leaves(tokens)

  it('writes every color as a plain reference or an opaque hex', () => {
    for (const [path, token] of all.filter(([, t]) => t.$type === 'color')) {
      expect(token.$value, path).toMatch(/^(\{[\w.-]+\}|#[0-9A-F]{6})$/)
    }
  })

  it('writes dimensions as {value, unit}, weights and numbers as numbers', () => {
    for (const [path, token] of all) {
      if (token.$type === 'dimension') {
        expect(Object.keys(token.$value).sort(), path).toEqual(['unit', 'value'])
        expect(['px', 'rem'], path).toContain(token.$value.unit)
      }
      if (token.$type === 'fontWeight' || token.$type === 'number') expect(typeof token.$value, path).toBe('number')
    }
  })

  it('has no gold tint token (selected states are an ink border on the quiet fill)', () => {
    for (const theme of THEMES) {
      expect(Object.keys(tokens.semantic[theme]).filter(n => /gold-(dim|glow)/.test(n))).toEqual([])
    }
  })

  it('has the focus ring: 3px at a 3px offset', () => {
    expect(cssValue('w', tokens.base.focus.width, resolver)).toBe('3px')
    expect(cssValue('o', tokens.base.focus.offset, resolver)).toBe('3px')
  })
})

describe('gold is never text', () => {
  function sources(dir) {
    return readdirSync(dir).flatMap(name => {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sources(path)
      return /\.(jsx?|css)$/.test(name) && !path.endsWith('tokens.css') ? [path] : []
    })
  }

  it('no component paints text or an icon in gold', () => {
    const offenders = []
    const gold =
      /\btext-(gold|primary)(?![-\w])|text-\[hsl\(var\(--(gold|primary)[)\s/]|color:\s*(hsl\(var\(--(gold|primary)\b|var\(--color-gold\b)/
    for (const path of sources('src')) {
      readFileSync(path, 'utf8')
        .split('\n')
        .forEach((line, index) => {
          if (gold.test(line)) offenders.push(`${path}:${index + 1}: ${line.trim()}`)
        })
    }
    expect(offenders).toEqual([])
  })
})
