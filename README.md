# ScrollAnchor — Automatic Reading Position & Resume

> Remembers your exact paragraph on long articles and docs with a warm spotlight flash, hairline progress bar, and reading shelf.

**Manifest V3 (`v1.0.0`)** · Local-First · Zero Login · Zero Tracking

![ScrollAnchor Preview](docs/preview.png)

## Overview
Remembers your exact reading position on long articles and resumes with a warm paragraph spotlight. Built using `Toolbar Action Popup, Content Script Page Integration, Background Service Worker` with `chrome.storage.local` persistence and zero external dependencies.

## Features
- Dual-layer scroll% + eye-level paragraph text-anchor memory (with SPA route awareness)
- Warm 1.5s paragraph spotlight flash when resuming
- Hairline top reading progress bar with live remaining-minutes hover
- Manual Anchor Pins (`Alt+M` or `+ Pin Spot`) for jumping inside long docs
- Searchable In-Progress & Finished Reading Shelf with Mark Done, delete, Clear Reading/Finished/All
- Ignored Domains manager + Reset Defaults

## Reset & Data Controls
Dedicated recovery and reset actions are built into the UI so you can clear state cleanly at any point:

- `Clear Reading`
- `Clear Finished`
- `Clear All`
- `Reset Defaults`
- `Clear`

## Permissions & Privacy
**Permissions declared in `manifest.json`:** `storage, activeTab, tabs, scripting`

- **`storage`**: Persists user preferences, rules, and local data inside `chrome.storage` without external servers.
- **`activeTab`**: Grants temporary access to the currently active tab solely upon explicit toolbar or shortcut invocation.
- **`tabs`**: Reads/manages open browser tabs, URLs, or titles only when performing user-initiated tab actions.
- **`scripting`**: Injects local styles or reader/helper scripts into pages when requested.

- **Host access (`<all_urls>`)**: Used solely for local DOM integration without sending page data off-device.

All data stays inside your browser profile. See [PRIVACY.md](PRIVACY.md).

## Install Locally (Developer Mode)
1. Clone or download this repository:
   ```bash
   git clone https://github.com/parthwagh9999/scrollanchor.git
   ```
2. Open Chrome and go to `chrome://extensions`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the cloned `scrollanchor` folder.

## Project Structure
```text
scrollanchor/
.gitignore
LICENSE.md
PRIVACY.md
README.md
background.js
manifest.json
content/
  scroll_anchor.js
docs/
  preview.png
icons/
  icon128.png
  icon16.png
  icon48.png
popup/
  popup.css
  popup.html
  popup.js
```

## License
Source-Available for **Personal, Non-Commercial Use Only**. See [LICENSE.md](LICENSE.md).
