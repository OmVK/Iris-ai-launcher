# Changelog

All notable changes to IRIS AI Launcher are documented here.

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
