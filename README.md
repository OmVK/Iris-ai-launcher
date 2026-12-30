<p align="center">
  <img src="docs/images/banner.webp" alt="IRIS AI Launcher: widgets, home screen and app drawer" width="100%">
</p>

<p align="center">
  <a href="https://github.com/OmVK/Iris-ai-launcher/releases/latest"><img src="https://img.shields.io/github/v/release/OmVK/Iris-ai-launcher?style=for-the-badge&label=Version&color=00a7b5&labelColor=0a0e17" alt="Latest version"></a>
  <img src="https://img.shields.io/badge/Android-8.0%2B-00a7b5?style=for-the-badge&labelColor=0a0e17" alt="Android 8.0 or newer">
  <img src="https://img.shields.io/badge/React_18-Capacitor_8-00a7b5?style=for-the-badge&labelColor=0a0e17" alt="React 18 and Capacitor 8">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache_2.0-00a7b5?style=for-the-badge&labelColor=0a0e17" alt="Apache 2.0 license"></a>
</p>

<p align="center">
  <a href="https://github.com/OmVK/Iris-ai-launcher/releases/latest"><b>Download the APK</b></a>
  &nbsp;·&nbsp; <a href="#features">Features</a>
  &nbsp;·&nbsp; <a href="#install">Install</a>
  &nbsp;·&nbsp; <a href="#privacy">Privacy</a>
  &nbsp;·&nbsp; <a href="#build-from-source">Build</a>
  &nbsp;·&nbsp; <a href="CHANGELOG.md">Changelog</a>
</p>

IRIS AI Launcher replaces your Android home screen with a neon interface built around an AI assistant. Launch apps, ask questions, set reminders, control your phone by voice and keep private files behind a PIN, all from one place.

The AI chat uses your own API key or a model you run yourself. Everyday voice commands, such as opening an app or setting a timer, need neither.

## Screenshots

<table>
  <tr>
    <td width="25%"><img src="docs/images/home.webp" alt="Home screen with the Synth Grid live wallpaper"></td>
    <td width="25%"><img src="docs/images/drawer.webp" alt="App drawer in Grid layout"></td>
    <td width="25%"><img src="docs/images/mesh.webp" alt="App drawer in Mesh layout, apps linked by category"></td>
    <td width="25%"><img src="docs/images/widgets.webp" alt="Widgets page with weather, tasks and clock"></td>
  </tr>
  <tr>
    <td align="center"><b>Home</b></td>
    <td align="center"><b>Drawer</b></td>
    <td align="center"><b>Mesh drawer</b></td>
    <td align="center"><b>Widgets</b></td>
  </tr>
</table>

<table>
  <tr>
    <td width="33%"><img src="docs/images/assistant.webp" alt="IRIS assistant chat"></td>
    <td width="33%"><img src="docs/images/tools.webp" alt="IRIS tools page"></td>
    <td width="33%"><img src="docs/images/settings.webp" alt="Wallpaper and color settings"></td>
  </tr>
  <tr>
    <td align="center"><b>Assistant</b></td>
    <td align="center"><b>Tools</b></td>
    <td align="center"><b>Settings</b></td>
  </tr>
</table>

<sub>Screens from IRIS 1.0.3 running in a browser preview, with sample apps and tasks. The phone frames are added.</sub>

## Features

### Home and drawer
- Four drawer layouts: **Grid**, **Mesh**, **List** and **Folders**, with categories, sorting, search and hidden apps
- Notification dots or numbers on app icons and folders
- Hold an app to move it anywhere on Home, or drop it on another app to make a folder
- Long-press an app for its shortcuts, to rename it or to put it in a Home folder
- A top bar that expands into quick controls, a daily overview and your notification history
- Nine home screen gestures you can assign, icon packs, themed icons in your IRIS color (Android 13 or newer) and work or cloned app profiles

