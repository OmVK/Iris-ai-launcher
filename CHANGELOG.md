# Changelog

All notable changes to IRIS AI Launcher are documented here.

## [1.4.0] - 2026-12-30
- **Patch, build 309, tasks keep their time**: After you add a task, the time chips go back to ALL-DAY, so the lit chip is always the time the next task gets. The evening chip moves to tomorrow once 18:00 has passed, instead of setting a reminder that could never appear.
- **Patch, build 309, search that behaves**: Back now closes the search window. Typing in the app drawer's search while you are in Folders shows the matching apps, and clearing it brings your folders back.
- **Patch, build 309, fuller backups**: Backups now include your Copilot settings and your wallpaper photo. Your Copilot name and bio are saved only with a password. Automatic sending is not saved; turn it on yourself on a new phone.
- **Patch, build 309, App Lock and cloned apps**: Locking an app no longer hides the notifications of its clone, and locking only the clone now hides the clone's. Search no longer shows App Info for locked or hidden apps.
- **Patch, build 308, messages go to the right person**: Names are now matched as whole words, so "Om" no longer finds "Tom". If several contacts match, or one contact has several numbers and it is not clear which to use, IRIS asks or stops instead of guessing. Copilot presses Send in WhatsApp only when the chat name and the text both match, and it no longer sends to groups by itself.
- **Patch, build 308, App Lock holds**: Removing a lock asks for your PIN. Messages, app shortcuts, Screen Time, the media player and voice commands no longer open a locked app without it, and IRIS hides that app's saved messages while it is locked. Settings warns you if you have not set a PIN yet.
- **Patch, build 308, questions stay questions**: Asking about something no longer triggers it, and text from the clipboard, notifications or the screen is never run as a command.
- **Patch, build 308, Incognito leaves nothing behind**: If you leave or burn a private chat before the answer arrives, the answer is thrown away. "Remember" and notes are not saved in Incognito. Tasks, reminders and Quick Commands you ask for there are still saved. Answers now also stay in the chat where you asked.
- **Patch, build 308, honest answers**: IRIS says so when a phone action fails or needs a permission, instead of reporting success.
- **Patch, build 307, the keyboard works again**: In build 306 the new app drawer could lie on top of the keyboard, also while it was closed. Android then ignored taps on the keys, and Samsung phones could show "Screen touches may be delayed or not recognized". The drawer now always stays below the keyboard.
- **Patch, build 306, a much smoother app drawer**: Grid, List and Folders are now drawn by Android itself instead of the web page, so opening, closing and scrolling stay smooth, also with many apps. They look the same as before, and the top bar and dock stay glass over the moving apps. Apps and folders also react sooner to a tap. Mesh has not changed yet, and the Acid Solid, Minimal Outline and Retro Terminal icon themes still use the earlier drawer.
- **Patch, build 306, older phones**: Blur behind the top bar, the dock and an open folder in the drawer needs Android 12 or newer; on older versions these areas are see-through without blur. If a phone cannot show the new drawer, IRIS uses the earlier one by itself.
- **Patch, build 305, Copilot finds your API key**: Copilot now works with an NVIDIA key, the same as IRIS Home and the Assistant, instead of saying that no API key is configured. Reading photos and screenshots in Copilot still needs a Gemini key. A short encryption error on the phone no longer replaces a saved Copilot key with an empty one, and Copilot says so when a saved key cannot be read.
- **Patch, build 305, keys that save and pages that open smoothly**: Verify & Save in Settings and Test & Save in Iris AI now really save a working key; before, the key was checked but lost unless you also pressed Save. Widgets, Iris AI, IRIS Tools and Settings are kept ready, also after you come back from another app, so they open and close without a pause. The app drawer and folders are smoother too, and IRIS uses less graphics memory.
- **Patch, build 304, smaller and faster folders**: Folders in the app drawer are smaller, three in a row, and drawn without glows or soft shadows, so they open and close faster, even with many apps inside. You can open another folder right away, while the last one is still closing. Iris AI and Widgets have less to draw while they open and close.
- **Patch, build 303, smoother folders and pages**: Folders in the app drawer open and close without the pause of about a second, some page changes are smoother, and pulling the app list no longer freezes. Back inside a folder now closes only the folder.
- **Patch, build 302, smooth drawer**: The app drawer no longer freezes for a moment when you let go, and it closes smoothly. The top bar and dock stay glass over the drawer instead of turning dark. The Home button closes the drawer and every other page again. IRIS now rests completely when nothing moves, which saves battery.
- **Patch, build 301, keyboard fix**: Opening the keyboard in Settings, Iris AI, IRIS Tools or the Private Vault no longer leaves a blank gray area on the screen.
- **Patch, build 300, glass you control**: The top bar now has the same blurred glass as the dock. Settings > Display has two new sliders, Top Bar & Dock Opacity and Blur Strength, and Card Glass Opacity now also works in Iris AI, opened tools and the search boxes.
- **Patch, build 299, smooth blur**: The blur behind Search now fades in with the movement instead of appearing at the end. The dock keeps its glass look while pages change, and its bounce runs on the graphics chip.
- **Patch, build 298, smoother motion**: Search, the app drawer, pages and folders now move on the phone's graphics chip, so they stay smooth even when the phone is busy. Blur waits until things stop moving, and the drawer opens without a pause when you let go.
- **Things open the way you swipe**: Swipe up and it rises, swipe down and it drops in, swipe sideways and it slides in from that side. The app drawer and search follow your finger and spring into place. Double tap, long press and pinch open from the middle.
- **Icons and folders open from where they are**: IRIS pages and folders pour out of the icon you tap and go back into it when you close them. You can change your mind halfway.
- **Other apps**: Apps open from their icon, and the icon gives a small bounce when you come back. An app opened with a gesture slides in from the side of your swipe.
- **Match My Gesture**: The new choice in Settings > Screen Transitions turns this on. Your earlier choice stays until you change it. Power saving opens everything instantly in its lowest mode.

