# Cleanix pane

A Claude Code pane that scans a Mac's disk and sorts what takes space into four tabs:

- **Safe**: caches, `node_modules`, `.next` and Rust build output. Tick items and move them to the Trash after a confirmation.
- **Big files**: any file over 1 GB in your home folder, with a button that shows it in Finder.
- **Your call**: each Xcode simulator with its size and a button that deletes it (`xcrun simctl delete`), plus Ollama models, browser data and Downloads.
- **Keep**: tool settings and app data, shown so you know where the space went.

A separate button empties the Trash, after a confirmation, since moved items free space only then. The UI is in Egyptian Arabic.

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

## Update

From version 0.3.0, press "🔄 تحديثات" in the pane. When a newer version is out, the button turns into "حدّث الآن" and installs it. Restart Claude Code afterwards to load it.

Or by hand, at the prompt of a terminal session:

```
/plugin marketplace update cleanix-pane
/plugin update disk-scan@cleanix-pane
```

From a shell:

```
claude plugin marketplace update cleanix-pane
claude plugin update disk-scan@cleanix-pane
```

To get updates without asking: open `/plugin`, then Marketplaces, pick `cleanix-pane` and turn on auto-update.

## Use

Type `/cleanix` to open the pane, then press "افحص".

Moved items free space only after the Trash is emptied with "فرّغ السلة", and emptying it is permanent.

## Settings

**Protected folders**: folders never offered for deletion, relative to your home folder and separated by commas. The default is `node_modules`. Add any `node_modules` a running tool loads, such as an MCP server's. Change it from `/config`, under the plugin's name.
