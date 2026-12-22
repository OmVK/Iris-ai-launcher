# IRIS v6.9.0 Stability, Cloned Apps, Smarter Copilot & Daily Power Skills Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver IRIS Launcher v6.9.0 with full multi-profile/cloned app support, smarter IRIS Copilot (`Witty` tone, true long-form `Detailed` mode, `[ME]` style mirroring, universal latest-message language lock, non-OTP reminder pill, scam/link guard), zero-clipping search & UI audit fixes, buttery-smooth 120fps background RAM survival, and daily power skills (`SkillMacrosBar` + `UnreadChatDigest`).

**Architecture:** Native Android (`LauncherPlugin.java`, `MainActivity.java`, `IrisFloatingCopilot.java`) handles multi-profile `LauncherApps`/`UserManager` discovery + badged icons, 20s background WebView renderer priority waiver + LRU icon cache, and Copilot prompt/UI intelligence, bridged to React 18 + Zustand stores via `LauncherPlugin.js`. Pure logic helpers in both JS (`src/utils/`) and Java (`CopilotTextAnalyzer.java` / `AppProfileKey.java`) keep core algorithms deterministic and unit-tested under `node --test` and Gradle JUnit 4.

**Tech Stack:** Android Java (`minSdk 26`, `targetSdk 36`, JUnit 4), Capacitor 8, React 18, Zustand 5, TailwindCSS 3, Vite 5, Node.js `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-21-iris-v69-stability-and-power-skills-design.md`

## Global Constraints

- Platform: Android `minSdk 26`, `targetSdk 36`, Capacitor 8, React 18, Zustand 5, Tailwind 3.
- Primary (User 0) app IDs MUST remain plain `packageName` strings (e.g. `com.whatsapp`); non-primary profile apps MUST use `com.pkg__u<serial>` (e.g. `com.whatsapp__u95`).
- New React components MUST stay under 300 lines, use functional components with hooks, and include no comments or emojis in UI labels unless requested.
- Explicitly NO OTP keyboard chip on the Copilot Keyboard Bar.
- Zero existing feature removals to save RAM (only the requested removal of `NOW DOCK · PREDICTED` / `Predicted For Now`).
- ESLint (`npm run lint`) must pass with 0 errors (`no-console` allows `warn`/`error` only).

## Review Focus

1. **Primary User 0 vs Clone Collision & Factory App Reset (`Task 1`)**: When `com.whatsapp` (User 0, pinned to Home with custom label) and `com.whatsapp__u95` (Dual Messenger clone) coexist, `mergeNativeApps` must preserve User 0's pin/custom label while keeping the clone distinct (`WhatsApp (Dual)`), and `resetToDefaults()` must clear `hiddenApps` + reload native apps rather than wiping `installedApps` to `[]`.
2. **OTP Message Containing a Time Mention (`Task 4`)**: Incoming messages like `"Your bank OTP is 482910, valid until 6:30 PM tomorrow"` contain both an OTP and a time expression; the Keyboard Bar reminder detector must return `null` whenever an OTP pattern is present.
3. **Mid-Chat Partner Language Switch vs User's Short-Message Habit in `Detailed` Mode (`Task 4`)**: When `[ME]` normally sends 3-word lowercase English messages and `[PARTNER]`'s latest turn switches to another language/script (e.g. Spanish, Hindi/Devanagari, Arabic, Hinglish), `REPLY`/`COMPOSE` must lock to `[PARTNER]`'s latest language across every tone (`Natural`, `Witty`, `Detailed`, etc.), and `DETAILED` must explicitly override `[ME]`'s short-message habit to require 4–6 sentences (~55–100 words).
4. **Staggered Two-Finger Touch Landing & Lift (`Task 2`)**: When finger 1 lands before finger 2 and finger 2 lifts slightly before finger 1 (`touches.length` transitions `1 -> 2 -> 1 -> 0`), `useAppGestures` must classify the gesture using peak `maxTouchCount` (`2`) and cancel 1-finger drawer drag so `Pinch In` and `Two-Finger Swipe Up/Down` work reliably.
5. **Skill Macro Partial Step Failure & Clone Launch (`Task 5`)**: When a macro step (such as `setDoNotDisturb` without policy permission) rejects or returns `false`, subsequent steps (volume, brightness, vault lock, launching `com.whatsapp__u95`) must still execute to completion and report step counts accurately.

---

### Task 1: Multi-Profile / Cloned Apps Discovery, Badged Icons, Launch & Factory Reset Fix

**Files:**
- Create: `android/app/src/main/java/com/stitch/iris/launcher/AppProfileKey.java`
- Create: `android/app/src/test/java/com/stitch/iris/launcher/AppProfileKeyTest.java`
- Create: `src/utils/appsMergeUtils.js`
- Create: `tests/appsStoreCloneAndReset.test.mjs`
- Modify: `android/app/src/main/java/com/stitch/iris/launcher/LauncherPlugin.java`
- Modify: `src/components/LauncherPlugin.js:58-88`
- Modify: `src/stores/appsStore.js:176-255`

