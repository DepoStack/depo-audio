import { SOURCE_RATE } from '../constants'
import { fmtSize } from '../utils'

// Past this size a RIFF header's 32-bit size fields overflow. The backend adds
// `-rf64 auto` to a WAV whose own estimate reaches 3.5 GiB (helpers.rs
// wav_rf64_args), so FFmpeg switches such a file to an RF64 header once it
// passes this size. Smaller WAVs keep the plain RIFF header.
export const RIFF_LIMIT_BYTES = 4 * 1024 ** 3

// Approximate WAV output size for one queued file, from the probed duration
// and channel count of the converted audio stream, the sample rate and the bit
// depth. "Same as source" uses the stream's own rate. Headers, and anything
// trim removes, are not counted. Null when a needed fact was not probed.
export function estimateWavOutput(info, { mode, rate, wavBits = 16 }) {
  const index = Number.isInteger(info?.convertedIndex) ? info.convertedIndex : 0
  const sourceChannels = info?.streams?.[index]?.channels
  const duration = info?.durationSecs
  const sampleRate = Number(rate === SOURCE_RATE ? info?.streams?.[index]?.sampleRate : rate)
  if (!(duration > 0) || !(sourceChannels > 0) || !(sampleRate > 0)) return null
  const channelsPerFile = mode === 'stereo' ? 2 : mode === 'split' ? 1 : sourceChannels
  const files = mode === 'split' ? sourceChannels : 1
  const perFileBytes = Math.round(duration * sampleRate * channelsPerFile * (wavBits / 8))
  return { perFileBytes, totalBytes: perFileBytes * files, files }
}

// The queue-wide estimate shown next to the WAV format choice, or '' when no
// queued file could be measured.
export function wavSizeEstimateText(files, audioStreams, { mode, rate, wavBits = 16 }) {
  const estimates = files
    .map(file => estimateWavOutput(audioStreams?.[file.path], { mode, rate, wavBits }))
    .filter(Boolean)
  if (estimates.length === 0) return ''
  const total = estimates.reduce((sum, estimate) => sum + estimate.totalBytes, 0)
  const largest = Math.max(...estimates.map(estimate => estimate.perFileBytes))
  const coverage =
    estimates.length === files.length
      ? files.length === 1
        ? 'for this file'
        : `for these ${files.length} files`
      : `for ${estimates.length} of ${files.length} files; the others could not be measured`
  const rf64 =
    largest > RIFF_LIMIT_BYTES
      ? ' Outputs over 4 GiB are written with an RF64 header, which some older programs cannot open.'
      : ''
  return `Estimated WAV size: about ${fmtSize(total)} ${coverage} (duration × channels × sample rate × ${wavBits / 8} bytes).${rf64}`
}

// The notice for a 16-bit WAV made from a recording that holds more than 16
// bits per sample, or '' when nothing would be cut down. A recording whose
// depth is not known (coded audio has none) is not mentioned.
export function wavDepthNoticeText(files, audioStreams, wavBits) {
  if (wavBits !== 16) return ''
  const deep = files.filter(file => {
    const info = audioStreams?.[file.path]
    return info?.streams?.[info.convertedIndex ?? 0]?.bitsPerSample > 16
  })
  if (deep.length === 0) return ''
  const subject =
    deep.length === 1
      ? `${deep[0].name} has more than 16 bits per sample.`
      : `${deep.length} of these recordings have more than 16 bits per sample.`
  return `${subject} A 16-bit WAV keeps only 16. Choose 24-bit to keep more, or stay with 16-bit for CAT software.`
}
