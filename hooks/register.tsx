import type { EngineInterface, Register } from 'claude-code'

type Motion = 'rain' | 'fall' | 'rise' | 'drift' | 'twinkle'
type Recipe = {
  name: string
  about: string
  motion: Motion
  glyphs: number[]
  colors: number[]
  head: number
  density: number
  speed: number
  sway: number
  wind: number
}
type Shape = 'ring' | 'burst' | 'column' | 'float'
type Effect = { name: string; about: string; shape: Shape; glyphs: number[]; colors: number[]; size: number; life: number }
type Part = { x: number; y: number; vx: number; vy: number; glyph: number }
type Spark = { shape: Shape; x: number; y: number; age: number; life: number; glyph: number; color: number; size: number; parts: Part[] }
type Stream = { y: number; speed: number; length: number; color: number; glyphs: number[] }
type Particle = { x: number; y: number; vx: number; vy: number; phase: number; sway: number; glyph: number; color: number }

const OFF = 'off'
const DEFAULT_SCENE = 'embers'
const MODELS = ['haiku', 'sonnet', 'opus']
const DEFAULT_MODEL = 'sonnet'
const DIM_STEPS = [0, 0.2, 0.4, 0.6, 0.8]
const PICKER = 'scene-picker'
const SITE = 'site:underlay'
const RASTER_KEY = 'scene'
const DEFAULT_COLOR = 0x01000000
const SPACE = 0x20
const TICK_MS = 66
const BASE_FRAME_MS = 80
const TYPING_PAUSE_MS = 800
const FPS_STEPS = [6, 9, 12, 15]
const DENSITY_STEPS = [0.3, 0.5, 0.75, 1]
const SPEED_STEPS = [0.5, 0.7, 0.85, 1]
const PAINTED_STEPS = [0.04, 0.08, 0.12, 0.16]
const DEFAULT_PERF = { fps: 9, density: 0.5, speed: 0.7, painted: 0.08 }
const MAX_PARTICLES = 120
const MAX_RAIN_SHARE = 1 / 3
const MAX_TRAIL = 20
const MAX_PAINTED_SHARE = 0.08
const MAX_PAINTED = 1200
const MAX_CUSTOM = 40
const MOTIONS: Motion[] = ['rain', 'fall', 'rise', 'drift', 'twinkle']
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
const codes = (text: string) => Array.from(text, c => c.codePointAt(0) ?? SPACE)

const BUILT_IN: Recipe[] = [
  { name: 'matrix', about: 'Phosphor-green katakana rain', motion: 'rain', glyphs: [...range(0xff66, 0xff9d), ...codes('0123456789')], colors: [0x00dc19], head: 0xc8ffc8, density: 0.35, speed: 0.55, sway: 0, wind: 0 },
  { name: 'sakura', about: 'Cherry-blossom petals drifting down', motion: 'fall', glyphs: codes('✿❀✿·'), colors: [0xffb7c5, 0xf8a5c2, 0xe895b0, 0xffd1dc, 0xe8b04a], head: 0, density: 0.35, speed: 0.3, sway: 0.7, wind: 0.25 },
  { name: 'snow', about: 'Quiet winter snowfall', motion: 'fall', glyphs: codes('·•*∗❄'), colors: [0xffffff, 0xdfe9f5, 0xb8c9e0], head: 0, density: 0.5, speed: 0.25, sway: 0.5, wind: -0.1 },
  { name: 'stars', about: 'A twinkling night sky', motion: 'twinkle', glyphs: codes('·✦✧⋆*'), colors: [0xfff6d5, 0xcfd8ff, 0xffffff], head: 0, density: 0.35, speed: 0.4, sway: 0, wind: 0 },
  { name: 'embers', about: 'Warm embers rising from a fire', motion: 'rise', glyphs: codes('·•∙˙'), colors: [0xff8a3d, 0xffb347, 0xff5e3a, 0xffd27a], head: 0, density: 0.35, speed: 0.4, sway: 0.6, wind: 0.05 },
]

const KEYS_OFF = 'off'
const SHAPES: Shape[] = ['ring', 'burst', 'column', 'float']
const MAX_SPARKS = 24
const MAX_CUSTOM_EFFECTS = 20
const BUILT_IN_EFFECTS: Effect[] = [
  { name: 'ripple', about: 'Rings spread out from each keystroke', shape: 'ring', glyphs: codes('·∘○'), colors: [0x7fd4ff, 0x9fe8ff], size: 0.6, life: 0.5 },
  { name: 'sparkle', about: 'A small burst of sparks per key', shape: 'burst', glyphs: codes('✦✧*·'), colors: [0xffe08a, 0xffc6f0, 0xa8e6ff], size: 0.5, life: 0.5 },
  { name: 'piano', about: 'A full-height bar for every key, like a piano roll', shape: 'column', glyphs: codes('│'), colors: [0xff6b6b, 0xffb36b, 0xffe66b, 0x7dff8a, 0x6bd6ff, 0x8a7dff, 0xff7de0], size: 0.3, life: 0.35 },
  { name: 'float', about: 'The character you type drifts up and fades', shape: 'float', glyphs: codes('·'), colors: [0xe6e6e6, 0xc0c0ff], size: 0.5, life: 0.6 },
]

const EMOJI = new Set([
  0x25fd, 0x25fe, 0x2614, 0x2615, ...range(0x2648, 0x2653), 0x267f, 0x2693, 0x26a1, 0x26aa, 0x26ab, 0x26bd, 0x26be,
  0x26c4, 0x26c5, 0x26ce, 0x26d4, 0x26ea, 0x26f2, 0x26f3, 0x26f5, 0x26fa, 0x26fd, 0x2705, 0x270a, 0x270b, 0x2728,
  0x274c, 0x274e, 0x2753, 0x2754, 0x2755, 0x2757, 0x2795, 0x2796, 0x2797, 0x27b0, 0x27bf,
])
const SAFE_RANGES: [number, number][] = [
  [0x21, 0x7e], [0xa1, 0xac], [0xae, 0xff], [0x2b0, 0x2ff], [0x370, 0x3ff], [0x400, 0x4ff], [0x2010, 0x2027],
  [0x2030, 0x205e], [0x2190, 0x21ff], [0x2200, 0x22ff], [0x2500, 0x27bf], [0x2800, 0x28ff], [0xff61, 0xff9f],
]
const isSafe = (cp: number) => !EMOJI.has(cp) && SAFE_RANGES.some(([lo, hi]) => cp >= lo && cp <= hi)

