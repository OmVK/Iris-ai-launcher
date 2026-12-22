---
trigger: model_decision
description: "IRIS launcher architecture reference: stores, hooks, utils, components/pages, native Java services, AI/copilot pipeline, data flow, tests. Read when modifying cross-module behavior."
---

# IRIS v6.9.0 Architecture Reference

## Entry and routing
- `src/main.jsx`: storage bridge (localStorage to Capacitor Preferences, quota handling, protected keys), idle setup.
- `src/App.jsx`: root router; reads Zustand stores; wires `useVoiceEngine` <-> `useAIBackend`, gestures, effects, theme vars, page router; lazy-loads most pages/overlays.
- Native bridge: `src/components/LauncherPlugin.js` wraps Capacitor `LauncherPlugin` methods; `GenAIPlugin.js` / `KeystorePlugin.js` wrap other native plugins.

## Stores (`src/stores/`)
- `appStore.js`: active page, setup state, vault/chrono lock, locked apps, Arc search, VPN browser.
- `appsStore.js`: installed apps (multi-profile aware), hidden apps, custom folders; `resetToDefaults` reloads native apps.
- `themeStore.js`: persisted visual/layout settings (theme color, wallpaper, DPI, grid, icon/text sizes, transitions, live wallpaper).
- `aiStore.js`: backend selection, models, API keys via SecureStorage, voice prefs.
- `assistantStore.js`: chat sessions/log, live voice state, private mode.
- `badgeStore.js` / `notificationStore.js`: notification badges and notification data.
- `powerStore.js`: power-save mode delegating to `PowerSaveManager`.

## Hooks (`src/hooks/`)
- `useAIBackend.js`: Gemini/Groq/NVIDIA/HuggingFace/Ollama inference, SSE streaming, web search context.
- `useVoiceEngine.js`: speech recognition, TTS pipeline (Cartesia native/web, Piper, Android/browser TTS), live voice.
- `useOfflineAssistantCommand.js`, `useOfflineDispatch.js`, `useOfflineTTS.js`: offline voice assistant state machine, 8 dispatch actions, Piper worker.
- `useAppEffects.js`: lifecycle, fullscreen/back handling, keep-alive, alarms, vault auto-lock, notification interception, copilot task sync.
- `useAppGestures.js` + `utils/gestureClassifier.js`: swipe/pinch/two-finger/long-press classification.
- `useDrawerMeshEngine.js`: 3D app sphere renderer.
- `useDrawerMeshEngine` peers: `useAppContextMenu.js`, `usePageRouter.js`, `useThemeVars.js`, `useStockData.js`, `useWidgetMetrics.js`, `useWidgetWeather.js`, `useRubberBandOverscroll.js`.

## Utils (`src/utils/`)
- AI: `AIProviderManager.js`, `aiQueryBridge.js`, `modelResolver.js`, `irisToolAgent.js`, `aiAgentTools.js`, `memoryVault.js` (long-term facts + rolling history).
- Offline: `OfflineCommandEngine.js` (regex + RiveScript rules), `offlineSideEffects.js`, `safeMath.js`.
- System: `PowerSaveManager.js` (4 tiers, poll intervals), `WallpaperManager.js`, `wallpaperBlobUrl.js`, `BackupManager.js`, `DataStore.js`.
- Security: `secureStorage.js` (AES-GCM non-extractable IndexedDB key), `PermissionManager.js`.
- Copilot/skills: `skillMacros.js`, `copilotTaskSync.js`, `unreadDigestUtils.js`, `notificationColor.js`.
- UX/search: `SearchViewModel.js`, `predictiveRanker.js`, `springPhysics.js`, `HapticFeedback.js`, `IrisIconPack.jsx`, `IconShapeMask.js`, `zeroScreenData.js`, `appsMergeUtils.js`, `appClickRouter.js`, `cartesiaTTS.js`, `piperTTS.js`, `weather.js`.

## UI
- `src/components/`: status/nav bars, home grid/pager/folders/widgets host, arc search, vault/chrono lock, setup/tour, file explorer, voice/copilot overlays (`IrisVoiceOverlay`, `VisionAssistant`, `SkillMacrosBar`, `UnreadChatDigest`), `drawer/` layouts and mesh.
- `src/pages/`: Home, Drawer, Assistant, Widgets, IrisTools, PrivateVault, Settings. `pages/settings/` has 22 section files; `pages/assistant/` and `pages/widgets/` hold subcomponents.
- Settings props are drilled from `App.jsx`; UI components read stores directly where practical.

## Native (`android/app/src/main/java/com/stitch/iris/launcher/`)
- `LauncherPlugin.java`: main Capacitor plugin (app listing/launch/profiles, icons, TTS/speech, media, notifications, biometrics, camera/screen capture, shell allowlist, network tools, vault token, battery/OEM helpers).
- `MainActivity.java`: plugin registration, keep-alive start, 120Hz/fullscreen, launch intents.
- `IrisFloatingCopilot.java`: native floating copilot overlay, keyboard bar, reply/rewrite/compose prompts, tone/length filters, saved tasks, LLM direct calls (`callGeminiDirect`, `callGroqDirect`), profile-aware app launch.
- `CopilotTextAnalyzer.java`: tone/length directives (`recommendedMaxTokens`, detailed mode >= 1400), OTP detection, reminder extraction.
- `AppProfileKey.java`: encode/decode `package__u<serial>` profile keys.
- Services: `IrisAccessibilityService` (window/screenshot events), `IrisNotificationListenerService` (PII-redacted notifications), `IrisKeepAliveService`, `IrisGenAIPlugin` (on-device GenAI), `SilentCameraHelper`/`SilentVideoHelper`/`SilentAudioHelper` (vault-gated capture), `IrisVoiceInteractionService`, `IrisVoiceSessionService`, `IrisRecognitionService`, `IrisAssistActivity`, `IrisKeystorePlugin`, `PermissionManager`, `PackageChangeReceiver`, `BootReceiver`, `LauncherTileService`.

## Tests
- JS: `tests/*.test.mjs` with `node --test` (appsStore clone/reset, gesture/task sync, skill macros/digest, wallpaper/perf). Pure helpers are extracted for testing.
- Android: `android/app/src/test/java/...` JUnit 4 (`AppProfileKeyTest`, `CopilotTextAnalyzerTest`); run `.\gradlew.bat :app:testReleaseUnitTest --tests <Class>`.
