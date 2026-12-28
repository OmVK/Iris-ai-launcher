# Changelog

All notable changes to IRIS AI Launcher are documented here.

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