**Interfaces:**
- Produces:
  - Java `AppProfileKey.buildKey(String pkg, long userSerial, long primarySerial) -> String` (`pkg` for primary, `pkg + "__u" + userSerial` for clone)
  - Java `AppProfileKey.parse(String appKey, long primarySerial) -> AppProfileKey.Parsed` (`rawPackageName`, `userSerial`, `isClone`)
  - Java `AppProfileKey.disambiguateLabel(String label, boolean isClone, java.util.Set<String> primaryLabelsForPkg) -> String` (appends `" (Dual)"` when clone label collides with primary)
  - JS `mergeInstalledAppsList(currentApps, nativeApps, irisPackageIds) -> { changed: boolean, apps: Object[] }` in `src/utils/appsMergeUtils.js`
  - JS `buildResetAppsState(currentApps) -> Object[]` in `src/utils/appsMergeUtils.js`
  - App objects in `appsStore.installedApps` now preserve `{ packageId, rawPackageId, userSerial, isClone, label, icon }`.

- [ ] **Step 1: Write failing JS & Java unit tests for composite clone keys, label disambiguation, clone-aware merge, and non-destructive `resetToDefaults`**

`tests/appsStoreCloneAndReset.test.mjs`:
```js
import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeInstalledAppsList, buildResetAppsState } from '../src/utils/appsMergeUtils.js'

test('mergeInstalledAppsList keeps primary and __u95 clone independent while preserving primary pins', () => {
  const current = [
    { packageId: 'com.whatsapp', label: 'WhatsApp', isHome: true, customLabel: 'WA Main', icon: 'https://localhost/__iris_icon__/com.whatsapp' }
  ]
  const nativeApps = [
    { packageId: 'com.whatsapp', rawPackageId: 'com.whatsapp', userSerial: 0, isClone: false, label: 'WhatsApp', icon: 'https://localhost/__iris_icon__/com.whatsapp' },
    { packageId: 'com.whatsapp__u95', rawPackageId: 'com.whatsapp', userSerial: 95, isClone: true, label: 'WhatsApp (Dual)', icon: 'https://localhost/__iris_icon__/com.whatsapp__u95' }
  ]
  const res = mergeInstalledAppsList(current, nativeApps, new Set())
  assert.equal(res.changed, true)
  assert.equal(res.apps.length, 2)
  assert.equal(res.apps[0].customLabel, 'WA Main')
  assert.equal(res.apps[0].isHome, true)
  assert.equal(res.apps[1].packageId, 'com.whatsapp__u95')
  assert.equal(res.apps[1].isClone, true)
  assert.equal(res.apps[1].isHome, false)
})

test('buildResetAppsState strips custom overrides and restores default home pins without wiping apps to empty', () => {
  const current = [
    { packageId: 'com.android.dialer', label: 'Phone', customLabel: 'My Dialer', customIcon: 'data:image/png;base64,xxx', isHome: false, icon: 'old' },
    { packageId: 'com.whatsapp__u95', rawPackageId: 'com.whatsapp', isClone: true, label: 'WhatsApp (Dual)', customLabel: 'Clone WA', isHome: true, icon: 'https://localhost/__iris_icon__/com.whatsapp__u95' }
  ]
  const reset = buildResetAppsState(current, true)
  assert.equal(reset.length, 2)
  assert.equal(reset[0].customLabel, undefined)
  assert.equal(reset[0].customIcon, undefined)
  assert.equal(reset[0].icon, 'https://localhost/__iris_icon__/com.android.dialer')
  assert.equal(reset[0].isHome, true)
  assert.equal(reset[1].customLabel, undefined)
})
```

`android/app/src/test/java/com/stitch/iris/launcher/AppProfileKeyTest.java`:
```java
package com.stitch.iris.launcher;

import org.junit.Test;
import java.util.Collections;
import static org.junit.Assert.*;

public class AppProfileKeyTest {
    @Test
    public void primaryProfileUsesPlainPackageNameAndCloneUsesCompositeSuffix() {
        assertEquals("com.whatsapp", AppProfileKey.buildKey("com.whatsapp", 0L, 0L));
        assertEquals("com.whatsapp__u95", AppProfileKey.buildKey("com.whatsapp", 95L, 0L));

        AppProfileKey.Parsed primary = AppProfileKey.parse("com.whatsapp", 0L);
        assertEquals("com.whatsapp", primary.rawPackageName);
        assertEquals(0L, primary.userSerial);
        assertFalse(primary.isClone);

        AppProfileKey.Parsed clone = AppProfileKey.parse("com.whatsapp__u999", 0L);
        assertEquals("com.whatsapp", clone.rawPackageName);
        assertEquals(999L, clone.userSerial);
        assertTrue(clone.isClone);
    }

    @Test
    public void disambiguateLabelAppendsDualOnlyWhenCloneCollidesWithPrimaryLabel() {
        assertEquals("WhatsApp (Dual)", AppProfileKey.disambiguateLabel("WhatsApp", true, Collections.singleton("com.whatsapp:WhatsApp"), "com.whatsapp"));
        assertEquals("Work WhatsApp", AppProfileKey.disambiguateLabel("Work WhatsApp", true, Collections.singleton("com.whatsapp:WhatsApp"), "com.whatsapp"));
        assertEquals("WhatsApp", AppProfileKey.disambiguateLabel("WhatsApp", false, Collections.singleton("com.whatsapp:WhatsApp"), "com.whatsapp"));
    }
}
```

