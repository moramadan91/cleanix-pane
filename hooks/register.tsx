import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Cat, Disk, Item, Scan } from '../types'

const PANE = 'disk-scan'
const TITLE = 'Cleanix'
const scanA = atom({ plugin: 'disk-scan', key: 'scan' } as const, null as Scan | null, { shape: 'scan-1' })
const busyA = atom({ plugin: 'disk-scan', key: 'busy' } as const, '', { shape: 'busy-1' })
const tabA = atom({ plugin: 'disk-scan', key: 'tab' } as const, 'safe' as Cat, { shape: 'tab-1' })
const checkedA = atom({ plugin: 'disk-scan', key: 'checked' } as const, [] as string[], { shape: 'checked-1' })
const freedA = atom({ plugin: 'disk-scan', key: 'freed' } as const, '', { shape: 'freed-1' })

// Fixed rules: a path is "safe" only when it rebuilds itself (cache, build output).
type Rule = { rel: string; label: string; note: string; cat: Cat }
const RULES: Rule[] = [
  { rel: '.Trash', label: 'سلة المهملات', note: 'التفريغ نهائي', cat: 'safe' },
  { rel: '.gradle', label: 'كاش Gradle', note: 'بيتحمّل تاني مع أول build', cat: 'safe' },
  { rel: '.npm/_npx', label: 'كاش npx', note: 'بيتحمّل تاني', cat: 'safe' },
  { rel: '.cache/uv', label: 'كاش uv', note: 'بيتحمّل تاني', cat: 'safe' },
  { rel: '.cache/hyperframes', label: 'كاش HyperFrames', note: 'بيتحمّل تاني', cat: 'safe' },
  { rel: 'Library/Caches/Adobe', label: 'كاش Adobe', note: 'Adobe بيبنيه تاني', cat: 'safe' },
  { rel: '.ollama/models', label: 'موديلات Ollama', note: 'امسح موديل بـ ollama rm', cat: 'decide' },
  { rel: 'Library/Developer/CoreSimulator/Devices', label: 'سيميوليتورات Xcode', note: 'بتمسح بيانات التطبيقات جواها', cat: 'decide' },
  { rel: 'Library/Application Support/Google/Chrome', label: 'بيانات Chrome', note: 'امسحها من جوه Chrome', cat: 'decide' },
  { rel: 'Library/Application Support/BraveSoftware', label: 'بيانات Brave', note: 'امسحها من جوه Brave', cat: 'decide' },
  { rel: 'Library/Application Support/Microsoft Edge', label: 'بيانات Edge', note: 'امسحها من جوه Edge', cat: 'decide' },
  { rel: 'Downloads', label: 'التنزيلات', note: 'ملفاتك، راجعها بنفسك', cat: 'decide' },
  { rel: '.claude', label: 'Claude', note: 'جلسات وإعدادات', cat: 'keep' },
  { rel: '.codex', label: 'Codex', note: 'جلسات وإعدادات', cat: 'keep' },
  { rel: '.cache/codex-runtimes', label: 'Codex runtime', note: 'Codex بيحتاجه', cat: 'keep' },
  { rel: '.cache/whisper', label: 'موديلات Whisper', note: 'سكريبتات الفيديو بتستخدمها', cat: 'keep' },
  { rel: '.venvs', label: 'بيئات Python', note: 'فيها whisper وأدوات الفيديو', cat: 'keep' },
  { rel: '.local', label: 'أدوات محلية', note: 'برامج سطر الأوامر', cat: 'keep' },
  { rel: 'Library/Application Support/Adobe', label: 'إعدادات Adobe', note: 'إعدادات البرامج', cat: 'keep' },
]
// node_modules a running tool may load: never offered for deletion. Add your own here.
const PROTECTED = ['node_modules']

export const gb = (kb: number) =>
  kb >= 1048576 ? `${(kb / 1048576).toFixed(1)}GB` : `${Math.round(kb / 1024)}MB`

