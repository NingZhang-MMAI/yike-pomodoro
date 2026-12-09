"use strict";

const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const source = name => readFileSync(path.join(root, name), "utf8");
const idle = () => new Promise(resolve => setImmediate(resolve));

test("native window anchors both views to the work area, shrinks on close, and quits from the candle menu", async () => {
  const app = new EventEmitter();
  app.setName = app.setAppUserModelId = () => {};
  app.requestSingleInstanceLock = () => true;
  app.whenReady = () => Promise.resolve();
  let quit = false, win, changeMode, popup, handle;
  app.quit = () => { quit = true; app.emit("before-quit"); };

  const screen = new EventEmitter();
  let area = { x: -1500, y: 20, width: 1500, height: 940 };
  screen.getPrimaryDisplay = () => ({ workArea: area });
  class BrowserWindow extends EventEmitter {
    constructor(options) {
      super();
      win = this;
      this.options = options;
      this.bounds = Object.fromEntries(["x", "y", "width", "height"].map(key => [key, options[key]]));
      this.webContents = new EventEmitter();
      this.webContents.setWindowOpenHandler = () => {};
      this.webContents.send = name => { this.sent = name; };
    }
    getBounds() { return this.bounds; }
    setBounds(bounds) { this.bounds = {...bounds}; }
    isDestroyed() { return false; }
    isVisible() { return !!this.shown; }
    isAlwaysOnTop() { return !!this.top; }
    setAlwaysOnTop(top) { this.top = top; }
    loadURL(url) { this.url = url; return Promise.resolve(); }
    showInactive() { this.shown = true; }
  }
  const electron = {
    app, BrowserWindow, screen,
    Menu: {
      setApplicationMenu() {},
      buildFromTemplate(items) { return { popup() { popup = items; } }; }
    },
    protocol: { registerSchemesAsPrivileged() {}, handle(_scheme, fn) { handle = fn; } },
    ipcMain: { handle(_channel, fn) { changeMode = fn; } }
  };
  vm.runInNewContext(source("main.js"), {
    require: name => name === "electron" ? electron : require(name),
    __dirname: root, URL, Response, console
  });
  await idle();
  assert.equal(win.options.title, "Yike Pomodoro");
  assert.equal(win.options.frame, false);
  assert.equal(win.options.transparent, true);
  assert.equal(win.options.resizable, false);
  assert.equal(win.options.movable, false);
  assert.equal(win.options.skipTaskbar, true);
  assert.equal(win.options.alwaysOnTop, true);
  assert.equal(win.options.webPreferences.sandbox, true);
  win.emit("ready-to-show");
  assert.equal(win.shown, true);
  assert.equal(win.top, true);
  assert.deepEqual(win.bounds, {x: -96, y: 855, width: 82, height: 91});
  const event = {sender: win.webContents, senderFrame: {url: win.url}};
  assert.equal(changeMode({...event, sender: {}}, "timer"), false);
  assert.equal(changeMode(event, "constructor"), false);
  assert.equal(changeMode(event, "timer"), true);
  assert.deepEqual(win.bounds, {x: -418, y: 495, width: 404, height: 451});
  assert.equal(changeMode(event, "settings"), true);
  area = {...area, width: 1300};
  screen.emit("display-metrics-changed");
  assert.equal(win.bounds.x, -618);
  assert.equal(win.bounds.height, 345);
  win.webContents.emit("context-menu");
  assert.equal(popup, undefined);
  let prevented = 0;
  win.emit("close", {preventDefault() { prevented += 1; }});
  assert.equal(prevented, 1);
  assert.equal(win.sent, "widget:collapse");
  assert.equal(win.bounds.width, 82);
  assert.equal(quit, false);
  win.webContents.emit("context-menu");
  assert.equal(popup.length, 1);
  assert.equal(popup[0].label, "Quit Yike");
  popup[0].click();
  win.emit("close", {preventDefault() { prevented += 1; }});
  assert.equal(quit, true);
  assert.equal(prevented, 1);
  const page = await handle({url: win.url, method: "GET"});
  assert.equal(page.status, 200);
  assert.match(await page.text(), /id="candle"/);
  assert.equal((await handle({url: "yike://desktop/main.js", method: "GET"})).status, 404);
});

