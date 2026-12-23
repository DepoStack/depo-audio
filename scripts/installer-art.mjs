// Draws the four Windows installer pictures in src-tauri/installer.
// Run: node scripts/installer-art.mjs   (needs Playwright with Chromium)
/* global document, Image */
import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { WORDMARKS } from '../src/components/common/wordmarks.js'

const { chromium } = createRequire(import.meta.url)('playwright')
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const font = (await readFile(path.join(root, 'public/fonts/source-serif-4-latin.woff2'))).toString('base64')

const DARK = '#101018'
const GOLD = '#E8A33A'
const PAPER = '#FFFFFF'

const mark = (size, flank) => `
  <svg width="${size}" height="${size}" viewBox="0 0 38 38" fill="none">
    <circle cx="19" cy="19" r="18" stroke="${GOLD}" stroke-opacity=".45" stroke-width="1.5"/>
    <rect x="7" y="22" width="3.5" height="8" rx="1.2" fill="${flank}"/>
    <rect x="12" y="15" width="3.5" height="15" rx="1.2" fill="${GOLD}"/>
    <rect x="17.2" y="8" width="3.6" height="22" rx="1.2" fill="${GOLD}"/>
    <rect x="22.5" y="15" width="3.5" height="15" rx="1.2" fill="${GOLD}"/>
    <rect x="27.5" y="22" width="3.5" height="8" rx="1.2" fill="${flank}"/>
  </svg>`

// The product name, from the app's own drawn letters. 17px type.
const name = `<svg viewBox="${WORDMARKS.DepoAudio.viewBox}" height="${(17 * Number(WORDMARKS.DepoAudio.viewBox.split(' ')[3])) / 100}" fill="currentColor"><path d="${WORDMARKS.DepoAudio.path}"/></svg>`

// Bar heights for four microphone channels. Each row is one channel.
const channels = [0, 1, 2, 3]
  .map(row => {
    const bars = Array.from({ length: 24 }, (_, i) => {
      const h = 4 + Math.round(14 * Math.abs(Math.sin(i * 0.31 + row * 1.7) * Math.cos(i * 0.13 + row)))
      return `<rect x="${i * 6}" y="${row * 25 + 10 - h / 2}" width="3" height="${h}" fill="${row === 1 ? GOLD : '#848489'}"/>`
    })
    return bars.join('')
  })
  .join('')

const panel = height => `
  <div style="width:164px;height:${height}px;background:${DARK};color:${PAPER};padding:18px 11px 0;position:relative">
    <div style="display:flex;align-items:center;gap:7px">${mark(26, '#848489')}${name}</div>
    <p class="head" style="margin-top:26px">Court recordings, opened on your own computer.</p>
    <svg width="142" height="96" style="position:absolute;left:11px;bottom:14px">${channels}</svg>
  </div>`

const pictures = [
  { file: 'sidebar.bmp', width: 164, height: 314, html: panel(314) },
  { file: 'wix-dialog.bmp', width: 493, height: 312, html: panel(312) },
  {
    file: 'header.bmp',
    width: 150,
    height: 57,
    html: `<div style="height:57px;display:flex;align-items:center;justify-content:flex-end;gap:7px;padding-right:10px;color:${DARK}">${mark(26, '#77777C')}${name}</div>`,
  },
  {
    file: 'wix-banner.bmp',
    width: 493,
    height: 58,
    html: `<div style="height:58px;display:flex;align-items:center;justify-content:flex-end;gap:7px;padding-right:14px;color:${DARK}">${mark(26, '#77777C')}${name}</div>`,
  },
]

/** Encodes RGBA pixels as the 24-bit BMP that NSIS and WiX read. */
function toBmp(rgba, width, height) {
  const stride = Math.ceil((width * 3) / 4) * 4
  const out = Buffer.alloc(54 + stride * height)
  out.write('BM', 0)
  out.writeUInt32LE(out.length, 2)
  out.writeUInt32LE(54, 10)
  out.writeUInt32LE(40, 14)
  out.writeInt32LE(width, 18)
  out.writeInt32LE(height, 22)
  out.writeUInt16LE(1, 26)
  out.writeUInt16LE(24, 28)
  out.writeUInt32LE(stride * height, 34)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const from = (y * width + x) * 4
      const to = 54 + (height - 1 - y) * stride + x * 3
      out[to] = rgba[from + 2]
      out[to + 1] = rgba[from + 1]
      out[to + 2] = rgba[from]
    }
  }
  return out
}

const browser = await chromium.launch()
for (const { file, width, height, html } of pictures) {
  const page = await browser.newPage({ viewport: { width, height } })
  await page.setContent(`<style>
    @font-face{font-family:Serif4;src:url(data:font/woff2;base64,${font});font-weight:200 900}
    *{margin:0;box-sizing:border-box} body{background:#fff;font-family:Serif4}
    .head{font-weight:400;letter-spacing:-.01em;font-size:21px;line-height:1.2}
  </style>${html}`)
  await page.evaluate(() => document.fonts.ready)
  const png = (await page.screenshot()).toString('base64')
  const pixels = await page.evaluate(async source => {
    const image = new Image()
    image.src = `data:image/png;base64,${source}`
    await image.decode()
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
    const context = canvas.getContext('2d')
    context.drawImage(image, 0, 0)
    return Array.from(context.getImageData(0, 0, image.width, image.height).data)
  }, png)
  await writeFile(path.join(root, 'src-tauri/installer', file), toBmp(pixels, width, height))
  await page.close()
}
await browser.close()
