import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Cat, Disk, Item, Scan, Sys, Upd } from '../types'
import { buildWinCandidates, parseWinApps, parseWinBig, parseWinLive, parseWinMissing, parseWinSizes, parseWinTemperature, ps, psQuote, winAdminArgv, winDisk, winRules, windowsDeleteConfirmText, WIN_ADMIN } from './win'

const PANE = 'disk-scan'
const TITLE = 'Cleanix'
// Bump a shape when its value's fields change: an older stored value is then declined.
const scanA = atom({ plugin: 'disk-scan', key: 'scan' } as const, null as Scan | null, { shape: 'scan-3' })
const busyA = atom({ plugin: 'disk-scan', key: 'busy' } as const, '', { shape: 'busy-1' })
const tabA = atom({ plugin: 'disk-scan', key: 'tab' } as const, 'safe' as Cat, { shape: 'tab-2' })
const checkedA = atom({ plugin: 'disk-scan', key: 'checked' } as const, [] as string[], { shape: 'checked-1' })
const freedA = atom({ plugin: 'disk-scan', key: 'freed' } as const, '', { shape: 'freed-1' })
const updA = atom({ plugin: 'disk-scan', key: 'upd' } as const, { step: 'idle' } as Upd, { shape: 'upd-1' })
const sysA = atom({ plugin: 'disk-scan', key: 'sys' } as const, null as Sys | null, { shape: 'sys-2' })
const liveA = atom({ plugin: 'disk-scan', key: 'live' } as const, true, { shape: 'live-1' })
const liveAtA = atom({ plugin: 'disk-scan', key: 'liveAt' } as const, '', { shape: 'liveAt-1' })

const REPO = 'moramadan91/cleanix-pane'
const MARKETPLACE = 'cleanix-pane'
const REMOTE_MANIFEST = `https://raw.githubusercontent.com/${REPO}/main/.claude-plugin/plugin.json`

