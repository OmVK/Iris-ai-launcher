# IRIS Cybernetic AI Launcher v6.9.0 — Stability, Cloned Apps, Smarter Copilot & Daily Power Skills Design

## 1. Intent & Why
Real-world daily testing across devices surfaced four friction points that hurt reliability and everyday usability, alongside an opportunity to replace passive/useless widgets (`NOW DOCK · PREDICTED`) with high-utility skills:
1. **Cloned / Dual Apps Missing**: Users running cloned apps (Samsung Dual Messenger, Xiaomi Dual Apps, OnePlus/Oppo Parallel Apps, or Android Work Profile / Private Space) only saw the primary app instance in IRIS Launcher.
2. **Copilot Reply Intelligence & Witty Tone**: Users want a dedicated **Witty** reply option, deeper 1st-person adaptation to how `[ME]` actually texts, and immediate language/script switching whenever a chat partner changes languages mid-conversation.
3. **Search Clutter & Favorite Apps Picker Clipping**: `NOW DOCK · PREDICTED` is unhelpful clutter and must be removed; tapping `+ ADD` inside `FAVORITE APPS` in `ArcSearch` opens a modal whose top and bottom items are clipped by the search card rectangle.
4. **Background RAM Kills (4–5x Resets) & Lag Spikes**: Android's Low Memory Killer (`lmkd`) occasionally kills the Chromium WebView renderer while the user is in other heavy apps, causing IRIS to visibly cold-reset on Home press, and memory-trim cache clears cause icon reload stutter.
5. **Daily Power Skills**: Make IRIS tangibly more skillful and useful every day through event-driven, zero-bloat capabilities (explicitly **excluding** any OTP keyboard chip).

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Discover, badge, pin, favorite, lock, search, and launch **all multi-profile / cloned app instances** independently alongside primary apps.
- Add **Witty** tone to both the Copilot Keyboard Bar and Copilot Sheet, mirror `[ME]`'s live texting style from on-screen sent bubbles, and strictly match the **latest message's language and script** on mid-chat language switches.
- Remove `NOW DOCK · PREDICTED` (`ArcSearch.jsx`) and `Predicted For Now` (`ZeroScreen.jsx`), and render the Favorite Apps picker in a full-viewport `document.body` portal with zero top/bottom clipping.
- Eliminate background WebView OOM kills/resets and UI lag while preserving **100% of existing features and state**.
- Ship four cohesive daily power skills: **1-Tap & Voice Skill Macros (Routines)**, **Unread Chat Catch-Up Digest**, **1-Tap Chat Promise / Time Reminder Pill**, and **Scam & Phishing Link Guard**.

### Non-Goals
- **No OTP Keyboard Chip**: Per explicit user decision, IRIS will **not** display OTP autofill chips on the Keyboard Bar (system keyboards already handle SMS/OTP autofill natively).
- No cloud backend or external telemetry servers; everything stays 100% local + direct user-configured LLM APIs.

### Anti-Goals
- **No brittle multi-screen UI-clicking scripts** inside third-party apps that break whenever WhatsApp, Uber, or shopping apps update their layouts.
- **No background polling loops** that drain battery when the screen is off or no overlay is visible.
- **No feature removals** to save RAM (other than the explicitly requested removal of `NOW DOCK · PREDICTED`).

---

## 3. Constraints
- **Platform**: Android `minSdk 26`, `targetSdk 36` (Android 15/16 compliant), Capacitor 8, React 18, Zustand 5, Tailwind 3.
- **Code Style**: New React components must stay under 300 lines; functional components with hooks; no emojis in UI labels unless requested; Keystore AES-GCM encryption for persisted personal Copilot data; strict LRU caps on persisted arrays/maps.
- **Backwards Compatibility**: Primary (User 0) app IDs must remain plain `packageName` strings (e.g. `com.whatsapp`) so existing user home pins, folders, hidden apps, custom icons, and app locks continue working untouched.

---

## 4. Approaches Considered (Phase B Power Skills)

