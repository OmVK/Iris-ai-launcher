# Contributing to IRIS AI Launcher

Thanks for helping improve IRIS!

## Local Setup

```bash
npm install
npm run dev
```

### Verification Commands

Before opening a pull request, run:

```bash
npm run lint
node --test tests/*.test.mjs
npm run build
```

For Android changes (requires JDK 21 and Android SDK):

```bash
npx cap sync android
cd android && ./gradlew :app:testReleaseUnitTest   # macOS / Linux
cd android && .\gradlew.bat :app:testReleaseUnitTest # Windows
```

For a cross-platform release build:

```bash
node scripts/deploy-android.mjs
```

## Guidelines

- Keep React components functional, focused, and ideally under 300 lines.
- Use Zustand stores for shared state; avoid adding deep prop-drilling through `src/App.jsx`.
- Never use `eval()` — use `src/utils/safeMath.js`.
- Never commit APKs, keystores, API keys, or `.env` files. Distribute APKs through GitHub Releases.
- Preserve multi-profile package key semantics: User 0 stays plain (`com.whatsapp`), cloned profiles use `com.pkg__u<serial>`.
- Respect `PowerSaveManager` tiers for any new polling, animation, or 3D work.
- Add unit tests in `tests/*.test.mjs` (pure JS helpers) or `android/app/src/test/...` (JUnit 4) for new logic or bug fixes.

## Pull Request Checklist

- [ ] `npm run lint` passes with zero errors
- [ ] `node --test tests/*.test.mjs` passes
- [ ] `npm run build` succeeds
- [ ] Tested on device/emulator (for UI or native Android changes)
- [ ] Docs updated if behavior, permissions, or version numbers changed
