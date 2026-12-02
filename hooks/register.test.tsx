import { expect, test } from 'claude-code/testing'

import { buildCandidates, gb, isNewer, parseBig, parseDf, parseDu, parseProtected, parseSims, updLine } from './register'

test('protected and non-build folders are never offered as safe', async () => {
  const rules = buildCandidates('/h', [
    '/h/node_modules',
    '/h/tools/mcp/node_modules',
    '/h/shop/node_modules',
    '/h/shop/.next',
    '/h/app/src-tauri/target',
    '/h/game/target',
  ], parseProtected('node_modules, ~/tools/mcp/node_modules/'))
  const rels = rules.map(r => r.rel)
  expect(rels.includes('node_modules')).toBe(false)
  expect(rels.includes('tools/mcp/node_modules')).toBe(false)
  expect(rels.includes('game/target')).toBe(false)
  expect(rels.includes('shop/node_modules')).toBe(true)
  expect(rels.includes('app/src-tauri/target')).toBe(true)
  expect(rules.find(r => r.rel === '.claude')?.cat).toBe('keep')
  expect(rules.some(r => r.rel === '.Trash')).toBe(false)
})

test('du, df and sizes parse', async () => {
  expect(parseDu('2048\t/h/a b\n').get('/h/a b')).toBe(2048)
  expect(parseDf('Filesystem 1024-blocks Used Available\n/dev/x 100 60 40 60% /').freeKb).toBe(40)
  expect(gb(2 * 1048576)).toBe('2.0GB')
  expect(gb(5120)).toBe('5MB')
  expect(parseProtected(undefined)).toEqual(['node_modules'])
})

test('big files and simulators parse', async () => {
  const big = parseBig(`${3 * 1073741824}\t/h/Movies/cut 1.mov\n`, '/h')
  expect(big[0]!.label).toBe('cut 1.mov')
  expect(big[0]!.note).toBe('في ~/Movies')
  expect(big[0]!.kb).toBe(3 * 1048576)
  expect(big[0]!.cat).toBe('big')

  const sims = parseSims(JSON.stringify({
    devices: {
      'com.apple.CoreSimulator.SimRuntime.iOS-27-2-iPhone19-4': [
        { udid: 'U1', name: 'iPhone Duo', state: 'Shutdown', dataPathSize: 2097152 },
      ],
    },
  }), '/h')
  expect(sims[0]!.label).toBe('سيميوليتور iPhone Duo · iOS 27.2')
  expect(sims[0]!.udid).toBe('U1')
  expect(sims[0]!.kb).toBe(2048)
  expect(sims[0]!.path).toBe('/h/Library/Developer/CoreSimulator/Devices/U1')
})

test('the pane offers a scan before any result', async ($, on) => {
  on('process.run', () => ({ value: { exitCode: 0, stdout: '/Users/x\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({
      plugin: 'disk-scan',
      component: 'Pane',
      requestId: 'disk-scan',
      surface,
      props: { title: 'Cleanix', isFocused: false, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} },
    })
    expect((await ui.find({ type: 'Text', text: /لسه مفيش فحص/ }))?.text).toBe('لسه مفيش فحص.')
    await ui.unmount()
  }
})

test('a scan stored by the first version is declined', async ($, on) => {
  on('process.run', () => ({ value: { exitCode: 0, stdout: '/Users/x\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('state.get', () => ({ value: { value: { disk: { totalKb: 1, usedKb: 1, freeKb: 0 }, items: [], at: '10:00' }, version: 1 } }))
  const ui = await $.ui.mount({
    plugin: 'disk-scan',
    component: 'Pane',
    requestId: 'disk-scan',
    surface: 'desktop',
    props: { title: 'Cleanix', isFocused: false, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} },
  })
  expect((await ui.find({ type: 'Text', text: /لسه مفيش فحص/ }))?.text).toBe('لسه مفيش فحص.')
  await ui.unmount()
})

test('versions compare and the update line says what to do', async () => {
  expect(isNewer('0.3.0', '0.2.9')).toBe(true)
  expect(isNewer('0.10.0', '0.9.0')).toBe(true)
  expect(isNewer('0.2.0', '0.2.0')).toBe(false)
  expect(isNewer('0.1.9', '0.2.0')).toBe(false)
  expect(updLine({ step: 'latest', version: '0.3.0' }, true)).toContain('آخر نسخة')
  expect(updLine({ step: 'available', version: '0.4.0' }, true)).toContain('متاحة للتحميل')
  expect(updLine({ step: 'available', version: '0.4.0' }, false)).toContain('git pull')
  expect(updLine({ step: 'manual' }, true)).toContain('/plugin update disk-scan@cleanix-pane')
})
