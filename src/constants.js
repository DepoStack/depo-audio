import FORMAT_CATALOGUE from './formatCatalogue.json'

export const MODES = [
  { id: 'stereo', label: 'Mix to Stereo', desc: 'All channels blended to one stereo file' },
  { id: 'keep', label: 'Keep Original', desc: 'Convert container, preserve channel layout' },
  { id: 'split', label: 'Split Channels', desc: 'One file per channel, named by role' },
]

export const FORMATS_OUT = [
  { id: 'wav', label: 'WAV', desc: 'Lossless PCM — editing' },
  { id: 'mp3', label: 'MP3', desc: '128–320 kbps — scopists / email' },
  { id: 'flac', label: 'FLAC', desc: 'Lossless compressed — archival' },
  { id: 'opus', label: 'Opus', desc: '64 kbps VBR — voice optimized, smallest' },
  { id: 'm4a', label: 'M4A', desc: '128 kbps AAC — Apple devices' },
  {
    id: 'sgmca',
    label: 'SGMCA',
    desc: 'Case CATalyst Direct Audio — Opus, one stream per channel, 48 kHz',
    preview: 'Preview: tested with synthetic files only',
  },
]

// Keep Original to these formats is refused for a source with more than two
// channels: MP3 folds them into stereo, and AAC and Opus code a channel the
// layout calls LFE as a low-pass effects channel (conversion.rs).
export const KEEP_STEREO_ONLY_FORMATS = ['mp3', 'm4a', 'opus']

export const KEEP_STEREO_ONLY_NOTE =
  'Keep Original to this format works only for mono and stereo recordings. A recording with more channels is not converted, because this format would fold channels together or filter one as a bass channel. To keep every channel, choose WAV, FLAC or SGMCA, or use Split Channels.'

// Output formats whose sample rate is fixed by the format itself.
export const FIXED_OUTPUT_RATES = { opus: '48000', sgmca: '48000' }

// "Same as source": each recording keeps its own sample rate. Lossless
// formats only; a lossy encoder accepts a short list of rates.
export const SOURCE_RATE = 'source'
export const SOURCE_RATE_FORMATS = ['wav', 'flac']

/// The sample rate a conversion to `format` will really use, or SOURCE_RATE.
export function effectiveOutputRate(format, rate) {
  if (rate === SOURCE_RATE && !SOURCE_RATE_FORMATS.includes(format)) return FIXED_OUTPUT_RATES[format] ?? '48000'
  return FIXED_OUTPUT_RATES[format] ?? rate
}

// DepoStack is the umbrella brand; DepoAudio is one open-source tool in it.
export const DEPOSTACK_URL = 'https://www.depostack.com'
export const DEPOAUDIO_RELEASES_URL = 'https://github.com/DepoStack/depo-audio/releases'

// Selectable MP3 bitrates (kbps), shown when MP3 output is chosen.
export const MP3_BITRATES = [
  { value: 128, label: '128k', desc: 'Smallest — email' },
  { value: 192, label: '192k', desc: 'Balanced — general use' },
  { value: 320, label: '320k', desc: 'Highest quality' },
]

// Channel/track marks come from the --speaker-N design tokens (per theme), never
// hard-coded hex. CSS paint values: usable as a background, color or SVG fill.
export const CH_COLORS = [1, 2, 3, 4].map(n => `hsl(var(--speaker-${n}))`)

// The Supported formats table. Each row names entries of Rust's format
// catalogue (helpers.rs get_formats, mirrored in formatCatalogue.json, which a
// Rust test keeps equal to it), and its status and extensions come from those
// entries. `only` splits one entry across rows by picking which of its
// extensions a row shows; a test checks that every catalogue extension
// appears in exactly one row.
const FORMAT_TABLE = [
  // Standard formats — play and import directly, convert optionally
  { formats: ['wav'], vendor: 'Standard PCM', ch: 'any', group: 'standard' },
  { formats: ['mp3'], vendor: 'Standard', ch: 'any', group: 'standard' },
  { formats: ['flac'], vendor: 'Standard Lossless', ch: 'any', group: 'standard' },
  { formats: ['m4a'], vendor: 'Apple / Standard AAC', ch: 'any', group: 'standard' },
  { formats: ['ogg'], vendor: 'Standard / Voice-optimized', ch: 'any', group: 'standard' },
  { formats: ['wma', 'aiff'], vendor: 'Windows Media / Apple AIFF', ch: 'any', group: 'standard' },
  { formats: ['caf', 'amr'], vendor: 'Apple Core Audio / Phone recordings', ch: 'any', group: 'standard' },
  { formats: ['video'], vendor: 'Video — audio track extracted', ch: 'any', group: 'standard' },
  // Legacy deposition video; each container is smoke-tested at release (scripts/container-smoke-fixtures.mjs)
  {
    formats: ['legacy-video'],
    only: ['mpg', 'mpeg', 'vob'],
    vendor: 'MPEG / DVD video — audio track extracted',
    ch: 'any',
    note: 'Tested with synthetic files only',
    group: 'standard',
  },
  {
    formats: ['legacy-video'],
    only: ['ts', 'mts', 'm2ts'],
    vendor: 'MPEG-TS / AVCHD video — audio track extracted',
    ch: 'any',
    note: 'Tested with synthetic files only',
    group: 'standard',
  },
  {
    formats: ['legacy-video'],
    only: ['wmv', 'asf'],
    vendor: 'Windows Media video — audio track extracted',
    ch: 'any',
    note: 'Tested with synthetic files only',
    group: 'standard',
  },
  // Court reporting formats — require conversion
  {
    formats: ['sgmca'],
    vendor: 'Stenograph · Case CATalyst',
    ch: '1–16 ch',
    note: 'Multi-session reading and SGMCA output are Preview; tested with synthetic files only',
    group: 'court',
  },
  { formats: ['ftr'], vendor: 'For The Record · FTR Gold', ch: '4–16 ch', group: 'court' },
  { formats: ['bwf'], vendor: 'CourtSmart · Various', ch: 'varies', group: 'court' },
  {
    formats: ['digitalcat'],
    vendor: 'Stenovations · DigitalCAT / SoundSync',
    ch: '—',
    note: 'Reads the audio inside; tested with synthetic files only',
    group: 'court',
  },
  {
    formats: ['dcr'],
    vendor: 'Liberty / BIS Digital',
    ch: '1–16 ch',
    group: 'court',
    note: 'Applies marked redactions; password-protected parts are silent; tested with synthetic files only',
  },
  // Closed formats — recognized, never decoded; export to WAV in the recording software first
  { formats: ['aes'], vendor: 'Eclipse CAT · AudioSync', ch: '—', group: 'export' },
  { formats: ['ds2'], vendor: 'OM System / Olympus · DSS Pro dictation', ch: '—', group: 'export' },
  { formats: ['webex'], vendor: 'Cisco Webex · network recordings', ch: '—', group: 'export' },
  { formats: ['sony-voice'], vendor: 'Sony · IC recorder', ch: '—', group: 'export' },
]

export const FORMAT_ROWS = FORMAT_TABLE.map(({ only, ...row }) => {
  const entries = row.formats.map(key => FORMAT_CATALOGUE.find(entry => entry.key === key))
  const extensions = only ?? entries.flatMap(entry => entry?.extensions ?? [])
  return { ...row, ext: extensions.map(extension => `.${extension}`).join('  '), status: entries[0]?.status }
})
