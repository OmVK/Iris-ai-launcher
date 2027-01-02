# AGENTS.md — IRIS AI Launcher

Keep this file small: it is loaded on every Antigravity turn. Detailed architecture lives in `.agents/rules/iris-architecture.md` (model_decision, read on demand).

## Build, Test, Run
```bash
npm install
npm run dev
npm run build
npm run lint
node --test tests/*.test.mjs          # JS unit tests (node:test)
cd android && ./gradlew :app:testReleaseUnitTest     # Android JUnit tests (Unix)
npm run deploy:android                # cross-platform build + cap sync + assembleRelease
npm run release:android               # same, but only with the published signing key; output in release/
```

ADB: `$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe`

## Project
- Version 1.4.0 (web `src/utils/constants.js` & `package.json`, native `versionCode 308` / `versionName "1.4.0"`; `versionCode` must always increase).
- Fixes to a published version keep its version name: raise only `versionCode` and replace the APK of that GitHub release. IRIS offers it as a patch update. New features get a new version name.
- App ID `com.stitch.iris.launcher`; Android launcher (Capacitor 8, minSdk 26, targetSdk 36).
- Stack: React 18, Zustand 5, Tailwind 3, Vite 7, Android Java.
- Size: ~182 JS/JSX files (~37k lines), 23 Java files (~17k lines).
- The app drawer's Grid, List and Folders are drawn natively in their own window (`IrisNativeDrawer.java`, `src/hooks/useNative*.js`), sized from hidden web samples. Mesh, other icon themes and phones where the window fails use the web drawer, so keep both working.
- `IrisFloatingCopilot.java` (~7k lines) is the native on-screen AI copilot; `LauncherPlugin.java` is the main Capacitor bridge.

## Code Style
- Functional React components with hooks; keep components under 300 lines.
- Zustand stores for shared state; `useCallback`/`useMemo` for expensive work.
- Tailwind utility classes; match surrounding conventions.
- No comments unless asked; no emojis unless asked.
- ESLint: `eslint:recommended`, `react`, `react-hooks`; `no-console` allows warn/error only; `no-empty` allows empty catches.
- No `eval()` (use `src/utils/safeMath.js`). API keys go in `SecureStorage`, Gemini keys via `x-goog-api-key` header, never query strings.

## Critical Invariants
- Primary profile (User 0) package IDs stay plain (`com.whatsapp`); cloned-profile apps use `com.pkg__u<serial>` (`AppProfileKey.java`, `appsMergeUtils.js`).
- Copilot Keyboard Bar must not show an OTP chip; OTP messages never become reminder chips.
- `PowerSaveManager` tiers gate 3D/wallpaper/polling features; keep new polling behind it.
- Do not silently remove existing launcher features for RAM savings.
- `docs/superpowers/` and `.superpowers/` are historical plan artifacts, not live specs.

## Layout
- `src/stores/` — 8 stores: app, apps, theme, ai, assistant, badge, notification, power.
- `src/hooks/` — voice/AI engines, gestures, app effects, drawer mesh, offline assistant, widgets.
- `src/utils/` — AI/bridge, offline command engine, power/wallpaper/backup managers, copilot helpers, security/storage.
- `src/components/` — shared UI; `drawer/` layouts.
- `src/pages/` — Home, Drawer, Assistant, Widgets, IrisTools, PrivateVault, Settings (+ `settings/`, `assistant/`, `widgets/`).
- `android/app/src/main/java/com/stitch/iris/launcher/` — native services, plugins, copilot.
- Tests: `tests/*.test.mjs` (JS pure helpers) and `android/app/src/test/...` (JUnit 4).

## Verification
- Run `npm run lint` and targeted tests for touched pure helpers.
- Avoid full `assembleRelease` or broad test scans unless the task needs it; keep tool output small (use targeted test files/patterns).
- Never read `IrisFloatingCopilot.java` or `LauncherPlugin.java` in full; grep for symbols then read only the needed ranges.
- `.antigravityignore` excludes build artifacts, APKs, lockfiles, screenshots, and stale plan docs. Never read APKs/images/lockfiles for coding tasks.
