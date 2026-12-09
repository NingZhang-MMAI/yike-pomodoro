"use strict";

const { app, BrowserWindow, Menu, ipcMain, protocol, screen } = require("electron");
const { readFile } = require("node:fs/promises");
const path = require("node:path");

const APP_ID = "app.yike.pomodoro";
const SCHEME = "yike";
const HOST = "desktop";
const PAGE = `${SCHEME}://${HOST}/index.html`;
const SIZE = {
  candle: { width: 82, height: 91 },
  timer: { width: 404, height: 451 },
  settings: { width: 404, height: 345 }
};
const EDGE_GAP = 14;
// On Windows, pop-up-menu is the first level that sets the native topmost flag.
// The work-area bounds keep the widget clear of the taskbar.
const TOP_LEVEL = "pop-up-menu";
const ASSETS = new Map([
  ["/index.html", "text/html; charset=utf-8"],
  ["/styles.css", "text/css; charset=utf-8"],
  ["/renderer.js", "text/javascript; charset=utf-8"]
]);
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

let win;
let mode = "candle";
let quitting = false;

app.setName("Yike Pomodoro");
app.setAppUserModelId(APP_ID);
protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true } }]);

function boundsFor(view) {
  const area = screen.getPrimaryDisplay().workArea;
  const size = SIZE[view];
  const width = Math.min(size.width, Math.max(1, area.width - 2 * EDGE_GAP));
  const height = Math.min(size.height, Math.max(1, area.height - 2 * EDGE_GAP));
  return {
    x: area.x + Math.max(0, area.width - width - EDGE_GAP),
    y: area.y + Math.max(0, area.height - height - EDGE_GAP),
    width,
    height
  };
}

function positionWindow() {
  if (!win || win.isDestroyed()) return;
  const next = boundsFor(mode);
  const current = win.getBounds();
  if (Object.keys(next).some(key => current[key] !== next[key])) win.setBounds(next);
  if (win.isVisible() && !win.isAlwaysOnTop()) win.setAlwaysOnTop(true, TOP_LEVEL);
}

function setMode(next) {
  mode = next;
  positionWindow();
}

function showWindow() {
  if (!win || win.isDestroyed()) return;
  win.showInactive();
  win.setAlwaysOnTop(true, TOP_LEVEL);
}

function registerPage() {
  // Keep a stable storage origin in development, the installer and the portable build.
  protocol.handle(SCHEME, async request => {
    const url = new URL(request.url);
    const type = ASSETS.get(url.pathname);
    if (url.host !== HOST || !type || request.method !== "GET") return new Response(null, { status: 404 });
    try {
      const file = path.join(__dirname, "renderer", path.basename(url.pathname));
      const body = await readFile(file);
      return new Response(body, {
        headers: { "Content-Type": type, "Content-Security-Policy": CSP }
      });
    } catch (error) {
      console.error("Could not serve the timer page:", error);
      return new Response(null, { status: 500 });
    }
  });
}

function createWindow() {
  mode = "candle";
  win = new BrowserWindow({
    ...boundsFor(mode),
    title: "Yike Pomodoro",
    icon: path.join(__dirname, "assets", "candle.ico"),
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false
    }
  });

  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", event => event.preventDefault());
  win.on("page-title-updated", event => event.preventDefault());

  win.webContents.on("context-menu", () => {
    if (mode !== "candle") return;
    const menu = Menu.buildFromTemplate([{ label: "Quit Yike", click: () => app.quit() }]);
    menu.popup({ window: win });
  });

  win.on("close", event => {
    if (quitting) return;
    event.preventDefault();
    if (mode !== "candle") {
      setMode("candle");
      win.webContents.send("widget:collapse");
    }
  });
  win.on("closed", () => { win = null; });
  win.once("ready-to-show", showWindow);
  return win.loadURL(PAGE);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!win || win.isDestroyed()) return;
    positionWindow();
    showWindow();
  });
  app.on("before-quit", () => { quitting = true; });
  app.on("window-all-closed", () => app.quit());
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    registerPage();
    ipcMain.handle("widget:set-mode", (event, next) => {
      if (!win || event.sender !== win.webContents || event.senderFrame?.url !== PAGE ||
          typeof next !== "string" || !Object.hasOwn(SIZE, next)) return false;
      setMode(next);
      return true;
    });
    for (const event of ["display-added", "display-removed", "display-metrics-changed"]) {
      screen.on(event, positionWindow);
    }
    await createWindow();
  }).catch(error => {
    console.error("Could not start Yike Pomodoro:", error);
    app.quit();
  });
}