const SYSTEM = `You design ambient animated backgrounds drawn with text characters behind a terminal UI.
Reply with one JSON object only, no prose, no code fence:
{"name": "1-3 word kebab-case name", "about": "one short line", "motion": "rain|fall|rise|drift|twinkle", "glyphs": "string of 2-12 single-width characters", "colors": ["#rrggbb", ...2-6], "head": "#rrggbb", "density": 0-0.5, "speed": 0-0.7, "sway": 0-1, "wind": -1 to 1}
Motions: rain = vertical streams with fading trails (code rain, digital rain, downpour); fall = particles falling (snow, petals, leaves, ash); rise = particles rising (embers, bubbles, sparks); drift = particles floating around (fog, fireflies, dust, plankton); twinkle = fixed points fading in and out (stars, glitter, city lights).
head is the bright leading glyph of a rain stream; other motions ignore it.
Glyphs: only ASCII, Latin-1, Greek, arrows, math symbols, box drawing, blocks, braille, geometric shapes, dingbats such as ✿ ❀ ✦ ✧ ❄ ★ ☆ · • ∗ ⋆, or half-width katakana. Never emoji, never wide CJK characters.
It sits behind text, so keep it subtle: density mostly under 0.6, colors that read on a dark terminal.`

const EFFECT_SYSTEM = `You design small keystroke effects drawn with text characters in a terminal: one plays each time the person types a key.
Reply with one JSON object only, no prose, no code fence:
{"name": "1-3 word kebab-case name", "about": "one short line", "shape": "ring|burst|column|float", "glyphs": "string of 1-8 single-width characters", "colors": ["#rrggbb", ...1-6], "size": 0-1, "life": 0-1}
Shapes: ring = rings spreading out from the key; burst = sparks flying out from the key; column = a full-height bar for each key, like a piano roll or equalizer; float = the typed character drifting up and fading (glyphs are only a fallback).
Glyphs: only ASCII, Latin-1, Greek, arrows, math symbols, box drawing, blocks, braille, geometric shapes, dingbats such as ✦ ✧ ❄ ★ ☆ ♥ · • ∗ ⋆, or half-width katakana. Never emoji, never wide CJK characters.
size is how far it spreads, life how long it lasts. Keep it light: it plays on every key.`

let chosen = DEFAULT_SCENE
let designModel = DEFAULT_MODEL
let dim = 0
let pauseOnType = true
let notice = ''
let busy = ''
let armedDelete = ''
let rev = 0
let preview: string | undefined
let custom: Recipe[] = []
let columns = 0
let rows = 0
let builtFor = ''
let streams: (Stream | null)[] = []
let particles: Particle[] = []
let ticks = 0
let keyEffect = KEYS_OFF
let customEffects: Effect[] = []
let sparks: Spark[] = []
let sparksShown = false
let wobble = 0
let frameScale = 110 / BASE_FRAME_MS
let lastFrame = 0
let perf = { ...DEFAULT_PERF }
let showAdvanced = false
let lastEdit = 0
let buffer = new Uint32Array(0)
let blank = new Uint32Array(0)

const rand = (min: number, max: number) => min + Math.random() * (max - min)
const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)] as T
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const all = () => [...BUILT_IN, ...custom]
const find = (name: string) => all().find(r => r.name === name)
const activeName = () => preview ?? chosen
const activeRecipe = () => (activeName() === OFF ? undefined : (find(activeName()) ?? find(DEFAULT_SCENE)))
const allEffects = () => [...BUILT_IN_EFFECTS, ...customEffects]
const findEffect = (name: string) => allEffects().find(fx => fx.name === name)
const sceneKey = (r: Recipe | undefined, width: number, height: number) => `${r?.name ?? 'none'}:${width}x${height}`
const pace = (r: Recipe) => 0.3 + 1.4 * Math.min(r.speed, perf.speed)
const density = (r: Recipe) => Math.min(r.density, perf.density)
const densityRatio = () => perf.density / DEFAULT_PERF.density
const rainShare = () => Math.min(0.66, MAX_RAIN_SHARE * densityRatio())
const particleCap = () => Math.round(MAX_PARTICLES * densityRatio())

function scale(color: number, f: number): number {
  const k = clamp(f, 0, 1)
  return (Math.round(((color >> 16) & 255) * k) << 16) | (Math.round(((color >> 8) & 255) * k) << 8) | Math.round((color & 255) * k)
}

const nearestStep = (n: number) => DIM_STEPS.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a))
const percent = (n: number) => `${Math.round(n * 100)}%`
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

function tint(color: number): number {
  return dim > 0 ? scale(color, 1 - dim) : color
}

function newStream(r: Recipe, fromTop: boolean): Stream {
  return {
    y: fromTop ? -rand(0, rows * 0.5) : rand(-rows, rows),
    speed: rand(0.35, 1.0) * pace(r),
    length: Math.floor(rand(5, clamp(rows * 0.55, 8, MAX_TRAIL))),
    color: pick(r.colors),
    glyphs: Array.from({ length: rows }, () => pick(r.glyphs)),
  }
}

function newParticle(r: Recipe, anywhere: boolean): Particle {
  const p = pace(r)
  const y =
    anywhere || r.motion === 'drift' || r.motion === 'twinkle'
      ? rand(0, rows)
      : r.motion === 'rise'
        ? rows + rand(0, rows * 0.3)
        : -rand(1, rows * 0.3)
  const vy = r.motion === 'fall' ? rand(0.08, 0.22) * p : r.motion === 'rise' ? -rand(0.08, 0.22) * p : r.motion === 'drift' ? rand(-0.03, 0.03) * p : 0
  const vx = r.motion === 'twinkle' ? 0 : r.wind * 0.15 * p + (r.motion === 'drift' ? rand(-0.1, 0.1) * p : 0)
  return { x: rand(0, columns), y, vx, vy, phase: rand(0, Math.PI * 2), sway: rand(0.3, 1) * r.sway * 2, glyph: pick(r.glyphs), color: pick(r.colors) }
}

function build(r: Recipe | undefined, width: number, height: number) {
  columns = width
  rows = height
  builtFor = sceneKey(r, width, height)
  if (!r) {
    streams = []
    particles = []
    return
  }
  streams = r.motion === 'rain' ? Array.from({ length: columns }, () => (Math.random() < Math.min(rainShare(), 0.1 + 0.45 * density(r)) ? newStream(r, false) : null)) : []
  const count = r.motion === 'rain' ? 0 : clamp(Math.round(columns * rows * (0.002 + 0.012 * density(r))), 4, particleCap())
  particles = Array.from({ length: count }, () => newParticle(r, true))
}

