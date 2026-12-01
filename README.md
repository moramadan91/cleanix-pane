# Cleanix pane

A Claude Code pane that scans a Mac's disk and sorts the big folders into three lists: safe to delete (caches, `node_modules`, `.next`, Rust build output, Trash), your call (Ollama models, Xcode simulators, browser data, Downloads), and keep (tool settings and app data). Tick safe items and move them to the Trash after a confirmation. The UI is in Egyptian Arabic.

## Install

At the prompt of a terminal session:

```
/plugin install disk-scan --marketplace moramadan91/cleanix-pane
```

From a shell:

```
claude plugin install disk-scan --marketplace moramadan91/cleanix-pane
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `moramadan91/cleanix-pane`, then Add plugin.

## Use

Type `/cleanix` to open the pane, then press "افحص".

Moved items free space only after the Trash is emptied; ticking "سلة المهملات" empties it, and that is permanent.