// Fixed rules: a path is "safe" only when it rebuilds itself (cache, build output).
type Rule = { rel: string; label: string; note: string; cat: Cat; ifDel?: string; ifKeep?: string }
const RULES: Rule[] = [
  { rel: '.gradle', label: 'كاش Gradle', note: 'بيتحمّل تاني مع أول build', cat: 'safe', ifDel: 'البرنامج بيبنيه تاني لوحده، وأول استخدام ممكن يبقى أبطأ شوية.', ifKeep: 'مساحة بس، مفيش فايدة تانية.' },
  { rel: '.npm/_npx', label: 'كاش npx', note: 'بيتحمّل تاني', cat: 'safe', ifDel: 'البرنامج بيبنيه تاني لوحده، وأول استخدام ممكن يبقى أبطأ شوية.', ifKeep: 'مساحة بس، مفيش فايدة تانية.' },
  { rel: '.cache/uv', label: 'كاش uv', note: 'بيتحمّل تاني', cat: 'safe', ifDel: 'البرنامج بيبنيه تاني لوحده، وأول استخدام ممكن يبقى أبطأ شوية.', ifKeep: 'مساحة بس، مفيش فايدة تانية.' },
  { rel: '.cache/hyperframes', label: 'كاش HyperFrames', note: 'بيتحمّل تاني', cat: 'safe', ifDel: 'البرنامج بيبنيه تاني لوحده، وأول استخدام ممكن يبقى أبطأ شوية.', ifKeep: 'مساحة بس، مفيش فايدة تانية.' },
  { rel: 'Library/Caches/Adobe', label: 'كاش Adobe', note: 'Adobe بيبنيه تاني', cat: 'safe', ifDel: 'البرنامج بيبنيه تاني لوحده، وأول استخدام ممكن يبقى أبطأ شوية.', ifKeep: 'مساحة بس، مفيش فايدة تانية.' },
  { rel: 'Library/Caches/Google', label: 'كاش Chrome', note: 'Chrome بيبنيه تاني', cat: 'safe', ifDel: 'البرنامج بيبنيه تاني لوحده، وأول استخدام ممكن يبقى أبطأ شوية.', ifKeep: 'مساحة بس، مفيش فايدة تانية.' },
  { rel: 'Library/Caches/BraveSoftware', label: 'كاش Brave', note: 'Brave بيبنيه تاني', cat: 'safe', ifDel: 'البرنامج بيبنيه تاني لوحده، وأول استخدام ممكن يبقى أبطأ شوية.', ifKeep: 'مساحة بس، مفيش فايدة تانية.' },
  { rel: 'Library/Logs', label: 'سجلات البرامج', note: 'ملفات log قديمة، آمنة', cat: 'safe', ifDel: 'مفيش أي برنامج هيتأثر. بتخسر سجلات الأعطال القديمة بس.', ifKeep: 'مساحة بس.' },
  { rel: 'Library/Developer/Xcode/DerivedData', label: 'كاش Xcode (DerivedData)', note: 'بيتبني تاني مع أول build', cat: 'safe', ifDel: 'أول build في Xcode هيبقى أبطأ لأنه بيبني من الأول.', ifKeep: 'الـ build بيبقى أسرع.' },
  { rel: 'Library/Caches/pip', label: 'كاش pip', note: 'pip بيبنيه تاني', cat: 'safe', ifDel: 'البرنامج بيبنيه تاني لوحده، وأول استخدام ممكن يبقى أبطأ شوية.', ifKeep: 'مساحة بس، مفيش فايدة تانية.' },
  { rel: 'Library/Caches/com.adobe.Photoshop', label: 'كاش Photoshop', note: '', cat: 'safe' },
  { rel: '.ollama/models', label: 'موديلات Ollama', note: 'امسح موديل بـ ollama rm', cat: 'decide', ifDel: 'الموديلات تتمسح، وهتحتاج تنزّلها تاني بـ ollama pull.', ifKeep: 'تقدر تشغّل الموديلات من غير نت.' },
  { rel: 'Library/Application Support/Google/Chrome', label: 'بيانات Chrome', note: 'امسحها من جوه Chrome', cat: 'decide', ifDel: 'من جوه المتصفح: بتخرج من المواقع وتتمسح الهيستوري والكاش حسب اللي تختاره. الباسوردات والبوكماركس بتفضل لو مااخترتهاش.', ifKeep: 'مفيش ضرر، المتصفح بيستخدمها عشان يفتح أسرع ويفتكر دخولك.' },
  { rel: 'Library/Application Support/BraveSoftware', label: 'بيانات Brave', note: 'امسحها من جوه Brave', cat: 'decide', ifDel: 'من جوه المتصفح: بتخرج من المواقع وتتمسح الهيستوري والكاش حسب اللي تختاره. الباسوردات والبوكماركس بتفضل لو مااخترتهاش.', ifKeep: 'مفيش ضرر، المتصفح بيستخدمها عشان يفتح أسرع ويفتكر دخولك.' },
  { rel: 'Library/Application Support/Microsoft Edge', label: 'بيانات Edge', note: 'امسحها من جوه Edge', cat: 'decide', ifDel: 'من جوه المتصفح: بتخرج من المواقع وتتمسح الهيستوري والكاش حسب اللي تختاره. الباسوردات والبوكماركس بتفضل لو مااخترتهاش.', ifKeep: 'مفيش ضرر، المتصفح بيستخدمها عشان يفتح أسرع ويفتكر دخولك.' },
  { rel: 'Downloads', label: 'التنزيلات', note: 'ملفاتك، راجعها بنفسك', cat: 'decide', ifDel: 'الملف اللي تمسحه بيروح نهائي لو مالوش نسخة تانية. راجعهم واحد واحد.', ifKeep: 'مساحة بس.' },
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

export const parseFreePct = (out: string) => {
  const match = out.match(/System-wide memory free percentage:\s*(\d+(?:\.\d+)?)%/)
  return match ? Number(match[1]) : -1
}
export const PHOTOSHOP_PATTERN = 'Adobe Photoshop( [0-9]+)?\\.app/Contents/MacOS/'
export const parseMacmon = (out: string): Pick<Sys, 'cpuC' | 'gpuC' | 'watts' | 'swapKb'> => {
  try {
    const data = JSON.parse(out) as { temp?: { cpu_temp_avg?: unknown; gpu_temp_avg?: unknown }; all_power?: unknown; sys_power?: unknown; memory?: { swap_usage?: unknown } }
    const result: Pick<Sys, 'cpuC' | 'gpuC' | 'watts' | 'swapKb'> = {}
    const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
    if (finite(data.temp?.cpu_temp_avg)) result.cpuC = data.temp.cpu_temp_avg
    if (finite(data.temp?.gpu_temp_avg)) result.gpuC = data.temp.gpu_temp_avg
    const watts = finite(data.all_power) ? data.all_power : data.sys_power
    if (finite(watts)) result.watts = watts
    if (finite(data.memory?.swap_usage)) result.swapKb = data.memory.swap_usage / 1024
    return result
  } catch { return {} }
}
export const ADMIN_CMDS = {
  purge: '/usr/sbin/purge',
  dns: '/usr/bin/dscacheutil -flushcache; /usr/bin/killall -HUP mDNSResponder',
  logs: "/usr/bin/find /private/var/log -name '*.gz' -type f -delete; /usr/bin/find /Library/Logs/DiagnosticReports -type f -mtime +7 -delete",
} as const
export const adminArgv = (cmd: string, prompt: string) => {
  const shell = cmd.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  const message = prompt.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  return ['osascript', '-e', `do shell script "${shell}" with administrator privileges with prompt "${message}"`]
}
export const failureMessage = (result: { stderr: string; stdout: string; exitCode: number }) =>
  result.stderr.trim().split('\n')[0] || result.stdout.trim().split('\n')[0] || `exit ${result.exitCode}`
export const parseThermal = (out: string): Pick<Sys, 'thermal' | 'speedLimit'> => {
  const match = out.match(/CPU_Speed_Limit\s*=\s*(\d+)/)
  if (match) {
    const speedLimit = Number(match[1])
    return speedLimit < 100 ? { thermal: 'throttled', speedLimit } : { thermal: 'normal' }
  }
  return out.includes('No thermal warning level has been recorded') ? { thermal: 'normal' } : { thermal: 'unknown' }
}
export const parseApps = (out: string, home: string): Sys['apps'] => {
  const groups = new Map<string, { name: string; kb: number; pids: number[]; paths: string[]; bundle: boolean }>()
  for (const line of out.split('\n')) {
    const match = line.trim().match(/^(\d+)\s+(\d+)\s+(.+)$/)
    if (!match) continue
    const pid = Number(match[1]), kb = Number(match[2]), path = match[3]!
    const roots = ['/Applications/', `${home}/Applications/`]
    let name = ''
    for (const root of roots) {
      if (!path.startsWith(root)) continue
      const segment = path.slice(root.length).split('/')[0] ?? ''
      if (segment.endsWith('.app')) { name = segment.slice(0, -4); break }
    }
    const bundle = Boolean(name)
    if (!name) name = path.split('/').pop() ?? path
    const old = groups.get(name) ?? { name, kb: 0, pids: [], paths: [], bundle: false }
    old.kb += kb; old.pids.push(pid); old.paths.push(path); old.bundle ||= bundle
    groups.set(name, old)
  }
  return [...groups.values()].map(app => {
    const unsafe = app.paths.some(path => path.includes('/Claude.app/') || /claude/i.test(path.split('/').pop() ?? '')) || ['Finder', 'WindowServer', 'kernel_task', 'loginwindow'].includes(app.name)
    const safeName = /^[A-Za-z0-9 ._()+-]+$/.test(app.name)
    return { name: app.name, kb: app.kb, pids: app.pids, ...(app.bundle && !unsafe && safeName ? { quitBy: app.name } : {}) }
  }).sort((a, b) => b.kb - a.kb).slice(0, 5)
}
export const photoshopRule = (isRunning: boolean): Rule => ({ rel: 'Library/Caches/com.adobe.Photoshop', label: 'كاش Photoshop', note: isRunning ? 'Photoshop مفتوح دلوقتي. اقفله وافحص تاني عشان تقدر تمسحه.' : 'Photoshop بيبنيه تاني', cat: isRunning ? 'decide' : 'safe', ifDel: isRunning ? 'اقفل Photoshop الأول. بعد المسح Photoshop بيبنيه تاني، وأول فتح ممكن يبقى أبطأ شوية.' : 'البرنامج بيبنيه تاني لوحده، وأول استخدام ممكن يبقى أبطأ شوية.', ifKeep: isRunning ? 'Photoshop بيستخدمه عشان يفتح ملفاتك أسرع.' : 'مساحة بس، مفيش فايدة تانية.' })
export const parseBrewSize = (out: string) => {
  const match = out.replace(/,/g, '').match(/free approximately\s+([\d.]+)\s*(B|KB|MB|GB|TB)\b/i)
  if (!match) return 0
  const n = Number(match[1]), unit = match[2]!.toUpperCase()
  return Math.round(n * (unit === 'TB' ? 1073741824 : unit === 'GB' ? 1048576 : unit === 'MB' ? 1024 : unit === 'KB' ? 1 : 1 / 1024))
}
type RuntimeJson = Record<string, { identifier?: string; version?: string; build?: string; sizeBytes?: number; deletable?: boolean; lastUsedAt?: string }>
export const parseRuntimes = (json: string, now: Date): Item[] => {
  const data = JSON.parse(json) as RuntimeJson
  const entries = Object.values(data)
  return entries.filter(r => r.deletable === true && Boolean(r.identifier)).map(r => {
    const version = r.version ?? '', identifier = r.identifier ?? ''
    const duplicate = Boolean(version) && entries.some(other => other !== r && Boolean(other.version) && other.version === version)
    const used = r.lastUsedAt ? now.getTime() - new Date(r.lastUsedAt).getTime() <= 30 * 86400000 && now.getTime() >= new Date(r.lastUsedAt).getTime() : false
    const kb = Math.round((r.sizeBytes ?? 0) / 1024)
    const size = ltr(gb(kb))
    const consequences = duplicate
      ? { ifDel: `تفضى ${size}، والسيميوليتورات هتشتغل على النسخة التانية من نفس الإصدار.`, ifKeep: 'نسختين من نفس الإصدار، واحدة منهم مساحة على الفاضي.' }
      : used
        ? { ifDel: `أي سيميوليتور على iOS ${ltr(version)} مش هيفتح لحد ما تنزّله تاني من Xcode (تنزيل حوالي ${size}).`, ifKeep: `تقدر تجرّب تطبيقاتك على iOS ${ltr(version)}.` }
        : { ifDel: 'السيميوليتورات اللي عليه مش هتفتح لحد ما تنزّله تاني من Xcode.', ifKeep: 'مساحة محجوزة لإصدار مش بتستخدمه.' }
    return { path: `runtime:${identifier}`, label: `runtime iOS ${version} (${r.build ?? ''})`, note: duplicate ? 'نسخة مكررة من نفس الإصدار، مسح واحدة منهم آمن' : used ? 'اتستخدم قريب، سيبه لو بتشغّل سيميوليتور عليه' : 'مااتستخدمش من فترة', kb, cat: 'decide' as const, runtimeId: identifier, ...consequences }
  })
}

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
    const isModules = parts[parts.length - 1] === 'node_modules'
    const isNext = parts[parts.length - 1] === '.next'
    extra.push({
      rel, label: `${kind} · ${project}`, note: 'بيرجع بـ npm install أو build', cat: 'safe',
      ifDel: isModules ? 'المشروع مش هيشتغل لحد ما تكتب npm install جواه.' : isNext ? 'أول npm run dev أو build هيبقى أبطأ شوية.' : 'أول build هيبني من الأول، وده ممكن ياخد دقايق.',
      ifKeep: isModules ? 'المشروع جاهز يشتغل على طول.' : isNext ? 'مساحة بس.' : 'الـ build بيبقى أسرع.',
    })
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
      ifDel: 'الجهاز يختفي من Xcode ومعاه التطبيقات والبيانات التجريبية اللي جواه. تقدر تعمل جهاز جديد فاضي في أي وقت.',
      ifKeep: 'تطبيقاتك وبياناتك التجريبية فاضلة عليه.',
      kb: Math.round((sim.dataPathSize ?? 0) / 1024),
      cat: 'decide' as const,
      udid: sim.udid,
    }))
  })
}