function step(r: Recipe) {
  ticks++
  wobble += 0.07 * frameScale
  if (r.motion === 'rain') {
    let active = streams.reduce((n, s) => (s ? n + 1 : n), 0)
    for (let x = 0; x < columns; x++) {
      const s = streams[x]
      if (!s) {
        if (active < columns * rainShare() && Math.random() < 0.002 + 0.006 * density(r)) {
          streams[x] = newStream(r, true)
          active++
        }
        continue
      }
      s.y += s.speed * frameScale
      if (Math.random() < 0.08) s.glyphs[Math.floor(Math.random() * rows)] = pick(r.glyphs)
      if (s.y - s.length > rows) streams[x] = Math.random() < 0.6 ? newStream(r, true) : null
    }
    return
  }
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i]
    if (!p) continue
    if (r.motion === 'twinkle') {
      p.phase += 0.08 * pace(r) * frameScale
      if (Math.random() < 0.004) particles[i] = newParticle(r, true)
      continue
    }
    p.x += p.vx * frameScale
    p.y += p.vy * frameScale
    const gone = p.x < -3 || p.x > columns + 3 || (r.motion === 'rise' ? p.y < -1 : p.y >= rows) || (r.motion === 'drift' && (p.y < -1 || p.y >= rows))
    if (gone) particles[i] = newParticle(r, r.motion === 'drift')
  }
}

function spawn(text: string, start: number, inputText: string, key: string | undefined) {
  const fx = findEffect(keyEffect)
  if (!fx || columns === 0 || rows === 0) return
  const position = start + inputText.length
  const column = position - (text.lastIndexOf('\n', Math.max(0, start - 1)) + 1)
  const typed = inputText.slice(-1) || key || ''
  const code = typed.codePointAt(0) ?? Math.floor(Math.random() * 97)
  const x = clamp(2 + (Math.max(0, column) % Math.max(1, columns - 4)), 0, columns - 1)
  const y = clamp(Math.round(rows * 0.72), 0, rows - 1)
  const life = 6 + fx.life * 18
  const color = fx.shape === 'column' ? (fx.colors[code % fx.colors.length] ?? 0xffffff) : pick(fx.colors)
  const spark: Spark = { shape: fx.shape, x, y, age: 0, life, glyph: pick(fx.glyphs), color, size: fx.size, parts: [] }
  if (fx.shape === 'column') spark.x = (code * 7 + 3) % columns
  if (fx.shape === 'float') spark.glyph = isSafe(code) ? code : pick(fx.glyphs)
  if (fx.shape === 'burst') {
    const count = Math.round(5 + fx.size * 9)
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5
      const speed = 0.4 + Math.random() * (0.4 + fx.size)
      spark.parts.push({ x, y, vx: Math.cos(angle) * speed * 2, vy: Math.sin(angle) * speed, glyph: pick(fx.glyphs) })
    }
  }
  sparks.push(spark)
  if (sparks.length > MAX_SPARKS) sparks.splice(0, sparks.length - MAX_SPARKS)
}

function stepEffects() {
  for (const spark of sparks) {
    spark.age += frameScale
    for (const part of spark.parts) {
      part.x += part.vx * frameScale
      part.y += part.vy * frameScale
      part.vy += 0.03 * frameScale
    }
  }
  sparks = sparks.filter(spark => spark.age < spark.life)
}

function drawEffects(put: (x: number, y: number, glyph: number, color: number) => void) {
  for (const spark of sparks) {
    const t = clamp(spark.age / spark.life, 0, 1)
    const color = scale(spark.color, 1 - t * 0.85)
    if (spark.shape === 'ring') {
      const radius = 1 + t * (3 + spark.size * 12)
      const steps = Math.max(12, Math.round(radius * 6))
      for (let i = 0; i < steps; i++) {
        const angle = (i / steps) * Math.PI * 2
        put(Math.round(spark.x + Math.cos(angle) * radius * 2), Math.round(spark.y + Math.sin(angle) * radius), spark.glyph, color)
      }
    } else if (spark.shape === 'burst') {
      for (const part of spark.parts) put(Math.round(part.x), Math.round(part.y), part.glyph, color)
    } else if (spark.shape === 'column') {
      const width = 1 + Math.round(spark.size * 2)
      for (let dx = 0; dx < width; dx++) for (let y = 0; y < rows; y++) put(spark.x + dx, y, spark.glyph, color)
    } else {
      put(spark.x, Math.round(spark.y - t * (3 + spark.size * 10)), spark.glyph, color)
    }
  }
}

function frame(r: Recipe | undefined): string {
  if (buffer.length !== columns * rows * 3) {
    buffer = new Uint32Array(columns * rows * 3)
    blank = new Uint32Array(columns * rows * 3)
    for (let i = 0; i < blank.length; i += 3) {
      blank[i] = SPACE
      blank[i + 1] = DEFAULT_COLOR
      blank[i + 2] = DEFAULT_COLOR
    }
  }
  const words = buffer
  words.set(blank)
  const limit = Math.min(Math.round(MAX_PAINTED * (perf.painted / DEFAULT_PERF.painted)), Math.floor(columns * rows * perf.painted))
  let painted = 0
  const put = (x: number, y: number, glyph: number, color: number) => {
    if (x < 0 || y < 0 || x >= columns || y >= rows || painted >= limit) return
    painted++
    const i = (y * columns + x) * 3
    words[i] = glyph
    words[i + 1] = tint(color)
  }

  drawEffects(put)
  if (r?.motion === 'rain') {
    for (let x = 0; x < columns; x++) {
      const s = streams[x]
      if (!s) continue
      const head = Math.floor(s.y)
      for (let k = 0; k < s.length; k++) {
        const y = head - k
        if (y < 0 || y >= rows) continue
        put(x, y, s.glyphs[y] ?? SPACE, k === 0 ? r.head : scale(s.color, 0.15 + 0.85 * (1 - k / s.length)))
      }
    }
  } else if (r) {
    for (const p of particles) {
      if (r.motion === 'twinkle') {
        const bright = (Math.sin(p.phase) + 1) / 2
        if (bright > 0.35) put(Math.round(p.x), Math.floor(p.y), p.glyph, scale(p.color, bright))
        continue
      }
      put(Math.round(p.x + Math.sin(p.phase + wobble) * p.sway), Math.floor(p.y), p.glyph, p.color)
    }
  }

  const bytes = new Uint8Array(words.buffer)
  const native = (bytes as Uint8Array & { toBase64?: () => string }).toBase64
  return typeof native === 'function' ? native.call(bytes) : base64(bytes)
}

