import { expect, test } from 'claude-code/testing'

import { ADMIN_CMDS, adminArgv, buildCandidates, gb, isNewer, livePaths, missingFromOutput, removeMissingItems, parseApps, parseBig, parseBrewSize, parseDf, parseDu, parseFreePct, parseMacmon, parseProtected, parseRuntimes, parseSims, parseThermal, PHOTOSHOP_PATTERN, photoshopRule, updLine } from './register'

test('system parsers read memory and thermal state', async () => {
  expect(parseFreePct('System-wide memory free percentage: 56%')).toBe(56)
  expect(parseFreePct('no memory data')).toBe(-1)
  expect(parseThermal('CPU_Speed_Limit = 100')).toEqual({ thermal: 'normal' })
  expect(parseThermal('CPU_Speed_Limit = 70')).toEqual({ thermal: 'throttled', speedLimit: 70 })
  expect(parseThermal('other output')).toEqual({ thermal: 'unknown' })
})

test('apps group by app bundle, protect Claude, and return top five', async () => {
  const apps = parseApps([
    '1 100 /Applications/Trello.app/Contents/Frameworks/Trello Helper (Renderer).app/Contents/MacOS/Trello Helper',
    '2 200 /Applications/Trello.app/Contents/MacOS/Trello',
    '3 900 /Applications/Claude.app/Contents/MacOS/Claude',
    '4 350 /usr/bin/python3',
    '5 500 /Applications/Zed.app/Contents/MacOS/Zed',
    '6 400 /Applications/Slack.app/Contents/MacOS/Slack',
    '7 300 /Applications/Safari.app/Contents/MacOS/Safari',
    '8 250 /Applications/Mail.app/Contents/MacOS/Mail',
  ].join('\n'), '/Users/x')
  expect(apps[0]!.name).toBe('Claude')
  expect(apps[0]!.quitBy).toBe(undefined)
  expect(apps.find(a => a.name === 'Trello')?.kb).toBe(300)
  expect(apps.find(a => a.name === 'python3')?.name).toBe('python3')
  expect(apps).toHaveLength(5)
  expect(apps[4]!.kb).toBeLessThan(apps[3]!.kb)
  const mixed = parseApps([
    '9 10 /Applications/Editor.app/Contents/MacOS/Editor',
    '10 20 /Applications/Claude.app/Contents/Frameworks/Helper.app/Contents/MacOS/Helper',
  ].join('\n'), '/Users/x')
  expect(mixed[0]!.quitBy).toBe(undefined)
  expect(parseApps('11 10 /Applications/Bad;Name.app/Contents/MacOS/Bad', '/Users/x')[0]!.quitBy).toBe(undefined)
})

test('Photoshop cache is safe only when Photoshop is closed', async () => {
  expect(PHOTOSHOP_PATTERN).toBe('Adobe Photoshop( [0-9]+)?\\.app/Contents/MacOS/')
  expect(photoshopRule(false)).toEqual({ rel: 'Library/Caches/com.adobe.Photoshop', label: 'كاش Photoshop', note: 'Photoshop بيبنيه تاني', cat: 'safe', ifDel: 'البرنامج بيبنيه تاني لوحده، وأول استخدام ممكن يبقى أبطأ شوية.', ifKeep: 'مساحة بس، مفيش فايدة تانية.' })
  expect(photoshopRule(true)).toEqual({ rel: 'Library/Caches/com.adobe.Photoshop', label: 'كاش Photoshop', note: 'Photoshop مفتوح دلوقتي. اقفله وافحص تاني عشان تقدر تمسحه.', cat: 'decide', ifDel: 'اقفل Photoshop الأول. بعد المسح Photoshop بيبنيه تاني، وأول فتح ممكن يبقى أبطأ شوية.', ifKeep: 'Photoshop بيستخدمه عشان يفتح ملفاتك أسرع.' })
})

test('Homebrew cleanup size parses common units', async () => {
  expect(parseBrewSize('This cleanup would free approximately 344.6MB')).toBe(Math.round(344.6 * 1024))
  expect(parseBrewSize('free approximately 1.5GB')).toBe(1572864)
  expect(parseBrewSize('free approximately 1,024.5TB')).toBe(Math.round(1024.5 * 1073741824))
  expect(parseBrewSize('nothing to clean')).toBe(0)
})