let home = ''
let detectedBrew = ''
let detectedMacmon = ''
let memsizeKb = 0
let timer: { cancel(): void } | undefined
let ticking = false
let tickNumber = 0
let platform: 'macos' | 'windows' | 'wsl' | 'linux' | 'unknown' | undefined
let winHome = ''

const winRun = async ($: EngineInterface, script: string, timeoutMs = 120000) => {
  const command = ps(script, timeoutMs)
  return $.process.run(command.argv, { timeoutMs: command.timeoutMs })
}
const winDiskRead = async ($: EngineInterface) => winDisk((await winRun($, `$d=$env:SystemDrive; Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='$($d)'" | Select-Object Size,FreeSpace`, 2800)).stdout)
const winSysRead = async ($: EngineInterface): Promise<Sys> => {
  const out = await winRun($, `$os=Get-CimInstance Win32_OperatingSystem; $apps=Get-Process | Group-Object ProcessName | ForEach-Object { [pscustomobject]@{name=$_.Name; kb=[math]::Round((($_.Group | Measure-Object WorkingSet64 -Sum).Sum)/1KB); pids=@($_.Group | ForEach-Object Id)} } | Sort-Object kb -Descending | Select-Object -First 5; [pscustomobject]@{ totalKb=$os.TotalVisibleMemorySize; freePct=[math]::Round(100*$os.FreePhysicalMemory/$os.TotalVisibleMemorySize); apps=$apps }`, 2800)
  const d = JSON.parse(out.stdout) as { totalKb: number; freePct: number; apps: unknown }
  return { at: new Date().toTimeString().slice(0,5), totalKb: Number(d.totalKb), freePct: Number(d.freePct), thermal: 'unknown', apps: parseWinApps(JSON.stringify(d.apps)) }
}
const winLiveRead = async ($: EngineInterface, paths: string[]) => {
  const quoted = paths.map(psQuote).join(',')
  const out = await winRun($, `$d=$env:SystemDrive; $disk=Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='$($d)'" | Select-Object Size,FreeSpace; $os=Get-CimInstance Win32_OperatingSystem; $apps=@(Get-Process | Group-Object ProcessName | ForEach-Object { [pscustomobject]@{name=$_.Name; kb=[math]::Round((($_.Group | Measure-Object WorkingSet64 -Sum).Sum)/1KB); pids=@($_.Group | ForEach-Object Id)} } | Sort-Object kb -Descending | Select-Object -First 5); $p=@(${quoted}); $missing=@($p | Where-Object { -not (Test-Path -LiteralPath $_) }); [pscustomobject]@{disk=$disk;ram=[pscustomobject]@{totalKb=$os.TotalVisibleMemorySize;freePct=[math]::Round(100*$os.FreePhysicalMemory/$os.TotalVisibleMemorySize)};apps=$apps;missing=$missing}`, 2800)
  return parseWinLive(out.stdout)
}

export const livePaths = (items: Item[]) => items.filter(i => i.path.startsWith('/')).map(i => i.path)
export const missingFromOutput = (out: string) => new Set(out.split('\n').filter(Boolean))
export const removeMissingItems = (items: Item[], out: string) => {
  const missing = missingFromOutput(out)
  return items.filter(i => !missing.has(i.path))
}

