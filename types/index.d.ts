export type Cat = 'safe' | 'decide' | 'keep'
export type Item = { path: string; label: string; note: string; kb: number; cat: Cat }
export type Disk = { totalKb: number; usedKb: number; freeKb: number }
export type Scan = { disk: Disk; items: Item[]; at: string }

declare module 'claude-code' {
  interface PluginState {
    'disk-scan': {
      scan: Shaped<Scan | null>
      busy: Shaped<string>
      tab: Shaped<Cat>
      checked: Shaped<string[]>
      freed: Shaped<string>
    }
  }
}