## [1.3.0] - 2026-12-30
- **Patch, build 296, favorite apps in search**: The folder follows your finger when you pull it down, springs into place and moves smoothly. Search has its see-through glass look again; power saving keeps it plain and fast.
- **Patch, build 295, AI models that keep themselves current**: IRIS loads the live model list of Gemini, Groq and NVIDIA once a day, chooses a model and moves to another one when a model is shut down. Copilot and photo questions do the same. You can still select a model yourself.
- **Clear key messages**: IRIS says which key has expired or was refused, and the chat offers to replace it. NVIDIA keys are now really checked.
- **Settings search finds the setting itself**: Type a word such as font, update or vibration and tap a result. IRIS opens the right place, scrolls to the setting and highlights it.
- **Easier to tap**: Buttons, switches, sliders and text fields in the AI chat, Settings and Widgets have larger touch areas. The chat's top bar now fits the screen; Incognito is a shield button there.
- **Fixes**: Without an AI key, chat answers no longer show IRIS's internal instructions. The Gestures page shows its icons and the Dock Hold switch properly.

## [1.2.0] - 2026-12-30
- **Patch, build 293, Ollama removed**: IRIS now has the online AIs and Gemini Nano, which runs on the phone without Termux. If you used Ollama, IRIS switches you to Gemini Nano, never to an online AI. Models you downloaded stay in Termux until you delete them there.
- **Automatic backup**: Choose daily, weekly or monthly and a folder. IRIS keeps one automatic backup and deletes the old one only after the new one is saved and checked. Set a password to include tasks, notes, chats, memories and Secure Files. Backups you export yourself are never deleted.
- **Daily update check**: IRIS looks for a new version or patch once a day and shows a small dot on Settings, never on Home. You can turn it off in About.
- **App icons stay current**: When an app changes its icon, IRIS shows the new one.
- **Permission Auditor**: The list uses the whole page, updates when you come back from Inspect, and explains why work profile apps cannot be checked.

