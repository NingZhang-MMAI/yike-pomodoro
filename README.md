# Yike Pomodoro

Yike is a small, always-on-top Pomodoro timer for Windows. It starts as a candle in the bottom-right corner of your main display, above the taskbar. The desktop app works offline and does not open a separate browser.

## Use the timer

- Click the candle to open the timer. Click **×** or press **Esc** to fold it back into the candle. The countdown and chime still work when the panel is closed.
- In the timer panel, open the settings button to change your work and short-break durations. Settings are saved locally and survive a restart.
- **Restore defaults** restores **20 minutes of work and a 5-minute short break**. Every four completed work sessions, the timer offers a 15-minute long break.
- To quit, close the timer panel, right-click the candle, and choose **Quit Yike**. The timer does not appear in the Windows taskbar.

## Run from source

Use Windows x64 with Node.js 22.12 or later. From the repository root, run:

```powershell
cd application
npm.cmd ci
npm.cmd start
```

The first run may download Electron. `npm.cmd` is the Windows command for npm and also works when PowerShell script execution is restricted.

## Test and build

Run these commands from `application/`:

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run dist
```

The build produces an unsigned portable EXE and an unsigned installer in `application/dist/`. If a binary release is available, you can download either EXE from the repository’s **Releases** tab. The portable version needs no installation.

## Included in this repository

- [`application/`](application/) contains the Electron main process, renderer, assets, tests, and Windows build configuration.
- [`pomodoro/dist/index.html`](pomodoro/dist/index.html) is the original, standalone web version. Open it in a browser to use it offline. The Electron app does not depend on this file.
- [`application/README.md`](application/README.md) has detailed instructions for using and building the Windows app.
