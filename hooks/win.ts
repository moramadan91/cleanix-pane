import type { Disk, Item, Sys } from '../types'

export const psQuote = (s: string) => `'${s.replace(/'/g, "''")}'`

export const encodePs = (script: string) => {
  const bytes: number[] = []
  for (let i = 0; i < script.length; i++) {
    const c = script.charCodeAt(i)
    bytes.push(c & 255, c >>> 8)
  }
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0, b = bytes[i + 1], c = bytes[i + 2]
    const n = (a << 16) | ((b ?? 0) << 8) | (c ?? 0)
    out += alphabet[(n >>> 18) & 63]! + alphabet[(n >>> 12) & 63]! + (b === undefined ? '=' : alphabet[(n >>> 6) & 63]!) + (c === undefined ? '=' : alphabet[n & 63]!)
  }
  return out
}

export const ps = (script: string, timeoutMs = 120000) => ({ argv: ['powershell.exe', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodePs(`[Console]::OutputEncoding=[Text.Encoding]::UTF8; ${script} | ConvertTo-Json -Compress -Depth 4`)], timeoutMs })

type WinAppJson = { name?: string; kb?: number; pids?: unknown }[]
const NEVER_QUIT = new Set('claude explorer system idle csrss wininit winlogon services lsass smss dwm svchost fontdrvhost registry memory compression securityhealthservice msmpeng runtimebroker sihost ctfmon taskhostw conhost powershell pwsh node code'.split(' '))
export const parseWinApps = (json: string): Sys['apps'] => {
  try {
    const parsed = JSON.parse(json) as unknown
    const data = (Array.isArray(parsed) ? parsed : parsed && typeof parsed === 'object' ? [parsed] : []) as WinAppJson
    return data.map(a => {
      const name = String(a.name ?? ''), safe = /^[A-Za-z0-9 ._()+-]+$/.test(name) && !NEVER_QUIT.has(name.toLowerCase())
      const pids = Array.isArray(a.pids) ? a.pids.filter((p): p is number => Number.isInteger(p) && (p as number) > 0) : []
      return { name, kb: Number(a.kb ?? 0), pids, ...(safe ? { quitBy: name } : {}) }
    }).sort((a, b) => b.kb - a.kb).slice(0, 5)
  } catch { return [] }
}