export const buildCandidates = (home: string, found: string[]) => {
  const seen = new Set(RULES.map(r => `${home}/${r.rel}`))
  const extra: Rule[] = []
  for (const path of found) {
    const rel = path.slice(home.length + 1)
    if (!rel || seen.has(path) || PROTECTED.includes(rel)) continue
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

export const parseDf = (out: string): Disk => {
  const cols = out.trim().split('\n').pop()!.trim().split(/\s+/)
  return { totalKb: Number(cols[1]), usedKb: Number(cols[2]), freeKb: Number(cols[3]) }
}

let home = ''

export const register: Register = on => {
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

    const disk = async () => parseDf((await $.process.run(['df', '-k', '/System/Volumes/Data'])).stdout)

    const runScan = async () => {
      await update($, busyA, () => 'بدوّر على فولدرات build و node_modules…')
      try {
        const found = await $.process.run(
          ['find', home, '-maxdepth', '6', '-type', 'd',
            '(', '-name', 'node_modules', '-o', '-name', '.next', '-o', '-name', 'target', ')',
            '-prune', '-not', '-path', '*/.*/*', '-not', '-path', `${home}/Library/*`],
          { timeoutMs: 300000 },
        )
        const rules = buildCandidates(home, found.stdout.split('\n').filter(Boolean))
        await update($, busyA, () => `بقيس ${rules.length} فولدر…`)
        const du = await $.process.run(['du', '-sk', ...rules.map(r => `${home}/${r.rel}`)], { timeoutMs: 600000 })
        const sizes = parseDu(du.stdout)
        const items: Item[] = rules
          .map(r => ({ path: `${home}/${r.rel}`, label: r.label, note: r.note, cat: r.cat, kb: sizes.get(`${home}/${r.rel}`) ?? -1 }))
          .filter(i => i.kb > 1024)
          .sort((a, b) => b.kb - a.kb)
        const at = new Date().toTimeString().slice(0, 5)
        const now = await disk()
        await update($, scanA, () => ({ disk: now, items, at }))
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
      const names = picked.map(i => i.label).join('، ')
      const answer = await $.ui.ask(
        `هيتنقل للسلة (${gb(total)}): ${names}. لو السلة نفسها متعلّمة هتتفرّغ نهائي. أكمّل؟`,
        ['أيوه، امسح', 'لا'],
      ).catch(() => 'لا')
      if (answer !== 'أيوه، امسح') return
      const trash = `${home}/.Trash`
      const stamp = Date.now()
      for (const item of picked) {
        await update($, busyA, () => `بمسح ${item.label}…`)
        if (item.path === trash) {
          await $.process.run(['sh', '-c', 'rm -rf "$1"/* "$1"/.[!.]*', 'sh', trash], { timeoutMs: 600000 })
        } else {
          const name = item.path.split('/').slice(-2).join('-')
          await $.process.run(['mv', item.path, `${trash}/${name}-${stamp}`], { timeoutMs: 600000 })
        }
      }
      const before = scan!.disk.freeKb
      const diskNow = await disk()
      await update($, checkedA, () => [])
      await update($, scanA, s => s && ({
        disk: diskNow!,
        items: s.items.filter(i => !picked.some(p => p.path === i.path)),
        at: s.at,
      }))
      await update($, freedA, () => diskNow!.freeKb > before
        ? `فضّيت ${gb(diskNow!.freeKb - before)}. اللي اتنقل للسلة بيفضّي مساحة لما تفرّغها.`
        : 'اتنقل للسلة. فرّغ السلة عشان المساحة تفضى.')
      await update($, busyA, () => '')
    }

    const width = Math.max(10, Math.min(28, (e.props.bodyColumns ?? 40) - 8))
    const d = scan?.disk
    const filled = d ? Math.round((d.usedKb / d.totalKb) * width) : 0
    const items = (scan?.items ?? []).filter(i => i.cat === tab)
    const safeTotal = (scan?.items ?? []).filter(i => i.cat === 'safe' && checked.includes(i.path)).reduce((s, i) => s + i.kb, 0)
    const tabs: [Cat, string][] = [['safe', '🟢 آمن'], ['decide', '🟡 قرارك'], ['keep', '🔴 سيبه']]

    return (
      <Box flexDirection="column" gap={1} paddingX={1}>
        {d ? (
          <Box flexDirection="column" gap={0}>
            <Text bold>{gb(d.freeKb)} فاضي من {gb(d.totalKb)}</Text>
            <Text>{'█'.repeat(filled)}{'░'.repeat(width - filled)}</Text>
            <Text dimColor>مستخدم {gb(d.usedKb)} · آخر فحص {scan!.at}</Text>
          </Box>
        ) : (
          <Text dimColor>لسه مفيش فحص.</Text>
        )}
        {busy ? <Text color="yellow">{busy}</Text> : <Button key="scan" variant="primary" onPress={runScan}>افحص</Button>}
        {freed && <Text color="green">{freed}</Text>}
        {scan && (
          <Box flexDirection="row" gap={1}>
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
                {checked.includes(item.path) ? '☑' : '☐'} {item.label} · {gb(item.kb)}
              </Button>
            ) : (
              <Button key={`open-${item.path}`} plain onPress={() => $.process.run(['open', '-R', item.path])}>
                {item.label} · {gb(item.kb)} ↗
              </Button>
            )}
            <Text dimColor>{item.note}</Text>
          </Box>
        ))}
        {tab === 'safe' && safeTotal > 0 && !busy && (
          <Button key="remove" variant="primary" onPress={removeChecked}>امسح المتعلّم ({gb(safeTotal)})</Button>
        )}
      </Box>
    )
  })
}