function createTimer(saved = new Map(), html = source("renderer/index.html"), script = source("renderer/renderer.js")) {
  const document = {title: html.match(/<title>([^<]+)<\/title>/)[1], addEventListener(k, v) { this[k] = v; }};
  const element = () => ({
    dataset: {}, classList: {toggle() {}},
    setAttribute(k, v) { this[k] = v; },
    addEventListener(k, v) { this[k] = v; },
    focus() { document.activeElement = this; },
    get valueAsNumber() { return +this.value; }
  });
  const ids = [...html.matchAll(/ id="([^"]+)"/g)];
  const nodes = Object.fromEntries(ids.map(([, id]) => [id, element()]));
  nodes.card.hidden = nodes.settings.hidden = true;
  nodes.widget.dataset.alert = "false";
  document.getElementById = id => nodes[id];
  document.querySelectorAll = () => Array.from({length: 4}, element);

  let now = 1000, tones = 0, next = 1, nativeClose;
  const timers = new Map();
  const modes = [];
  class AudioContext {
    constructor() { this.state = "running"; this.currentTime = 0; }
    resume() { return Promise.resolve(); }
    createOscillator() { return {frequency: {}, connect() {}, start() { tones += 1; }, stop() {}}; }
    createGain() { return {gain: {setValueAtTime() {}, exponentialRampToValueAtTime() {}}, connect() {}}; }
  }
  const window = {
    AudioContext,
    addEventListener() {},
    localStorage: {getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value)},
    yikeWindow: {
      async setMode(mode) { modes.push(mode); return true; },
      onCollapse(fn) { nativeClose = fn; }
    },
    setInterval(fn) { timers.set(next, fn); return next++; },
    clearInterval(id) { timers.delete(id); }
  };
  vm.runInNewContext(script, {document, window, Date: {now: () => now}, console});
  return {
    nodes, modes, nativeClose, document,
    get time() { return nodes.clock.textContent; },
    get tones() { return tones; },
    advance(ms) { now += ms; for (const fn of [...timers.values()]) fn(); }
  };
}

test("settings persist, collapse keeps the countdown running, and defaults and long breaks still work", async () => {
  const saved = new Map();
  const timer = createTimer(saved);
  const n = timer.nodes;
  assert.equal(timer.time, "20:00");
  assert.equal(n.card.hidden, true);
  await n.candle.click();
  assert.equal(n.card.hidden, false);
  await n["settings-toggle"].click();
  n["work-minutes"].value = 2;
  n["break-minutes"].value = 3;
  n.settings.submit({preventDefault() {}});
  await idle();
  assert.equal(timer.time, "02:00");
  assert.equal(createTimer(saved).time, "02:00");
  assert.deepEqual(timer.modes, ["timer", "settings", "timer"]);

  n.primary.click();
  timer.advance(10_000);
  await n.collapse.click();
  assert.equal(n.card.hidden, true);
  timer.advance(40_000);
  await n.candle.click();
  assert.equal(timer.time, "01:10");
  timer.nativeClose();
  assert.equal(n.card.hidden, true);
  timer.advance(70_000);
  assert.equal(timer.time, "03:00");
  assert.equal(timer.tones, 3);
  assert.equal(n.widget.dataset.alert, "true");
  await n.candle.click();
  assert.equal(n.widget.dataset.alert, "false");
  await n["settings-toggle"].click();
  n.defaults.click();
  assert.equal(timer.time, "05:00");
  assert.equal(createTimer(saved).time, "20:00");
  await n["settings-toggle"].click();
  n.primary.click();
  timer.advance(300_000);
  for (let round = 2; round <= 4; round += 1) {
    n.primary.click();
    timer.advance(1_200_000);
    assert.equal(n["progress-count"].textContent, round + " / 4");
    assert.equal(timer.time, round === 4 ? "15:00" : "05:00");
    n.primary.click();
    timer.advance((round === 4 ? 15 : 5) * 60_000);
  }
  assert.equal(timer.time, "20:00");
  assert.equal(n["progress-count"].textContent, "0 / 4");
  assert.equal(timer.tones, 24);
});

test("desktop and web timers show English labels and announce timer state changes", async () => {
  const desktopHtml = source("renderer/index.html");
  const webHtml = source("../pomodoro/dist/index.html");
  const webScript = webHtml.match(/<script>([\s\S]+?)<\/script>/)[1];

  for (const html of [desktopHtml, webHtml]) {
    assert.match(html, /<html lang="en">/);
    assert.match(html, /aria-label="Timer settings"/);
  }

  const desktop = createTimer();
  const web = createTimer(new Map(), webHtml, webScript);
  for (const timer of [desktop, web]) {
    const n = timer.nodes;
    assert.equal(timer.document.title, "Yike Pomodoro");
    assert.equal(n.candle["aria-label"], "Open timer");
    assert.equal(n["action-label"].textContent, "Start focus");

    await n.candle.click();
    n.primary.click();
    assert.equal(n["action-label"].textContent, "Pause");
    assert.equal(n.candle["aria-label"], "Open timer, focus in progress");
    n.primary.click();
    assert.equal(n["action-label"].textContent, "Resume");
    assert.equal(n.announcement.textContent, "Timer paused.");
    n.primary.click();
    await n.collapse.click();
    timer.advance(20 * 60_000);
    assert.equal(n["action-label"].textContent, "Start short break");
    assert.equal(n["progress-count"]["aria-label"], "1 of 4 focus sessions complete");
    assert.equal(n.announcement.textContent, "Focus complete. A 5-minute break is ready.");
    assert.equal(n.candle["aria-label"], "Open timer, previous session complete");
  }
  assert.equal(web.nodes["focus-summary"].textContent, "20 min focus");
  assert.equal(web.nodes["candle-tooltip"].textContent, "Time is up · Start short break");
});