function base64(bytes: Uint8Array): string {
  const at = (j: number) => bytes[j] ?? 0
  const ch = (n: number) => B64.charAt(n & 63)
  let out = ''
  let i = 0
  for (; i + 2 < bytes.length; i += 3) {
    const n = (at(i) << 16) | (at(i + 1) << 8) | at(i + 2)
    out += ch(n >> 18) + ch(n >> 12) + ch(n >> 6) + ch(n)
  }
  const rest = bytes.length - i
  if (rest === 1) {
    const n = at(i) << 16
    out += ch(n >> 18) + ch(n >> 12) + '=='
  } else if (rest === 2) {
    const n = (at(i) << 16) | (at(i + 1) << 8)
    out += ch(n >> 18) + ch(n >> 12) + ch(n >> 6) + '='
  }
  return out
}

const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
const hex = (v: unknown): number | undefined => {
  if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 0xffffff) return v
  const m = typeof v === 'string' ? /^#?([0-9a-f]{6})$/i.exec(v.trim()) : null
  return m?.[1] ? parseInt(m[1], 16) : undefined
}
const slug = (v: unknown) =>
  (typeof v === 'string' ? v : '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24)

function toRecipe(raw: unknown, taken: Set<string>): Recipe | string {
  if (!raw || typeof raw !== 'object') return 'the reply held no recipe'
  const r = raw as Record<string, unknown>
  const glyphSource = Array.isArray(r.glyphs) ? r.glyphs : typeof r.glyphs === 'string' ? codes(r.glyphs) : []
  const glyphs = glyphSource.filter((g): g is number => typeof g === 'number' && isSafe(g)).slice(0, 64)
  if (glyphs.length === 0) return 'none of its characters are safe to draw'
  const colors = (Array.isArray(r.colors) ? r.colors : []).map(hex).filter((c): c is number => c !== undefined).slice(0, 8)
  if (colors.length === 0) return 'it named no usable colors'
  const base = slug(r.name) || 'scene'
  let name = base
  for (let n = 2; taken.has(name) || name === OFF; n++) name = `${base}-${n}`
  return {
    name,
    about: (typeof r.about === 'string' ? r.about : '').replace(/\s+/g, ' ').trim().slice(0, 80),
    motion: MOTIONS.includes(r.motion as Motion) ? (r.motion as Motion) : 'fall',
    glyphs,
    colors,
    head: hex(r.head) ?? 0xffffff,
    density: clamp(num(r.density, 0.4), 0.05, 1),
    speed: clamp(num(r.speed, 0.4), 0, 1),
    sway: clamp(num(r.sway, 0.3), 0, 1),
    wind: clamp(num(r.wind, 0), -1, 1),
  }
}

function restart() {
  builtFor = ''
}

async function choose($: EngineInterface, name: string) {
  chosen = name
  preview = undefined
  armedDelete = ''
  restart()
  await $.store.set('scene', name)
  $.ui.invalidate('ui.render')
}

const isBuiltIn = (name: string) => BUILT_IN.some(r => r.name === name)
const toHex = (color: number) => `#${color.toString(16).padStart(6, '0')}`

function toDesign(r: Recipe) {
  return {
    name: r.name,
    about: r.about,
    motion: r.motion,
    glyphs: String.fromCodePoint(...r.glyphs.slice(0, 12)),
    colors: r.colors.map(toHex),
    head: toHex(r.head),
    density: r.density,
    speed: r.speed,
    sway: r.sway,
    wind: r.wind,
  }
}

async function ask($: EngineInterface, prompt: string, system = SYSTEM): Promise<{ raw?: unknown; error?: string }> {
  $.ui.status(`ambient-scenes: designing with ${designModel}...`)
  try {
    const reply = await $.model.complete({ model: designModel, system, prompt, maxTokens: 600, timeoutMs: 60000 })
    if (!reply.isAnswered) return { error: `the ${designModel} request did not answer (${reply.reason})` }
    const json = /\{[\s\S]*\}/.exec(reply.text)?.[0]
    try {
      return { raw: json ? JSON.parse(json) : undefined }
    } catch {
      return { raw: undefined }
    }
  } catch (err) {
    return { error: `the ${designModel} request was refused (${err instanceof Error ? err.message : String(err)})` }
  } finally {
    $.ui.status(undefined)
  }
}

async function save($: EngineInterface, list: Recipe[]) {
  custom = list.slice(-MAX_CUSTOM)
  await $.store.set('custom', custom)
}

async function create($: EngineInterface, vibe: string): Promise<string> {
  const { raw, error } = await ask($, `The vibe: ${vibe}`)
  if (error) return `Could not design a scene: ${error}. Try again.`
  const recipe = toRecipe(raw, new Set(all().map(r => r.name)))
  if (typeof recipe === 'string') return `Could not use the design: ${recipe}. Try describing it differently.`
  await save($, [...custom, recipe])
  await choose($, recipe.name)
  return `Created scene "${recipe.name}"${recipe.about ? `: ${recipe.about}` : ''}. /scene edit ${recipe.name} <change> updates it; /scene delete ${recipe.name} removes it.`
}

async function edit($: EngineInterface, name: string, change: string): Promise<string> {
  const current = find(name)
  if (!current) return `No scene named "${name}".`
  const { raw, error } = await ask(
    $,
    `Here is an existing scene:\n${JSON.stringify(toDesign(current))}\nChange it like this: ${change}\nReply with the whole updated scene as one JSON object, keeping everything the change does not mention.`,
  )
  if (error) return `Could not update "${name}": ${error}. Try again.`
  if (!raw || typeof raw !== 'object') return `Could not use the update for "${name}". Try describing the change differently.`
  if (isBuiltIn(name)) {
    const copy = toRecipe(raw, new Set(all().map(r => r.name)))
    if (typeof copy === 'string') return `Could not use the update: ${copy}. Try describing the change differently.`
    await save($, [...custom, copy])
    await choose($, copy.name)
    return `"${name}" is built in, so the change was saved as a new scene "${copy.name}". /scene rename ${copy.name} <new name> renames it.`
  }
  const updated = toRecipe({ ...(raw as Record<string, unknown>), name }, new Set(all().map(r => r.name).filter(n => n !== name)))
  if (typeof updated === 'string') return `Could not use the update: ${updated}. Try describing the change differently.`
  await save($, custom.map(r => (r.name === name ? updated : r)))
  await choose($, name)
  return `Updated scene "${name}"${updated.about ? `: ${updated.about}` : ''}.`
}

async function rename($: EngineInterface, from: string, to: string): Promise<string> {
  if (isBuiltIn(from)) return `"${from}" is built in and can't be renamed. /scene edit ${from} <change> saves a copy you can rename.`
  if (!custom.some(r => r.name === from)) return `No scene named "${from}".`
  const next = slug(to)
  if (!next) return `"${to}" is not a usable name. Use letters, digits and hyphens.`
  if (next === from) return `"${from}" already has that name.`
  if (next === OFF || find(next)) return `A scene named "${next}" already exists.`
  await save($, custom.map(r => (r.name === from ? { ...r, name: next } : r)))
  if (chosen === from) await choose($, next)
  else $.ui.invalidate('ui.render')
  return `Renamed "${from}" to "${next}".`
}

async function setDim($: EngineInterface, level: number): Promise<string> {
  dim = nearestStep(clamp(level, 0, 0.8))
  await $.store.set('dim', dim)
  $.ui.invalidate('ui.render')
  return dim > 0 ? `Black overlay ${percent(dim)}.` : 'Black overlay off.'
}

const cycleDim = ($: EngineInterface) => setDim($, DIM_STEPS[(DIM_STEPS.indexOf(dim) + 1) % DIM_STEPS.length] ?? 0)

async function overlayCommand($: EngineInterface, first: string | undefined, second: string | undefined): Promise<string> {
  const usage = '/scene overlay 0|20|40|60|80 or /scene overlay off'
  if (!first) return `Black overlay ${dim > 0 ? percent(dim) : 'off'}. ${usage}.`
  const word = first.toLowerCase()
  if (word === 'white') return `Only a black overlay is available. ${usage}.`
  const value = word === 'black' ? second : second ? undefined : word
  if (value === undefined) return `Use ${usage}.`
  const cleaned = value.toLowerCase().replace(/%$/, '')
  const n = cleaned === 'off' ? 0 : Number(cleaned)
  const level = n > 1 ? n / 100 : n
  if (!Number.isFinite(level) || !DIM_STEPS.some(step => Math.abs(step - level) < 1e-9)) return `The overlay goes in steps: 0, 20, 40, 60 or 80. ${usage}.`
  return setDim($, level)
}

async function setPause($: EngineInterface, on: boolean): Promise<string> {
  pauseOnType = on
  await $.store.set('pauseOnType', on)
  $.ui.invalidate('ui.render')
  return `Pause while typing ${on ? 'on' : 'off'}.`
}

async function pauseCommand($: EngineInterface, value: string | undefined): Promise<string> {
  if (!value) return `Pause while typing is ${pauseOnType ? 'on' : 'off'}. /scene pause on|off.`
  const word = value.toLowerCase()
  if (word !== 'on' && word !== 'off') return 'Use /scene pause on or /scene pause off.'
  return setPause($, word === 'on')
}

async function remove($: EngineInterface, name: string): Promise<string> {
  if (isBuiltIn(name)) return `"${name}" is built in and can't be deleted.`
  if (!custom.some(r => r.name === name)) return `No scene named "${name}".`
  await save($, custom.filter(r => r.name !== name))
  if (preview === name) preview = undefined
  if (chosen === name) await choose($, DEFAULT_SCENE)
  else $.ui.invalidate('ui.render')
  return `Deleted scene "${name}".`
}

async function act($: EngineInterface, label: string, work: () => Promise<string>) {
  busy = label
  notice = ''
  $.ui.invalidate('ui.render')
  try {
    notice = await work()
  } finally {
    busy = ''
    $.ui.invalidate('ui.render')
  }
}

function toEffect(raw: unknown, taken: Set<string>): Effect | string {
  if (!raw || typeof raw !== 'object') return 'the reply held no effect'
  const r = raw as Record<string, unknown>
  const glyphSource = Array.isArray(r.glyphs) ? r.glyphs : typeof r.glyphs === 'string' ? codes(r.glyphs) : []
  const glyphs = glyphSource.filter((g): g is number => typeof g === 'number' && isSafe(g)).slice(0, 16)
  const colors = (Array.isArray(r.colors) ? r.colors : []).map(hex).filter((c): c is number => c !== undefined).slice(0, 8)
  if (colors.length === 0) return 'it named no usable colors'
  const base = slug(r.name) || 'effect'
  let name = base
  for (let n = 2; taken.has(name) || name === KEYS_OFF; n++) name = `${base}-${n}`
  return {
    name,
    about: (typeof r.about === 'string' ? r.about : '').replace(/\s+/g, ' ').trim().slice(0, 80),
    shape: SHAPES.includes(r.shape as Shape) ? (r.shape as Shape) : 'burst',
    glyphs: glyphs.length > 0 ? glyphs : codes('·'),
    colors,
    size: clamp(num(r.size, 0.5), 0, 1),
    life: clamp(num(r.life, 0.5), 0, 1),
  }
}

async function setKeyEffect($: EngineInterface, name: string): Promise<string> {
  keyEffect = name
  sparks = []
  await $.store.set('keyEffect', name)
  $.ui.invalidate('ui.render')
  return name === KEYS_OFF ? 'Keystroke effect off.' : `Keystroke effect: ${name}. Type in the prompt to see it.`
}

const cycleKeyEffect = ($: EngineInterface) => {
  const names = [KEYS_OFF, ...allEffects().map(fx => fx.name)]
  return setKeyEffect($, names[(names.indexOf(keyEffect) + 1) % names.length] ?? KEYS_OFF)
}

async function createEffect($: EngineInterface, vibe: string): Promise<string> {
  const { raw, error } = await ask($, `The keystroke effect: ${vibe}`, EFFECT_SYSTEM)
  if (error) return `Could not design an effect: ${error}. Try again.`
  const fx = toEffect(raw, new Set(allEffects().map(e => e.name)))
  if (typeof fx === 'string') return `Could not use the design: ${fx}. Try describing it differently.`
  customEffects = [...customEffects, fx].slice(-MAX_CUSTOM_EFFECTS)
  await $.store.set('effects', customEffects)
  await setKeyEffect($, fx.name)
  return `Created keystroke effect "${fx.name}"${fx.about ? `: ${fx.about}` : ''}. Type in the prompt to see it.`
}

async function removeEffect($: EngineInterface, name: string): Promise<string> {
  if (BUILT_IN_EFFECTS.some(fx => fx.name === name)) return `"${name}" is built in and can't be deleted.`
  if (!customEffects.some(fx => fx.name === name)) return `No keystroke effect named "${name}".`
  customEffects = customEffects.filter(fx => fx.name !== name)
  await $.store.set('effects', customEffects)
  if (keyEffect === name) await setKeyEffect($, KEYS_OFF)
  else $.ui.invalidate('ui.render')
  return `Deleted keystroke effect "${name}".`
}

async function keysCommand($: EngineInterface, value: string | undefined): Promise<string> {
  const list = `Effects: ${[KEYS_OFF, ...allEffects().map(fx => fx.name)].join(', ')}.`
  if (!value) return `Keystroke effect: ${keyEffect}. ${list} /scene keys <name|off> or /scene keys <describe one>.`
  const word = value.trim().toLowerCase()
  const removal = /^(?:delete|remove|rm)\s+(\S+)$/.exec(word)
  if (removal?.[1]) return removeEffect($, removal[1])
  if (word === KEYS_OFF || findEffect(word)) return setKeyEffect($, word)
  return createEffect($, value.trim())
}

const isHeavier = (key: keyof typeof DEFAULT_PERF) => perf[key] > DEFAULT_PERF[key] + 1e-9
const anyHeavier = () => (Object.keys(DEFAULT_PERF) as (keyof typeof DEFAULT_PERF)[]).some(isHeavier)
const nextStep = (steps: number[], value: number) => steps[(steps.findIndex(v => Math.abs(v - value) < 1e-9) + 1) % steps.length] ?? steps[0] ?? value
const snapTo = (steps: number[], value: unknown, fallback: number) =>
  typeof value === 'number' ? steps.reduce((a, b) => (Math.abs(b - value) < Math.abs(a - value) ? b : a)) : fallback
const describePerf = () =>
  `Limits: ${perf.fps} fps, density ${perf.density}, speed ${perf.speed}, painted ${percent(perf.painted)} of the window${anyHeavier() ? ' (above the defaults: Terminal will work harder)' : ' (defaults)'}.`

async function setPerf($: EngineInterface, change: Partial<typeof DEFAULT_PERF>): Promise<string> {
  perf = { ...perf, ...change }
  await $.store.set('perf', perf)
  restart()
  $.ui.invalidate('ui.render')
  return describePerf()
}

const cycleModel = ($: EngineInterface) => setModel($, MODELS[(MODELS.indexOf(designModel) + 1) % MODELS.length])

async function setModel($: EngineInterface, wanted: string | undefined): Promise<string> {
  if (!wanted) return `Scenes are designed with ${designModel}. /scene model ${MODELS.join(' | ')} switches it.`
  const model = wanted.toLowerCase()
  if (!MODELS.includes(model)) return `Unknown model "${wanted}". Use one of: ${MODELS.join(', ')}.`
  designModel = model
  await $.store.set('model', model)
  $.ui.invalidate('ui.render')
  return `Scenes will be designed with ${model}.`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const savedCustom = await $.store.get('custom')
    const taken = new Set(BUILT_IN.map(r => r.name))
    custom = []
    for (const raw of Array.isArray(savedCustom) ? savedCustom : []) {
      const recipe = toRecipe(raw, taken)
      if (typeof recipe === 'string') continue
      taken.add(recipe.name)
      custom.push(recipe)
    }
    const savedDim = await $.store.get('dim')
    if (typeof savedDim === 'number') dim = nearestStep(clamp(savedDim, 0, 0.8))
    else {
      const legacy = await $.store.get('overlay')
      if (legacy && typeof legacy === 'object') {
        const { color, opacity } = legacy as { color?: unknown; opacity?: unknown }
        if ((color === 'black' || color === 'white') && typeof opacity === 'number') dim = nearestStep(opacity)
      }
    }
    const savedPerf = await $.store.get('perf')
    if (savedPerf && typeof savedPerf === 'object') {
      const raw = savedPerf as Record<string, unknown>
      perf = {
        fps: snapTo(FPS_STEPS, raw.fps, DEFAULT_PERF.fps),
        density: snapTo(DENSITY_STEPS, raw.density, DEFAULT_PERF.density),
        speed: snapTo(SPEED_STEPS, raw.speed, DEFAULT_PERF.speed),
        painted: snapTo(PAINTED_STEPS, raw.painted, DEFAULT_PERF.painted),
      }
    }
    const savedEffects = await $.store.get('effects')
    const takenEffects = new Set(BUILT_IN_EFFECTS.map(fx => fx.name))
    customEffects = []
    for (const raw of Array.isArray(savedEffects) ? savedEffects : []) {
      const fx = toEffect(raw, takenEffects)
      if (typeof fx === 'string') continue
      takenEffects.add(fx.name)
      customEffects.push(fx)
    }
    const savedKeys = await $.store.get('keyEffect')
    if (typeof savedKeys === 'string' && (savedKeys === KEYS_OFF || findEffect(savedKeys))) keyEffect = savedKeys
    const savedPause = await $.store.get('pauseOnType')
    if (typeof savedPause === 'boolean') pauseOnType = savedPause
    const savedModel = await $.store.get('model')
    if (typeof savedModel === 'string' && MODELS.includes(savedModel)) designModel = savedModel
    const saved = await $.store.get('scene')
    if (typeof saved === 'string' && (saved === OFF || find(saved))) chosen = saved
    restart()
    $.ui.invalidate('ui.render')

    await $.command.register({
      name: 'scene',
      description: 'Animated background and keystroke effects: /scene opens the menu; /scene <name|off|vibe>, keys, edit, rename, delete, model, overlay, pause, perf',
    })
    $.clock.every(TICK_MS, async () => {
      const r = activeRecipe()
      if ((!r && keyEffect === KEYS_OFF && !sparksShown) || columns === 0) return
      const now = Date.now()
      const typing = pauseOnType && now - lastEdit < TYPING_PAUSE_MS
      if ((typing || !r) && sparks.length === 0 && !sparksShown) return
      if (builtFor !== sceneKey(r, columns, rows)) {
        $.ui.invalidate('ui.render')
        return
      }
      if (lastFrame && now - lastFrame < 1000 / perf.fps - 8) return
      frameScale = lastFrame ? Math.min(3, (now - lastFrame) / BASE_FRAME_MS) : 110 / BASE_FRAME_MS
      lastFrame = now
      if (r && !typing) step(r)
      stepEffects()
      sparksShown = sparks.length > 0
      await $.ui.blit({ requestId: SITE, key: RASTER_KEY, columns, rows, cells: frame(r) }).catch(() => undefined)
    })

    return next(e)
  })

  on('prompt.edit', ($, e, next) => {
    lastEdit = Date.now()
    if (keyEffect !== KEYS_OFF) spawn(e.text, e.start, e.inputText, e.key?.key)
    return next(e)
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'scene' }, async ($, e) => {
    const arg = e.args.trim()
    const lower = arg.toLowerCase()

    if (!arg) {
      const opened = await $.ui.open({ id: PICKER, title: 'Scenes', focus: true, closeOnEscape: true, rows: Math.min(all().length + (showAdvanced ? 40 : 30), 56) })
      return { text: opened.isPlaced ? 'Scene menu open: arrows move and preview, Enter chooses or changes, Esc closes.' : 'The scene picker could not open here.' }
    }

    if (lower === OFF || find(lower)) {
      await choose($, lower)
      return { text: lower === OFF ? 'Background scene off.' : `Background scene: ${lower}.` }
    }

    const overlayCommandMatch = /^overlay(?:\s+(\S+))?(?:\s+(\S+))?$/i.exec(arg)
    if (overlayCommandMatch) return { text: await overlayCommand($, overlayCommandMatch[1], overlayCommandMatch[2]) }

    const keysMatch = /^(?:keys|effect|effects|keystroke)(?:\s+([\s\S]+))?$/i.exec(arg)
    if (keysMatch) return { text: await keysCommand($, keysMatch[1]) }

    const perfMatch = /^(?:perf|limits|advanced)(?:\s+(\S+))?$/i.exec(arg)
    if (perfMatch) {
      if (perfMatch[1]?.toLowerCase() === 'reset') return { text: await setPerf($, { ...DEFAULT_PERF }) }
      return { text: `${describePerf()} Change them in /scene > Settings > Advanced, or /scene perf reset.` }
    }

    const pauseMatch = /^pause(?:\s+(\S+))?$/i.exec(arg)
    if (pauseMatch) return { text: await pauseCommand($, pauseMatch[1]) }

    const modelCommand = /^model(?:\s+(\S+))?$/i.exec(arg)
    if (modelCommand) return { text: await setModel($, modelCommand[1]) }

    const editCommand = /^(?:edit|update|tweak)\s+(\S+)(?:\s+([\s\S]+))?$/i.exec(arg)
    if (editCommand?.[1]) {
      const name = editCommand[1].toLowerCase()
      if (!editCommand[2]?.trim()) return { text: `Say what to change: /scene edit ${name} <change>, for example "slower and in blue".` }
      return { text: await edit($, name, editCommand[2].trim()) }
    }

    const renameCommand = /^(?:rename|mv)\s+(\S+)(?:\s+([\s\S]+))?$/i.exec(arg)
    if (renameCommand?.[1]) {
      const from = renameCommand[1].toLowerCase()
      if (!renameCommand[2]?.trim()) return { text: `Give the new name: /scene rename ${from} <new name>.` }
      return { text: await rename($, from, renameCommand[2].trim()) }
    }

    const removal = /^(delete|remove|rm)\s+(\S+)$/.exec(lower)
    if (removal?.[2]) return { text: await remove($, removal[2]) }

    return { text: await create($, arg) }
  })

  on('ui.render', { component: 'Pane', requestId: PICKER }, async ($, e) => {
    const { Box, Text, Button, Input } = $.ui.resolve(e)
    const items = [...all().map(r => ({ name: r.name, about: r.about })), { name: OFF, about: 'No background' }]
    const target = chosen
    const isScene = target !== OFF && find(target) !== undefined
    const own = isScene && !isBuiltIn(target)
    const submit = (label: string, work: (value: string) => Promise<string>) => (value: string) => {
      const text = value.trim()
      if (!text) return
      rev++
      void act($, label, () => work(text))
    }

    return (
      <Box flexDirection="column">
        <Text bold>Scenes</Text>
        {items.map(item => (
          <Button key={`pick:${item.name}`} autoFocus={item.name === chosen ? true : undefined} onPress={() => choose($, item.name)}>
            {item.name === chosen ? '● ' : '  '}
            {item.name} <Text dimColor>{item.about}</Text>
          </Button>
        ))}
        <Text>{' '}</Text>
        {isScene ? (
          <Box flexDirection="column">
            <Text bold>{`Active scene: ${target}`}</Text>
            <Input
              key={`edit:${rev}`}
              label="Edit     "
              placeholder={own ? 'describe a change, e.g. slower and in blue' : 'describe a change (saves your own copy)'}
              submitLabel="edit"
              onSubmit={submit(`Editing ${target} with ${designModel}...`, value => edit($, target, value))}
            />
            {own ? (
              <Input key={`rename:${rev}`} label="Rename   " placeholder="new name" submitLabel="rename" onSubmit={submit('Renaming...', value => rename($, target, value))} />
            ) : null}
            {own ? (
              <Button
                key="delete"
                onPress={() => {
                  if (armedDelete !== target) {
                    armedDelete = target
                    notice = `Press Delete again to remove "${target}".`
                    $.ui.invalidate('ui.render')
                    return
                  }
                  armedDelete = ''
                  void act($, 'Deleting...', () => remove($, target))
                }}
              >
                {armedDelete === target ? `Press again to delete ${target}` : 'Delete'}
              </Button>
            ) : null}
          </Box>
        ) : (
          <Text dimColor>Choose a scene above (Enter) to edit, rename or delete it.</Text>
        )}
        <Text>{' '}</Text>
        <Text bold>New scene</Text>
        <Input
          key={`vibe:${rev}`}
          label="Vibe     "
          placeholder="describe a vibe, e.g. fireflies over a pond"
          submitLabel="create"
          onSubmit={submit(`Designing with ${designModel}...`, value => create($, value))}
        />
        <Input
          key={`fx:${rev}`}
          label="Effect   "
          placeholder="describe a keystroke effect, e.g. pink hearts bursting"
          submitLabel="create"
          onSubmit={submit(`Designing an effect with ${designModel}...`, value => createEffect($, value))}
        />
        <Text>{' '}</Text>
        <Text bold>Settings</Text>
        <Box flexDirection="row">
          <Text>{'Black overlay       '}</Text>
          <Button key="dim:cycle" onPress={() => act($, '', () => cycleDim($))}>
            {dim > 0 ? percent(dim) : 'Off'}
          </Button>
          <Text dimColor>{'  Off / 20 / 40 / 60 / 80%'}</Text>
        </Box>
        <Box flexDirection="row">
          <Text>{'Keystroke effect    '}</Text>
          <Button key="keys:cycle" onPress={() => act($, '', () => cycleKeyEffect($))}>
            {keyEffect === KEYS_OFF ? 'Off' : capitalize(keyEffect)}
          </Button>
          <Text dimColor>{`  Off / ${allEffects().map(fx => capitalize(fx.name)).join(' / ')}`}</Text>
        </Box>
        {customEffects.some(fx => fx.name === keyEffect) ? (
          <Button
            key="keys:delete"
            onPress={() => {
              const name = keyEffect
              if (armedDelete !== `fx:${name}`) {
                armedDelete = `fx:${name}`
                notice = `Press again to delete the "${name}" effect.`
                $.ui.invalidate('ui.render')
                return
              }
              armedDelete = ''
              void act($, 'Deleting...', () => removeEffect($, name))
            }}
          >
            {armedDelete === `fx:${keyEffect}` ? `Press again to delete ${keyEffect}` : `Delete effect ${keyEffect}`}
          </Button>
        ) : null}
        <Box flexDirection="row">
          <Text>{'Pause while typing  '}</Text>
          <Button key="pause:toggle" onPress={() => act($, '', () => setPause($, !pauseOnType))}>
            {pauseOnType ? 'On' : 'Off'}
          </Button>
        </Box>
        <Box flexDirection="row">
          <Text>{'Designer model      '}</Text>
          <Button key="model:cycle" onPress={() => act($, '', () => cycleModel($))}>
            {capitalize(designModel)}
          </Button>
          <Text dimColor>{'  Haiku / Sonnet / Opus'}</Text>
        </Box>
        <Box flexDirection="row">
          <Text>{'Advanced            '}</Text>
          <Button
            key="advanced:toggle"
            onPress={() => {
              showAdvanced = !showAdvanced
              $.ui.invalidate('ui.render')
            }}
          >
            {showAdvanced ? 'Hide' : 'Show'}
          </Button>
          <Text dimColor>{anyHeavier() ? '  ⚠ limits raised' : '  performance limits'}</Text>
        </Box>
        {showAdvanced ? (
          <Box flexDirection="column">
            <Text>{' '}</Text>
            <Text bold>Advanced: performance limits</Text>
            {(
              [
                ['fps', 'Frame rate      ', FPS_STEPS, (v: number) => `${v} fps`, '6 / 9 / 12 / 15 fps'],
                ['density', 'Density limit   ', DENSITY_STEPS, (v: number) => String(v), '0.3 / 0.5 / 0.75 / 1'],
                ['speed', 'Speed limit     ', SPEED_STEPS, (v: number) => String(v), '0.5 / 0.7 / 0.85 / 1'],
                ['painted', 'Painted cells   ', PAINTED_STEPS, (v: number) => percent(v), '4 / 8 / 12 / 16% of the window'],
              ] as const
            ).map(([key, label, steps, show, range]) => (
              <Box key={`row:${key}`} flexDirection="row">
                <Text>{label}</Text>
                <Button key={`perf:${key}`} onPress={() => act($, '', () => setPerf($, { [key]: nextStep([...steps], perf[key]) }))}>
                  {`${show(perf[key])}${isHeavier(key) ? ' ⚠' : ''}`}
                </Button>
                <Text dimColor>{`  ${range}  (default ${show(DEFAULT_PERF[key])})`}</Text>
              </Box>
            ))}
            <Button key="perf:reset" onPress={() => act($, '', () => setPerf($, { ...DEFAULT_PERF }))}>
              Reset to defaults
            </Button>
            {anyHeavier() ? (
              <Text>
                {
                  '⚠ Above the default limits. Each step up makes Terminal redraw more of the window every second, which can make typing, scrolling and other apps lag, most in Terminal.app, on battery, or with several Claude windows animating at once. Keep Pause while typing on, and use Reset to defaults if input feels slow.'
                }
              </Text>
            ) : (
              <Text dimColor>{'The defaults keep Terminal light. Lower values are lighter still; higher ones cost Terminal more work.'}</Text>
            )}
          </Box>
        ) : null}
        <Text>{' '}</Text>
        {busy ? <Text>{busy}</Text> : notice ? <Text dimColor>{notice}</Text> : null}
        <Text dimColor>{'↑↓ move and preview · Enter choose or change · Esc close'}</Text>
      </Box>
    )
  })

  on('ui.focus', async ($, e, next) => {
    const result = await next(e)
    if (e.requestId === PICKER && e.element) {
      const name = e.element.startsWith('pick:') ? e.element.slice('pick:'.length) : undefined
      const previewing = name === undefined || name === chosen ? undefined : name
      if (previewing !== preview) {
        preview = previewing
        restart()
        $.ui.invalidate('ui.render')
      }
      void $.ui.scroll({ in: PICKER, to: { key: e.element } }).catch(() => undefined)
    }
    return result
  }).catch(($, e, next) => next(e))

  on('ui.close', async ($, e, next) => {
    if (e.id === PICKER) {
      preview = undefined
      armedDelete = ''
      notice = ''
      restart()
      $.ui.invalidate('ui.render')
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Underlay' }, async ($, e, next) => {
    const r = activeRecipe()
    if ((!r && keyEffect === KEYS_OFF) || e.surface !== 'terminal') return next(e)
    const width = clamp(e.props.columns, 1, 512)
    const height = clamp(e.props.rows, 1, 256)
    if (builtFor !== sceneKey(r, width, height)) build(r, width, height)
    const { Box, Raster } = $.ui.resolve(e)

    return (
      <Box>
        <Raster key={RASTER_KEY} columns={columns} rows={rows} cells={frame(r)} />
      </Box>
    )
  })
}