test('deletable runtimes include duplicate and recent notes', async () => {
  const runtimes = parseRuntimes(JSON.stringify({
    a: { identifier: 'a', version: '27.0', build: 'A', sizeBytes: 2048, deletable: true, lastUsedAt: '2026-12-10T00:00:00Z' },
    b: { identifier: 'b', version: '27.0', build: 'B', sizeBytes: 1024, deletable: true },
    c: { identifier: 'c', version: '26.0', build: 'C', sizeBytes: 1024, deletable: false },
    d: { identifier: 'd', version: '25.0', build: 'D', sizeBytes: 1024, deletable: true, lastUsedAt: '2026-11-20T00:00:00Z' },
  }), new Date('2026-12-11T00:00:00Z'))
  expect(runtimes).toHaveLength(3)
  expect(runtimes[0]!.note).toBe('نسخة مكررة من نفس الإصدار، مسح واحدة منهم آمن')
  expect(runtimes[0]!.ifDel).toBe('تفضى ⁦0MB⁩، والسيميوليتورات هتشتغل على النسخة التانية من نفس الإصدار.')
  expect(runtimes[0]!.ifKeep).toBe('نسختين من نفس الإصدار، واحدة منهم مساحة على الفاضي.')
  expect(runtimes[2]!.note).toBe('اتستخدم قريب، سيبه لو بتشغّل سيميوليتور عليه')
  const withoutIds = parseRuntimes(JSON.stringify({ a: { version: '1', deletable: true }, b: { identifier: 'b', version: '', deletable: true } }), new Date())
  expect(withoutIds).toHaveLength(1)
  expect(withoutIds[0]!.note).not.toContain('مكررة')
})

test('macmon temperatures, power and swap parse defensively', async () => {
  expect(parseMacmon('{"temp":{"cpu_temp_avg":52.4,"gpu_temp_avg":47.0},"memory":{"ram_total":25769803776,"ram_usage":12000000000,"swap_total":2147483648,"swap_usage":1288490188},"all_power":8.13}')).toEqual({ cpuC: 52.4, gpuC: 47, watts: 8.13, swapKb: 1288490188 / 1024 })
  expect(parseMacmon('garbage')).toEqual({})
})

test('admin commands use escaped AppleScript string literals', async () => {
  expect(adminArgv('/bin/echo a"b\\c', 'Cleanix "admin"')).toEqual(['osascript', '-e', 'do shell script "/bin/echo a\\"b\\\\c" with administrator privileges with prompt "Cleanix \\"admin\\""'])
  expect(Object.values(ADMIN_CMDS).every(cmd => !cmd.includes('${'))).toBe(true)
})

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
  expect(rules.find(r => r.rel === 'shop/node_modules')?.ifDel).toBe('المشروع مش هيشتغل لحد ما تكتب npm install جواه.')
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

test('live item helpers skip pseudo paths and remove printed missing paths', async () => {
  const items = [
    { path: '/h/a', label: 'a', note: '', kb: 1, cat: 'safe' as const },
    { path: 'brew:cleanup', label: 'brew', note: '', kb: 1, cat: 'safe' as const },
    { path: 'runtime:r1', label: 'runtime', note: '', kb: 1, cat: 'decide' as const },
  ]
  expect(livePaths(items)).toEqual(['/h/a'])
  expect([...missingFromOutput('/h/a\n')]).toEqual(['/h/a'])
  expect(removeMissingItems(items, '/h/a\n').map(i => i.path)).toEqual(['brew:cleanup', 'runtime:r1'])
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
        { udid: 'U1', name: 'iPhone Duo', state: 'Booted', dataPathSize: 2097152 },
      ],
    },
  }), '/h')
  expect(sims[0]!.label).toBe('سيميوليتور iPhone Duo · iOS 27.2')
  expect(sims[0]!.udid).toBe('U1')
  expect(sims[0]!.kb).toBe(2048)
  expect(sims[0]!.path).toBe('/h/Library/Developer/CoreSimulator/Devices/U1')
  expect(sims[0]!.ifDel).toBe('الجهاز يختفي من Xcode ومعاه التطبيقات والبيانات التجريبية اللي جواه. تقدر تعمل جهاز جديد فاضي في أي وقت.')
  expect(sims[0]!.ifKeep).toBe('تطبيقاتك وبياناتك التجريبية فاضلة عليه.')
})

test('the pane offers a scan before any result', async ($, on) => {
  on('session.info', () => ({ value: { platform: 'macos', transcriptPath: '' } }))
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
  on('session.info', () => ({ value: { platform: 'macos', transcriptPath: '' } }))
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
