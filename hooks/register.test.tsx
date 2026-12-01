import { expect, test } from 'claude-code/testing'

import { buildCandidates, gb, parseDf, parseDu } from './register'

test('protected and non-build folders are never offered as safe', async () => {
  const rules = buildCandidates('/h', [
    '/h/node_modules',
    '/h/shop/node_modules',
    '/h/shop/.next',
    '/h/app/src-tauri/target',
    '/h/game/target',
  ])
  const rels = rules.map(r => r.rel)
  expect(rels.includes('node_modules')).toBe(false)
  expect(rels.includes('game/target')).toBe(false)
  expect(rels.includes('shop/node_modules')).toBe(true)
  expect(rels.includes('app/src-tauri/target')).toBe(true)
  expect(rules.find(r => r.rel === '.claude')?.cat).toBe('keep')
})

test('du, df and sizes parse', async () => {
  expect(parseDu('2048\t/h/a b\n').get('/h/a b')).toBe(2048)
  expect(parseDf('Filesystem 1024-blocks Used Available\n/dev/x 100 60 40 60% /').freeKb).toBe(40)
  expect(gb(2 * 1048576)).toBe('2.0GB')
  expect(gb(5120)).toBe('5MB')
})

test('the pane offers a scan before any result', async ($, on) => {
  on('process.run', () => ({ value: { exitCode: 0, stdout: '/Users/x\n', stderr: '' } }))
  const ui = await $.ui.mount({
    plugin: 'disk-scan',
    component: 'Pane',
    requestId: 'disk-scan',
    surface: 'desktop',
    props: { title: 'فحص الجهاز', isFocused: false, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} },
  })
  expect((await ui.find({ type: 'Text', text: /لسه مفيش فحص/ }))?.text).toBe('لسه مفيش فحص.')
  await ui.unmount()
})
