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