1. **Approach 1 — Event-Driven Daily Autopilot & Skill Macros**: Multi-step user routines (DND, volume, brightness, Vault lock, target app launch) + contextual chat/screen action extraction (reminders, scam/link checks). *Pros*: Zero battery overhead, deterministic, never breaks on third-party app updates.
2. **Approach 2 — Autonomous Multi-Screen UI Clicker**: Multi-step Accessibility node clicking across third-party apps. *Rejected*: Fragile across third-party app updates and risky near payment flows.
3. **Approach 3 — Private Second Brain & Unread Chat Digest**: Grouped unread message catch-up summaries + promise/deadline detection + memory search. *Pros*: High daily value for heavy messaging; requires strict storage caps.

**Selected Direction**: **Approach 1 + Approach 3 combined, explicitly omitting the OTP Keyboard Chip.**

---

## 5. Detailed Technical Design

### Phase A — Core Fixes & Buttery-Smooth RAM Survival

#### A1. Multi-Profile & Cloned Apps (`LauncherPlugin.java` + `MainActivity.java` + `appsStore.js`)
- **Discovery (`LauncherPlugin.getInstalledApps` & `getInstalledAppsCount`)**:
  - Query `UserManager.getUserProfiles()` and `LauncherApps.getActivityList(null, userHandle)` across every unlocked/available profile on the device (primary User 0, Samsung Dual Messenger user `95`, Xiaomi Dual Apps user `999`, Oppo/OnePlus Parallel user, and Android Work Profile).
  - Fallback gracefully to `PackageManager.queryIntentActivities` if `LauncherApps` returns empty on restricted ROMs.
- **Composite Backwards-Compatible Identifier**:
  - Let `myUser = android.os.Process.myUserHandle()` and `serial = userManager.getSerialNumberForUser(userHandle)`.
  - If `userHandle.equals(myUser)`: `appKey = packageName` (e.g. `com.whatsapp`).
  - If `!userHandle.equals(myUser)`: `appKey = packageName + "__u" + serial` (e.g. `com.whatsapp__u95`), URL-safe (`[a-zA-Z0-9._-]`) so `https://localhost/__iris_icon__/com.whatsapp__u95` works directly with `MainActivity.shouldInterceptRequest` without URL encoding edge cases.
  - Populate `packageId: appKey`, `rawPackageId: packageName`, `userSerial: serial`, `isClone: !userHandle.equals(myUser)`.
  - **Label Disambiguation**: Use `LauncherActivityInfo.getLabel()`. If a non-primary profile app returns the exact same label as the primary User 0 app, append `" (Dual)"` so the user can tell them apart in search and text lists, while the icon itself carries the OS clone badge.
- **Badged Icon Rendering (`LauncherPlugin.getOrCreateAppIconBytes`)**:
  - Parse `appKey` via a shared helper `ParsedAppTarget parseAppTarget(Context ctx, String appKey)` returning `(rawPackageName, userHandle, isClone)`.
  - When `userHandle != null`, load the icon via `LauncherApps.getActivityList(rawPackageName, userHandle)` -> `activityInfo.getBadgedIcon(0)` (falling back to `pm.getUserBadgedIcon(pm.getApplicationIcon(rawPackageName), userHandle)`), caching to `app_icons_v2/<safeAppKey>.img`. This renders Samsung/Xiaomi/Android's native Dual/Work badge directly on the cloned icon.
- **Launching, App Info & Uninstall (`launchApp`, `openAppSettings`, `uninstallApp`)**:
  - In `launchApp`: parse `packageId` with `parseAppTarget`. If `isClone` (or via `LauncherApps` when available), resolve `LauncherActivityInfo` for `(rawPackageName, userHandle)` and invoke `launcherApps.startMainActivity(info.getComponentName(), userHandle, sourceBounds, optsBundle)`.
  - In `openAppSettings`: for non-primary `userHandle`, call `launcherApps.startAppDetailsActivity(info.getComponentName(), userHandle, null, null)`.
  - In `uninstallApp`: pass `Intent.EXTRA_USER` (`userHandle`) on `ACTION_DELETE` (`package:<rawPackageName>`).