type SizeJson = { path: string; bytes: number }[]
export const parseWinSizes = (json: string) => {
  const m = new Map<string, number>()
  try { const value = JSON.parse(json) as unknown; const rows = (Array.isArray(value) ? value : value && typeof value === 'object' ? [value] : []) as SizeJson; for (const x of rows) if (x && typeof x.path === 'string') m.set(x.path, Math.round(Number(x.bytes ?? 0) / 1024)) } catch { /* no output */ }
  return m
}
export const parseWinBig = (json: string): Item[] => {
  try { const value = JSON.parse(json) as unknown; const rows = (Array.isArray(value) ? value : value && typeof value === 'object' ? [value] : []) as SizeJson; return rows.map(x => ({ path: x.path, label: x.path.split(/[\\/]/).pop() ?? x.path, note: `في ${x.path.replace(/[\\/][^\\/]+$/, '')}`, kb: Math.round(x.bytes / 1024), cat: 'big' as const })) } catch { return [] }
}
export const parseWinMissing = (json: string) => {
  try { const value = JSON.parse(json) as unknown; const rows = (Array.isArray(value) ? value : value && typeof value === 'object' ? [value] : typeof value === 'string' ? [value] : []) as unknown[]; return new Set(rows.filter((x): x is string => typeof x === 'string')) } catch { return new Set<string>() }
}
export const winDisk = (json: string): Disk | null => {
  try {
  const d = JSON.parse(json) as { Size: number; FreeSpace: number }
  if (!d || !Number.isFinite(d.Size) || !Number.isFinite(d.FreeSpace) || d.Size <= 0 || d.FreeSpace < 0 || d.FreeSpace > d.Size) return null
  const totalKb = Math.round(d.Size / 1024), freeKb = Math.round(d.FreeSpace / 1024)
  return { totalKb, freeKb, usedKb: totalKb - freeKb }
  } catch { return null }
}
type WinRule = { rel: string; label: string; note: string; cat: 'safe' | 'decide' | 'keep'; ifDel?: string; ifKeep?: string; direct?: true }
export const winRules: WinRule[] = [
  { rel: 'AppData\\Local\\Temp', label: 'ملفات مؤقتة', note: 'ملفات البرامج المؤقتة', cat: 'safe' as const, direct: true, ifDel: 'ملفات البرامج المؤقتة. اللي مستخدم دلوقتي بيتساب لوحده.' },
  ...[['AppData\\Local\\Google\\Chrome\\User Data\\Default\\Cache','كاش Chrome'],['AppData\\Local\\Microsoft\\Edge\\User Data\\Default\\Cache','كاش Edge'],['AppData\\Local\\BraveSoftware\\Brave-Browser\\User Data\\Default\\Cache','كاش Brave'],['AppData\\Local\\npm-cache','كاش npm'],['AppData\\Local\\pip\\Cache','كاش pip'],['AppData\\Local\\Microsoft\\Windows\\INetCache','كاش ويندوز للإنترنت'],['.gradle\\caches','كاش Gradle']].map(([rel,label]) => ({ rel: rel!, label: label!, note: 'بيتحمّل تاني', cat: 'safe' as const, direct: true as const, ifDel: 'البرنامج بيبنيه تاني لوحده، وأول استخدام ممكن يبقى أبطأ شوية.', ifKeep: 'مساحة بس، مفيش فايدة تانية.' })),
  { rel: 'AppData\\Local\\CrashDumps', label: 'تقارير الأعطال', note: 'تقارير أعطال قديمة', cat: 'safe' as const, direct: true, ifDel: 'مفيش برنامج هيتأثر. بتخسر تقارير الأعطال القديمة بس.' },
  ...[['Downloads','التنزيلات'],['AppData\\Local\\Google\\Chrome\\User Data','بيانات Chrome'],['AppData\\Local\\Microsoft\\Edge\\User Data','بيانات Edge'],['AppData\\Local\\BraveSoftware\\Brave-Browser\\User Data','بيانات Brave'],['.ollama\\models','موديلات Ollama']].map(([rel,label]) => ({ rel: rel!, label: label!, note: rel === 'Downloads' ? 'ملفاتك، راجعها بنفسك' : 'راجع البيانات قبل المسح', cat: 'decide' as const, ifDel: rel === 'Downloads' ? 'الملف اللي تمسحه بيروح نهائي لو مالوش نسخة تانية. راجعهم واحد واحد.' : 'المسح هيشيل بياناتك المحلية وقد تحتاج لإعدادها أو تنزيلها تاني.', ifKeep: rel === 'Downloads' ? 'مساحة بس.' : 'مفيش ضرر، البيانات بتخلي التطبيق يفتكر إعداداتك.' })),
  ...[['.claude','Claude','جلسات وإعدادات'],['.codex','Codex','جلسات وإعدادات'],['AppData\\Roaming\\Code','VS Code','إعدادات البرامج']].map(([rel,label,note]) => ({ rel: rel!, label: label!, note: note!, cat: 'keep' as const })),
]

