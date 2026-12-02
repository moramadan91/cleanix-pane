import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Cat, Disk, Item, Scan, Upd } from '../types'

const PANE = 'disk-scan'
const TITLE = 'Cleanix'
// Bump a shape when its value's fields change: an older stored value is then declined.
const scanA = atom({ plugin: 'disk-scan', key: 'scan' } as const, null as Scan | null, { shape: 'scan-2' })
const busyA = atom({ plugin: 'disk-scan', key: 'busy' } as const, '', { shape: 'busy-1' })
const tabA = atom({ plugin: 'disk-scan', key: 'tab' } as const, 'safe' as Cat, { shape: 'tab-2' })
const checkedA = atom({ plugin: 'disk-scan', key: 'checked' } as const, [] as string[], { shape: 'checked-1' })
const freedA = atom({ plugin: 'disk-scan', key: 'freed' } as const, '', { shape: 'freed-1' })
const updA = atom({ plugin: 'disk-scan', key: 'upd' } as const, { step: 'idle' } as Upd, { shape: 'upd-1' })

const REPO = 'moramadan91/cleanix-pane'
const MARKETPLACE = 'cleanix-pane'
const REMOTE_MANIFEST = `https://raw.githubusercontent.com/${REPO}/main/.claude-plugin/plugin.json`

// Fixed rules: a path is "safe" only when it rebuilds itself (cache, build output).
type Rule = { rel: string; label: string; note: string; cat: Cat }
const RULES: Rule[] = [
  { rel: '.gradle', label: 'كاش Gradle', note: 'بيتحمّل تاني مع أول build', cat: 'safe' },
  { rel: '.npm/_npx', label: 'كاش npx', note: 'بيتحمّل تاني', cat: 'safe' },
  { rel: '.cache/uv', label: 'كاش uv', note: 'بيتحمّل تاني', cat: 'safe' },
  { rel: '.cache/hyperframes', label: 'كاش HyperFrames', note: 'بيتحمّل تاني', cat: 'safe' },
  { rel: 'Library/Caches/Adobe', label: 'كاش Adobe', note: 'Adobe بيبنيه تاني', cat: 'safe' },
  { rel: '.ollama/models', label: 'موديلات Ollama', note: 'امسح موديل بـ ollama rm', cat: 'decide' },
  { rel: 'Library/Application Support/Google/Chrome', label: 'بيانات Chrome', note: 'امسحها من جوه Chrome', cat: 'decide' },
  { rel: 'Library/Application Support/BraveSoftware', label: 'بيانات Brave', note: 'امسحها من جوه Brave', cat: 'decide' },
  { rel: 'Library/Application Support/Microsoft Edge', label: 'بيانات Edge', note: 'امسحها من جوه Edge', cat: 'decide' },
  { rel: 'Downloads', label: 'التنزيلات', note: 'ملفاتك، راجعها بنفسك', cat: 'decide' },
  { rel: '.claude', label: 'Claude', note: 'جلسات وإعدادات', cat: 'keep' },
  { rel: '.codex', label: 'Codex', note: 'جلسات وإعدادات', cat: 'keep' },
  { rel: '.cache/codex-runtimes', label: 'Codex runtime', note: 'Codex بيحتاجه', cat: 'keep' },
  { rel: '.cache/whisper', label: 'موديلات Whisper', note: 'بتتحمّل تاني بس بتاخد وقت', cat: 'keep' },
  { rel: '.venvs', label: 'بيئات Python', note: 'أدوات Python المتنصبة', cat: 'keep' },
  { rel: '.local', label: 'أدوات محلية', note: 'برامج سطر الأوامر', cat: 'keep' },
  { rel: 'Library/Application Support/Adobe', label: 'إعدادات Adobe', note: 'إعدادات البرامج', cat: 'keep' },
]

export const gb = (kb: number) =>
  kb >= 1048576 ? `${(kb / 1048576).toFixed(1)}GB` : `${Math.round(kb / 1024)}MB`
// Keeps a number left-to-right inside an Arabic line, so "12GB" doesn't flip around the words.
const ltr = (s: string) => `⁦${s}⁩`

export const parseProtected = (value: unknown) =>
  String(value ?? 'node_modules').split(',').map(s => s.trim().replace(/^~?\/+|\/+$/g, '')).filter(Boolean)