- [ ] **Step 2: Run JS & Java tests to verify RED failure**

Run: `node --test tests/appsStoreCloneAndReset.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `appsMergeUtils.js`.

- [ ] **Step 3: Implement `AppProfileKey.java`, multi-profile `LauncherApps` discovery/icons/launch/callback in `LauncherPlugin.java`, `LauncherPlugin.js` field preservation, and `appsMergeUtils.js` + `appsStore.js` `resetToDefaults` fix**

- In `AppProfileKey.java`: implement `buildKey`, `parse`, and `disambiguateLabel`.
- In `LauncherPlugin.java`:
  - Add `resolveTargetUserHandle(Context ctx, AppProfileKey.Parsed parsed)` via `UserManager.getUserForSerialNumber(parsed.userSerial)` (defaulting to `Process.myUserHandle()`).
  - Update `getInstalledApps` and `getInstalledAppsCount` to enumerate `UserManager.getUserProfiles()` + `LauncherApps.getActivityList(null, profile)` (with fallback to `pm.queryIntentActivities` if empty), emitting `packageId`, `rawPackageId`, `userSerial`, `isClone`, `label` (via `AppProfileKey.disambiguateLabel`), and `https://localhost/__iris_icon__/<appKey>`, using cache files `iris_apps_cache_v3.json` and `iris_apps_cache_v3.sig` (signature includes profile count + activity count + `lastUpdateTime`).
  - Update `getOrCreateAppIconBytes(Context, String appKey)` to resolve `(rawPackageName, userHandle)` and draw `activityInfo.getBadgedIcon(0)` (fallback `pm.getUserBadgedIcon(pm.getApplicationIcon(rawPkg), userHandle)`) so cloned/work apps display their native OS badge.
  - Update `launchApp`, `openAppSettings` / `openAppInfo`, and `uninstallApp` to route cloned apps via `LauncherApps.startMainActivity`, `LauncherApps.startAppDetailsActivity`, and `Intent.EXTRA_USER`.
  - Register a `LauncherApps.Callback` in `load()` (unregistered in `handleOnDestroy()`) that invalidates `iris_apps_cache_v3.sig` and calls `notifyPackageChange(...)`.
- In `src/components/LauncherPlugin.js`: preserve `rawPackageId: app.rawPackageId || app.packageId`, `userSerial: app.userSerial ?? 0`, `isClone: Boolean(app.isClone)`, and filter `(app.rawPackageId || app.packageId) !== selfPkg`.
- In `src/utils/appsMergeUtils.js` & `src/stores/appsStore.js`: compare `a.isClone !== b.isClone` in `mergeInstalledAppsList`; update `resetToDefaults()` to clear `hiddenApps` (`[]`), reset custom labels/icons/home pins via `buildResetAppsState(get().installedApps, isNative)`, persist immediately, and trigger `get().loadNativeApps()`.

- [ ] **Step 4: Run JS & Java tests to verify GREEN pass**

Run: `node --test tests/appsStoreCloneAndReset.test.mjs` and `.\android\gradlew.bat -p android testReleaseUnitTest --tests com.stitch.iris.launcher.AppProfileKeyTest`
Expected: PASS (0 failures).

---

### Task 2: Search Cleanup, Portal Favorite Picker, Multi-Touch Gestures & Settings Audit Fixes

**Files:**
- Create: `src/utils/gestureClassifier.js`
- Create: `tests/gestureAndTaskSync.test.mjs`
- Modify: `src/components/ArcSearch.jsx`
- Modify: `src/components/ZeroScreen.jsx`
- Modify: `src/utils/appClickRouter.js`
- Modify: `src/hooks/useAppGestures.js`
- Modify: `src/hooks/useAppEffects.js`
- Modify: `src/pages/settings/GestureSettingsSection.jsx`
- Modify: `src/pages/settings/AdvancedSection.jsx`
- Modify: `src/components/LauncherPlugin.js`
- Modify: `android/app/src/main/java/com/stitch/iris/launcher/LauncherPlugin.java`