- **Live Package Change Sync**:
  - Register `LauncherApps.Callback` inside `LauncherPlugin.load()` (alongside existing `PackageChangeReceiver`) so installing/enabling/disabling a Dual Messenger clone immediately triggers `loadNativeApps()` in JS and invalidates `iris_apps_cache_v3.sig` (bump cache filename from `v2` to `v3` so every device immediately refreshes multi-profile apps on upgrade).
- **JS Store (`appsStore.js`)**:
  - Since `app.packageId` is already `"com.whatsapp__u95"` for clones and `"com.whatsapp"` for primary, `existingMap`, `hiddenApps`, `lockedApps`, `favoriteAppIds`, `HomeGrid`, and `Drawer` automatically treat the clone as a first-class independent app. Update `mergeNativeApps` equality check to also compare `a.isClone !== b.isClone`.

#### A2. IRIS Copilot: Witty Tone + True Long-Form `Detailed` Mode + Personal Style Mirroring + Instant Language-Switch Awareness (`IrisFloatingCopilot.java`)
- **Witty Tone Option**:
  - **Keyboard Bar Tone Pill (`kbBarVibeBtn`)**: Cycle `Natural` (`AUTO`) → `Witty` (`WITTY`) → `Pro` (`PRO`) → `Concise` (`SHORT`) → `Friendly` (`CHILL`).
  - **Copilot Sheet Tone Strip (`replyFilterRow`)**: Add `{"WITTY", "Witty"}` right after `{"AUTO", "Natural"}`.
  - **Keyboard Bar Draft Tools (`renderKbBarDraftTools`)**: Include `Proofread`, `Witty`, `Professional`, `Concise`, `Friendly`, `Detailed`, and `Translate`.
  - When `WITTY` is active, instruct the Ghostwriter: *"Clever, playful, sharp wit with natural charm—light humor that fits the exact conversation context without sounding corny, forced, or robotic."*
- **Fix `Detailed` Filter Across `REPLY`, `REWRITE` & `COMPOSE` (Root-Cause Bug Fix)**:
  - **Bug 1 (`REWRITE` & `COMPOSE` ignored `replyFilter`)**: Previously, `executeAction("REWRITE")` and `executeAction("COMPOSE:...")` hardcoded `"1. Short & Casual, 2. Polite & Professional, 3. Detailed & Articulate"`, completely ignoring `replyFilter` (whether `Detailed`, `Witty`, `Professional`, `Concise`, or `Friendly`) and showing generic `OPTION 1/2/3` badges. Now `REPLY`, `REWRITE`, and `COMPOSE` all share a unified `buildToneAndLengthInstruction(action, replyFilter)` helper and display the active filter badge.
  - **Bug 2 (`DETAILED` was compressed by short-chat rhythm & weak 2-sentence prompt)**: When `replyFilter` is `"DETAILED"`, explicitly **override** `[ME]`'s short-message word-count habit and `DIRECT` brevity setting, requiring **3 substantial, comprehensive, long-form options (4 to 6 full sentences, ~55–100 words each)** covering context, reasoning, and clear next steps, while increasing `max_tokens` (`1400`) and keeping `\n` escaped inside JSON strings so multi-sentence paragraphs never truncate or split across cards.
