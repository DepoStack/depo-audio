import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import FileRow from '../components/Convert/FileRow'
import { FORMAT_ROWS } from '../constants'
import FORMAT_CATALOGUE from '../formatCatalogue.json'

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
  convertFileSrc: path => `asset://${path}`,
}))

// formatCatalogue.json mirrors Rust's format catalogue (a Rust test keeps the
// two equal), so this is the format detect_format returns for the extension.
function catalogueFormat(name) {
  const extension = name.split('.').pop().toLowerCase()
  return FORMAT_CATALOGUE.find(format => format.extensions.includes(extension))
}

describe('Queued recordings show their catalogue status', () => {
  afterEach(cleanup)

  function renderQueued(name) {
    render(
      <FileRow
        file={{ path: `/case/${name}`, name, fmt: catalogueFormat(name) }}
        onRemove={vi.fn()}
        converting={false}
      />,
    )
    return screen.getByText('Video Audio Track')
  }

  it('shows the Preview badge for a queued .mpg', () => {
    expect(renderQueued('deposition.mpg')).toHaveClass('text-warning')
  })

  it('does not show the Preview badge for a queued .mp4', () => {
    expect(renderQueued('deposition.mp4')).not.toHaveClass('text-warning')
  })

  it('gives every legacy video container the Preview status', () => {
    for (const extension of ['mpg', 'mpeg', 'vob', 'ts', 'mts', 'm2ts', 'wmv', 'asf']) {
      expect(catalogueFormat(`deposition.${extension}`)?.status, extension).toBe('experimental')
    }
    for (const extension of ['mp4', 'mov', 'mkv', 'avi', 'webm', 'm4v', '3gp']) {
      expect(catalogueFormat(`deposition.${extension}`)?.status, extension).toBe('supported')
    }
  })
})

describe('The Supported formats table reads the catalogue', () => {
  it('names only catalogue entries, and each row has one status', () => {
    for (const row of FORMAT_ROWS) {
      const entries = row.formats.map(key => FORMAT_CATALOGUE.find(format => format.key === key))
      expect(entries.every(Boolean), row.formats.join(', ')).toBe(true)
      expect(new Set(entries.map(entry => entry.status)), row.ext).toEqual(new Set([row.status]))
      const listed = row.ext.split(/\s+/).map(extension => extension.replace(/^\./, ''))
      expect(
        entries.flatMap(entry => entry.extensions),
        row.ext,
      ).toEqual(expect.arrayContaining(listed))
    }
  })

  it('lists every extension the app accepts exactly once', () => {
    const listed = FORMAT_ROWS.flatMap(row => row.ext.split(/\s+/))
    const accepted = FORMAT_CATALOGUE.flatMap(format => format.extensions).map(extension => `.${extension}`)
    expect([...listed].sort()).toEqual([...accepted].sort())
  })

  it('keeps every row at the status it had before the table read the catalogue', () => {
    expect(FORMAT_ROWS.map(row => [row.ext, row.status])).toEqual([
      ['.wav', 'supported'],
      ['.mp3', 'supported'],
      ['.flac', 'supported'],
      ['.m4a  .aac', 'supported'],
      ['.ogg  .opus', 'supported'],
      ['.wma  .aif  .aiff', 'supported'],
      ['.caf  .amr  .3ga', 'supported'],
      ['.mp4  .mov  .mkv  .avi  .webm  .m4v  .3gp', 'supported'],
      ['.mpg  .mpeg  .vob', 'experimental'],
      ['.ts  .mts  .m2ts', 'experimental'],
      ['.wmv  .asf', 'experimental'],
      ['.sgmca', 'supported'],
      ['.trm  .ftr  .tll', 'experimental'],
      ['.bwf', 'supported'],
      ['.dm', 'experimental'],
      ['.dcr', 'experimental'],
      ['.aes', 'unsupported'],
      ['.ds2', 'unsupported'],
      ['.arf  .wrf', 'unsupported'],
      ['.msv  .dvf', 'unsupported'],
    ])
  })
})
