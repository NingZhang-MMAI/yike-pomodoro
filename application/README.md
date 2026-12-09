# Yike Pomodoro for Windows

When the app starts, a candle appears in the bottom-right corner of your main display, above the taskbar. Click the candle to open the timer. Click **×** or press **Esc** to collapse it back to the candle. The countdown and chime still work when the panel is closed. To quit, collapse the panel, right-click the candle, and select **Quit Yike**.

Use the timer's settings button to change the focus and short-break durations. **Restore defaults** resets them to 20 minutes of focus and a 5-minute short break. Settings are saved locally and survive a restart. Changing a duration does not interrupt the current session. After four focus sessions, the timer offers a 15-minute long break.

## Develop and build

Use Windows x64 with Node.js 22.12 or later. Run these commands from the `application` directory.

```powershell
npm.cmd ci
npm.cmd start
npm.cmd run check
npm.cmd test
npm.cmd run dist
```

`npm.cmd` is the Windows command for npm and works even when PowerShell script execution is restricted. On the first run or build, Electron and electron-builder may download the official runtime and build tools.

The build writes two files to `application/dist`.

- `Yike-Pomodoro-1.0.0-portable.exe` runs without installation.
- `Yike-Pomodoro-1.0.0-setup.exe` installs the app for the current user.

Both builds are unsigned. The standalone web version is in [`pomodoro/dist/index.html`](../pomodoro/dist/index.html). The desktop app does not need that file, a local server, or an external browser.