- **Live `[ME]` Style Mirroring & Mid-Chat Language-Switch Detector**:
  - Add a deterministic helper `ChatLinguisticProfile analyzeChatStyleAndLanguage(ScreenContextData data)` in `IrisFloatingCopilot.java`:
    1. **Latest Incoming Turn Language Lock**: Extract the **single most recent message from `[PARTNER]`** (ignoring timestamps/reactions/system labels). Detect its Unicode script (Latin, Devanagari, Arabic/Persian/Urdu, Cyrillic, Han, Hangul, Tamil, Telugu, Bengali, etc.) and romanized code-switching cues (e.g. Hinglish, Arabizi, Spanglish, French/Spanish/German/Portuguese/Turkish markers).
    2. **Universal Language-Lock Matrix Across All Copilot Options**:
       - **All Reply Tones & Compose (100% Locked to Latest Message Language)**: Every tone option in both the Keyboard Bar (`Natural`, `Witty`, `Pro`, `Concise`, `Friendly`) and the Copilot Sheet (`Natural`, `Witty`, `Professional`, `Concise`, `Friendly`, `Agree`, `Decline`, `Defer`), plus custom `COMPOSE` / voice-dictated replies (e.g. *"tell him I am busy"*), MUST output in the **very last chat message's language, script, and romanization style**. Switching tone changes *how* it sounds (witty, polite, short), never reverting the language back to English.
       - **Draft Rewrite Tools (`Proofread`, `Professional`, `Concise`, `Friendly`, `Rewrite`)**: Lock to **your typed draft's own language/script**—so if *you* choose to type in a specific language, Copilot polishes it in that same language rather than forcing a different one.
       - **`Translate` Action**: Explicitly translates between languages (into the chat partner's latest language when translating your draft, or into clear English when translating foreign on-screen text for you to read).
       - **Read-Only Analysis (`Summarize`, `Explain`, `Fact Check`, `Scam & Link Check`, `Ask AI`)**: Responds in the language of your typed/spoken question (or matches the screen text's language when tapped directly with no custom question, unless it's `Translate`).
    3. **Live `[ME]` Cadence Extractor**: Sample `[ME]`'s sent bubbles on screen (`[ME]: ...`) to compute average word length, casing habit (all-lowercase vs sentence-case), punctuation habit (no trailing periods vs full punctuation, `?`/`!` usage), and common particles/slang, passing a concise `[LIVE ME TEXTING FINGERPRINT]` line into both `evaluateKeyboardBarContent()` and `executeAction("REPLY" / "REWRITE" / "COMPOSE")` (and updating `updateContactDossier` automatically).

#### A3. Remove `NOW DOCK · PREDICTED` & Fix Favorite Apps Picker Clipping (`ArcSearch.jsx` + `ZeroScreen.jsx` + `appClickRouter.js`)
- **Remove Predicted Dock Everywhere**:
  - Delete the `NOW DOCK · PREDICTED` block and `getPredictedApps` import from `src/components/ArcSearch.jsx`.
  - Delete the `Predicted For Now` block and `getPredictedApps` import from `src/components/ZeroScreen.jsx`.
  - Remove `recordAppLaunch(app.packageId)` from `src/utils/appClickRouter.js` (eliminating synchronous `localStorage` JSON parse/write on every app launch!).
- **Fix Favorite Apps Picker Top/Bottom Clipping (`ArcSearch.jsx`)**:
  - Import `createPortal` from `'react-dom'` in `ArcSearch.jsx`.
  - Render the `isPickerOpen` modal via `createPortal(..., document.body)` at `z-[10050]` outside `ArcSearch`'s `translate3d(...)` container.
  - Give the modal container safe viewport padding (`fixed inset-0 z-[10050] flex items-center justify-center px-4 py-10`) and flex scroll layout (`max-h-[82dvh] flex flex-col`, `flex-1 min-h-0 overflow-y-auto py-1`) so the very first app and very last app are 100% visible and scrollable above/below any camera cutout or navigation bar.

#### A4. Eliminate 4–5x RAM Kills & UI Lag (`MainActivity.java` + `LauncherPlugin.java` + `App.jsx` + `index.css`)
- **Why Android Was Killing IRIS**:
  1. `MainActivity` kept `RENDERER_PRIORITY_IMPORTANT` with `waivedWhenNotVisible = false` permanently while holding `Home` + `Drawer` + `Widgets` + `Assistant` all mounted in Chromium DOM + multi-MB Base64 wallpaper strings in JS/CSS memory, making IRIS's sandboxed WebView renderer a ~250+ MB target for `lmkd` when heavy games/Camera opened.
  2. `MainActivity.onTrimMemory(TRIM_MEMORY_MODERATE)` called `webView.clearCache(false)`, wiping all decoded app icons so returning to Home stalled while re-decoding 100+ icons.
  3. Root `<div className="... transition-all duration-300">` in `App.jsx` forced browser style recalculation across all properties on state changes.
- **Concrete 5-Part Smoothness & Survival Fix (Zero Feature Loss)**:
  1. **Smart WebView Renderer Priority (`MainActivity.java`)**:
     - While `isIrisHomeResumed == true`: `webView.setRendererPriorityPolicy(RENDERER_PRIORITY_IMPORTANT, false)`.
     - 20 seconds after `onPause()` (if still in background): switch to `webView.setRendererPriorityPolicy(RENDERER_PRIORITY_IMPORTANT, true)` (`waivedWhenNotVisible = true` allows Chromium to release hidden GPU tile buffers from ~180 MB down to ~35 MB so Android `lmkd` spares the process!). Restore `(RENDERER_PRIORITY_IMPORTANT, false)` synchronously in `onResume()`.
  2. **Never Wipe Decoded App Icons on Memory Trim (`MainActivity.java` & `LauncherPlugin.java`)**:
     - Remove `bridge.getWebView().clearCache(false)` from `MainActivity.onTrimMemory()` and from `LauncherPlugin.optimizeMemory()`.
     - Cap `LauncherPlugin.iconMemoryCache` to a 60-icon LRU (`LinkedHashMap`, ~400 KB max) instead of unbounded growth + total wipe.
     - Dispatch `window.dispatchEvent(new CustomEvent('iris-memory-trim'))` to JS on `TRIM_MEMORY_UI_HIDDEN`.
  3. **Background Offscreen DOM Hibernation (`App.jsx`)**:
     - When `!isAppActive` for 15 seconds (or immediately on `iris-memory-trim` while `!isAppActive`), reset `setWarmPages({ widgets: false, assistant: false })` (and if `activePage` was `widgets`/`assistant`, keep `activePage` intact so it stays mounted only if currently open, or re-mounts instantaneously from cached JS chunk). All chat logs, sessions, and widget configs live in Zustand / `localStorage`, so **zero user state is ever lost**.
  4. **Eliminate Multi-MB Base64 Wallpaper Heap Duplication (`App.jsx`)**:
     - Convert `custom_wallpaper` Base64 once into a lightweight `Blob` `URL.createObjectURL(...)` (revoking previous ObjectURL on change) instead of injecting a 4–8 MB `data:image/jpeg;base64,...` string directly into React inline `style.backgroundImage` on every render.
  5. **120fps Compositor Hygiene (`App.jsx`)**:
     - Replace `transition-all duration-300` on the root viewport wrapper in `App.jsx` with `transition-colors duration-300`, preventing full-tree layout/paint recalculations during gestures and drawer slides.
     - Persist `activePage` in `sessionStorage` (`iris_active_page`) so even in an extreme OS renderer recovery, IRIS lands right back where the user was without feeling "reset".

#### A5. Full-App Truth Audit Fixes ("UI Claims X, Code Must Actually Do X")
1. **Copilot `Translate` Respects Active Draft (`IrisFloatingCopilot.java`)**: When `hasActiveDraft` is true, `Translate` translates `[ME]`'s typed draft directly into `[PARTNER]`'s active chat language as 3 ready-to-insert suggestions; when no draft exists, it translates foreign on-screen text into English + offers 2 replies.
2. **Copilot `Deep Scroll Scan` Auto-Runs Multi-Page Summary (`IrisFloatingCopilot.java`)**: After `performDeepScan()` stitches the scrolled screen buffer and calls `refreshContext()`, automatically run `executeAction("SUMMARIZE")` instead of leaving `resultsContainer` empty.
3. **Copilot `Auto-Hide Timeout` Wired (`IrisFloatingCopilot.java`)**: Fix `scheduleAutoHide()` (currently a no-op) so when `timeoutSec > 0` and style is `MINI_ORB` or `EDGE_HANDLE` (and card is closed), `autoHideRunnable` fades/hides the floating trigger after `timeoutSec` seconds of idle keyboard/screen inactivity (`0` = `NEVER`).
4. **Copilot `Show on IRIS Home` Toggle Wired (`IrisFloatingCopilot.java`)**: Read `prefs.getBoolean(KEY_SHOW_ON_HOME, false)` in `loadSettingsFromPrefs()` instead of hardcoding `false`, and allow `service.getPackageName()` when `showOnHome` is enabled.
5. **Copilot `Pill & Card Opacity` Slider Applied to Triggers (`IrisFloatingCopilot.java`)**: Apply `pillOpacity` (`15%–95%`) dynamically to `pillBgDrawable` (`MINI_ORB` & `EDGE_HANDLE`) and `kbBarView`'s background drawable in `updateVisualStyles()`.
6. **Copilot `Pill Size` & `FREE DRAG` Honored (`IrisFloatingCopilot.java`)**: Scale `MINI_ORB` diameter across `COMPACT` (`34dp`), `NORMAL` (`40dp`), and `LARGE` (`48dp`); persist `(freeDragX, freeDragY)` when `edgeSide == "FREE"` and stop `syncKeyboardState` / `updateVisualStyles` from snapping a `FREE` bubble back to the edge.
7. **`RESTORE FACTORY APPS` Reloads Real Installed Apps (`appsStore.js`)**: Fix `resetToDefaults()` so instead of wiping `installedApps` to an empty `[]` array, it clears `hiddenApps` (`[]`), resets custom labels/icons/pins, clears native app signature cache if needed, and immediately calls `loadNativeApps()`.
8. **Reliable Two-Finger Home Gestures (`useAppGestures.js`)**: Track `maxTouchCountRef` across the gesture lifecycle and initialize `initialPinchDistRef` as soon as a 2nd finger lands so `Pinch In`, `Two-Finger Swipe Up`, and `Two-Finger Swipe Down` trigger reliably even when fingers don't touch/lift at the exact same millisecond.
9. **Gesture Custom App Picker Shows Native Icons (`GestureSettingsSection.jsx`)**: Render `https://localhost/__iris_icon__/` URLs alongside `data:` icons in the gesture app selector dropdown.
10. **Deduplicate `WRIST_SHAKE` Sensor Listener (`App.jsx`)**: Skip registering WebView `devicemotion` in `App.jsx` on native Android when `IrisAccessibilityService` is active (since `IrisFloatingCopilot`'s hardware `SensorManager` already handles `WRIST_SHAKE` system-wide, including on IRIS Home), cutting duplicate accelerometer wakeups in half.
11. **Real `Overlay Permission` Check & Working `EXPORT DEBUG LOG` (`AdvancedSection.jsx` + `LauncherPlugin.js`)**: Query real Android `canDrawOverlays` status instead of a fake `localStorage` flag, and write exported debug logs via Capacitor `Filesystem` (`Documents/`) with a visible saved-path status message instead of a dead WebView `blob:` download link.

---

### Phase B — New Power Skills (Zero Bloat, No OTP Chip)

#### B1. 1-Tap & Voice "Skill Macros" (Custom Routines Engine)
- **Files**:
  - Create `src/utils/skillMacros.js` (~160 lines): persisted in `localStorage` (`iris_skill_macros_v1`, capped at 16 macros) + executes multi-step native actions sequentially via existing `LauncherPlugin.js` bridges (`setDoNotDisturb`, `setVolumeLevel`, `setBrightness`, `setFlashlight`, `revokeVaultSession` + `useAppStore.getState().setIsVaultUnlocked(false)`, and `launchApp` including cloned apps).
  - Default 4 editable macros out of the box:
    1. **Focus**: DND ON, Media Volume 15%, Lock Vault.
    2. **Drive**: Brightness 90%, Media Volume 75%, Launch Maps (if installed).
    3. **Cinema**: DND ON, Brightness 60%, Media Volume 70%.
    4. **Night**: DND ON, Brightness 15%, Media Volume 0%, Lock Vault.
  - Create `src/components/SkillMacrosBar.jsx` (~220 lines): clean compact horizontal bar inside `ArcSearch.jsx` (sitting where the removed `NOW DOCK` used to be) with 1-tap macro execution + `+ Macro` editor modal (`createPortal(..., document.body)`) so users can create custom multi-step routines (pick name, DND/Volume/Brightness/Vault toggles, and optional app/clone to launch).
  - Wire `run_skill_macro` tool into `src/utils/irisToolAgent.js` so saying *"Run Focus macro"* or *"Activate Drive mode"* in IRIS Assistant or Voice executes the user's macro automatically.

#### B2. Unread Chat Catch-Up Digest (`UnreadChatDigest.jsx` + `ZeroScreen.jsx`)
- **Where it lives**: Extracted into a dedicated sub-component `src/components/UnreadChatDigest.jsx` (< 200 lines, keeping `AGENTS.md` component-size discipline) mounted inside `ZeroScreen.jsx` (`NOW BRIEF` card, under `Priority Unread`).
- **How it works**:
  - Group unread notifications from messaging apps (`whatsapp`, `telegram`, `instagram`, `messaging`, `mms`, `slack`, `discord`) when 2+ chat notifications exist in `history`.
  - Add an **`AI Catch-Up Digest`** button on the `Priority Unread` header.
  - Tapping it sends the grouped unread notifications (up to 25 recent messages, purely in-memory) through `queryAIStream` (`src/utils/aiQueryBridge.js`) to produce a **3-bullet executive digest** (*who needs an answer urgently vs FYI group chatter*) + 1-tap inline **Quick Reply** per sender using `replyToNotification(key, text)` without opening the messaging app.

#### B3. Smart Chat Promise / Time Reminder Pill on Keyboard Bar (`IrisFloatingCopilot.java` + `useAppEffects.js`)
- **Strict Non-OTP Rule**: Never match or display OTP/verification codes (`!OTP_PATTERN.matcher(latestTurn).find()`).
- **How it works**:
  - Inside `evaluateKeyboardBarContent()` (for `CHAT` screens when the user is not mid-draft): scan `latestTurn` for concrete schedule/promise cues (`TIME_MENTION_PATTERN` like `at 6 pm`, `10:30 am`, or `tomorrow` / `tonight` / `meeting` / `deadline` / `call me`).
  - When detected, append **one** subtle cyan-bordered action pill at the trailing end of `kbBarChipsRow`: e.g. **`+ Remind 6:00 PM`** (or **`+ Save Task`**).
  - Tapping it pushes a structured JSON object `{"text": "<Partner>: <60-char summary>", "rawTime": "<ISO-local-datetime>", "time": "<YYYY-MM-DD @ HH:mm>"}` into `copilot_saved_tasks` via `saveToIrisItemQueue` and shows `"Saved to IRIS Tasks"`.
  - Update `useAppEffects.js` (`consumeCopilotSavedItems` consumer) to accept both legacy string entries and `{ text, rawTime, time }` objects so timed chat reminders automatically trigger `TaskAlarmOverlay` at the scheduled time.

#### B4. Scam, Phishing & Suspicious Link Guard (`IrisFloatingCopilot.java`)
- **How it works**:
  - Detect suspicious signals in `extractScreenContext()` (`URL_PATTERN` links combined with urgency/payment/KYC/account-suspended/crypto/prize keywords, shortened/lookalike domains, or unknown-sender links).
  - Automatically surface a high-priority **`Scam & Link Check`** chip in the Copilot Sheet's `entitiesBar` (and add `{"Scam & Link Check", "SCAM_CHECK"}` in `moreToolsGrid`).
  - Executing `SCAM_CHECK` analyzes visible URLs + sender context + pressure tactics and renders a structured verdict card: **`VERDICT: SAFE / CAUTION / HIGH-RISK SCAM`**, exact red flags spotted, and recommended action.

---

## 6. Verification Plan
- **Automated**: `npm run lint` (0 errors), `npm run build`, `npx cap sync android`, and `.\android\gradlew.bat -p android assembleRelease` (full R8 minification & lintVitalRelease).
- **Live Device / Integration Checks**:
  - Verify multi-profile / cloned apps (`LauncherApps` + `__u<serial>` composite IDs, badged icons, launch routing, cache v3 refresh).
  - Verify Copilot `Witty` tone in both Keyboard Bar & Sheet, mid-chat language switch prompt lock, `+ Remind` non-OTP pill, and `Scam & Link Check`.
  - Verify `NOW DOCK · PREDICTED` is completely gone, Favorite Apps `+ ADD` modal opens via `document.body` portal with zero top/bottom clipping, and `SkillMacrosBar` + `ZeroScreen` AI Catch-Up Digest work cleanly.
  - Verify `MainActivity` background renderer priority waiver, zero `webView.clearCache` icon purges, background `warmPages` hibernation, and Blob URL wallpaper memory reduction.