**Interfaces:**
- Produces:
  - `classifyHomeGesture({ deltaX, deltaY, startY, viewportHeight, duration, maxTouchCount, pinchRatio }) -> string | null` in `src/utils/gestureClassifier.js`
  - `normalizeCopilotSavedTask(entry, nowMs, index) -> { id: string, text: string, done: boolean, time: string, rawTime?: string }` in `src/utils/gestureClassifier.js` (or `src/utils/copilotTaskSync.js` — let's put task normalization in `src/utils/copilotTaskSync.js` for single-responsibility clarity!)
  - `isOverlayPermissionGranted() -> Promise<boolean>` in `src/components/LauncherPlugin.js` backed by `@PluginMethod public void isOverlayPermissionGranted(PluginCall call)` in `LauncherPlugin.java`.

- [ ] **Step 1: Write failing unit tests for staggered 2-finger gesture classification and structured Copilot reminder task normalization**

Create `tests/gestureAndTaskSync.test.mjs` testing:
1. `classifyHomeGesture` with `maxTouchCount = 2` and `pinchRatio = 0.62` returns `'pinch_in'` even when final `activeTouches` dropped to `1`.
2. `classifyHomeGesture` with `maxTouchCount = 2` and `deltaY = -95` returns `'two_finger_swipe_up'` (never `'swipe_up'`).
3. `classifyHomeGesture` with `maxTouchCount = 1`, `deltaY = -90`, `startY = 780`, `viewportHeight = 800` returns `null` (bottom 64px system nav exclusion).
4. `normalizeCopilotSavedTask` accepts both legacy plain strings (`"Buy milk"`) and structured JSON strings/objects (`'{"text":"Alex: Call at 6pm","rawTime":"2026-12-22T18:00","time":"2026-12-22 @ 18:00"}'`) preserving `rawTime` and `time` for `TaskAlarmOverlay`.

- [ ] **Step 2: Run test to verify RED failure**

Run: `node --test tests/gestureAndTaskSync.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implement gesture classifier, task sync normalizer, `NOW DOCK` removal, `createPortal` Favorite Apps modal, gesture app icon rendering, real overlay permission check, and `Filesystem` debug log export**

- Create `src/utils/gestureClassifier.js` and `src/utils/copilotTaskSync.js`.
- Update `src/hooks/useAppGestures.js` to track `maxTouchCountRef.current = Math.max(maxTouchCountRef.current, e.touches.length)` on `touchstart`/`touchmove`, lazily initialize `initialPinchDistRef` the moment a 2nd finger lands, abort 1-finger `drawerSheetRef` drag if `maxTouchCountRef.current > 1`, and pass `maxTouchCountRef.current` into `classifyHomeGesture`.
- Update `src/hooks/useAppEffects.js` (`consumeCopilotSavedItems` consumer) to map `saved.tasks` through `normalizeCopilotSavedTask`.
- Update `src/utils/appClickRouter.js`: remove `recordAppLaunch` import and call.
- Update `src/components/ZeroScreen.jsx`: remove `getPredictedApps` import, `predictedApps`, and `Predicted For Now` JSX section.
- Update `src/components/ArcSearch.jsx`:
  - Remove `getPredictedApps` import and `NOW DOCK · PREDICTED` JSX block.
  - Import `createPortal` from `'react-dom'`.
  - Render `ArcFavoriteFolder`'s `isPickerOpen` modal via `createPortal(..., document.body)` at `fixed inset-0 z-[10050] flex items-center justify-center px-4 py-10`, with modal card `max-h-[82dvh] flex flex-col` and list `flex-1 min-h-0 overflow-y-auto py-1 space-y-1 pr-1 scroll-container` so first and last apps are never clipped.
- Update `src/pages/settings/GestureSettingsSection.jsx`: render `<img>` when `app.icon` starts with `'data:'`, `'http'`, or `'/'`.
- Add `@PluginMethod public void isOverlayPermissionGranted(PluginCall call)` in `LauncherPlugin.java` (`Settings.canDrawOverlays(getContext())`) + `export async function isOverlayPermissionGranted()` in `src/components/LauncherPlugin.js`.
- Update `src/pages/settings/AdvancedSection.jsx`: query real `isOverlayPermissionGranted()` in `checkPerms()`, and write `EXPORT DEBUG LOG` via `@capacitor/filesystem` (`Filesystem.writeFile` to `Directory.Documents`, fallback to browser download on web) with inline status message showing the saved filename.

- [ ] **Step 4: Run tests to verify GREEN pass**

Run: `node --test tests/gestureAndTaskSync.test.mjs`
Expected: PASS (0 failures).

---

### Task 3: Buttery-Smooth 120fps & Background RAM Survival (Zero Feature Loss)

**Files:**
- Modify: `android/app/src/main/java/com/stitch/iris/launcher/MainActivity.java`
- Modify: `android/app/src/main/java/com/stitch/iris/launcher/LauncherPlugin.java`
- Modify: `src/App.jsx`

**Interfaces:**
- Produces:
  - `MainActivity`: 20s delayed background `RENDERER_PRIORITY_IMPORTANT` waiver (`waivedWhenNotVisible = true` when `!isIrisHomeResumed`), immediate restore (`waivedWhenNotVisible = false`) in `onResume()`, removal of `webView.clearCache(false)` on memory trim, and `window.dispatchEvent(new CustomEvent('iris-memory-trim'))` dispatch on `TRIM_MEMORY_UI_HIDDEN`.
  - `LauncherPlugin.iconMemoryCache`: thread-safe 60-entry LRU `Map<String, byte[]>` (`Collections.synchronizedMap(new LinkedHashMap<>(64, 0.75f, true) { ... })`), `trimMemoryCaches()` trims down to 24 hottest icons instead of wiping disk/WebView decoded cache, and `optimizeMemory()` no longer calls `webView.clearCache(false)`.
  - `src/App.jsx`: 15s background `warmPages` hibernation (`{ widgets: false, assistant: false }` on `!isAppActive` timer or `iris-memory-trim`), Blob `URL.createObjectURL` caching for Base64 `custom_wallpaper`, `transition-colors duration-300` on root wrapper, `sessionStorage` (`iris_active_page`) restoration on boot, and native `WRIST_SHAKE` `devicemotion` deduplication when `isNative && a11yActive`.

- [ ] **Step 1: Write unit test for Base64 data-URI to Blob conversion & LRU cache eviction bound**

Add `src/utils/wallpaperBlobUrl.js` (`dataUriToBlob(raw) -> Blob | null`) and `tests/wallpaperBlobAndPerf.test.mjs` testing valid Base64/data-URI conversion, URL pass-through for `http`/`blob:`, and graceful `null` on malformed input.

- [ ] **Step 2: Run test to verify RED failure**

Run: `node --test tests/wallpaperBlobAndPerf.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implement `wallpaperBlobUrl.js`, `MainActivity.java` renderer priority waiver, `LauncherPlugin.java` 60-icon LRU cache, and `src/App.jsx` background hibernation + compositor optimizations**

- Create `src/utils/wallpaperBlobUrl.js`.
- Update `MainActivity.java`:
  - Add `private final android.os.Handler lifecycleHandler = new android.os.Handler(android.os.Looper.getMainLooper());` and `private final Runnable waiveRendererPriorityRunnable` that calls `webView.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, true)` if `!isIrisHomeResumed`.
  - Schedule `lifecycleHandler.postDelayed(waiveRendererPriorityRunnable, 20_000L)` in `onPause()`; cancel in `onResume()` and immediately call `enforceHighRefreshRate()` (`setRendererPriorityPolicy(RENDERER_PRIORITY_IMPORTANT, false)`).
  - In `onTrimMemory(int level)`: remove `bridge.getWebView().clearCache(false)`; when `level >= TRIM_MEMORY_UI_HIDDEN` and `bridge != null && bridge.getWebView() != null`, evaluate `"window.dispatchEvent(new CustomEvent('iris-memory-trim'))"` on UI thread.
- Update `LauncherPlugin.java`:
  - Replace `ConcurrentHashMap<String, byte[]> iconMemoryCache` with a synchronized 60-entry access-ordered `LinkedHashMap<String, byte[]>`.
  - Remove any `webView.clearCache(...)` inside `optimizeMemory`.
- Update `src/App.jsx`:
  - Initialize/sync `activePage` with `sessionStorage.getItem('iris_active_page')` (for safe pages `home`, `drawer`, `widgets`, `assistant`, `settings`, `iris_tools`, `zero_screen`) so OS renderer recovery lands back seamlessly.
  - When `!isAppActive`, schedule a 15s timer (and listen to `'iris-memory-trim'`) to call `setWarmPages({ widgets: false, assistant: false })`.
  - Convert Base64 `custom_wallpaper` into an ObjectURL via `dataUriToBlob` inside a `useEffect` (revoking previous ObjectURL on cleanup).
  - Skip WebView `devicemotion` listener for `WRIST_SHAKE` when `isNative` and native Accessibility service is enabled (`isAccessibilityServiceEnabled()`).
  - Change root container `transition-all duration-300` to `transition-colors duration-300`.

- [ ] **Step 4: Run tests to verify GREEN pass**

Run: `node --test tests/wallpaperBlobAndPerf.test.mjs`
Expected: PASS (0 failures).

---

### Task 4: IRIS Copilot Overhaul — `Witty` Tone, True Long-Form `Detailed`, `[ME]` Style Mirroring, Universal Language Lock, Audit Fixes, Reminder Pill & Scam Guard

**Files:**
- Create: `android/app/src/main/java/com/stitch/iris/launcher/CopilotTextAnalyzer.java`
- Create: `android/app/src/test/java/com/stitch/iris/launcher/CopilotTextAnalyzerTest.java`
- Modify: `android/app/src/main/java/com/stitch/iris/launcher/IrisFloatingCopilot.java`

**Interfaces:**
- Produces in `CopilotTextAnalyzer.java`:
  - `analyzeChat(List<String> chronologicalTurns, String draftText) -> CopilotTextAnalyzer.ChatProfile` containing:
    - `latestPartnerTurn` (`String`)
    - `detectedLanguageLabel` (`String`, e.g. `"Spanish"`, `"Hindi (Devanagari)"`, `"Arabic"`, `"Hindi/Urdu (Romanized Hinglish)"`, `"French"`, `"English"`, or `"Match exact language/script of latest message"`)
    - `scriptName` (`String`, e.g. `"LATIN"`, `"DEVANAGARI"`, `"ARABIC"`, `"CYRILLIC"`, `"HAN"`, `"HANGUL"`)
    - `meStyleFingerprint` (`String`, concise live cadence summary from `[ME]:` bubbles: avg words, lowercase vs sentence case, punctuation habit)
  - `buildToneAndLengthDirective(String action, String replyFilter) -> CopilotTextAnalyzer.ToneSpec` (`badgeLabel`, `promptDirective`, `overrideShortHabit`, `recommendedMaxTokens`)
  - `buildLanguageLockRule(String action, boolean hasActiveDraft, ChatProfile profile) -> String`
  - `detectChatReminder(String latestPartnerTurn, long nowEpochMs) -> CopilotTextAnalyzer.ReminderCandidate | null` (`chipLabel`, `taskSummary`, `isoLocalDateTime`, `displayTime`) — strictly returns `null` if any OTP / verification code pattern matches!
  - `detectScamSignals(String fullText, List<String> urls) -> boolean`

- [ ] **Step 1: Write failing JUnit tests in `CopilotTextAnalyzerTest.java` covering all Copilot requirements and Review Focus cases**

Test cases in `CopilotTextAnalyzerTest.java`:
1. `latestPartnerMessageLanguageOverridesEarlierEnglishTurns`: `[ME]: hey bro`, `[ME]: u free rn`, `[PARTNER]: hermano hablamos manana por la tarde?` -> `detectedLanguageLabel` identifies Spanish, `meStyleFingerprint` captures short lowercase no-period habit, and `buildLanguageLockRule("REPLY", false, profile)` locks output to Spanish regardless of tone (`WITTY`, `DETAILED`, `PRO`, `AUTO`).
2. `nonLatinScriptDetectionLocksScript`: `[PARTNER]: कल शाम को मिलते हैं` -> `scriptName == "DEVANAGARI"`; `[PARTNER]: نلتقي غدا مساء` -> `scriptName == "ARABIC"`.
3. `detailedFilterOverridesShortHabitAndRaisesMaxTokensAcrossReplyRewriteCompose`: `buildToneAndLengthDirective("REWRITE", "DETAILED")` and `buildToneAndLengthDirective("REPLY", "DETAILED")` both set `overrideShortHabit == true`, `recommendedMaxTokens >= 1400`, and require `4 to 6` sentences (`55`–`100` words).
4. `wittyFilterProducesSharpPlayfulDirective`: `buildToneAndLengthDirective("REPLY", "WITTY")` returns badge `"WITTY"` and wit directive.
5. `draftRewriteLocksToDraftLanguageWhileTranslateTargetsPartnerLanguage`: `buildLanguageLockRule("REWRITE", true, profile)` locks to `[ME]`'s draft language, whereas `buildLanguageLockRule("TRANSLATE", true, profile)` translates `[ME]`'s draft into `[PARTNER]`'s latest language.
6. `detectChatReminderRejectsAnyOtpMessageEvenWithTimeMention`: `"Your OTP is 482910 valid till 6:30 PM tomorrow"` -> `assertNull(CopilotTextAnalyzer.detectChatReminder(...))`.
7. `detectChatReminderExtractsTimePillForGenuineScheduleMessage`: `"Alex: Can you call me at 6:30 pm?"` -> non-null `ReminderCandidate` with `chipLabel` containing `"Remind"` and `"6:30"`, and non-empty `isoLocalDateTime` (`T18:30`).
8. `detectScamSignalsFlagsSuspiciousUrgentPaymentLinks`: `"URGENT: Your bank KYC is suspended, verify immediately at http://bit.ly/kyc-fix"` -> `assertTrue(...)`, whereas normal text without scam cues/links returns `false`.

- [ ] **Step 2: Run Gradle JUnit test to verify RED failure**

Run: `.\android\gradlew.bat -p android testReleaseUnitTest --tests com.stitch.iris.launcher.CopilotTextAnalyzerTest`
Expected: FAIL (compilation error: `CopilotTextAnalyzer` does not exist).

- [ ] **Step 3: Implement `CopilotTextAnalyzer.java` and wire all Copilot upgrades + A5.1–A5.6 + B3 + B4 into `IrisFloatingCopilot.java`**

- Create `CopilotTextAnalyzer.java` implementing `analyzeChat`, `buildToneAndLengthDirective`, `buildLanguageLockRule`, `detectChatReminder` (strictly rejecting OTPs), and `detectScamSignals`.
- Update `IrisFloatingCopilot.java`:
  - **Witty Tone (A2)**:
    - Keyboard Bar tone cycle (`kbBarVibeBtn`): `AUTO` (`Natural`) → `WITTY` (`Witty`) → `PRO` (`Pro`) → `SHORT` (`Concise`) → `CHILL` (`Friendly`).
    - Copilot Sheet `replyFilterRow`: add `{"WITTY", "Witty"}` immediately after `{"AUTO", "Natural"}`.
    - Keyboard Bar `renderKbBarDraftTools`: include `Proofread`, `Witty`, `Professional`, `Concise`, `Friendly`, `Detailed`, and `Translate`.
  - **Unified Tone/Length, Long-Form `Detailed`, `[ME]` Style & Universal Language Lock (A2 & A5.1)**:
    - Wire `CopilotTextAnalyzer.analyzeChat`, `buildToneAndLengthDirective`, and `buildLanguageLockRule` into both `evaluateKeyboardBarContent()` and `executeAction()` across `REPLY`, `REWRITE`, `COMPOSE:...`, and `TRANSLATE`.
    - Raise `maxOutputTokens` / `max_tokens` in `callGeminiDirect` / `callGroqDirect` dynamically (`1400` when `replyFilter` is `"DETAILED"`, `800` otherwise) by passing `int maxTokens` to `queryAIAsync`.
    - When `hasActiveDraft` is true and action is `TRANSLATE`, translate `[ME]`'s draft into `[PARTNER]`'s language as 3 ready-to-insert `SUGGESTIONS` cards.
  - **Audit Fixes A5.2–A5.6**:
    - `A5.2`: At completion of `performDeepScan()`, after `refreshContext()`, call `executeAction("SUMMARIZE")`.
    - `A5.3`: Implement `scheduleAutoHide()` using `timeoutSec`: when `timeoutSec > 0`, `!isCardOpen`, and `triggerStyle` is `MINI_ORB` or `EDGE_HANDLE`, fade `pillView` to `0.18f` / hide after `timeoutSec * 1000L` ms of inactivity, restoring full visibility on touch/focus/preview.
    - `A5.4`: In `loadSettingsFromPrefs()`, set `showOnHome = prefs.getBoolean(KEY_SHOW_ON_HOME, false)` (not hardcoded `false`), and in package filtering allow `service.getPackageName()` when `showOnHome` is `true`.
    - `A5.5`: Apply `pillOpacity` (`15–95`) alpha to `pillBgDrawable` and `kbBarView` background drawable inside `updateVisualStyles()`.
    - `A5.6`: Scale `MINI_ORB` size in `updateVisualStyles()` (`COMPACT` = `34dp`, `NORMAL` = `40dp`, `LARGE` = `48dp`), persist `freeDragX`/`freeDragY` in `SharedPreferences` when `edgeSide` is `"FREE"`, and preserve `(freeDragX, freeDragY)` in `updateVisualStyles()` / `syncKeyboardState()` instead of snapping back to screen edge.
  - **Non-OTP Chat Reminder Pill (B3)**:
    - In `evaluateKeyboardBarContent()` (for `CHAT` screens without active draft): call `CopilotTextAnalyzer.detectChatReminder(profile.latestPartnerTurn, System.currentTimeMillis())`. When non-null (never OTP!), append a trailing cyan action pill (`+ Remind ...`) to `kbBarChipsRow` that serializes `{"text":..., "rawTime":..., "time":...}` into `saveToIrisItemQueue("copilot_saved_tasks", jsonStr)` and shows `"Saved to IRIS Tasks"`.
  - **Scam & Phishing Link Guard (B4)**:
    - In `extractScreenContext()`: if `CopilotTextAnalyzer.detectScamSignals(data.fullText, detectedUrls)` is true, prepend a high-priority `EntityAction("Scam & Link Check", "", "SCAM_CHECK")` to `data.entities`, add `{"Scam & Link Check", "SCAM_CHECK"}` to `moreToolsGrid`, and handle `"SCAM_CHECK"` in `executeAction()` with a structured `VERDICT: SAFE / CAUTION / HIGH-RISK SCAM` analysis prompt.

- [ ] **Step 4: Run Gradle JUnit tests to verify GREEN pass**

Run: `.\android\gradlew.bat -p android testReleaseUnitTest`
Expected: PASS (all tests in `AppProfileKeyTest` and `CopilotTextAnalyzerTest` green).

---

### Task 5: Daily Power Skills — Skill Macros Engine & Unread Chat Catch-Up Digest

**Files:**
- Create: `src/utils/skillMacros.js`
- Create: `src/utils/unreadDigestUtils.js`
- Create: `src/components/SkillMacrosBar.jsx`
- Create: `src/components/UnreadChatDigest.jsx`
- Create: `tests/skillMacrosAndDigest.test.mjs`
- Modify: `src/utils/aiQueryBridge.js`
- Modify: `src/utils/irisToolAgent.js`
- Modify: `src/components/ArcSearch.jsx`
- Modify: `src/components/ZeroScreen.jsx`

**Interfaces:**
- Produces:
  - `src/utils/skillMacros.js`:
    - `DEFAULT_SKILL_MACROS` (4 defaults: `Focus`, `Drive`, `Cinema`, `Night`)
    - `loadSkillMacros(storage) -> Object[]` (capped at 16)
    - `saveSkillMacros(macros, storage) -> Object[]`
    - `upsertSkillMacro(macro, storage) -> Object[]`
    - `deleteSkillMacro(id, storage) -> Object[]`
    - `executeSkillMacro(macroOrName, deps) -> Promise<{ ok: boolean, macroName: string, executedSteps: number, failedSteps: number }>`
  - `src/utils/unreadDigestUtils.js`:
    - `groupUnreadChatNotifications(history, maxMessages = 25) -> { totalMessages: number, senders: Array<{ senderKey: string, sender: string, appName: string, packageName: string, replyKey: string, canReply: boolean, messages: string[] }> }`
    - `buildUnreadDigestPrompt(grouped) -> string`
  - `queryStandaloneSummary(prompt, onChunk) -> Promise<string>` in `src/utils/aiQueryBridge.js` (streams/fetches a 3-bullet summary via configured Gemini/Groq/NVIDIA/Ollama key without polluting `assistantStore.chatLog` or stripping bullet formatting).
  - `SkillMacrosBar` (< 240 lines) mounted in `src/components/ArcSearch.jsx` when `!query.trim()`.
  - `UnreadChatDigest` (< 200 lines) mounted in `src/components/ZeroScreen.jsx` inside the `NOW BRIEF` card.
  - `run_skill_macro` tool schema & executor in `src/utils/irisToolAgent.js`.

- [ ] **Step 1: Write failing unit tests for Skill Macros persistence/execution resilience and Unread Chat grouping**

Create `tests/skillMacrosAndDigest.test.mjs` testing:
1. `loadSkillMacros` returns the 4 defaults (`Focus`, `Drive`, `Cinema`, `Night`) and caps custom additions at 16.
2. `executeSkillMacro('Focus', mockDeps)` matches by case-insensitive name, continues executing remaining steps (`setVolumeLevel`, `lockVault`, `launchApp('com.whatsapp__u95')`) even if `setDoNotDisturb` throws an error, and reports `{ ok: true, executedSteps: 3, failedSteps: 1 }`.
3. `groupUnreadChatNotifications` filters messaging apps (`com.whatsapp`, `com.whatsapp__u95`, `org.telegram.messenger`, `com.instagram.android`, `com.google.android.apps.messaging`, `com.Slack`, `com.discord`), groups by sender + app, preserves `replyKey` for inline `replyToNotification`, and caps total messages at 25.

- [ ] **Step 2: Run test to verify RED failure**

Run: `node --test tests/skillMacrosAndDigest.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implement `skillMacros.js`, `unreadDigestUtils.js`, `queryStandaloneSummary`, `SkillMacrosBar.jsx`, `UnreadChatDigest.jsx`, and wire into `ArcSearch.jsx`, `ZeroScreen.jsx`, and `irisToolAgent.js`**

- Implement `src/utils/skillMacros.js` and `src/utils/unreadDigestUtils.js`.
- Add `export async function queryStandaloneSummary(prompt, onChunk)` in `src/utils/aiQueryBridge.js`.
- Create `src/components/SkillMacrosBar.jsx` (< 240 lines) with 1-tap macro chips + `+ Macro` portal modal (`createPortal(..., document.body)`) supporting name, icon, DND toggle, Media Volume slider, Brightness slider, Lock Vault toggle, and optional app/clone picker (`installedApps`), and mount it in `src/components/ArcSearch.jsx` above `ArcFavoriteFolder` when `!query.trim()`.
- Wire `run_skill_macro` into `IRIS_TOOL_SCHEMAS`, `AGENT_TRIGGER_RE` (`macro|routine|focus mode|drive mode|cinema mode|night mode`), and `runToolCall` in `src/utils/irisToolAgent.js`.
- Create `src/components/UnreadChatDigest.jsx` (< 200 lines) with `AI Catch-Up Digest` button (shown when 2+ chat notifications exist), 3-bullet executive digest output, and 1-tap inline quick reply input calling `replyToNotification(sender.replyKey, replyText)`, and mount it inside `src/components/ZeroScreen.jsx` under `Priority Unread`.

- [ ] **Step 4: Run tests to verify GREEN pass**

Run: `node --test tests/skillMacrosAndDigest.test.mjs`
Expected: PASS (0 failures).

---

### Task 6: Version Bump to v6.9.0, Full Suite Verification, Release APK Build & Final Code Review

**Files:**
- Modify: `package.json` (`"version": "6.9.0"`)
- Modify: `android/app/build.gradle` (`versionCode 269`, `versionName "6.9.0"`)
- Modify: `src/utils/constants.js` (`APP_VERSION = '6.9.0'`)

**Interfaces:**
- Consumes: All deliverables from Tasks 1–5.
- Produces: Verified `IRIS-AI-Launcher-v6.9.0.apk` in repo root + green JS test suite, JUnit suite, ESLint, Vite production bundle, Capacitor sync, and R8 `assembleRelease`.

- [ ] **Step 1: Bump version to `6.9.0` (`versionCode 269`) across `package.json`, `android/app/build.gradle`, and `src/utils/constants.js`**

- [ ] **Step 2: Run full JS test suite, ESLint, Vite production build, and Capacitor sync**

Run:
- `node --test tests/*.test.mjs` -> Expected: PASS (0 failures)
- `npm run lint` -> Expected: 0 errors
- `npm run build` -> Expected: Vite production build succeeds
- `npx cap sync android` -> Expected: Capacitor sync succeeds

- [ ] **Step 3: Run Android JUnit unit tests and compile R8-minified release APK**

Run: `.\android\gradlew.bat -p android testReleaseUnitTest assembleRelease`
Expected: `BUILD SUCCESSFUL`, all JUnit tests green, `android/app/build/outputs/apk/release/app-release.apk` generated.

- [ ] **Step 4: Copy release APK to `IRIS-AI-Launcher-v6.9.0.apk`, perform whole-diff code review against `code-reviewer.md` + Review Focus, and install on connected device if attached**

Run: copy `android\app\build\outputs\apk\release\app-release.apk` to `.\IRIS-AI-Launcher-v6.9.0.apk` and check `$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe devices`.