## [1.1.2] - 2026-12-30
- **Patch, build 289, updating**: The Android installer now opens by itself after the download, also right after you allow "Install unknown apps". A finished download is kept and checked, so it is never downloaded twice. About shows the build number.
- **Widgets that showed "Couldn't add widget"**: Widgets that change their own pictures or backgrounds were refused by Android inside IRIS. They can now be drawn.
- **Widget settings**: If a widget's own settings screen cannot be opened, the widget is still added.
- **Edge to edge on Home**: Widgets on Home can use the full width of the screen. Widgets that already filled the old width are widened for you.

## [1.1.1] - 2026-12-30
- **Widgets page first**: Widgets from your phone's other apps now go on the Widgets page. Home stays clean unless you choose Home in the widget list or tap "Move to Home". Widgets already on Home stay there.
- **Free size and position**: Hold a widget, then drag any edge or corner to resize it, or drag the widget to place it anywhere. There are no fixed steps.
- **Better starting size**: Widgets start at about the size other launchers give them and fill their whole frame.
- **No more tilt**: Apps and widgets on Home stay still when you move the phone.
- **Fix**: After you arrange Home, the top row no longer sits under the status island.

## [1.1.0] - 2026-12-30
- **Arrange Home freely**: Hold an app or folder on Home and move it anywhere on the screen or to another page. Until you move something, your Home stays as it is. Settings, Layout & Grid can line the apps up again.
- **Drop to make a folder**: Drop an app on another app to create a folder, or on a folder to add it.
- **Themed icons**: A new icon style shows app symbols in your IRIS color. Needs Android 13. Apps without a symbol keep their normal icon.
- **Widgets from other apps**: Put real Android widgets on Home from the Widgets page. Hold a widget to move it, resize it or remove it.
- **Gemini Nano reads photos**: With Gemini Nano chosen, photos in the assistant and IRIS Vision are read on the phone and never sent to an online AI.
- **Fix**: With two or more Home pages, the first row of apps no longer sits under the top bar.

## [1.0.11] - 2026-12-30
- **Copilot privacy**: Copilot no longer sends messages by itself. The new setting Automatic Reply Suggestions is off by default, also after updating. While it is off, tap "Suggest replies" on the Keyboard Bar when you want ideas, and no reply banner appears for incoming messages. Turn it on in Settings, IRIS Copilot to get both back.
- **Keyboard Bar**: Closing the keyboard while replies are being prepared no longer leaves it stuck on "Generating replies".

## [1.0.10] - 2026-12-30
- **Gemini Nano**: Now answers on phones that support it. Settings shows whether it is ready, needs a download or is not available, and can start the download.
- **Privacy**: With Gemini Nano chosen, chats, voice questions and the unread digest never switch to an online AI. IRIS searches the web only if you turn on Web Search or choose Research.
- **Long texts**: Shortened to fit what Gemini Nano can read, and IRIS tells you when that happens.

## [1.0.9] - 2026-12-30
- **More phones**: IRIS now installs on 32-bit phones too.
- **Permissions**: IRIS waits for your answer. Allowing the microphone, contacts or another permission works on the first try.
- **Setup**: Allow All asks for one permission at a time and shows what you really allowed. If Android blocks a permission, a button opens its settings. The battery question no longer appears before setup starts.
- **First start**: An empty Home shows how to open your apps, add them and search.
- **Notification dots**: Settings tells you when notification access is off and lets you turn it on.
- **Tour**: Describes the current layouts, widgets and tools.
- **Older Android System WebView**: IRIS explains what to update instead of showing a blank screen.
- **Accessibility description**: Android now says what Copilot reads and sends to your AI provider. The old text said nothing was sent, which was wrong.

