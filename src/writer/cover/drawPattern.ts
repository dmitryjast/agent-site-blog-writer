import sharp from 'sharp'
import { COVER_SIZE } from './size'

// A cover without a photo and without a paid model: a poster of flat blocks in the colours of
// the site. No words in it: the title stands right above the cover, and one picture serves
// every language. The same seed always gives the same picture, another seed another one.

export type PatternColors = {
  ink: string
  paper: string
  /** A calm background next to the paper */
  soft: string
  /** The main colour of the brand */
  main: string
  /** Used once, in a small block */
  accent: string
}

type Block = { x: number; y: number; w: number; h: number }

const COLUMNS = 15
const ROWS = 10
const CELL = COVER_SIZE.width / COLUMNS
const MIN_SIDE = 2
const LINE = 6

export function drawPattern(seed: number, colors: PatternColors): Promise<Buffer> {
  return sharp(Buffer.from(patternSvg(seed, colors)))
    .png({ palette: true })
    .toBuffer()
}

export function patternSvg(seed: number, colors: PatternColors): string {
  const random = randomFrom(seed)
  const blocks = split({ x: 0, y: 0, w: COLUMNS, h: ROWS }, random).sort(
    (a, b) => b.w * b.h - a.w * a.h,
  )
  const [main, dark, ...rest] = blocks
  const small = rest.pop()

  const drawn = [
    drawBlock(main, colors.main, colors.paper, random),
    drawBlock(dark, colors.ink, colors.paper, random),
    ...rest.map((block, i) =>
      i % 3 === 2
        ? fill(block, colors.soft)
        : drawBlock(block, i % 2 ? colors.soft : colors.paper, colors.ink, random),
    ),
    ...(small ? [fill(small, colors.accent)] : []),
    ...blocks.map((block) => frame(block, colors.ink)),
  ]
  const { width, height } = COVER_SIZE
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${drawn.join('')}</svg>`
}

/** Cuts a block in two until the pieces are small enough */
function split(block: Block, random: () => number, depth = 0): Block[] {
  const { x, y, w, h } = block
  const canCut = { w: w >= MIN_SIDE * 2, h: h >= MIN_SIDE * 2 }
  if ((!canCut.w && !canCut.h) || depth >= 4 || (depth >= 2 && w * h <= 16)) return [block]

  const vertical = canCut.w && (!canCut.h || w >= h)
  const side = vertical ? w : h
  // Uneven cuts: one large piece next to a small one looks like a layout, equal ones like a table
  const cut = Math.min(
    side - MIN_SIDE,
    Math.max(MIN_SIDE, Math.round(side * pick([0.35, 0.4, 0.6, 0.65], random))),
  )
  const [first, second] = vertical
    ? [
        { x, y, w: cut, h },
        { x: x + cut, y, w: w - cut, h },
      ]
    : [
        { x, y, w, h: cut },
        { x, y: y + cut, w, h: h - cut },
      ]
  return [...split(first, random, depth + 1), ...split(second, random, depth + 1)]
}

// ---- What is inside a block

type Motif = (block: Block, color: string) => string

const MOTIFS: Motif[] = [bars, dots, steps, arrow, nested]

function drawBlock(block: Block, background: string, color: string, random: () => number): string {
  return fill(block, background) + pick(MOTIFS, random)(block, color)
}

function fill({ x, y, w, h }: Block, color: string): string {
  return rect(x * CELL, y * CELL, w * CELL, h * CELL, color)
}

function frame({ x, y, w, h }: Block, color: string): string {
  return `<rect x="${x * CELL}" y="${y * CELL}" width="${w * CELL}" height="${h * CELL}" fill="none" stroke="${color}" stroke-width="${LINE}"/>`
}

/** Lines of text, or rows of a table */
function bars({ x, y, w, h }: Block, color: string): string {
  const widths = [1, 0.7, 0.85, 0.45, 0.95, 0.6]
  const step = CELL / 2
  const count = Math.floor((h * CELL - CELL) / step) + 1
  return Array.from({ length: count }, (_, i) =>
    rect(
      x * CELL + CELL / 2,
      y * CELL + CELL / 2 + i * step - 10,
      (w - 1) * CELL * widths[i % widths.length],
      20,
      color,
    ),
  ).join('')
}

function dots({ x, y, w, h }: Block, color: string): string {
  let drawn = ''
  for (let row = 0; row < h * 2 - 1; row++) {
    for (let column = 0; column < w * 2 - 1; column++) {
      drawn += rect(
        x * CELL + (column + 1) * (CELL / 2) - 9,
        y * CELL + (row + 1) * (CELL / 2) - 9,
        18,
        18,
        color,
      )
    }
  }
  return drawn
}

/** A rising chart */
function steps({ x, y, w, h }: Block, color: string): string {
  return Array.from({ length: w }, (_, i) => {
    const height = ((h * CELL - CELL) * (i + 1)) / w
    return rect((x + i) * CELL + 14, (y + h) * CELL - height - 14, CELL - 28, height, color)
  }).join('')
}

/** The arrow of the site's links */
function arrow({ x, y, w, h }: Block, color: string): string {
  const size = Math.min(w, h) * CELL * 0.56
  const left = (x + w / 2) * CELL - size / 2
  const top = (y + h / 2) * CELL - size / 2
  const width = size * 0.17
  const half = width / 2
  return `<path d="M${left + half} ${top + size - half}L${left + size - half} ${top + half}M${left + size * 0.2} ${top + half}H${left + size - half}V${top + size * 0.8}" fill="none" stroke="${color}" stroke-width="${width}"/>`
}

function nested({ x, y, w, h }: Block, color: string): string {
  const side = Math.min(w, h) * CELL
  const centre = { x: (x + w / 2) * CELL, y: (y + h / 2) * CELL }
  const square = (share: number) => {
    const size = side * share
    return `<rect x="${centre.x - size / 2}" y="${centre.y - size / 2}" width="${size}" height="${size}" fill="none" stroke="${color}" stroke-width="${side * 0.06}"/>`
  }
  const core = side * 0.16
  return (
    square(0.68) + square(0.42) + rect(centre.x - core / 2, centre.y - core / 2, core, core, color)
  )
}

function rect(x: number, y: number, w: number, h: number, color: string): string {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>`
}

// ---- Random numbers that repeat for the same seed (mulberry32)

function randomFrom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function pick<T>(items: T[], random: () => number): T {
  return items[Math.floor(random() * items.length)]
}