export const buildCandidates = (home: string, found: string[], protectedRels: string[]) => {
  const seen = new Set(RULES.map(r => `${home}/${r.rel}`))
  const extra: Rule[] = []
  for (const path of found) {
    const rel = path.slice(home.length + 1)
    if (!rel || seen.has(path) || protectedRels.includes(rel)) continue
    const isBuild = path.endsWith('/node_modules') || path.endsWith('/.next') || path.endsWith('/src-tauri/target')
    if (!isBuild) continue
    const parts = rel.split('/')
    const kind = parts[parts.length - 1] === 'target' ? 'build Rust' : parts[parts.length - 1]
    const project = parts[parts.length - 1] === 'target' ? parts[parts.length - 3] : parts[parts.length - 2]
    extra.push({ rel, label: `${kind} · ${project}`, note: 'بيرجع بـ npm install أو build', cat: 'safe' })
    seen.add(path)
  }
  return [...RULES, ...extra]
}

export const parseDu = (out: string) => {
  const sizes = new Map<string, number>()
  for (const line of out.split('\n')) {
    const tab = line.indexOf('\t')
    if (tab > 0) sizes.set(line.slice(tab + 1), Number(line.slice(0, tab)))
  }
  return sizes
}

// True when version a is newer than b ("0.3.0" > "0.2.9").
export const isNewer = (a: string, b: string) => {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return d > 0
  }
  return false
}

export const parseDf = (out: string): Disk => {
  const cols = out.trim().split('\n').pop()!.trim().split(/\s+/)
  return { totalKb: Number(cols[1]), usedKb: Number(cols[2]), freeKb: Number(cols[3]) }
}

// `stat -f '%z%t%N'` lines: size in bytes, a tab, the path.
export const parseBig = (out: string, home: string): Item[] =>
  [...parseDu(out)].map(([path, bytes]) => {
    const parts = path.split('/')
    return {
      path,
      label: parts[parts.length - 1] ?? path,
      note: `في ~/${parts.slice(0, -1).join('/').slice(home.length + 1)}`,
      kb: Math.round(bytes / 1024),
      cat: 'big' as const,
    }
  })

type SimJson = { devices?: Record<string, { udid: string; name: string; state: string; dataPathSize?: number }[]> }
export const parseSims = (json: string, home: string): Item[] => {
  const devices = (JSON.parse(json) as SimJson).devices ?? {}
  return Object.entries(devices).flatMap(([runtime, list]) => {
    const os = runtime.split('.').pop()!.split('-').slice(0, 3)
    const osLabel = `${os[0]} ${os.slice(1).join('.')}`
    return list.map(sim => ({
      path: `${home}/Library/Developer/CoreSimulator/Devices/${sim.udid}`,
      label: `سيميوليتور ${sim.name} · ${osLabel}`,
      note: sim.state === 'Booted' ? 'شغال دلوقتي، اقفله الأول' : 'المسح بيشيل التطبيقات وبياناتها اللي جواه',
      kb: Math.round((sim.dataPathSize ?? 0) / 1024),
      cat: 'decide' as const,
      udid: sim.udid,
    }))
  })
}

let home = ''

export const updLine = (u: Upd, isInstalled: boolean) => {
  const v = u.version ? ltr(u.version) : ''
  switch (u.step) {
    case 'checking': return 'بدوّر على تحديثات…'
    case 'latest': return `عندك آخر نسخة (${v}).`
    case 'available': return isInstalled
      ? `فيه نسخة جديدة متاحة للتحميل (${v}).`
      : `فيه نسخة جديدة (${v})، بس النسخة دي متحمّلة من فولدر على جهازك. حدّثها بـ git pull.`
    case 'updating': return `بحمّل النسخة ${v}…`
    case 'done': return `اتحمّلت النسخة ${v}. اقفل Claude وافتحه تاني عشان تشتغل.`
    case 'manual': return `التحديث الأوتوماتيك ماشتغلش. اكتب الأمرين دول: /plugin marketplace update ${MARKETPLACE} ثم /plugin update disk-scan@${MARKETPLACE}`
    case 'error': return u.text ?? 'حصلت مشكلة.'
    default: return ''
  }
}