## [1.0.8] - 2026-12-30
- **Notification dots**: App icons and folders show a dot or a number when an app has notifications. Choose Off, Dot or Number in Settings, Display. Needs notification access.
- **App shortcuts**: Long-press an app to see its own shortcuts, such as a new message or a new tab. Android only allows this while IRIS is the default launcher.
- **Rename apps**: Long-press an app to change its name. Search finds it by the new name and the original one.
- **Home folders**: Long-press an app and choose Add to folder. Folders sit next to your apps on Home, can be renamed, and disappear when empty.
- **Reset Apps**: Now also restores the original app names.
- **Fixes**: Locked apps no longer show inside Home folders. Long-pressing a drawer folder no longer opens the app menu. The app menu always stays on the screen.
- **License**: IRIS is now open source under the Apache License 2.0.

## [1.0.7] - 2026-12-30
- **App drawer**: Swiping right to close no longer gets stuck partway or opens again, also when the finger curves or stays on the screen, and when Zoom is not 100%.
- **App icons**: Icon packs, ZIP packs and single icons stay after a restart. System Icons and Reset bring back the original icons and keep your home screen.
- **Wallpaper**: Choosing another photo shows it right away, Void Space stays after a restart, and the phone wallpaper no longer replaces your own photo.
- **Daily Rotation**: Changes the wallpaper when you turn it on and once a day after that.
- **Material You**: Uses the color of your photo, phone or built-in wallpaper, stays on after a restart, and turning it off brings your theme color back.
- **Vault and app lock**: Time spent outside IRIS counts, touching the screen restarts the timer, and Screen Off locks when the screen turns off.
- **Dock**: A dock with 3 or 4 icons always keeps Home, IRIS AI and Settings.
- **Gestures**: The gesture list and the assistant settings no longer overwrite each other. Dock Hold turns off when you switch it off.
- **Voices**: Male and female voice profiles pick a matching phone voice. Browser Web Speech uses the phone voice where it is not available.
- **API keys**: Saved only when you tap Save, and Wipe Keys removes them for good.
- **Assistant**: The Commander persona and the web search switch stay after a restart.
- **24-hour clock**: Applies to chat, notifications and the weather widget too.
- **Power Save Mode**: The list shows what each mode really changes, and Medium turns off blur as it says.
- **Reset Apps**: Says what it reset, also clears home folders and the active icon pack, and gives you more time to confirm.
- **Factory Reset**: Resets only settings, now including theme, layout, wallpaper, haptic and lock settings. Files, chats, memories, notes, tasks, locked apps and API keys are kept.
- **Settings**: Vibration switches match everywhere, search finds more settings, and unclear descriptions are explained.

## [1.0.6] - 2026-12-30
- **Easier to read**: Very small text is larger in the whole app, and long descriptions wrap instead of being cut off.
- **Text Size**: New slider in Settings, Layout & Grid, from 90% to 130%. App names keep their own sliders.
- **Backups**: Backups protected with a password now include tasks, voice notes, chats, remembered facts, custom voice commands and split-screen pairs. Private photos and videos are not included.
- **Backups**: Restoring keeps what you added after the backup and adds the saved items next to it. Items that cannot be restored are reported.
- **Private Vault**: Asks before deleting a photo, video or recording. Deleting Secure Files and failed unlock photos needs a second tap.
- **Failed unlock photos**: The date and the delete button are always visible.
- **App drawer**: Fills the whole screen when Global DPI Scale is not 100%.
- **Search**: Results such as Wi-Fi Inspector open the tool itself, and settings results open their section.

