# Changelog

All notable changes to IRIS AI Launcher are documented here.

## [6.9.4] - 2026-12-30
- **Updates**: The app no longer offers the version that is already installed.
- **Vault PIN**: A personal 4-digit PIN replaces the clock code. Wrong attempts lock the vault for 30 seconds up to 15 minutes, also after a restart.
- **Vault Encryption**: Photos, videos, audio and threat captures are encrypted with a key held by the Android Keystore, including existing files.
- **Real Readings**: App sizes and versions, CPU temperature, signal, weather, market prices and security scores show real values or "unavailable".
- **App Drawer**: Scrolling right after opening no longer closes the drawer or leaves it stuck above the dock.
- **Fixes**: AUTO power mode, `%` and `^` in the calculator, home apps beyond the last page, and weather for the city chosen in setup.
- **Dependencies**: Updated Capacitor, Vite 7 and other packages with known vulnerabilities.
- **Debug builds** install next to the release app as "IRIS Debug".

## [6.9.3] - 2026-12-29
- **120Hz Spring Restoration**: Fixed the `v6.9.2` `prefers-reduced-motion` rule that disabled all interactive springs and CSS transitions on Android battery-saver/OEM modes; only infinite decorative loops calm down automatically while explicit reduced-motion stays opt-in.
- **Liquid Glass & Genie Drawer Motion**: Added `genie`, `dockBounce`, and `morph` spring presets; upgraded Drawer drag, open, and close to coordinated origin-anchored GPU `translate3d` + `scale3d` physics with zero frame-1 pop.
- **Drawer Lag Fix**: Removed scroll-jittering `contentVisibility: 'auto'` from `DrawerGrid`, softened stacked `backdrop-filter` blur (`12px → 8px`) with crisp Liquid Glass specular rims, and fixed `.island-morph` `will-change: transform`.

## [6.9.2] - 2026-12-29
- **Stability & Security**: Fixed AI/TTS abort race conditions, listener/timer leaks, release WebView debug gate, fail-closed notification archive encryption, API 34+ foreground-service restart guard, and `BIND_RECOGNITION_SERVICE` permission hardening.
- **Real Native Security Tools**: Replaced mock `WifiInspector` and heuristic `AppPermissionAuditor` with live Android `WifiManager` / `LinkProperties` / `PackageManager.GET_PERMISSIONS` telemetry.
- **New Features & UI**: Added Encrypted Backup UI (AES-256-GCM), Crash Log Viewer, Replay Feature Tour button, Settings Search Auto-Expand, `Predicted Now` row in Drawer, AI Memory Vault Manager tab, and Unified Deep Search (Settings, Tools & Memories).
- **UX, Motion & A11y**: Added `prefers-reduced-motion` support, GPU-composited `.spectrum-bar`, responsive dock width, spring-pop toast, `aria-label`s, and `focus-visible` rings.
- **Performance & Cleanup**: Bounded `portScan` pool (50 → 16) with range validation, added `AccessibilityNodeInfo` recycling, pruned unused `convert-units`/`rivescript` (441 packages) and dead `Silent*Helper.java` / `src/rivescript/`.

## [6.9.1] - 2026-12-22
- Fixed Private Vault gallery restore (moves files cleanly) and auto-lock on exit.
- Replaced covert stealth capture with the Private Vault Photo/Video Hider.
- Overrode Capacitor SystemBars IME padding and kept `ArcSearch` mounted for smooth exit with 120fps spring physics.
- Added In-App Update Checker in **Settings > About** (allowlisted `api.github.com`).

## [6.9.0] - 2026-12-22
- Added cloned-app multi-profile support (`com.pkg__u<serial>`).
- Improved floating copilot suggestions, RAM survival, and daily power skills.
- Removed Call Auto-Wake and Skill Macros.

## [6.8.0]
- Added Obsidian Copilot, 3 keyboard trigger styles, and R8 battery/performance overhaul.
