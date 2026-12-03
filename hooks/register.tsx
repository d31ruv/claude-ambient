import type { EngineInterface, Register } from 'claude-code'

type Motion = 'rain' | 'fall' | 'rise' | 'drift' | 'twinkle'
type Overlay = 'off' | 'black' | 'white'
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
type Stream = { y: number; speed: number; length: number; color: number; glyphs: number[] }
type Particle = { x: number; y: number; vx: number; vy: number; phase: number; sway: number; glyph: number; color: number }

const OFF = 'off'
const DEFAULT_SCENE = 'embers'
const MODELS = ['haiku', 'sonnet', 'opus']
const DEFAULT_MODEL = 'sonnet'
const OVERLAYS: Overlay[] = ['off', 'black', 'white']
const OPACITY_STEP = 0.05
const MAX_OPACITY = 0.45
const DEFAULT_OPACITY = 0.2
const PICKER = 'scene-picker'
const SITE = 'site:underlay'
const RASTER_KEY = 'scene'
const DEFAULT_COLOR = 0x01000000
const SPACE = 0x20
const TICK_MS = 110
const MOTION = TICK_MS / 80
const TYPING_PAUSE_MS = 800
const MAX_DENSITY = 0.5
const MAX_SPEED = 0.7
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

let chosen = DEFAULT_SCENE
let designModel = DEFAULT_MODEL
let overlay: Overlay = 'off'
let opacity = DEFAULT_OPACITY
let preview: string | undefined
let custom: Recipe[] = []
let columns = 0
let rows = 0
let builtFor = ''
let streams: (Stream | null)[] = []
let particles: Particle[] = []
let ticks = 0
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
const pace = (r: Recipe) => (0.3 + 1.4 * Math.min(r.speed, MAX_SPEED)) * MOTION
const density = (r: Recipe) => Math.min(r.density, MAX_DENSITY)

function scale(color: number, f: number): number {
  const k = clamp(f, 0, 1)
  return (Math.round(((color >> 16) & 255) * k) << 16) | (Math.round(((color >> 8) & 255) * k) << 8) | Math.round((color & 255) * k)
}

const toOpacity = (n: number) => clamp(Math.round(Math.round(n / OPACITY_STEP) * OPACITY_STEP * 100) / 100, 0, MAX_OPACITY)

function tint(color: number): number {
  if (overlay === 'off' || opacity <= 0) return color
  const target = overlay === 'black' ? 0 : 255
  const mix = (c: number) => Math.round(c * (1 - opacity) + target * opacity)
  return (mix((color >> 16) & 255) << 16) | (mix((color >> 8) & 255) << 8) | mix(color & 255)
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

function build(r: Recipe, width: number, height: number) {
  columns = width
  rows = height
  builtFor = `${r.name}:${width}x${height}`
  streams = r.motion === 'rain' ? Array.from({ length: columns }, () => (Math.random() < Math.min(MAX_RAIN_SHARE, 0.1 + 0.45 * density(r)) ? newStream(r, false) : null)) : []
  const count = r.motion === 'rain' ? 0 : clamp(Math.round(columns * rows * (0.002 + 0.012 * density(r))), 4, MAX_PARTICLES)
  particles = Array.from({ length: count }, () => newParticle(r, true))
}

function step(r: Recipe) {
  ticks++
  if (r.motion === 'rain') {
    let active = streams.reduce((n, s) => (s ? n + 1 : n), 0)
    for (let x = 0; x < columns; x++) {
      const s = streams[x]
      if (!s) {
        if (active < columns * MAX_RAIN_SHARE && Math.random() < 0.002 + 0.006 * density(r)) {
          streams[x] = newStream(r, true)
          active++
        }
        continue
      }
      s.y += s.speed
      if (Math.random() < 0.08) s.glyphs[Math.floor(Math.random() * rows)] = pick(r.glyphs)
      if (s.y - s.length > rows) streams[x] = Math.random() < 0.6 ? newStream(r, true) : null
    }
    return
  }
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i]
    if (!p) continue
    if (r.motion === 'twinkle') {
      p.phase += 0.08 * pace(r)
      if (Math.random() < 0.004) particles[i] = newParticle(r, true)
      continue
    }
    p.x += p.vx
    p.y += p.vy
    const gone = p.x < -3 || p.x > columns + 3 || (r.motion === 'rise' ? p.y < -1 : p.y >= rows) || (r.motion === 'drift' && (p.y < -1 || p.y >= rows))
    if (gone) particles[i] = newParticle(r, r.motion === 'drift')
  }
}