## [1.0.5] - 2026-12-30
- **Privacy**: Secure Files in the IRIS Vault are now encrypted. Files you already have are converted without losing any.
- **Privacy**: Secure Files are never used for AI answers. Before, a short matching part could be sent with a question.
- **Backups**: Secure Files are only included in backups protected with a password.
- **Command Reference**: Opens again, without a PIN.
- **IRIS Vision**: Analyze works on the first tap, the camera returns after Retake, and it turns off while you look at a photo.
- **IP Geolocation**: The backup service works again, and private or wrong addresses are explained.
- **Security Check**: Shows failed unlocks, intruder photos and vault protection. Failed unlocks are counted from this version on.
- **Permission Auditor**: Includes accessibility, notification access, display over other apps and all-files access. Apps it cannot read say so.
- **Wi-Fi Inspector**: Shows the network's security type on Android 12 or newer and warns about networks without a password.
- **Device Security**: Checks wireless debugging.
- **DNS & Ping**: Sends real pings, and results keep the record type and address they belong to.
- **Vault PIN**: The tile in the Vault Hub lets you change your PIN.
- **Back button**: Goes from a tool to the tools list before it goes home.

## [1.0.4] - 2026-12-30
- **Privacy**: QR codes are now drawn on your phone. Before, the text, including Wi-Fi passwords, was sent to an outside website to draw the code. QR codes also work offline now.
- **QR codes**: Wi-Fi codes work with names and passwords that contain characters such as `;` or `:`, and with networks that have no password.
- **Voice**: "Set timer 5 minutes" and "set alarm 07:30" work without saying "for", and short forms such as "5 mins" are understood.

## [1.0.3] - 2026-12-30
- **Reminders**: They now arrive as Android notifications, also when another app is open. Before, they only appeared while IRIS was on screen.
- **Reminders**: "Remind me to ... in 10 minutes" asked through the AI assistant now goes off. You can also say "at 6pm" or "tomorrow at 9".
- **Reminders**: Snooze always moves the reminder 15 minutes ahead, and a reminder you miss is no longer marked as done by itself.
- **Your data**: Saving a task or note from the Copilot could erase your other tasks or notes after a restart. IRIS now waits until your saved data is unlocked.
- **Stability**: Fixed crashes when no clock app is installed, when volume is blocked by Do Not Disturb, and when Android refuses to start the background service.
- **Battery prompt**: IRIS asks about battery optimization once, not every time it starts.
- **Speed**: Several app updates in a row reload the app list once. Clock and signal widgets stop while hidden, startup saves less data, and live wallpapers draw at most 60 times per second.
- **Wallpaper**: Particles follow your theme color, and tilt is centered correctly.

## [1.0.2] - 2026-12-30
- **Name**: The app is now called IRIS AI Launcher everywhere.
- **Wording**: Setup, settings, widgets and the vault use plain words instead of sci-fi terms.
- **Colors**: Dropdown menus and text selection follow your IRIS theme color instead of the default Android look.
- **Offline**: Fonts and icons are part of the app, so icons show correctly without internet.
- **Weather**: Cities typed during setup now show their own weather. Setup tells you if it cannot find a city, and GPS no longer replaces the city you chose.
- **Honest screens**: Removed status lines that did not check anything, sample tasks on new installs, and placeholder news shown when offline.

## [1.0.1] - 2026-12-30
- **Home**: New installs start with an empty home screen. IRIS no longer adds apps by itself, also after a reset. Apps already on the home screen stay.
- **App Drawer**: Opening, closing and scrolling do much less work, so the drawer runs more smoothly, especially on older phones.
- **Scrolling**: Lists no longer jump when a scroll reaches the top or bottom.
- **Home**: The tilt effect no longer slows down the rest of the app and pauses while the drawer moves.
- **Automatic power saving**: Blur effects are switched only while the screen is not being touched, not in the middle of a scroll.
- **Look**: The drawer search bar, and the dock while the drawer is open, use a solid background instead of blur.

## [1.0.0] - 2026-12-30
- **First main release**: Version numbers start again at 1.0.0. It contains everything from 6.9.4.
- **Updating from 6.9.2, 6.9.3 or 6.9.4**: Install this APK by hand once, over the existing app. Later versions are offered in Settings > About.
- **Updating from 6.9.1 or older**: Those versions use a different signing key, so IRIS must be uninstalled first. This erases its data, so export your vault files before uninstalling.
