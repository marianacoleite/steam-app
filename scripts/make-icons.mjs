import { deflateSync } from 'node:zlib'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function crc32(buf) {
  let c = ~0
  for (const byte of buf) {
    c ^= byte
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return ~c >>> 0
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  return Buffer.concat([len, body, crc])
}

function pointInTri(px, py, x1, y1, x2, y2, x3, y3) {
  const d = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3)
  const a = ((y2 - y3) * (px - x3) + (x3 - x2) * (py - y3)) / d
  const b = ((y3 - y1) * (px - x3) + (x1 - x3) * (py - y3)) / d
  const c = 1 - a - b
  return a >= 0 && b >= 0 && c >= 0
}

function png(width, height) {
  const raw = Buffer.alloc((width * 4 + 1) * height)
  const bg = [11, 16, 32, 255]
  const fg = [245, 193, 108, 255]
  const cx = width / 2
  const cy = height / 2
  const s = Math.min(width, height) * 0.22
  const x1 = cx - s * 0.45
  const x2 = x1
  const x3 = cx + s * 0.9
  const y1 = cy - s
  const y2 = cy + s
  const y3 = cy
  for (let y = 0; y < height; y++) {
    const row = y * (width * 4 + 1)
    raw[row] = 0
    for (let x = 0; x < width; x++) {
      const color = pointInTri(x, y, x1, y1, x2, y2, x3, y3) ? fg : bg
      const offset = row + 1 + x * 4
      raw[offset] = color[0]
      raw[offset + 1] = color[1]
      raw[offset + 2] = color[2]
      raw[offset + 3] = color[3]
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}

const icon = png(512, 512)
const banner = png(320, 180)
const files = [
  ['tizen/icon.png', icon],
  ['android/app/src/main/res/drawable/ic_launcher.png', icon],
  ['android/app/src/main/res/drawable/tv_banner.png', banner],
  ['docs/loja/icon.png', icon],
  ['docs/loja/banner.png', banner]
]

for (const [rel, data] of files) {
  const file = path.join(root, rel)
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, data)
}
