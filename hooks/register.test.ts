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

const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve()
}

const press = ($: Engine, key: string) => $.ui.press({ plugin: 'ambient-scenes', key, requestId: 'scene-picker' })

test('the black overlay goes in steps up to 80% and old settings carry over', async ($, on) => {
  const { store } = engine(on, [])
  store.set('overlay', { color: 'white', opacity: 0.45 })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  expect(await scene($, 'overlay')).toContain('Black overlay 40%')
  expect(await scene($, 'overlay 80')).toContain('Black overlay 80%')
  expect(store.get('dim')).toBe(0.8)
  expect(await scene($, 'overlay black 20')).toContain('Black overlay 20%')
  expect(await scene($, 'overlay 0.6')).toContain('Black overlay 60%')
  expect(await scene($, 'overlay 45')).toContain('steps')
  expect(await scene($, 'overlay 100')).toContain('steps')
  expect(await scene($, 'overlay white 40')).toContain('Only a black overlay')
  expect(await scene($, 'overlay off')).toContain('Black overlay off')
  expect(store.get('dim')).toBe(0)
})

test('the menu cycles the overlay, toggles the typing pause and cycles the model', async ($, on) => {
  const { store } = engine(on, [])
  on('ui.open', () => ({ value: { isPlaced: true } }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount(PICKER)

  const seen: unknown[] = []
  for (let i = 0; i < 5; i++) {
    await press($, 'dim:cycle')
    seen.push(store.get('dim'))
  }
  expect(seen).toEqual([0.2, 0.4, 0.6, 0.8, 0])

  await press($, 'pause:toggle')
  expect(store.get('pauseOnType')).toBe(false)
  expect(await scene($, 'pause')).toContain('off')
  await press($, 'pause:toggle')
  expect(store.get('pauseOnType')).toBe(true)

  await press($, 'model:cycle')
  expect(store.get('model')).toBe('opus')
  await press($, 'model:cycle')
  expect(store.get('model')).toBe('haiku')
  await ui.unmount()
})

test('the menu creates, renames and deletes scenes without typing commands', async ($, on) => {
  const { store } = engine(on, [FIREFLIES])
  on('ui.open', () => ({ value: { isPlaced: true } }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  let ui = await $.ui.mount(PICKER)

  await $.ui.input({ plugin: 'ambient-scenes', key: 'vibe:0', text: 'fireflies over a pond' })
  await settle()
  expect((store.get('custom') as { name: string }[]).map(r => r.name)).toEqual(['fireflies'])
  expect(store.get('scene')).toBe('fireflies')
  await ui.unmount()

  ui = await $.ui.mount(PICKER)
  await $.ui.input({ plugin: 'ambient-scenes', key: 'rename:1', text: 'pond lights' })
  await settle()
  expect((store.get('custom') as { name: string }[]).map(r => r.name)).toEqual(['pond-lights'])
  await ui.unmount()

  ui = await $.ui.mount(PICKER)
  await press($, 'delete')
  expect((store.get('custom') as { name: string }[]).length).toBe(1)
  await press($, 'delete')
  await settle()
  expect((store.get('custom') as { name: string }[]).length).toBe(0)
  expect(store.get('scene')).toBe('embers')
  await ui.unmount()
})

test('a black overlay darkens every glyph the scene paints, up to 80%', async ($, on) => {
  engine(on, [])
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await scene($, 'snow')

  for (const [level, ceiling] of [[40, 153], [80, 51]] as const) {
    await scene($, `overlay ${level}`)
    const ui = await $.ui.mount(UNDERLAY)
    const raster = await ui.find({ type: 'Raster' })
    const colors = paintedColors(String((raster?.props as { cells?: string })?.cells ?? ''))
    expect(colors.length).toBeGreaterThan(0)
    for (const c of colors) for (const v of channels(c)) expect(v).toBeLessThanOrEqual(ceiling)
    await ui.unmount()
  }
})

test('typing in the prompt passes through untouched', async ($, on) => {
  engine(on, [])
  on('prompt.edit', (_, e) => ({ text: e.text.slice(0, e.start) + e.inputText + e.text.slice(e.end), cursor: e.start + e.inputText.length }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const editPrompt = ($.prompt as unknown as { edit: (e: object) => Promise<unknown> }).edit
  const result = await editPrompt({ origin: { kind: 'composer' }, text: 'hel', cursor: 3, start: 3, end: 3, inputText: 'lo' })
  expect(result).toEqual({ text: 'hello', cursor: 5 })
})

test('default limits hold for any scene, and raised limits are still bounded', async ($, on) => {
  const { store } = engine(on, [{ name: 'downpour', about: 'Everything at once', motion: 'rain', glyphs: '|/', colors: ['#88ccff'], head: '#ffffff', density: 1, speed: 1, sway: 0, wind: 0 }])
  on('ui.open', () => ({ value: { isPlaced: true } }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await scene($, 'the heaviest storm possible')

  const saved = (store.get('custom') as { density: number; speed: number }[])[0]
  expect(saved?.density).toBe(1)
  expect(saved?.speed).toBe(1)

  const paintedNow = async () => {
    const ui = await $.ui.mount(UNDERLAY)
    const raster = await ui.find({ type: 'Raster' })
    const count = paintedColors(String((raster?.props as { cells?: string })?.cells ?? '')).length
    await ui.unmount()
    return count
  }
  const atDefaults = await paintedNow()
  expect(atDefaults).toBeGreaterThan(0)
  expect(atDefaults).toBeLessThanOrEqual(Math.floor(60 * 20 * 0.08))

  const menu = await $.ui.mount(PICKER)
  await press($, 'advanced:toggle')
  await press($, 'perf:painted')
  await press($, 'perf:painted')
  await press($, 'perf:density')
  await press($, 'perf:density')
  await menu.unmount()
  expect(store.get('perf')).toEqual({ fps: 9, density: 1, speed: 0.7, painted: 0.16 })
  expect(await paintedNow()).toBeLessThanOrEqual(Math.floor(60 * 20 * 0.16))
})

test('the advanced section shows the limits, warns above defaults and resets', async ($, on) => {
  const { store } = engine(on, [])
  on('ui.open', () => ({ value: { isPlaced: true } }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount(PICKER)

  expect(await ui.find({ type: 'Text', text: /Advanced: performance limits/ })).toBeFalsy()
  await press($, 'advanced:toggle')
  expect(await ui.find({ type: 'Text', text: /Advanced: performance limits/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Above the default limits/ })).toBeFalsy()
  expect(await scene($, 'perf')).toContain('(defaults)')

  await press($, 'perf:fps')
  expect(store.get('perf')).toEqual({ fps: 12, density: 0.5, speed: 0.7, painted: 0.08 })
  expect(await ui.find({ type: 'Text', text: /Above the default limits/ })).toBeTruthy()
  expect(await scene($, 'perf')).toContain('Terminal will work harder')

  await press($, 'perf:speed')
  await press($, 'perf:reset')
  expect(store.get('perf')).toEqual({ fps: 9, density: 0.5, speed: 0.7, painted: 0.08 })
  expect(await ui.find({ type: 'Text', text: /Above the default limits/ })).toBeFalsy()

  await press($, 'perf:fps')
  expect(await scene($, 'perf reset')).toContain('(defaults)')
  expect(store.get('perf')).toEqual({ fps: 9, density: 0.5, speed: 0.7, painted: 0.08 })
  await ui.unmount()
})

test('edit in the menu always targets the active scene, not one previewed on the way', async ($, on) => {
  const { store, asked } = engine(on, [{ ...FIREFLIES, name: 'stars', about: 'Warmer stars' }])
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.focus', { plugin: '*' }, () => ({}))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await scene($, 'stars')
  const ui = await $.ui.mount(PICKER)

  const focus = (element: string) => $.ui.focus({ component: 'Pane', requestId: 'scene-picker', plugin: 'ambient-scenes', element, origin: { kind: 'person' } })
  await focus('pick:matrix')
  await focus('edit:0')
  expect(await ui.find({ type: 'Text', text: /Active scene: stars/ })).toBeTruthy()

  await $.ui.input({ plugin: 'ambient-scenes', key: 'edit:0', text: 'warmer' })
  await settle()
  expect(asked[0]?.prompt).toContain('"name":"stars"')
  expect((store.get('custom') as { name: string }[]).map(r => r.name)).toEqual(['stars-2'])
  await ui.unmount()
})

const typeKey = ($: Engine, char: string, before = '') =>
  ($.prompt as unknown as { edit: (e: object) => Promise<unknown> }).edit({ origin: { kind: 'composer' }, text: before, cursor: before.length, start: before.length, end: before.length, inputText: char })

async function paintedXs($: Engine): Promise<Set<number>> {
  const ui = await $.ui.mount(UNDERLAY)
  const raster = await ui.find({ type: 'Raster' })
  const cells = String((raster?.props as { cells?: string })?.cells ?? '')
  await ui.unmount()
  const bytes = Uint8Array.from(atob(cells), c => c.charCodeAt(0))
  const words = new Uint32Array(bytes.buffer)
  const xs = new Set<number>()
  for (let i = 0; i < words.length; i += 3) if (words[i] !== 0x20) xs.add((i / 3) % 60)
  return xs
}

test('piano draws a full-height bar per key, on its own column, even with the scene off', async ($, on) => {
  const { store } = engine(on, [])
  on('prompt.edit', (_, e) => ({ text: e.text + e.inputText, cursor: e.cursor + e.inputText.length }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await scene($, 'off')
  expect(await scene($, 'keys piano')).toContain('Keystroke effect: piano')
  expect(store.get('keyEffect')).toBe('piano')

  expect((await paintedXs($)).size).toBe(0)
  await typeKey($, 'a')
  const afterA = await paintedXs($)
  expect(afterA.size).toBeGreaterThanOrEqual(1)
  await typeKey($, 'k', 'a')
  const afterK = await paintedXs($)
  expect(afterK.size).toBeGreaterThan(afterA.size)

  const ui = await $.ui.mount(UNDERLAY)
  const raster = await ui.find({ type: 'Raster' })
  expect(paintedColors(String((raster?.props as { cells?: string })?.cells ?? '')).length).toBeGreaterThanOrEqual(20)
  await ui.unmount()
  expect(await scene($, 'keys off')).toContain('off')
})

test('keystroke effects cycle in the menu, and one can be generated and deleted', async ($, on) => {
  const { store, asked } = engine(on, [{ name: 'heart-burst', about: 'Pink hearts burst from each key', shape: 'burst', glyphs: '♥·', colors: ['#ff7eb6'], size: 0.4, life: 0.4 }])
  on('ui.open', () => ({ value: { isPlaced: true } }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount(PICKER)

  await press($, 'keys:cycle')
  expect(store.get('keyEffect')).toBe('ripple')
  await press($, 'keys:cycle')
  expect(store.get('keyEffect')).toBe('sparkle')

  await $.ui.input({ plugin: 'ambient-scenes', key: 'fx:0', text: 'pink hearts bursting' })
  await settle()
  expect(asked[0]?.prompt).toContain('pink hearts bursting')
  expect((store.get('effects') as { name: string; shape: string }[]).map(fx => `${fx.name}:${fx.shape}`)).toEqual(['heart-burst:burst'])
  expect(store.get('keyEffect')).toBe('heart-burst')

  await press($, 'keys:delete')
  expect((store.get('effects') as unknown[]).length).toBe(1)
  await press($, 'keys:delete')
  await settle()
  expect((store.get('effects') as unknown[]).length).toBe(0)
  expect(store.get('keyEffect')).toBe('off')
  expect(await scene($, 'keys delete ripple')).toContain('built in')
  await ui.unmount()
})