### Assistant
- Chat with **Gemini**, **Groq**, **NVIDIA** or **Ollama** running on the phone, or with **Gemini Nano**, which runs on the phone itself ([supported phones](https://developers.google.com/ml-kit/genai#prompt-device))
- Voice control with an optional "Hey Iris" wake word
- Can act on your phone: open apps, call contacts, set reminders, switch the flashlight
- Understands photos and screenshots with Gemini or Groq, or on the phone with Gemini Nano

### Copilot
- A floating button that works on top of other apps
- Drafts replies, and summarizes, rewrites or translates the text on your screen

### Widgets
- Add widgets from your other apps to the Widgets page, or to Home if you like, at any size and position
- Weather, tasks, stocks and crypto, media player, screen time, performance, battery, calendar, notes, clocks, ping and signal
- Reminders arrive as Android notifications, also while you use another app

### Vault and tools
- Private photos, videos, files and locked apps behind a PIN or fingerprint
- Lockout after repeated wrong PINs, with a log of failed attempts
- Permission auditor, device security check, Wi-Fi inspector, DNS and ping, password generator, hashes and more

### Your look

<p align="center">
  <img src="docs/images/themes.webp" alt="IRIS in Neon Cyan, Acid Green and Synth Purple" width="100%">
</p>

Six theme colors, theme presets, three live wallpapers and your own wallpaper. Power saving modes reduce effects on slower phones, or automatically in **AUTO**.

## Things to say

| Say | What happens |
| --- | --- |
| "Open Maps" | Launches the app |
| "Call Alex" | Calls a contact |
| "Set timer for 5 minutes" | Starts a countdown |
| "Remind me to call the bank in 2 hours" | Saves a reminder that notifies you |
| "Turn on flashlight" | Switches the light on |
| "Check battery" | Tells you the battery level |

The full list is in the app under **IRIS > Command Reference**.

## Install

IRIS needs **Android 8.0 or newer** and an up-to-date Android System WebView. It runs on 32-bit and 64-bit phones.

1. Download the APK from the [latest release](https://github.com/OmVK/Iris-ai-launcher/releases/latest).
2. Open it. Android may ask you to allow installs from your browser or file manager.
3. Follow the setup, then choose IRIS as your home app.
4. For AI chat, add an API key under **Settings > IRIS Home & AI Assistant**.

**Updates:** open **Settings > About** and check for updates. New versions install over the old one and keep your data.

**Coming from 6.9.1 or older?** Those versions use a different signing key and must be uninstalled first, which erases their data. Export your vault files before you do.

## Privacy

IRIS has no account and no server of its own. Your vault stays on your phone, Secure Files are encrypted and never used by the AI, and Android cloud backup is turned off. Password-protected backups also include your tasks, notes, chats, memories and Secure Files, but not private photos and videos. Some features contact other services. They do so when you use them. Copilot can also send text by itself, but only if you turn that on, as explained below the table:

| Feature | Sent to |
| --- | --- |
| AI chat and vision | The AI provider you choose. If a question matches your tasks, voice notes, saved memories or recent notifications, short matching parts are sent with it; Incognito chat leaves them out. With Gemini Nano, these chats and photos stay on your phone; IRIS searches the web only if you turn on Web Search or choose Research. With your own Ollama server they stay on your network while it answers, but if it fails, IRIS tries an online provider whose key you saved |
| Copilot | Gemini or Groq, whichever key you saved. It gets the screen text, screenshots and messages needed for what you ask, and your saved memories can be sent with them |
| Weather and city lookup | Open-Meteo; BigDataCloud if you use GPS during setup |
| Stocks and crypto | Yahoo Finance, Binance |
| Web answers, news and daily quote | DuckDuckGo, Wikipedia, Hacker News, dummyjson.com, stoic-quotes.com |
| Cartesia voice, if selected | Cartesia |
| IP lookup | ipinfo.io, ipwho.is |
| Update check | GitHub |

**Automatic Reply Suggestions:** this Copilot setting is off by default, and Copilot then sends text only when you use it. If you turn it on and have saved a Gemini or Groq key, Copilot prepares replies without a tap:

- When a message you can reply to arrives, its text and the sender's name are sent.
- With the keyboard bar style, recent lines of the open chat are sent when the bar appears.

Copilot does not support Gemini Nano or Ollama. If you choose one of them but keep a Gemini or Groq key saved, Copilot still uses that key when you use it. To stop Copilot completely, turn it off in IRIS settings or remove the saved keys.

<details>
<summary><b>Why IRIS asks for sensitive permissions</b></summary>

<br>

Each one belongs to a feature, and you can refuse the ones you don't need.

| Permission | Used for |
| --- | --- |
| Accessibility | Copilot, screenshots, screen lock and system gestures |
| Notification access | Notification history, notification dots, quick replies and media controls |
| Usage access | Screen time |
| Microphone | Voice commands |
| Camera | Vision, vault photos and photos of failed vault unlocks |
| Contacts and phone | Calling people by name |
| Location | Local weather and Wi-Fi details |
| All files | File explorer and vault |
| Install apps | In-app updates |

</details>

Found a security problem? Please report it privately, as described in [SECURITY.md](SECURITY.md).

## Build from source

You need Node.js 22 or newer, JDK 21 and the Android SDK (platform 36).

```bash
git clone https://github.com/OmVK/Iris-ai-launcher.git
cd Iris-ai-launcher
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the interface in a browser, without the Android features |
| `npm run build` | Builds the web app |
| `npm run lint` | Checks the code style |
| `node --test tests/*.test.mjs` | Runs the JavaScript tests |
| `npm run deploy:android` | Builds an APK with your own signing key |

An APK you build yourself has a different signature, so it cannot be installed over an official release.

### How it is built

The interface is React with Zustand and Tailwind, running inside Capacitor. Native Java code handles what a web view can't: launching apps, notifications, the vault lock and the Copilot.

```text
src/
├── pages/         Home, Drawer, Widgets, Assistant, Tools, Vault, Settings
├── components/    Shared interface parts and drawer layouts
├── hooks/         Voice, gestures and app effects
├── stores/        Zustand state
└── utils/         AI providers, commands, reminders, storage, backup
android/app/src/main/java/com/stitch/iris/launcher/
                   Native services, Capacitor plugins and Copilot
tests/             JavaScript tests
```

## Contributing

Bug reports and ideas are welcome in [Issues](https://github.com/OmVK/Iris-ai-launcher/issues). Before you open a pull request, please read [CONTRIBUTING.md](CONTRIBUTING.md).

## License

IRIS AI Launcher is open source under the [Apache License 2.0](LICENSE). You can use, change and share it, also in your own projects, as long as you keep the license and copyright notice.

The libraries it uses keep their own licenses.