export const register: Register = (on, options) => {
  const protectedRels = parseProtected(options.protectedFolders)

  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'cleanix', description: 'افتح لوحة Cleanix لفحص الجهاز' })
    return next(e)
  })

  on('command.run', { command: 'cleanix' }, async $ => {
    await $.ui.open({ id: PANE, title: TITLE })
    return { text: 'اتفتحت لوحة Cleanix.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const scan = await read($, scanA)
    const busy = await read($, busyA)
    const tab = await read($, tabA)
    const checked = await read($, checkedA)
    const freed = await read($, freedA)
    home ||= (await $.process.run(['printenv', 'HOME'])).stdout.trim()
    const trash = `${home}/.Trash`

    const disk = async () => parseDf((await $.process.run(['df', '-k', '/System/Volumes/Data'])).stdout)
    const ask = (q: string, yes: string) => $.ui.ask(q, [yes, 'لا']).then(a => a === yes, () => false)
    const afterDelete = async (gone: string[], extraTrashKb: number) => {
      const before = scan!.disk.freeKb
      const now = await disk()
      await update($, scanA, s => s && {
        ...s,
        disk: now,
        trashKb: s.trashKb + extraTrashKb,
        items: s.items.filter(i => !gone.includes(i.path)),
      })
      return now.freeKb - before
    }

    const runScan = async () => {
      await update($, busyA, () => 'بدوّر على الفولدرات والملفات الكبيرة…')
      try {
        const [found, big, sims] = await Promise.all([
          $.process.run(
            ['find', home, '-maxdepth', '6', '-type', 'd',
              '(', '-name', 'node_modules', '-o', '-name', '.next', '-o', '-name', 'target', ')',
              '-prune', '-not', '-path', '*/.*/*', '-not', '-path', `${home}/Library/*`],
            { timeoutMs: 300000 },
          ),
          $.process.run(
            ['find', home, '-xdev', '-type', 'f', '-size', '+1048576k',
              '-not', '-path', `${home}/Library/*`, '-not', '-path', `${trash}/*`,
              '-exec', 'stat', '-f', '%z%t%N', '{}', '+'],
            { timeoutMs: 600000 },
          ),
          $.process.run(['xcrun', 'simctl', 'list', 'devices', '-j']).catch(() => null),
        ])
        const rules = buildCandidates(home, found.stdout.split('\n').filter(Boolean), protectedRels)
        await update($, busyA, () => `بقيس ${rules.length} فولدر…`)
        const du = await $.process.run(['du', '-sk', trash, ...rules.map(r => `${home}/${r.rel}`)], { timeoutMs: 600000 })
        const sizes = parseDu(du.stdout)
        const simItems = sims?.exitCode === 0 ? parseSims(sims.stdout, home) : []
        const items: Item[] = [
          ...rules.map(r => ({ path: `${home}/${r.rel}`, label: r.label, note: r.note, cat: r.cat, kb: sizes.get(`${home}/${r.rel}`) ?? -1 })),
          ...parseBig(big.stdout, home),
          ...simItems,
        ]
          .filter(i => i.kb > 1024)
          .sort((a, b) => b.kb - a.kb)
        const now = await disk()
        const at = new Date().toTimeString().slice(0, 5)
        await update($, scanA, () => ({ disk: now, items, trashKb: sizes.get(trash) ?? 0, at }))
        await update($, checkedA, () => [])
        await update($, freedA, () => '')
      } finally {
        await update($, busyA, () => '')
      }
    }

    const toggle = (path: string) => update($, checkedA, list =>
      list.includes(path) ? list.filter(p => p !== path) : [...list, path])

    const removeChecked = async () => {
      const picked = (scan?.items ?? []).filter(i => i.cat === 'safe' && checked.includes(i.path))
      if (picked.length === 0) return
      const total = picked.reduce((s, i) => s + i.kb, 0)
      const ok = await ask(`هنقل ${ltr(gb(total))} للسلة: ${picked.map(i => i.label).join('، ')}. أكمّل؟`, 'أيوه، انقل للسلة')
      if (!ok) return
      const stamp = Date.now()
      try {
        for (const item of picked) {
          await update($, busyA, () => `بنقل ${item.label}…`)
          const name = item.path.split('/').slice(-2).join('-')
          await $.process.run(['mv', item.path, `${trash}/${name}-${stamp}`], { timeoutMs: 600000 })
        }
        await afterDelete(picked.map(i => i.path), total)
        await update($, checkedA, () => [])
        await update($, freedA, () => `اتنقل ${ltr(gb(total))} للسلة. فرّغ السلة عشان المساحة تفضى.`)
      } finally {
        await update($, busyA, () => '')
      }
    }

    const emptyTrash = async () => {
      const ok = await ask(`هفرّغ السلة (${ltr(gb(scan!.trashKb))}). المسح ده نهائي ومفيش رجوع. أكمّل؟`, 'أيوه، فرّغها')
      if (!ok) return
      await update($, busyA, () => 'بفرّغ السلة…')
      try {
        await $.process.run(['sh', '-c', 'rm -rf "$1"/* "$1"/.[!.]*', 'sh', trash], { timeoutMs: 600000 })
        await update($, scanA, s => s && { ...s, trashKb: 0 })
        const gained = await afterDelete([], 0)
        await update($, freedA, () => `فضّيت ${ltr(gb(Math.max(0, gained)))}.`)
      } finally {
        await update($, busyA, () => '')
      }
    }

    const deleteSim = async (item: Item) => {
      const ok = await ask(`همسح ${item.label} (${ltr(gb(item.kb))}) بكل التطبيقات اللي جواه. أكمّل؟`, 'أيوه، امسحه')
      if (!ok) return
      await update($, busyA, () => `بمسح ${item.label}…`)
      try {
        const done = await $.process.run(['xcrun', 'simctl', 'delete', item.udid!], { timeoutMs: 120000 })
        if (done.exitCode !== 0) {
          await update($, freedA, () => `ما اتمسحش: ${done.stderr.trim().split('\n')[0]}`)
          return
        }
        const gained = await afterDelete([item.path], 0)
        await update($, freedA, () => `فضّيت ${ltr(gb(Math.max(0, gained)))}.`)
      } finally {
        await update($, busyA, () => '')
      }
    }

    const reveal = (path: string) => $.process.run(['open', '-R', path])

    const upd = await read($, updA)
    // An install from the marketplace lives in the plugin cache; a folder Claude loads from disk does not.
    const isInstalled = $.plugin.root.includes('/.claude/plugins/cache/')
    const checkUpdate = async () => {
      await update($, updA, (): Upd => ({ step: 'checking' }))
      try {
        const local = JSON.parse(await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`)).version as string
        const res = await $.http.fetch(REMOTE_MANIFEST)
        if (!res.ok) throw new Error(`GitHub ${res.status}`)
        const remote = JSON.parse(res.text).version as string
        await update($, updA, (): Upd => isNewer(remote, local) ? { step: 'available', version: remote } : { step: 'latest', version: local })
      } catch (err) {
        await update($, updA, (): Upd => ({ step: 'error', text: `مقدرتش أوصل لـ GitHub: ${String(err).split('\n')[0]}` }))
      }
    }
    // The new version is in place once its folder sits beside the running one in the plugin cache.
    const hasVersion = async (version: string) =>
      (await $.process.run(['test', '-d', `${$.plugin.root.replace(/\/[^/]+\/?$/, '')}/${version}`])).exitCode === 0
    // Claude's own /plugin command first, so no separate CLI is needed; the CLI only as a fallback.
    const installUpdate = async () => {
      const version = upd.version ?? ''
      await update($, updA, (s): Upd => ({ ...s, step: 'updating' }))
      for (const args of [`marketplace update ${MARKETPLACE}`, `update disk-scan@${MARKETPLACE}`]) {
        await $.command.run({ command: 'plugin', args }).catch(() => null)
      }
      if (!(await hasVersion(version))) {
        await $.process.run(['claude', 'plugin', 'marketplace', 'update', MARKETPLACE], { timeoutMs: 300000 }).catch(() => null)
        await $.process.run(['claude', 'plugin', 'update', `disk-scan@${MARKETPLACE}`], { timeoutMs: 300000 }).catch(() => null)
      }
      const ok = await hasVersion(version)
      await update($, updA, (s): Upd => ({ ...s, step: ok ? 'done' : 'manual' }))
    }
    // A press hook has a 10s budget; a scan or a confirmation the person reads takes longer,
    // so the work runs on after the press returns, and a failure shows in the pane.
    const detach = (work: () => Promise<unknown>) => {
      void work().catch(async (err: unknown) => {
        await update($, busyA, () => '')
        await update($, freedA, () => `حصلت مشكلة: ${String(err).split('\n')[0]}`)
      })
    }

    const width = Math.max(10, Math.min(28, (e.props.bodyColumns ?? 40) - 8))
    const d = scan?.disk
    const filled = d ? Math.round((d.usedKb / d.totalKb) * width) : 0
    const items = (scan?.items ?? []).filter(i => i.cat === tab)
    const safeTotal = (scan?.items ?? []).filter(i => i.cat === 'safe' && checked.includes(i.path)).reduce((s, i) => s + i.kb, 0)
    const tabs: [Cat, string][] = [['safe', '🟢 آمن'], ['big', '📦 ملفات كبيرة'], ['decide', '🟡 قرارك'], ['keep', '🔴 سيبه']]

    return (
      <Box flexDirection="column" gap={1} paddingX={1}>
        {d ? (
          <Box flexDirection="column">
            <Text bold>فاضي {ltr(gb(d.freeKb))} من {ltr(gb(d.totalKb))}</Text>
            <Text>{'█'.repeat(filled)}{'░'.repeat(width - filled)}</Text>
            <Text dimColor>مستخدم {ltr(gb(d.usedKb))} · آخر فحص {ltr(scan!.at)}</Text>
          </Box>
        ) : (
          <Text dimColor>لسه مفيش فحص.</Text>
        )}
        {busy ? (
          <Text color="yellow">{busy}</Text>
        ) : (
          <Box flexDirection="row" flexWrap="wrap" gap={1}>
            <Button key="scan" variant="primary" onPress={() => detach(runScan)}>افحص</Button>
            {upd.step === 'available' && isInstalled ? (
              <Button key="update" variant="primary" onPress={() => detach(installUpdate)}>حدّث الآن</Button>
            ) : upd.step === 'checking' || upd.step === 'updating' ? null : (
              <Button key="check-update" variant="secondary" onPress={() => detach(checkUpdate)}>🔄 تحديثات</Button>
            )}
            {scan && scan.trashKb > 1024 && (
              <Button key="empty-trash" variant="secondary" onPress={() => detach(emptyTrash)}>فرّغ السلة ({ltr(gb(scan.trashKb))})</Button>
            )}
          </Box>
        )}
        {upd.step !== 'idle' && <Text color={upd.step === 'error' || upd.step === 'manual' ? 'yellow' : 'green'}>{updLine(upd, isInstalled)}</Text>}
        {freed && <Text color="green">{freed}</Text>}
        {scan && (
          <Box flexDirection="row" flexWrap="wrap" gap={1}>
            {tabs.map(([cat, name]) => (
              <Button key={`tab-${cat}`} variant={cat === tab ? 'primary' : 'secondary'} onPress={() => update($, tabA, () => cat)}>
                {name}
              </Button>
            ))}
          </Box>
        )}
        {scan && items.length === 0 && <Text dimColor>مفيش حاجة هنا.</Text>}
        {items.map(item => (
          <Box flexDirection="column">
            {item.cat === 'safe' ? (
              <Button key={`pick-${item.path}`} plain onPress={() => toggle(item.path)}>
                {checked.includes(item.path) ? '☑' : '☐'} {item.label} · {ltr(gb(item.kb))}
              </Button>
            ) : (
              <Button key={`open-${item.path}`} plain onPress={() => reveal(item.path)}>
                {item.label} · {ltr(gb(item.kb))} ↗
              </Button>
            )}
            <Text dimColor>{item.note}</Text>
            {item.udid && !busy && (
              <Button key={`sim-${item.udid}`} variant="secondary" onPress={() => detach(() => deleteSim(item))}>امسح الجهاز ده</Button>
            )}
          </Box>
        ))}
        {tab === 'safe' && safeTotal > 0 && !busy && (
          <Button key="remove" variant="primary" onPress={() => detach(removeChecked)}>انقل المتعلّم للسلة ({ltr(gb(safeTotal))})</Button>
        )}
      </Box>
    )
  })
}
