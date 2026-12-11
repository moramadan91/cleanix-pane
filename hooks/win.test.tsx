import { expect, test } from 'claude-code/testing'
import { encodePs, psQuote, parseWinApps, parseWinSizes, parseWinBig, parseWinMissing, buildWinCandidates, WIN_ADMIN, winAdminArgv, parseWinTemperature, parseWinLive, windowsDeleteConfirmText } from './win'

test('PowerShell quoting and UTF-16LE command encoding', async () => {
  expect(psQuote("C:\\Users\\O'Brien\\a b")).toBe("'C:\\Users\\O''Brien\\a b'")
  const bytes = Uint8Array.from(atob(encodePs("'abc")), c => c.charCodeAt(0))
  expect(Array.from(bytes)).toEqual([39,0,97,0,98,0,99,0])
})
test('Windows app parser groups top five and protects system processes', async () => {
  const apps = parseWinApps(JSON.stringify([
    {name:'Claude',kb:90,pids:[1]},{name:'explorer',kb:80,pids:[2]},
    {name:'Chrome',kb:100,pids:[3,4]},{name:'Code',kb:70,pids:[5]},{name:'One',kb:60,pids:[6]},{name:'Two',kb:50,pids:[7]},{name:'Three',kb:40,pids:[8]},
  ]))
  expect(apps).toHaveLength(5)
  expect(apps.find(a=>a.name==='Claude')?.quitBy).toBe(undefined)
  expect(apps.find(a=>a.name==='explorer')?.quitBy).toBe(undefined)
  expect(apps[0]?.name).toBe('Chrome')
  expect(parseWinApps('{"name":"Single","kb":12,"pids":[1,"2",0,-1]}')[0]?.pids).toEqual([1])
})
test('Windows sizes, big files and missing paths parse', async () => {
  expect(parseWinSizes('[{"path":"C:\\\\x","bytes":2048}]').get('C:\\x')).toBe(2)
  expect(parseWinBig('[{"path":"C:\\\\Users\\\\x\\\\large.bin","bytes":3145728}]')[0]?.label).toBe('large.bin')
  expect([...parseWinMissing('["C:\\\\gone"]')]).toEqual(['C:\\gone'])
  expect(parseWinSizes('{"path":"C:\\\\one","bytes":1024}').get('C:\\one')).toBe(1)
  expect(parseWinBig('{"path":"C:\\\\one.bin","bytes":1024}')[0]?.label).toBe('one.bin')
  expect([...parseWinMissing('"C:\\\\gone"')]).toEqual(['C:\\gone'])
})
test('Windows build candidates use backslashes and protected folders', async () => {
  const found = ['C:\\Users\\x\\shop\\node_modules','C:\\Users\\x\\tools\\node_modules','C:\\Users\\x\\src-tauri\\target','C:\\Users\\x\\app\\target']
  const rels = buildWinCandidates('C:\\Users\\x', found, ['tools/node_modules']).map(x=>x.rel)
  expect(rels.includes('shop\\node_modules')).toBe(true)
  expect(rels.includes('tools\\node_modules')).toBe(false)
  expect(rels.includes('src-tauri\\target')).toBe(true)
  expect(rels.includes('app\\target')).toBe(false)
})

test('Windows admin actions use fixed inner scripts encoded as base64', async () => {
  expect(Object.values(WIN_ADMIN).every(script => !script.includes('${'))).toBe(true)
  for (const action of Object.keys(WIN_ADMIN) as (keyof typeof WIN_ADMIN)[]) {
    const argv = winAdminArgv(action).argv
    expect(argv[0]).toBe('powershell.exe')
    const bytes = Uint8Array.from(atob(argv[argv.length - 1]!), c => c.charCodeAt(0))
    const outer = Array.from({ length: bytes.length / 2 }, (_, i) => String.fromCharCode(bytes[i * 2]! | (bytes[i * 2 + 1]! << 8))).join('')
    expect(outer).toContain(`'${encodePs(WIN_ADMIN[action])}'`)
    expect(outer).not.toContain(WIN_ADMIN[action])
    expect(outer).toContain('Start-Process powershell.exe -Verb RunAs -Wait -WindowStyle Hidden')
  }
})
test('Windows thermal and live response parsers handle arrays and garbage', async () => {
  expect(parseWinTemperature('[41.5,55,49]')).toBe(55)
  expect(parseWinTemperature('[]')).toBe(undefined)
  expect(parseWinTemperature('garbage')).toBe(undefined)
  expect(parseWinTemperature('55')).toBe(55)
  const live = parseWinLive('{"disk":{"Size":100000,"FreeSpace":25000},"ram":{"totalKb":8000,"freePct":25},"apps":[{"name":"Chrome","kb":200,"pids":[1]}],"missing":["C:\\\\gone"]}')
  expect(live?.disk.freeKb).toBe(Math.round(25000 / 1024))
  expect(live?.totalKb).toBe(8000)
  expect(live?.apps[0]?.name).toBe('Chrome')
  expect([...live!.missing]).toEqual(['C:\\gone'])
  expect(parseWinLive('garbage')).toBe(undefined)
})
test('Windows cache deletion confirmation explains direct deletion', async () => {
  expect(windowsDeleteConfirmText(true)).toContain('العناصر المحددة هتتنقل لسلة المحذوفات.')
  expect(windowsDeleteConfirmText(true)).toContain('المؤقت والكاش المحددين هيتحذفوا على طول')
  expect(windowsDeleteConfirmText(false)).toContain('هتتنقل لسلة المحذوفات')
})

test('Windows pane initially shows scan prompt without simulator controls', async ($, on) => {
  on('session.info', () => ({ value: { platform: 'windows', transcriptPath: '' } }))
  on('process.run', () => ({ value: { exitCode: 0, stdout: 'C:\\Users\\x\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  const ui = await $.ui.mount({ plugin: 'disk-scan', component: 'Pane', requestId: 'disk-scan', surface: 'desktop', props: { title: 'Cleanix', isFocused: false, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} } })
  expect((await ui.find({ type: 'Text', text: /لسه مفيش فحص/ }))?.text).toBe('لسه مفيش فحص.')
  expect(await ui.find({ type: 'Text', text: /سيميوليتور/ })).toBe(undefined)
  await ui.unmount()
})
