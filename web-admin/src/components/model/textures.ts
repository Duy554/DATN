import * as THREE from 'three'
import type { OledView } from './lockerSim.ts'

const MONO = '"JetBrains Mono", ui-monospace, Consolas, monospace'

function canvas(width: number, height: number) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ canvas 2D')
  return { c, ctx }
}

function finish(c: HTMLCanvasElement) {
  const texture = new THREE.CanvasTexture(c)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/** Nhãn in trên chip / relay / phím bấm. */
export function labelTexture(
  text: string,
  opts: { bg: string; fg: string; width?: number; height?: number; sub?: string; scale?: number },
): THREE.CanvasTexture {
  const width = opts.width ?? 256
  const height = opts.height ?? 128
  const { c, ctx } = canvas(width, height)
  ctx.fillStyle = opts.bg
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = opts.fg
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const size = Math.round(height * (opts.scale ?? 0.34))
  ctx.font = `bold ${size}px ${MONO}`
  ctx.fillText(text, width / 2, opts.sub ? height * 0.4 : height / 2, width * 0.92)
  if (opts.sub) {
    ctx.font = `${Math.round(height * 0.2)}px ${MONO}`
    ctx.fillText(opts.sub, width / 2, height * 0.74, width * 0.92)
  }
  return finish(c)
}

function seededRandom(seed: number) {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

/**
 * Màn OLED SSD1306 128×64 loại hai màu (dải vàng phía trên, xanh phía dưới) vẽ lên canvas,
 * dùng làm emissiveMap để chữ phát sáng.
 */
export class OledScreen {
  readonly texture: THREE.CanvasTexture
  private readonly ctx: CanvasRenderingContext2D
  private last = ''

  constructor() {
    const { c, ctx } = canvas(256, 128)
    this.ctx = ctx
    this.texture = finish(c)
  }

  draw(view: OledView) {
    const key = `${view.lines.join('|')}#${view.qr ? view.seed : ''}`
    if (key === this.last) return
    this.last = key
    const g = this.ctx
    g.fillStyle = '#000000'
    g.fillRect(0, 0, 256, 128)
    g.textAlign = 'left'
    g.textBaseline = 'top'
    const [first = '', ...rest] = view.lines
    g.fillStyle = '#ffd23f'
    g.font = `bold 24px ${MONO}`
    g.fillText(first, 10, 6, 236)
    g.fillRect(0, 36, 256, 2)
    g.fillStyle = '#7ff3ff'
    g.font = `19px ${MONO}`
    const textWidth = view.qr ? 120 : 236
    rest.forEach((line, i) => g.fillText(line, 10, 48 + i * 28, textWidth))
    if (view.qr) this.drawQr(view.seed ?? 1)
    this.texture.needsUpdate = true
  }

  private drawQr(seed: number) {
    const g = this.ctx
    const size = 21
    const cell = 4
    const x0 = 160
    const y0 = 42
    const rand = seededRandom(seed)
    g.fillStyle = '#7ff3ff'
    const finder = (fx: number, fy: number) => {
      for (let i = 0; i < 7; i++) {
        for (let j = 0; j < 7; j++) {
          const edge = i === 0 || i === 6 || j === 0 || j === 6
          const core = i >= 2 && i <= 4 && j >= 2 && j <= 4
          if (edge || core) g.fillRect(x0 + (fx + i) * cell, y0 + (fy + j) * cell, cell, cell)
        }
      }
    }
    finder(0, 0)
    finder(14, 0)
    finder(0, 14)
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size; j++) {
        const inFinder = (i < 8 && j < 8) || (i > 12 && j < 8) || (i < 8 && j > 12)
        if (!inFinder && rand() > 0.52) g.fillRect(x0 + i * cell, y0 + j * cell, cell, cell)
      }
    }
  }
}
