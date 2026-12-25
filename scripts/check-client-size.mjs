import { readdirSync, statSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const distDirectory = fileURLToPath(new URL('../dist/', import.meta.url))
const budgets = {
  // Set to 621 KiB for v1.2.0: the measured 608.8 KiB plus about 2% headroom
  // (ceil(608.8 * 1.02)). v1.2.0 adds the Player listening mix and playback
  // keys (the Player and Settings chunks, the global-shortcut plugin and key
  // dispatcher in the app shell, the channel-count worklet and the speaker
  // colors), transcript proofing (the read-only proofing view with its
  // cue-tag tokenizer) and the three-pane Player (pane splitters and saved
  // layout), which together took JavaScript from main's 548.6 KiB to 608.8
  // KiB. Before raising it, the unused common/Tooltip and common/Toggle
  // wrappers and the unused shadcn checkbox, progress, scroll-area,
  // separator, slider and table primitives were removed with their Radix
  // packages; none of them was imported, so the bundle did not shrink. The
  // budget sums every emitted .js file, so lazy-loading would only move bytes
  // between chunks. No duplicate libraries were found, and lucide icons are
  // imported one by one.
  //
  // Raised to 642 KiB when Merge returned to the sidebar for v1.2.0 (#231):
  // the Merge tab's chunk took the measured total to 628.7 KiB, and 642 is
  // ceil(628.7 * 1.02), the same 2% headroom.
  //
  // Raised to 657 KiB for the source-rate, WAV bit depth and separate
  // microphone choices on Convert (#320 to #322). Adding from a link and those
  // choices took the measured total to 643.2 KiB; 657 is ceil(643.2 * 1.02).
  javascript: 657 * 1024,
  // Raised from 64 KiB with the DepoStack brand foundation: the bundled
  // Archivo and Fragment Mono @font-face rules with their size-adjusted fallbacks
  // (src/styles/fonts.css) and the type-role utilities add ~2 KiB over main
  // (59.5 KiB → ~61.3 KiB). 68 KiB keeps the same ~4 KiB of headroom main had. (Archivo was
  // replaced later; the budget did not change.)
  css: 68 * 1024,
}

const emittedFiles = []

function collectFiles(directory) {
  const entries = readdirSync(directory, { withFileTypes: true }).sort((left, right) =>
    left.name.localeCompare(right.name),
  )

  for (const entry of entries) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) collectFiles(path)
    if (entry.isFile()) {
      emittedFiles.push({
        path: relative(distDirectory, path),
        extension: extname(entry.name).toLowerCase(),
        size: statSync(path).size,
      })
    }
  }
}

try {
  collectFiles(distDirectory)
} catch (error) {
  if (error?.code === 'ENOENT') {
    console.error('Client size check failed: dist/ does not exist. Run npm run build first.')
    process.exit(1)
  }
  throw error
}

const assets = {
  javascript: emittedFiles.filter(({ extension }) => extension === '.js' || extension === '.mjs'),
  css: emittedFiles.filter(({ extension }) => extension === '.css'),
}

const formatKiB = bytes => `${(bytes / 1024).toFixed(1)} KiB`
const failures = []

for (const [type, typeFiles] of Object.entries(assets)) {
  if (typeFiles.length === 0) {
    failures.push(`No emitted ${type} files were found in dist/.`)
    continue
  }

  const total = typeFiles.reduce((sum, file) => sum + file.size, 0)
  const budget = budgets[type]
  console.log(`${type}: ${formatKiB(total)} / ${formatKiB(budget)} (${typeFiles.length} files)`)

  if (total > budget) {
    failures.push(`${type} exceeds its budget by ${formatKiB(total - budget)}.`)
  }
}

if (failures.length > 0) {
  console.error('Client size check failed:')
  for (const failure of failures) console.error(`- ${failure}`)
  process.exit(1)
}

console.log('Client size budgets passed.')
