import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

type Design = Record<string, unknown>

function engine(on: On, designs: Design[]) {
  const store = new Map<string, unknown>()
  const asked: { model: string; prompt: string }[] = []
  on('store.get', (_, e) => ({ value: store.get(e.key) }))
  on('store.set', (_, e) => {
    store.set(e.key, JSON.parse(JSON.stringify(e.value)))
    return { value: undefined }
  })
  on('command.register', () => ({ value: { command: 'scene' } }))
  on('model.complete', (_, e) => {
    asked.push({ model: e.model, prompt: typeof e.prompt === 'string' ? e.prompt : JSON.stringify(e.prompt) })
    const design = designs.shift() ?? {}
    return { value: { isAnswered: true as const, text: JSON.stringify(design), usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  return { store, asked }
}

const FIREFLIES = { name: 'fireflies', about: 'Fireflies over a pond', motion: 'drift', glyphs: '·•', colors: ['#f5e663'], density: 0.3, speed: 0.3, sway: 0.4, wind: 0 }

async function scene($: Engine, args: string): Promise<string> {
  const result = await $.command.run({ command: 'scene', args, origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } })
  return String((result as { text?: string }).text ?? '')
}

test('designs with sonnet by default and switches the model on request', async ($, on) => {
  const { store, asked } = engine(on, [FIREFLIES, { ...FIREFLIES, name: 'glow' }])
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  expect(await scene($, 'model')).toContain('sonnet')
  await scene($, 'fireflies over a pond')
  expect(asked[0]?.model).toBe('sonnet')

  expect(await scene($, 'model gpt')).toContain('Unknown model')
  expect(await scene($, 'model haiku')).toContain('haiku')
  expect(store.get('model')).toBe('haiku')
  await scene($, 'a warm glow')
  expect(asked[1]?.model).toBe('haiku')
})

test('edits a scene of your own in place, keeping its name', async ($, on) => {
  const { store, asked } = engine(on, [FIREFLIES, { ...FIREFLIES, name: 'renamed-by-model', colors: ['#3a7bff'], about: 'Blue fireflies' }])
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await scene($, 'fireflies over a pond')

  const text = await scene($, 'edit fireflies make them blue')
  expect(text).toContain('Updated scene "fireflies"')
  expect(asked[1]?.prompt).toContain('"name":"fireflies"')
  expect(asked[1]?.prompt).toContain('make them blue')
  const saved = store.get('custom') as { name: string; colors: number[] }[]
  expect(saved.map(r => r.name)).toEqual(['fireflies'])
  expect(saved[0]?.colors).toEqual([0x3a7bff])
  expect(store.get('scene')).toBe('fireflies')
})

test('editing a built-in scene saves a copy and leaves the built-in alone', async ($, on) => {
  const { store } = engine(on, [{ ...FIREFLIES, name: 'sakura', about: 'Night sakura' }])
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const text = await scene($, 'edit sakura darker petals')
  expect(text).toContain('built in')
  const saved = store.get('custom') as { name: string }[]
  expect(saved.map(r => r.name)).toEqual(['sakura-2'])
  expect(await scene($, 'sakura')).toContain('Background scene: sakura')
})

test('renames a scene of your own and refuses clashes and built-ins', async ($, on) => {
  const { store } = engine(on, [FIREFLIES])
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await scene($, 'fireflies over a pond')

  expect(await scene($, 'rename fireflies Pond Lights')).toContain('Renamed "fireflies" to "pond-lights"')
  expect((store.get('custom') as { name: string }[]).map(r => r.name)).toEqual(['pond-lights'])
  expect(store.get('scene')).toBe('pond-lights')
  expect(await scene($, 'rename pond-lights matrix')).toContain('already exists')
  expect(await scene($, 'rename matrix rain')).toContain("can't be renamed")
  expect(await scene($, 'rename nothing-here x')).toContain('No scene named')
  expect(await scene($, 'rename pond-lights')).toContain('Give the new name')
  expect(await scene($, 'edit pond-lights')).toContain('Say what to change')
})

const PICKER = {
  plugin: 'ambient-scenes',
  component: 'Pane',
  requestId: 'scene-picker',
  surface: 'terminal',
  props: { title: 'Scenes', isFocused: true, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} },
} as const

const UNDERLAY = {
  plugin: 'ambient-scenes',
  component: 'Underlay',
  surface: 'terminal',
  props: { columns: 60, rows: 20, isWorking: false, view: {} },
} as const

function paintedColors(cells: string): number[] {
  const bytes = Uint8Array.from(atob(cells), c => c.charCodeAt(0))
  const words = new Uint32Array(bytes.buffer)
  const colors: number[] = []
  for (let i = 0; i < words.length; i += 3) if (words[i] !== 0x20) colors.push(words[i + 1] ?? 0)
  return colors
}

const channels = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255]

test('the overlay command sets black or white below 50% and is remembered', async ($, on) => {
  const { store } = engine(on, [])
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  expect(await scene($, 'overlay')).toContain('Overlay off')
  expect(await scene($, 'overlay black 30')).toContain('Overlay black at 30%')
  expect(store.get('overlay')).toEqual({ color: 'black', opacity: 0.3 })
  expect(await scene($, 'overlay white 0.2')).toContain('Overlay white at 20%')
  expect(await scene($, 'overlay black 50')).toContain('below 50%')
  expect(await scene($, 'overlay 0.5')).toContain('below 50%')
  expect(await scene($, 'overlay purple')).toContain('Unknown overlay')
  expect(await scene($, 'overlay off')).toContain('Overlay off')
  expect(await scene($, 'overlay 25')).toContain('Overlay black at 25%')
})

test('the picker buttons switch the overlay and step opacity up to 45%', async ($, on) => {
  const { store } = engine(on, [])
  on('ui.open', () => ({ value: { isPlaced: true } }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount(PICKER)

  await $.ui.press({ plugin: 'ambient-scenes', key: 'overlay:white', requestId: 'scene-picker' })
  expect(store.get('overlay')).toEqual({ color: 'white', opacity: 0.2 })
  for (let i = 0; i < 10; i++) await $.ui.press({ plugin: 'ambient-scenes', key: 'opacity:up', requestId: 'scene-picker' })
  expect(store.get('overlay')).toEqual({ color: 'white', opacity: 0.45 })
  await $.ui.press({ plugin: 'ambient-scenes', key: 'opacity:down', requestId: 'scene-picker' })
  expect(store.get('overlay')).toEqual({ color: 'white', opacity: 0.4 })
  await ui.unmount()
})

test('black darkens and white lightens every glyph the scene paints', async ($, on) => {
  engine(on, [])
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await scene($, 'snow')

  await scene($, 'overlay black 40')
  let ui = await $.ui.mount(UNDERLAY)
  let raster = await ui.find({ type: 'Raster' })
  let colors = paintedColors(String((raster?.props as { cells?: string })?.cells ?? ''))
  expect(colors.length).toBeGreaterThan(0)
  for (const c of colors) for (const v of channels(c)) expect(v).toBeLessThanOrEqual(153)
  await ui.unmount()

  await scene($, 'overlay white 40')
  ui = await $.ui.mount(UNDERLAY)
  raster = await ui.find({ type: 'Raster' })
  colors = paintedColors(String((raster?.props as { cells?: string })?.cells ?? ''))
  expect(colors.length).toBeGreaterThan(0)
  for (const c of colors) for (const v of channels(c)) expect(v).toBeGreaterThanOrEqual(102)
  await ui.unmount()
})

test('typing in the prompt passes through untouched', async ($, on) => {
  engine(on, [])
  on('prompt.edit', (_, e) => ({ text: e.text.slice(0, e.start) + e.inputText + e.text.slice(e.end), cursor: e.start + e.inputText.length }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const editPrompt = ($.prompt as unknown as { edit: (e: object) => Promise<unknown> }).edit
  const result = await editPrompt({ origin: { kind: 'composer' }, text: 'hel', cursor: 3, start: 3, end: 3, inputText: 'lo' })
  expect(result).toEqual({ text: 'hello', cursor: 5 })
})

test('hard caps hold for any scene: density, speed and painted cells per frame', async ($, on) => {
  const { store } = engine(on, [{ name: 'downpour', about: 'Everything at once', motion: 'rain', glyphs: '|/', colors: ['#88ccff'], head: '#ffffff', density: 1, speed: 1, sway: 0, wind: 0 }])
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await scene($, 'the heaviest storm possible')

  const saved = (store.get('custom') as { density: number; speed: number }[])[0]
  expect(saved?.density).toBe(0.5)
  expect(saved?.speed).toBe(0.7)

  const ui = await $.ui.mount(UNDERLAY)
  const raster = await ui.find({ type: 'Raster' })
  const painted = paintedColors(String((raster?.props as { cells?: string })?.cells ?? ''))
  expect(painted.length).toBeGreaterThan(0)
  expect(painted.length).toBeLessThanOrEqual(Math.floor(60 * 20 * 0.08))
  await ui.unmount()
})