export const buildWinCandidates = (home: string, found: string[], protectedRels: string[]) => {
  const norm = (s: string) => s.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase()
  const seen = new Set(winRules.map(r => norm(`${home}\\${r.rel}`)))
  const protects = protectedRels.map(norm)
  const extra: WinRule[] = []
  for (const path of found) {
    const rel = path.slice(home.length + 1).replace(/\//g, '\\')
    const low = norm(path), parts = rel.split('\\'), leaf = parts[parts.length - 1] ?? ''
    if (!rel || seen.has(low) || protects.some(p => norm(rel) === p || norm(rel).startsWith(`${p}\\`)) || parts.slice(0, -1).some(p => p.toLowerCase() === 'node_modules')) continue
    const rustTarget = leaf === 'target' && parts[parts.length - 2]?.toLowerCase() === 'src-tauri'
    const lowerLeaf = leaf.toLowerCase()
    if (lowerLeaf !== 'node_modules' && lowerLeaf !== '.next' && !rustTarget) continue
    const project = rustTarget ? parts[parts.length - 3] : parts[parts.length - 2]
    extra.push({ rel, label: `${rustTarget ? 'build Rust' : leaf} · ${project ?? ''}`, note: 'بيرجع مع التثبيت أو build', cat: 'safe', ifDel: lowerLeaf === 'node_modules' ? 'المشروع مش هيشتغل لحد ما تكتب npm install جواه.' : lowerLeaf === '.next' ? 'أول npm run dev أو build هيبقى أبطأ شوية.' : 'أول build هيبني من الأول، وده ممكن ياخد دقايق.', ifKeep: lowerLeaf === 'node_modules' ? 'المشروع جاهز يشتغل على طول.' : lowerLeaf === '.next' ? 'مساحة بس.' : 'الـ build بيبقى أسرع.' })
    seen.add(low)
  }
  return [...winRules, ...extra]
}

export const WIN_ADMIN = {
  thermal: "$v=@(Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature -ErrorAction SilentlyContinue | ForEach-Object { [math]::Round($_.CurrentTemperature/10-273.15,1) }); [IO.File]::WriteAllText((Join-Path $env:TEMP 'cleanix-temp.json'),(ConvertTo-Json -InputObject $v -Compress),[Text.Encoding]::UTF8)",
  windowsTemp: 'Get-ChildItem C:\\Windows\\Temp -Force | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue',
  updateCache: 'Stop-Service wuauserv -Force; Remove-Item C:\\Windows\\SoftwareDistribution\\Download\\* -Recurse -Force -ErrorAction SilentlyContinue; Start-Service wuauserv',
} as const

export const winAdminArgv = (action: keyof typeof WIN_ADMIN) => {
  const inner = encodePs(WIN_ADMIN[action])
  const read = action === 'thermal' ? "; $f=Join-Path $env:TEMP 'cleanix-temp.json'; if(Test-Path -LiteralPath $f){ Get-Content -LiteralPath $f -Raw }; Remove-Item -LiteralPath $f -Force -ErrorAction SilentlyContinue" : ''
  const before = action === 'thermal' ? "; $f=Join-Path $env:TEMP 'cleanix-temp.json'; Remove-Item -LiteralPath $f -Force -ErrorAction SilentlyContinue" : ''
  const script = `${before}; $a=@('-NoProfile','-EncodedCommand','${inner}'); Start-Process powershell.exe -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList $a${read}`
  return { argv: ps(script).argv, timeoutMs: 120000 }
}

export const parseWinTemperature = (json: string): number | undefined => {
  try {
    let values = JSON.parse(json.replace(/^\uFEFF/, '')) as unknown
    if (typeof values === 'string') values = JSON.parse(values.replace(/^\uFEFF/, '')) as unknown
    const rows: unknown[] = Array.isArray(values) ? values : values && typeof values === 'object' ? [values] : typeof values === 'number' ? [values] : []
    const temps = rows.filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
    return temps.length ? Math.max(...temps) : undefined
  } catch { return undefined }
}

export const parseWinLive = (json: string) => {
  try {
    const d = JSON.parse(json) as { disk: { Size: number; FreeSpace: number }; ram: { totalKb: number; freePct: number }; apps: WinAppJson; missing: string[] }
    const disk = winDisk(JSON.stringify(d.disk))
    if (!disk) return undefined
    return { disk, totalKb: Number(d.ram.totalKb), freePct: Number(d.ram.freePct), apps: parseWinApps(JSON.stringify(d.apps)), missing: parseWinMissing(JSON.stringify(d.missing)) }
  } catch { return undefined }
}

export const windowsDeleteConfirmText = (direct: boolean) => `العناصر المحددة هتتنقل لسلة المحذوفات.${direct ? ' المؤقت والكاش المحددين هيتحذفوا على طول ومش هيروحوا للسلة.' : ''}`
