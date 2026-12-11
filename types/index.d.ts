export type Cat = 'system' | 'safe' | 'big' | 'decide' | 'keep'
export type Item = { path: string; label: string; note: string; kb: number; cat: Cat; ifDel?: string; ifKeep?: string; udid?: string; action?: 'brew'; runtimeId?: string; direct?: true }
export type Sys = { at: string; totalKb: number; freePct: number; thermal: 'normal' | 'throttled' | 'unknown'; speedLimit?: number; cpuC?: number; gpuC?: number; watts?: number; swapKb?: number; apps: { name: string; kb: number; pids: number[]; quitBy?: string }[] }
export type Disk = { totalKb: number; usedKb: number; freeKb: number }
export type Scan = { disk: Disk; items: Item[]; trashKb: number; at: string }
export type Upd = { step: 'idle' | 'checking' | 'latest' | 'available' | 'updating' | 'done' | 'manual' | 'error'; version?: string; text?: string }

declare module 'claude-code' {
  interface PluginState {
    'disk-scan': {
      scan: Shaped<Scan | null>
      busy: Shaped<string>
      tab: Shaped<Cat>
      checked: Shaped<string[]>
      freed: Shaped<string>
      upd: Shaped<Upd>
      sys: Shaped<Sys | null>
      live: Shaped<boolean>
      liveAt: Shaped<string>
    }
  }
}