function frame(r: Recipe): string {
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
  const limit = Math.min(MAX_PAINTED, Math.floor(columns * rows * MAX_PAINTED_SHARE))
  let painted = 0
  const put = (x: number, y: number, glyph: number, color: number) => {
    if (x < 0 || y < 0 || x >= columns || y >= rows || painted >= limit) return
    painted++
    const i = (y * columns + x) * 3
    words[i] = glyph
    words[i + 1] = tint(color)
  }

  if (r.motion === 'rain') {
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
  } else {
    for (const p of particles) {
      if (r.motion === 'twinkle') {
        const bright = (Math.sin(p.phase) + 1) / 2
        if (bright > 0.35) put(Math.round(p.x), Math.floor(p.y), p.glyph, scale(p.color, bright))
        continue
      }
      put(Math.round(p.x + Math.sin(p.phase + ticks * 0.07 * MOTION) * p.sway), Math.floor(p.y), p.glyph, p.color)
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
    density: clamp(num(r.density, 0.4), 0.05, MAX_DENSITY),
    speed: clamp(num(r.speed, 0.4), 0, MAX_SPEED),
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

async function ask($: EngineInterface, prompt: string): Promise<{ raw?: unknown; error?: string }> {
  $.ui.status(`ambient-scenes: designing with ${designModel}...`)
  try {
    const reply = await $.model.complete({ model: designModel, system: SYSTEM, prompt, maxTokens: 600, timeoutMs: 60000 })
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

async function setOverlay($: EngineInterface, color: Overlay | undefined, level: number | undefined) {
  if (color) overlay = color
  if (level !== undefined) {
    opacity = toOpacity(level)
    if (!color && overlay === 'off') overlay = 'black'
  }
  await $.store.set('overlay', { color: overlay, opacity })
  $.ui.invalidate('ui.render')
}

const describeOverlay = () => (overlay === 'off' ? 'Overlay off' : `Overlay ${overlay} at ${Math.round(opacity * 100)}%`)

function parseOpacity(text: string): number | string {
  const value = Number(text.replace(/%$/, ''))
  if (!Number.isFinite(value) || value < 0) return `"${text}" is not an opacity. Use 0 to 45, for example 30 or 0.3.`
  const level = text.endsWith('%') || value > 1 ? value / 100 : value
  if (level >= 0.5) return `Opacity must stay below 50% so the scene still shows; the most is ${Math.round(MAX_OPACITY * 100)}%.`
  return level
}

async function overlayCommand($: EngineInterface, first: string | undefined, second: string | undefined): Promise<string> {
  if (!first) return `${describeOverlay()}. /scene overlay black|white [0-45] or /scene overlay off.`
  const word = first.toLowerCase()
  const color = OVERLAYS.includes(word as Overlay) ? (word as Overlay) : undefined
  const levelText = color ? second : first
  if (!color && (second || !/^[\d.]+%?$/.test(first))) return `Unknown overlay "${first}". Use black, white or off.`
  let level: number | undefined
  if (levelText) {
    const parsed = parseOpacity(levelText)
    if (typeof parsed === 'string') return parsed
    level = parsed
  }
  await setOverlay($, color, level)
  return `${describeOverlay()}.`
}

async function setModel($: EngineInterface, wanted: string | undefined): Promise<string> {
  if (!wanted) return `Scenes are designed with ${designModel}. /scene model ${MODELS.join(' | ')} switches it.`
  const model = wanted.toLowerCase()
  if (!MODELS.includes(model)) return `Unknown model "${wanted}". Use one of: ${MODELS.join(', ')}.`
  designModel = model
  await $.store.set('model', model)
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
    const savedOverlay = await $.store.get('overlay')
    if (savedOverlay && typeof savedOverlay === 'object') {
      const { color, opacity: level } = savedOverlay as { color?: unknown; opacity?: unknown }
      if (OVERLAYS.includes(color as Overlay)) overlay = color as Overlay
      if (typeof level === 'number') opacity = toOpacity(level)
    }
    const savedModel = await $.store.get('model')
    if (typeof savedModel === 'string' && MODELS.includes(savedModel)) designModel = savedModel
    const saved = await $.store.get('scene')
    if (typeof saved === 'string' && (saved === OFF || find(saved))) chosen = saved
    restart()
    $.ui.invalidate('ui.render')

    await $.command.register({
      name: 'scene',
      description: 'Animated background: /scene opens the picker; /scene <name|off>; /scene <vibe> makes one; /scene edit|rename|delete|model|overlay',
    })
    $.clock.every(TICK_MS, async () => {
      const r = activeRecipe()
      if (!r || columns === 0) return
      if (Date.now() - lastEdit < TYPING_PAUSE_MS) return
      if (builtFor !== `${r.name}:${columns}x${rows}`) {
        $.ui.invalidate('ui.render')
        return
      }
      step(r)
      await $.ui.blit({ requestId: SITE, key: RASTER_KEY, columns, rows, cells: frame(r) }).catch(() => undefined)
    })

    return next(e)
  })

  on('prompt.edit', ($, e, next) => {
    lastEdit = Date.now()
    return next(e)
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'scene' }, async ($, e) => {
    const arg = e.args.trim()
    const lower = arg.toLowerCase()

    if (!arg) {
      const opened = await $.ui.open({ id: PICKER, title: 'Scenes', focus: true, closeOnEscape: true, rows: Math.min(all().length + 7, 20) })
      return { text: opened.isPlaced ? 'Scene picker open: arrows preview, Enter chooses, Esc cancels.' : 'The scene picker could not open here.' }
    }

    if (lower === OFF || find(lower)) {
      await choose($, lower)
      return { text: lower === OFF ? 'Background scene off.' : `Background scene: ${lower}.` }
    }

    const overlayCommandMatch = /^overlay(?:\s+(\S+))?(?:\s+(\S+))?$/i.exec(arg)
    if (overlayCommandMatch) return { text: await overlayCommand($, overlayCommandMatch[1], overlayCommandMatch[2]) }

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
    if (removal?.[2]) {
      const name = removal[2]
      if (isBuiltIn(name)) return { text: `"${name}" is built in and can't be deleted.` }
      if (!custom.some(r => r.name === name)) return { text: `No scene named "${name}".` }
      await save($, custom.filter(r => r.name !== name))
      if (chosen === name) await choose($, DEFAULT_SCENE)
      else $.ui.invalidate('ui.render')
      return { text: `Deleted scene "${name}".` }
    }

    return { text: await create($, arg) }
  })

  on('ui.render', { component: 'Pane', requestId: PICKER }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const items = [...all().map(r => ({ name: r.name, about: r.about })), { name: OFF, about: 'No background' }]

    return (
      <Box flexDirection="column">
        {items.map(item => (
          <Button key={`pick:${item.name}`} autoFocus={item.name === chosen ? true : undefined} onPress={() => choose($, item.name).then(() => $.ui.close({ id: PICKER }))}>
            {item.name === chosen ? '● ' : '  '}
            {item.name} <Text dimColor>{item.about}</Text>
          </Button>
        ))}
        <Box flexDirection="row">
          <Text>{'Overlay  '}</Text>
          {OVERLAYS.map(o => (
            <Button key={`overlay:${o}`} onPress={() => setOverlay($, o, undefined)}>
              {o === overlay ? '● ' : ''}
              {o === 'off' ? 'Off' : o === 'black' ? 'Black' : 'White'}
            </Button>
          ))}
        </Box>
        <Box flexDirection="row">
          <Text>{'Opacity  '}</Text>
          <Button key="opacity:down" onPress={() => setOverlay($, undefined, opacity - OPACITY_STEP)}>
            -
          </Button>
          <Text>{` ${Math.round(opacity * 100)}% `}</Text>
          <Button key="opacity:up" onPress={() => setOverlay($, undefined, opacity + OPACITY_STEP)}>
            +
          </Button>
          <Text dimColor>{overlay === 'off' ? '  (overlay off)' : `  max ${Math.round(MAX_OPACITY * 100)}%`}</Text>
        </Box>
        <Text dimColor>{'↑↓ preview · Enter choose · Esc cancel · /scene edit|rename|delete <name>'}</Text>
      </Box>
    )
  })

  on('ui.focus', async ($, e, next) => {
    const result = await next(e)
    if (e.requestId === PICKER && e.element?.startsWith('pick:')) {
      preview = e.element.slice('pick:'.length)
      restart()
      $.ui.invalidate('ui.render')
      void $.ui.scroll({ in: PICKER, to: { key: e.element } }).catch(() => undefined)
    }
    return result
  }).catch(($, e, next) => next(e))

  on('ui.close', async ($, e, next) => {
    if (e.id === PICKER && preview !== undefined) {
      preview = undefined
      restart()
      $.ui.invalidate('ui.render')
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Underlay' }, async ($, e, next) => {
    const r = activeRecipe()
    if (!r || e.surface !== 'terminal') return next(e)
    const width = clamp(e.props.columns, 1, 512)
    const height = clamp(e.props.rows, 1, 256)
    if (builtFor !== `${r.name}:${width}x${height}`) build(r, width, height)
    const { Box, Raster } = $.ui.resolve(e)

    return (
      <Box>
        <Raster key={RASTER_KEY} columns={columns} rows={rows} cells={frame(r)} />
      </Box>
    )
  })
}