const disk = async ($: EngineInterface) => parseDf((await $.process.run(['df', '-k', '/System/Volumes/Data'], { timeoutMs: 2500 })).stdout)
const readSystem = async ($: EngineInterface): Promise<Sys> => {
  const [pressure, therm, ps, macmonPath] = await Promise.all([
    $.process.run(['memory_pressure'], { timeoutMs: 2500 }),
    $.process.run(['pmset', '-g', 'therm'], { timeoutMs: 2500 }),
    $.process.run(['ps', '-axmo', 'pid=,rss=,comm='], { timeoutMs: 2500 }),
    (async () => {
      if (!detectedMacmon) for (const path of ['/opt/homebrew/bin/macmon', '/usr/local/bin/macmon'])
        if ((await $.process.run(['test', '-x', path], { timeoutMs: 2500 })).exitCode === 0) { detectedMacmon = path; break }
      return detectedMacmon
    })(),
    (async () => {
      if (!memsizeKb) memsizeKb = Math.round(Number((await $.process.run(['sysctl', '-n', 'hw.memsize'], { timeoutMs: 2500 })).stdout.trim()) / 1024)
    })(),
  ])
  const macmon = macmonPath ? await $.process.run([macmonPath, 'pipe', '-s', '1', '-i', '200'], { timeoutMs: 2500 }).catch(() => null) : null
  const measurements = macmon?.exitCode === 0 ? parseMacmon(macmon.stdout) : {}
  return { at: new Date().toTimeString().slice(0, 5), totalKb: memsizeKb, freePct: parseFreePct(pressure.stdout), ...parseThermal(therm.stdout), ...measurements, apps: parseApps(ps.stdout, home) }
}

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
    platform ??= (await $.session.info()).platform
    await $.command.register({ name: 'cleanix', description: 'افتح لوحة Cleanix لفحص الجهاز' })
    return next(e)
  })

  on('command.run', { command: 'cleanix' }, async $ => {
    platform ??= (await $.session.info()).platform
    await $.ui.open({ id: PANE, title: TITLE })
    if (platform === 'windows') winHome ||= (await $.process.run(['powershell.exe','-NoProfile','-NonInteractive','-Command','$env:USERPROFILE'])).stdout.trim()
    else if (platform === 'macos') home ||= (await $.process.run(['printenv', 'HOME'])).stdout.trim()
    if (!timer) timer = $.clock.every(3000, async () => {
      if (ticking) return
      ticking = true
      try {
        if (!(await read($, liveA)) || await read($, busyA)) return
        const scan = await read($, scanA)
        const isWin = platform === 'windows'
        const winLive = isWin ? await winLiveRead($, (scan?.items ?? []).filter(i => i.path.includes('\\')).map(i => i.path)) : undefined
        if (isWin && !winLive) return
        const [now, sys, missingResult] = await Promise.all([
          isWin ? Promise.resolve(winLive!.disk) : disk($), isWin ? Promise.resolve({ at: new Date().toTimeString().slice(0,5), totalKb: winLive!.totalKb, freePct: winLive!.freePct, apps: winLive!.apps, thermal: 'unknown' as const }) : readSystem($),
          scan ? (isWin ? Promise.resolve({ stdout: JSON.stringify([...(winLive?.missing ?? [])]) }) : $.process.run(['sh', '-c', 'for p; do [ -e "$p" ] || printf "%s\\n" "$p"; done', 'sh', ...livePaths(scan.items)], { timeoutMs: 2500 })) : Promise.resolve(null),
        ])
        tickNumber++
        if (scan) {
          let items = isWin ? scan.items.filter(i => !parseWinMissing(missingResult?.stdout ?? '[]').has(i.path)) : removeMissingItems(scan.items, missingResult?.stdout ?? '')
          let trashKb = scan.trashKb
          if (tickNumber % 10 === 0) {
            const sized = items.filter(i => (i.cat === 'safe' || i.cat === 'decide') && (isWin ? i.path.includes('\\') : i.path.startsWith('/')))
            if (isWin) {
              const out = await winRun($, `$paths=@(${sized.map(i => psQuote(i.path)).join(',')}); $r=@(foreach($p in $paths){ if(Test-Path -LiteralPath $p){ $s=(Get-ChildItem -LiteralPath $p -Recurse -Force -File -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum; [pscustomobject]@{path=$p;bytes=$s} } }); $trash=(New-Object -ComObject Shell.Application).NameSpace(10).Items() | ForEach-Object { $_.Size } | Measure-Object -Sum; [pscustomobject]@{sizes=$r;trashKb=[math]::Round($trash.Sum/1KB)}`, 2800)
              const v = JSON.parse(out.stdout) as { sizes: unknown; trashKb: number }, sizes = parseWinSizes(JSON.stringify(v.sizes))
              items = items.map(i => sizes.has(i.path) ? { ...i, kb: sizes.get(i.path)! } : i)
              trashKb = Number(v.trashKb ?? trashKb)
            } else {
            const [du, trashDu] = await Promise.all([
              sized.length ? $.process.run(['du', '-sk', ...sized.map(i => i.path)], { timeoutMs: 20000 }) : Promise.resolve(null),
              $.process.run(['du', '-sk', `${home}/.Trash`], { timeoutMs: 20000 }),
            ])
            if (du?.exitCode === 0) {
              const sizes = parseDu(du.stdout)
              items = items.map(i => sizes.has(i.path) ? { ...i, kb: sizes.get(i.path)! } : i)
            }
            if (trashDu.exitCode === 0) trashKb = parseDu(trashDu.stdout).get(`${home}/.Trash`) ?? trashKb
            }
          }
          const nextScan = { ...scan, disk: now ?? scan.disk, items, trashKb }
          if (JSON.stringify(scan) !== JSON.stringify(nextScan)) await update($, scanA, () => nextScan)
        }
        const oldSys = await read($, sysA)
        const nextSys = sys && isWin ? { ...sys, cpuC: oldSys?.cpuC } : sys
        if (nextSys && JSON.stringify(oldSys) !== JSON.stringify(nextSys)) await update($, sysA, () => nextSys)
        const nextLiveAt = new Date().toTimeString().slice(0, 8)
        const oldLiveAt = await read($, liveAtA)
        if (oldLiveAt !== nextLiveAt) await update($, liveAtA, () => nextLiveAt)
      } catch { /* A periodic refresh must never fail its timer. */ }
      finally { ticking = false }
    })
    return { text: 'اتفتحت لوحة Cleanix.' }
  })

  on('ui.close', async ($, e, next) => {
    if (e.id === PANE) { timer?.cancel(); timer = undefined }
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    platform ??= (await $.session.info()).platform
    const { Box, Text, Button } = $.ui.resolve(e)
    if (platform !== 'macos' && platform !== 'windows') return <Text>Cleanix شغال على الماك والويندوز بس.</Text>
    const scan = await read($, scanA)
    const busy = await read($, busyA)
    const tab = await read($, tabA)
    const checked = await read($, checkedA)
    const sys = await read($, sysA)
    const freed = await read($, freedA)
    const live = await read($, liveA)
    const liveAt = await read($, liveAtA)
    if (platform === 'windows') winHome ||= (await $.process.run(['powershell.exe','-NoProfile','-NonInteractive','-Command','$env:USERPROFILE'])).stdout.trim()
    else home ||= (await $.process.run(['printenv', 'HOME'])).stdout.trim()
    const activeHome = platform === 'windows' ? winHome : home
    const trash = platform === 'windows' ? '' : `${home}/.Trash`

    const ask = (q: string, yes: string) => $.ui.ask(q, [yes, 'لا']).then(a => a === yes, () => false)
    const refreshDisk = async () => {
      if (platform !== 'windows') return disk($)
      const value = await winDiskRead($)
      return value ?? (await read($, scanA))?.disk
    }
    const refreshSystem = async () => {
      const old = await read($, sysA)
      const value = platform === 'windows' ? { ...await winSysRead($), cpuC: old?.cpuC } : await readSystem($)
      if (JSON.stringify(old) !== JSON.stringify(value)) await update($, sysA, () => value)
      return value
    }
    const afterDelete = async (gone: string[], extraTrashKb: number) => {
      const before = scan!.disk.freeKb
      const now = await refreshDisk()
      await update($, scanA, s => s && {
        ...s,
        disk: now ?? s.disk,
        trashKb: s.trashKb + extraTrashKb,
        items: s.items.filter(i => !gone.includes(i.path)),
      })
      return now ? now.freeKb - before : 0
    }

    const runScan = async () => {
      await update($, busyA, () => 'بدوّر على الفولدرات والملفات الكبيرة…')
      try {
        await refreshSystem()
        if (platform === 'windows') {
          const found = await winRun($, `$ErrorActionPreference='SilentlyContinue'; @(Get-ChildItem -LiteralPath ${psQuote(activeHome)} -Directory -Recurse -Depth 6 -Force | Where-Object { $_.FullName -notmatch '\\\\AppData(\\\\|$)' -and $_.FullName -notmatch '\\\\node_modules(\\\\|$)' -and (($_.Name -in @('node_modules','.next')) -or ($_.Name -eq 'target' -and (Split-Path -Leaf (Split-Path -Parent $_.FullName)) -ieq 'src-tauri')) } | Select-Object -ExpandProperty FullName)`, 600000)
          const rules = buildWinCandidates(activeHome, found.stdout.trim() ? found.stdout.trim().split(/\r?\n/) : [], protectedRels)
          await update($, busyA, () => `بقيس ${rules.length} فولدر…`)
          const paths = rules.map(r => `${activeHome}\\${r.rel}`)
          const sized = await winRun($, `$paths=@(${paths.map(psQuote).join(',')}); $r=@(foreach($p in $paths){ if(Test-Path -LiteralPath $p){ $s=(Get-ChildItem -LiteralPath $p -Recurse -Force -File -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum; [pscustomobject]@{path=$p;bytes=$s} } }); $trash=(New-Object -ComObject Shell.Application).NameSpace(10).Items() | ForEach-Object { $_.Size } | Measure-Object -Sum; [pscustomobject]@{sizes=$r;trashKb=[math]::Round($trash.Sum/1KB)}`, 600000)
          const sizeData = JSON.parse(sized.stdout) as { sizes: unknown; trashKb: number }, sizes = parseWinSizes(JSON.stringify(sizeData.sizes))
          const bigResult = await winRun($, `@(Get-ChildItem -LiteralPath ${psQuote(activeHome)} -File -Recurse -Force -ErrorAction SilentlyContinue | Where-Object { $_.Length -gt 1GB -and $_.FullName -notmatch '\\\\AppData(\\\\|$)' -and $_.FullName -notmatch '\\\\$Recycle.Bin(\\\\|$)' } | Sort-Object Length -Descending | Select-Object -First 30 | ForEach-Object { [pscustomobject]@{path=$_.FullName;bytes=$_.Length} })`, 600000)
          const items: Item[] = [...rules.map(r => ({ path: `${activeHome}\\${r.rel}`, label: r.label, note: r.note, cat: r.cat, kb: sizes.get(`${activeHome}\\${r.rel}`) ?? -1, ifDel: r.ifDel, ifKeep: r.ifKeep, direct: r.direct })), ...parseWinBig(bigResult.stdout)].filter(i => i.kb > 1024).sort((a,b) => b.kb-a.kb)
          const now = await refreshDisk()
          await update($, scanA, s => ({ disk: now ?? s?.disk ?? {totalKb:0,freeKb:0,usedKb:0}, items, trashKb: Number(sizeData.trashKb ?? 0), at: new Date().toTimeString().slice(0,5) }))
          await update($, checkedA, () => [])
          await update($, freedA, () => '')
          return
        }
        const [found, big, sims, runtimes, photoshop, brewPath] = await Promise.all([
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
          $.process.run(['xcrun', 'simctl', 'runtime', 'list', '-j']).catch(() => null),
          $.process.run(['pgrep', '-f', PHOTOSHOP_PATTERN]).catch(() => ({ exitCode: 2, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false })),
          (async () => {
            for (const path of ['/opt/homebrew/bin/brew', '/usr/local/bin/brew'])
              if ((await $.process.run(['test', '-x', path])).exitCode === 0) return path
            return ''
          })(),
        ])
        detectedBrew = brewPath
        const rules = buildCandidates(home, found.stdout.split('\n').filter(Boolean), protectedRels).map(r => r.rel === 'Library/Caches/com.adobe.Photoshop' ? photoshopRule(photoshop.exitCode !== 1) : r)
        await update($, busyA, () => `بقيس ${rules.length} فولدر…`)
        const du = await $.process.run(['du', '-sk', trash, ...rules.map(r => `${home}/${r.rel}`)], { timeoutMs: 600000 })
        const sizes = parseDu(du.stdout)
        const simItems = sims?.exitCode === 0 ? parseSims(sims.stdout, home) : []
        const runtimeItems = runtimes?.exitCode === 0 ? parseRuntimes(runtimes.stdout, new Date()) : []
        const brewResult = brewPath ? await $.process.run([brewPath, 'cleanup', '-n'], { timeoutMs: 120000 }).catch(() => null) : null
        const brewKb = brewResult?.exitCode === 0 ? parseBrewSize(brewResult.stdout) : 0
        const items: Item[] = [
          ...rules.map(r => ({ path: `${home}/${r.rel}`, label: r.label, note: r.note, cat: r.cat, kb: sizes.get(`${home}/${r.rel}`) ?? -1, ifDel: r.ifDel, ifKeep: r.ifKeep })),
          ...parseBig(big.stdout, home),
          ...simItems,
          ...runtimeItems,
          ...(brewKb > 1024 ? [{ path: 'brew:cleanup', label: 'نسخ Homebrew القديمة', note: 'brew cleanup بيمسح النسخ القديمة بس', kb: brewKb, cat: 'safe' as const, action: 'brew' as const, ifDel: 'النسخ القديمة من برامج brew تتمسح. البرامج اللي شغالة مش هتتأثر.', ifKeep: 'مساحة بس.' }] : []),
        ]
          .filter(i => i.kb > 1024)
          .sort((a, b) => b.kb - a.kb)
        const now = await refreshDisk()
        const at = new Date().toTimeString().slice(0, 5)
        await update($, scanA, s => ({ disk: now ?? s?.disk ?? {totalKb:0,freeKb:0,usedKb:0}, items, trashKb: sizes.get(trash) ?? 0, at }))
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
      const direct = platform === 'windows' && picked.some(i => i.direct === true)
      const confirmText = platform === 'windows' ? `${windowsDeleteConfirmText(direct)} (${ltr(gb(total))}): ${picked.map(i => i.label).join('، ')} أكمّل؟` : `هنقل ${ltr(gb(total))} للسلة: ${picked.map(i => i.label).join('، ')}. أكمّل؟`
      const ok = await ask(confirmText, 'أيوه، انقل للسلة')
      if (!ok) return
      const stamp = Date.now()
      let brewFreed = 0
      const gone: string[] = []
      let movedKb = 0
      let directFreedKb = 0
      try {
        for (const item of picked) {
          await update($, busyA, () => `بنقل ${item.label}…`)
          if (platform === 'windows') {
            const before = item.kb
          const isContents = item.direct === true
            if (isContents) await winRun($, `Get-ChildItem -LiteralPath ${psQuote(item.path)} -Force | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue`, 600000)
            else await winRun($, `Add-Type -AssemblyName Microsoft.VisualBasic; if((Get-Item -LiteralPath ${psQuote(item.path)} -Force) -is [System.IO.DirectoryInfo]) { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory(${psQuote(item.path)},'OnlyErrorDialogs','SendToRecycleBin') } else { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile(${psQuote(item.path)},'OnlyErrorDialogs','SendToRecycleBin') }`, 600000)
            const after = await winRun($, `if(Test-Path -LiteralPath ${psQuote(item.path)}) { (Get-ChildItem -LiteralPath ${psQuote(item.path)} -Recurse -Force -File -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum } else { 0 }`, 10000)
            const remaining = Number(after.stdout.trim()) || 0
            if (isContents) { gone.push(item.path); directFreedKb += Math.max(0, before - Math.round(remaining / 1024)) }
            else if (remaining < before * 1024) { gone.push(item.path); movedKb += Math.max(0, before - Math.round(remaining / 1024)) }
            continue
          }
          if (item.action === 'brew') {
            const brew = ['/opt/homebrew/bin/brew', '/usr/local/bin/brew']
            const executable = (await Promise.all(brew.map(async p => ({ p, ok: (await $.process.run(['test', '-x', p])).exitCode === 0 })))).find(x => x.ok)?.p
            if (!executable) continue
            const result = await $.process.run([executable, 'cleanup'], { timeoutMs: 600000 })
            if (result.exitCode === 0) { brewFreed += item.kb; gone.push(item.path) }
            continue
          }
          const name = item.path.split('/').slice(-2).join('-')
          const result = await $.process.run(['mv', item.path, `${trash}/${name}-${stamp}`], { timeoutMs: 600000 })
          if (result.exitCode === 0) { gone.push(item.path); movedKb += item.kb }
        }
        await afterDelete(gone, movedKb)
        await update($, checkedA, () => [])
        await update($, freedA, () => `${movedKb ? `اتنقل ${ltr(gb(movedKb))} للسلة. فرّغ السلة عشان المساحة تفضى.` : ''}${directFreedKb ? ` اتمسح على طول ${ltr(gb(directFreedKb))} من المؤقت والكاش.` : ''}${brewFreed ? ` اتحرر ${ltr(gb(brewFreed))} من Homebrew.` : ''}`)
      } finally {
        await update($, busyA, () => '')
      }
    }

    const emptyTrash = async () => {
      const ok = await ask(`هفرّغ ${platform === 'windows' ? 'سلة المحذوفات' : 'السلة'} (${ltr(gb(scan!.trashKb))}). المسح ده نهائي ومفيش رجوع. أكمّل؟`, 'أيوه، فرّغها')
      if (!ok) return
      await update($, busyA, () => 'بفرّغ السلة…')
      try {
        if (platform === 'windows') await winRun($, 'Clear-RecycleBin -Force -ErrorAction SilentlyContinue', 600000)
        else await $.process.run(['sh', '-c', 'rm -rf "$1"/* "$1"/.[!.]*', 'sh', trash], { timeoutMs: 600000 })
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
          await update($, freedA, () => `ما اتمسحش: ${failureMessage(done)}`)
          return
        }
        const gained = await afterDelete([item.path], 0)
        await update($, freedA, () => `فضّيت ${ltr(gb(Math.max(0, gained)))}.`)
      } finally {
        await update($, busyA, () => '')
      }
    }

    const deleteRuntime = async (item: Item) => {
      const size = ltr(gb(item.kb))
      const ok = await ask(`همسح ${item.label} (${size}). السيميوليتورات اللي عليه مش هتشتغل لحد ما تحمّله تاني من Xcode. أكمّل؟`, 'أيوه، امسحه')
      if (!ok) return
      await update($, busyA, () => `بمسح ${item.label}…`)
      try {
        const result = await $.process.run(['xcrun', 'simctl', 'runtime', 'delete', item.runtimeId!], { timeoutMs: 300000 })
        if (result.exitCode !== 0) {
          await update($, freedA, () => `ما اتمسحش: ${failureMessage(result)}`)
          return
        }
        const gained = await afterDelete([item.path], 0)
        await update($, freedA, () => `فضّيت ${ltr(gb(Math.max(0, gained)))}.`)
      } finally { await update($, busyA, () => '') }
    }

    const reveal = async (path: string) => {
      if (platform === 'windows' && path.includes('"')) {
        await update($, freedA, () => 'ما قدرتش أفتح Explorer: مسار غير صالح.')
        return
      }
      const result = platform === 'windows' ? await $.process.run(['explorer.exe', `/select,"${path}"`]) : await $.process.run(['open', '-R', path])
      if (result.exitCode !== 0) await update($, freedA, () => `ما قدرتش أفتح ${platform === 'windows' ? 'Explorer' : 'Finder'}: ${failureMessage(result)}`)
    }
    const runAdmin = async (cmd: string, prompt: string) => {
      const result = await $.process.run(adminArgv(cmd, prompt), { timeoutMs: 120000 })
      if (result.exitCode !== 0 && /User canceled|-128/i.test(result.stderr)) {
        await update($, freedA, () => 'اتلغى.')
        return null
      }
      if (result.exitCode !== 0) {
        await update($, freedA, () => `ما تمّش: ${failureMessage(result)}`)
        return null
      }
      return result
    }
    const runWinAdmin = async (action: keyof typeof WIN_ADMIN) => {
      const result = await $.process.run(winAdminArgv(action).argv, { timeoutMs: 120000 })
      const canceled = /canceled|cancelled|The operation was canceled/i.test(`${result.stderr}\n${result.stdout}`)
      if (canceled || result.exitCode !== 0) {
        await update($, freedA, () => canceled ? 'اتلغى.' : `ما تمّش: ${failureMessage(result)}`)
        return null
      }
      return result
    }
    const adminWinThermal = async () => {
      if (!await ask('هطلب صلاحية ويندوز عشان أقرأ درجة الحرارة. أكمّل؟', 'أيوه، اعرضها')) return
      const result = await runWinAdmin('thermal')
      if (!result) return
      const cpuC = parseWinTemperature(result.stdout)
      await update($, sysA, s => s ? { ...s, cpuC } : s)
      await update($, freedA, () => cpuC === undefined ? 'الجهاز ده مابيدّيش الحرارة لويندوز.' : `حرارة الجهاز: ${ltr(`${cpuC}°C`)}`)
    }
    const adminWinTemp = async () => {
      if (!await ask('همسح ملفات ويندوز المؤقتة. أكمّل؟', 'أيوه، امسحها')) return
      if (await runWinAdmin('windowsTemp')) await update($, freedA, () => 'اتمسحت ملفات ويندوز المؤقتة.')
    }
    const adminWinUpdates = async () => {
      if (!await ask('همسح كاش تحديثات ويندوز. التحديثات اللي اتنزلت ومااتثبتتش هتتنزل تاني. أكمّل؟', 'أيوه، امسحه')) return
      if (await runWinAdmin('updateCache')) await update($, freedA, () => 'اتمسح كاش تحديثات ويندوز.')
    }
    const adminWinDns = async () => {
      if (!await ask('هيمسح كاش الـ DNS. أكمّل؟', 'أيوه، امسحه')) return
      const result = await $.process.run(['ipconfig', '/flushdns'], { timeoutMs: 10000 })
      await update($, freedA, () => result.exitCode === 0 ? 'اتمسح كاش الـ DNS.' : `ما تمّش: ${failureMessage(result)}`)
    }
    const adminPurge = async () => {
      if (!await ask('هيفضّي الكاش اللي في الرامات. الماك ممكن يبطّأ شوية لحد ما يرجع يملاه. أكمّل؟', 'أيوه، فضّيها')) return
      const before = await refreshSystem()
      if (!await runAdmin(ADMIN_CMDS.purge, 'Cleanix محتاج صلاحية الأدمن لتفريغ كاش الرامات.')) return
      const after = await refreshSystem()
      await update($, freedA, () => `فضي قبل ${ltr(`${before.freePct}%`)} · بعد ${ltr(`${after.freePct}%`)}`)
    }
    const adminDns = async () => {
      if (!await ask('هيمسح كاش الـ DNS. أكمّل؟', 'أيوه، امسحه')) return
      if (await runAdmin(ADMIN_CMDS.dns, 'Cleanix محتاج صلاحية الأدمن لمسح كاش DNS.')) await update($, freedA, () => 'اتمسح كاش الـ DNS.')
    }
    const adminLogs = async () => {
      if (!await ask('هيمسح ملفات log القديمة المضغوطة في السيستم وتقارير الأعطال الأقدم من أسبوع. أكمّل؟', 'أيوه، امسحها')) {
        return
      }
      if (await runAdmin(ADMIN_CMDS.logs, 'Cleanix محتاج صلاحية الأدمن لمسح السجلات القديمة.')) {
        await update($, freedA, () => 'اتمسحت السجلات القديمة.')
        const now = await refreshDisk()
        await update($, scanA, s => s && { ...s, disk: now ?? s.disk })
      }
    }
    const installMacmon = async () => {
      if (!detectedBrew || !await ask('هنزّل macmon من Homebrew (أداة مجانية مفتوحة المصدر بتقرا حرارة المعالج من غير باسورد). أكمّل؟', 'أيوه، نزّله')) return
      await update($, busyA, () => 'بينزّل macmon…')
      try {
        const result = await $.process.run([detectedBrew, 'install', 'macmon'], { timeoutMs: 600000 })
        if (result.exitCode !== 0) { await update($, freedA, () => `ما اتنزّلش: ${failureMessage(result)}`); return }
        await refreshSystem()
      } finally { await update($, busyA, () => '') }
    }

    const upd = await read($, updA)
    // An install from the marketplace lives in the plugin cache; a folder Claude loads from disk does not.
    const isInstalled = /[\\/]\.claude[\\/]plugins[\\/]cache[\\/]/.test($.plugin.root)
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
    const hasVersion = async (version: string) => {
      if (platform === 'windows') {
        const result = await winRun($, `Test-Path -LiteralPath ${psQuote(`${$.plugin.root.replace(/[\\/][^\\/]+[\\/]?$/, '')}\\${version}`)}`)
        return result.exitCode === 0 && result.stdout.trim().toLowerCase() === 'true'
      }
      return (await $.process.run(['test', '-d', `${$.plugin.root.replace(/\/[^/]+\/?$/, '')}/${version}`])).exitCode === 0
    }
    // Claude's own /plugin command first, so no separate CLI is needed; the CLI only as a fallback.
    const installUpdate = async () => {
      const version = upd.version ?? ''
      await update($, updA, (s): Upd => ({ ...s, step: 'updating' }))
      for (const args of [`marketplace update ${MARKETPLACE}`, `update disk-scan@${MARKETPLACE}`]) {
        await $.command.run({ command: 'plugin', args }).catch(() => null)
      }
      if (!(await hasVersion(version))) {
        if (platform === 'windows') {
          await winRun($, `& claude.exe plugin marketplace update ${psQuote(MARKETPLACE)}`, 300000).catch(() => winRun($, `& claude plugin marketplace update ${psQuote(MARKETPLACE)}`, 300000).catch(() => null))
          await winRun($, `& claude.exe plugin update ${psQuote(`disk-scan@${MARKETPLACE}`)}`, 300000).catch(() => winRun($, `& claude plugin update ${psQuote(`disk-scan@${MARKETPLACE}`)}`, 300000).catch(() => null))
        } else {
          await $.process.run(['claude', 'plugin', 'marketplace', 'update', MARKETPLACE], { timeoutMs: 300000 }).catch(() => null)
          await $.process.run(['claude', 'plugin', 'update', `disk-scan@${MARKETPLACE}`], { timeoutMs: 300000 }).catch(() => null)
        }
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
    const tabs: [Cat, string][] = [['system', '🖥️ السيستم'], ['safe', '🟢 آمن'], ['big', '📦 ملفات كبيرة'], ['decide', '🟡 قرارك'], ['keep', '🔴 سيبه']]

    return (
      <Box flexDirection="column" gap={1} paddingX={1}>
        {d ? (
          <Box flexDirection="column">
            <Text bold>فاضي {ltr(gb(d.freeKb))} من {ltr(gb(d.totalKb))}</Text>
            <Text>{'█'.repeat(filled)}{'░'.repeat(width - filled)}</Text>
            <Text dimColor>مستخدم {ltr(gb(d.usedKb))} · آخر فحص {ltr(scan!.at)}{live ? ` · لايف ${ltr(liveAt || '--:--:--')}` : ''}</Text>
          </Box>
        ) : (
          <Text dimColor>لسه مفيش فحص.</Text>
        )}
        {busy ? (
          <Text color="yellow">{busy}</Text>
        ) : (
          <Box flexDirection="row" flexWrap="wrap" gap={1}>
            <Button key="scan" variant="primary" onPress={() => detach(runScan)}>افحص</Button>
            <Button key="live-toggle" variant="secondary" onPress={() => update($, liveA, () => !live)}>{live ? '⏸ وقّف اللايف' : '▶ شغّل اللايف'}</Button>
            {upd.step === 'available' && isInstalled ? (
              <Button key="update" variant="primary" onPress={() => detach(installUpdate)}>حدّث الآن</Button>
            ) : upd.step === 'checking' || upd.step === 'updating' ? null : (
              <Button key="check-update" variant="secondary" onPress={() => detach(checkUpdate)}>🔄 تحديثات</Button>
            )}
            {scan && scan.trashKb > 1024 && (
              <Button key="empty-trash" variant="secondary" onPress={() => detach(emptyTrash)}>{platform === 'windows' ? `فرّغ سلة المحذوفات (${ltr(gb(scan.trashKb))})` : `فرّغ السلة (${ltr(gb(scan.trashKb))})`}</Button>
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
        {scan && tab !== 'system' && items.length === 0 && <Text dimColor>مفيش حاجة هنا.</Text>}
        {tab === 'system' && (
          <Box flexDirection="column" gap={1}>
            {!busy && <Button key="refresh-system" variant="secondary" onPress={() => detach(refreshSystem)}>حدّث القراءة</Button>}
            {!sys ? <Text dimColor>دوس افحص أو حدّث القراءة.</Text> : (
              <Box flexDirection="column" gap={1}>
                <Text bold>{platform === 'windows' ? (sys.cpuC === undefined ? 'الحرارة: مش معروفة' : `حرارة الجهاز: ${ltr(`${sys.cpuC}°C`)}`) : sys.thermal === 'normal' ? 'الحرارة: طبيعية' : sys.thermal === 'throttled' ? `الحرارة: الجهاز سخن وبيبطّأ نفسه (السرعة ${ltr(`${sys.speedLimit ?? 0}%`)})` : 'الحرارة: مش معروفة'}</Text>
                {sys.cpuC !== undefined && <Text>حرارة المعالج: {ltr(`${sys.cpuC}°C`)}{sys.gpuC !== undefined ? ` · كارت الشاشة: ${ltr(`${sys.gpuC}°C`)}` : ''}</Text>}
                {sys.watts !== undefined && <Text>استهلاك الطاقة: {ltr(`${sys.watts}W`)}</Text>}
                {sys.swapKb !== undefined && <Text>Swap: {ltr(gb(sys.swapKb))}</Text>}
                {platform === 'macos' && sys.cpuC === undefined && !detectedMacmon && detectedBrew && !busy && <Button key="install-macmon" variant="secondary" onPress={() => detach(installMacmon)}>اعرض الحرارة بالدرجات</Button>}
                {platform === 'macos' && sys.cpuC === undefined && !detectedMacmon && !detectedBrew && <Text dimColor>عشان تشوف الحرارة بالدرجات نزّل Homebrew وبعدين macmon.</Text>}
                <Text>الرامات: {ltr(gb(sys.totalKb))} · فاضي {ltr(`${sys.freePct}%`)}</Text>
                <Text dimColor>{platform === 'windows' ? 'ويندوز بيدير الرامات لوحده، مفيش تفريغ آمن ليها.' : 'الماك بيدير الرامات لوحده، والكاش اللي فيها بيسرّع البرامج. لو عايز رام أكتر، اقفل برنامج من دول.'}</Text>
                {sys.apps.map(app => (
                  <Box key={`app-${app.name}`} flexDirection="row" flexWrap="wrap" gap={1}>
                    <Text>{app.name} · {ltr(gb(app.kb))}</Text>
                    {app.quitBy && !busy && <Button key={`quit-${app.name}`} variant="secondary" onPress={() => detach(async () => {
                      const ok = await ask(`هقفل ${app.name}. لو فيه شغل مش متسيّف البرنامج هيسألك. أكمّل؟`, 'أيوه، اقفله')
                      if (!ok) return
                      const quit = platform === 'windows' ? await winRun($, `$ids=@(${app.pids.filter(p => Number.isInteger(p) && p > 0).join(',')}); Get-Process -Id $ids -ErrorAction SilentlyContinue | ForEach-Object { $_.CloseMainWindow() | Out-Null }`, 120000) : await $.process.run(['osascript', '-e', `tell application "${app.name}" to quit`], { timeoutMs: 120000 })
                      if (quit.exitCode !== 0) {
                        await update($, freedA, () => /User canceled|-128/i.test(quit.stderr) ? 'اتلغى.' : `ما اتقفلش: ${failureMessage(quit)}`)
                        return
                      }
                      if (platform === 'windows') await winRun($, 'Start-Sleep -Seconds 2', 3000)
                      else await $.process.run(['sleep', '2'])
                      const next = await refreshSystem()
                      const remaining = next.apps.find(a => a.name === app.name)?.kb ?? 0
                      await update($, freedA, () => `اتحدّثت القراءة بعد قفل ${app.name}، واللي فاضل منه ${ltr(gb(remaining))}.`)
                    })}>اقفله</Button>}
                  </Box>
                ))}
              </Box>
            )}
          </Box>
        )}
        {tab === 'system' && (
          <Box flexDirection="column" gap={1}>
            <Text bold>🔐 بالباسورد</Text>
            <Text dimColor>{platform === 'windows' ? 'الموافقة بتظهر في نافذة ويندوز نفسها، Cleanix مابيشوفش الباسورد.' : 'الباسورد بيتكتب في نافذة الماك نفسها، Cleanix مابيشوفوش ولا بيحفظه.'}</Text>
            <Box flexDirection="row" flexWrap="wrap" gap={1}>
              {platform === 'windows' ? <>
                <Button key="admin-win-thermal" variant="secondary" onPress={() => detach(adminWinThermal)}>اعرض الحرارة</Button>
                <Button key="admin-win-temp" variant="secondary" onPress={() => detach(adminWinTemp)}>امسح ملفات ويندوز المؤقتة</Button>
                <Button key="admin-win-update" variant="secondary" onPress={() => detach(adminWinUpdates)}>امسح كاش تحديثات ويندوز</Button>
                <Button key="admin-win-dns" variant="secondary" onPress={() => detach(adminWinDns)}>امسح كاش الـ DNS</Button>
              </> : <>
              <Button key="admin-purge" variant="secondary" onPress={() => detach(adminPurge)}>فضّي كاش الرامات (purge)</Button>
              <Button key="admin-dns" variant="secondary" onPress={() => detach(adminDns)}>امسح كاش الـ DNS</Button>
              <Button key="admin-logs" variant="secondary" onPress={() => detach(adminLogs)}>امسح سجلات السيستم القديمة</Button>
              </>}
            </Box>
          </Box>
        )}
        {items.map(item => (
          <Box flexDirection="column">
            {item.cat === 'safe' ? (
              <Button key={`pick-${item.path}`} plain onPress={() => toggle(item.path)}>
                {checked.includes(item.path) ? '☑' : '☐'} {item.label} · {ltr(gb(item.kb))}
              </Button>
            ) : item.action === 'brew' || item.runtimeId ? (
              <Text>{item.label} · {ltr(gb(item.kb))}</Text>
            ) : (
              <Button key={`open-${item.path}`} plain onPress={() => detach(() => reveal(item.path))}>
                {item.label} · {ltr(gb(item.kb))} ↗
              </Button>
            )}
            <Text dimColor>{item.note}</Text>
            {item.ifDel && <Text dimColor>لو مسحته: {item.ifDel}</Text>}
            {item.ifKeep && <Text dimColor>لو سبته: {item.ifKeep}</Text>}
            {item.udid && !busy && (
              <Button key={`sim-${item.udid}`} variant="secondary" onPress={() => detach(() => deleteSim(item))}>امسح الجهاز ده</Button>
            )}
            {item.runtimeId && !busy && <Button key={`rt-${item.runtimeId}`} variant="secondary" onPress={() => detach(() => deleteRuntime(item))}>امسح الـ runtime</Button>}
          </Box>
        ))}
        {tab === 'safe' && safeTotal > 0 && !busy && (
          <Button key="remove" variant="primary" onPress={() => detach(removeChecked)}>{platform === 'windows' ? `انقل المتعلّم لسلة المحذوفات (${ltr(gb(safeTotal))})` : `انقل المتعلّم للسلة (${ltr(gb(safeTotal))})`}</Button>
        )}
      </Box>
    )
  })
}
