# Cleanix pane

A macOS-only Claude Code pane with Egyptian Arabic UI that scans the system and disk, sorting what takes space into five tabs:

- **System**: RAM use, thermal state, and the five apps using the most memory; quit eligible apps normally.

- **Safe**: Chrome, Brave, Adobe, pip and Xcode caches, old logs, `node_modules`, `.next`, Rust build output and Homebrew's old versions. Tick items and move safe files to the Trash after a confirmation; Homebrew runs `brew cleanup` directly.
- **Big files**: any file over 1 GB in your home folder, with a button that shows it in Finder.
- **Your call**: Xcode simulators and deletable simulator runtimes, plus Ollama models, browser data and Downloads.
- **Keep**: tool settings and app data, shown so you know where the space went.

A separate button empties the Trash, after a confirmation, since moved items free space only then. The UI is in Egyptian Arabic.

RAM is managed by macOS. The System tab shows memory use and thermal state. For temperatures in degrees, Cleanix uses the optional, sudoless `macmon` Homebrew formula. If Homebrew is installed and `macmon` is missing, press **اعرض الحرارة بالدرجات** to install it after confirmation.

The System tab also has a **🔐 بالباسورد** section for purging the RAM cache, flushing DNS, and removing old system logs. When macOS asks for administrator access, enter the password only in macOS's own dialog; Cleanix never sees or saves it. Purging asks macOS to clear cached RAM, which macOS will refill as needed and can make the Mac feel slower briefly.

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

While open, the pane refreshes disk, RAM, temperature and the item list every 3 seconds, sizes every 30 seconds; use the pause button to stop live refresh.

Moved items free space only after the Trash is emptied with "فرّغ السلة", and emptying it is permanent.

## Settings

**Protected folders**: folders never offered for deletion, relative to your home folder and separated by commas. The default is `node_modules`. Add any `node_modules` a running tool loads, such as an MCP server's. Change it from `/config`, under the plugin's name.
# Cleanix

Cleanix runs in Claude Code on macOS and Windows. Linux, WSL, and unknown platforms show an unsupported-platform message.

On Windows, Cleanix shows system memory and running apps, C: disk space, large files, and cleanup tabs for safe caches, items to review, and folders to keep. Safe rules cover temporary files, browser caches, npm, pip, crash dumps, Windows internet cache, Gradle, and discovered build folders. Downloads, browser profiles, and Ollama models are review-before-cleanup items. The Windows system tab includes a UAC admin section for thermal readings, Windows temporary files, update cache, and DNS cache.

Windows support has been tested with mocked commands only so far; it has not yet had a real Windows run.
