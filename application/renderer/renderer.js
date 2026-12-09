(() => {
  "use strict";

  const phases = {
    focus: { label: "Focus", start: "Start focus" },
    short: { label: "Short break", start: "Start short break" },
    long: { label: "Long break", start: "Start long break" }
  };
  const defaults = { work: 20, rest: 5 };
  const longRest = 15;
  const storageKey = "yike-pomodoro-preferences";
  const validMinutes = value => Number.isInteger(value) && value >= 1 && value <= 999;

  const byId = id => document.getElementById(id);
  const widget = byId("widget");
  const card = byId("card");
  const candle = byId("candle");
  const collapse = byId("collapse");
  const timerView = byId("timer-view");
  const settings = byId("settings");
  const settingsTitle = byId("settings-title");
  const settingsToggle = byId("settings-toggle");
  const settingsFeedback = byId("settings-feedback");
  const workInput = byId("work-minutes");
  const breakInput = byId("break-minutes");
  const restore = byId("defaults");
  const clock = byId("clock");
  const phaseLabel = byId("phase");
  const note = byId("note");
  const action = byId("action-label");
  const primary = byId("primary");
  const reset = byId("reset");
  const playIcon = byId("play");
  const pauseIcon = byId("pause");
  const progressCount = byId("progress-count");
  const marks = [...document.querySelectorAll(".progress-marks i")];
  const ring = byId("ring-progress");
  const marker = byId("dial-marker");
  const announcement = byId("announcement");
  const baseTitle = document.title;

  let phase = "focus";
  let rounds = 0;
  let state = "ready";
  let preferences = readPreferences();
  let phaseLength = nextLength();
  let remaining = phaseLength;
  let endAt = 0;
  let ticker = null;
  let audio;
  let lastSeconds = -1;
  let viewRevision = 0;

  function readPreferences() {
    try {
      const stored = JSON.parse(window.localStorage.getItem(storageKey));
      return {
        work: validMinutes(stored?.work) ? stored.work : defaults.work,
        rest: validMinutes(stored?.rest) ? stored.rest : defaults.rest
      };
    } catch {
      return { ...defaults };
    }
  }

  function nextLength() {
    const minutes = phase === "focus" ? preferences.work : phase === "short" ? preferences.rest : longRest;
    return minutes * 60_000;
  }

  function savePreferences(work, rest) {
    preferences = { work, rest };
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(preferences));
    } catch {
      // The current page can still use the new timings.
    }
    if (state === "ready") {
      phaseLength = nextLength();
      remaining = phaseLength;
    }
    render();
  }

  function showTimer(returnFocus = false) {
    settings.hidden = true;
    timerView.hidden = false;
    settingsToggle.setAttribute("aria-expanded", "false");
    if (returnFocus) settingsToggle.focus({ preventScroll: true });
  }

  function showSettings() {
    workInput.value = preferences.work;
    breakInput.value = preferences.rest;
    settingsFeedback.textContent = state === "ready" ? "" : "Changes apply to future sessions.";
    timerView.hidden = true;
    settings.hidden = false;
    settingsToggle.setAttribute("aria-expanded", "true");
    settingsTitle.focus({ preventScroll: true });
  }

  function applyView(view) {
    const wasCandle = card.hidden;
    const wasSettings = !settings.hidden;
    const collapsed = view === "candle";
    card.hidden = collapsed;
    candle.hidden = !collapsed;
    candle.setAttribute("aria-expanded", String(!collapsed));
    if (view === "settings") {
      showSettings();
      return;
    }
    showTimer(!collapsed && wasSettings);
    if (collapsed) {
      candle.focus({ preventScroll: true });
    } else if (wasCandle) {
      widget.dataset.alert = "false";
      primary.focus({ preventScroll: true });
    }
    render();
  }

  async function changeView(view) {
    const revision = ++viewRevision;
    try {
      if (await window.yikeWindow.setMode(view) && revision === viewRevision) applyView(view);
    } catch (error) {
      console.error("Could not change the timer window:", error);
    }
  }

  function unlockAudio() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    try {
      if (!audio || audio.state === "closed") audio = new AudioContext();
      const unlocked = audio.resume();
      if (unlocked) unlocked.catch(() => {});
    } catch {
      // The timer can still change phase if audio is unavailable.
    }
  }

  function chime() {
    if (!audio || audio.state === "closed") return;
    const play = () => {
      const start = audio.currentTime + .025;
      for (const [frequency, delay, length] of [[659.25, 0, .76], [830.61, .16, .76], [987.77, .32, 1.1]]) {
        const tone = audio.createOscillator();
        const envelope = audio.createGain();
        const at = start + delay;
        tone.type = "sine";
        tone.frequency.value = frequency;
        envelope.gain.setValueAtTime(.001, at);
        envelope.gain.exponentialRampToValueAtTime(.17, at + .035);
        envelope.gain.exponentialRampToValueAtTime(.001, at + length);
        tone.connect(envelope);
        envelope.connect(audio.destination);
        tone.start(at);
        tone.stop(at + length + .01);
      }
    };
    if (audio.state === "running") {
      play();
    } else {
      audio.resume().then(play).catch(() => {});
    }
  }

  function renderTime() {
    const seconds = Math.ceil(remaining / 1000);
    if (seconds !== lastSeconds) {
      const minutes = Math.floor(seconds / 60);
      const rest = seconds % 60;
      const display = [minutes, rest].map(value => String(value).padStart(2, "0")).join(":");
      clock.textContent = display;
      clock.dateTime = "PT" + minutes + "M" + rest + "S";
      if (state === "running") document.title = display + " · " + phases[phase].label + " | Yike";
      candle.title = state === "running" ? phases[phase].label + " · " + display
        : state === "paused" ? "Paused · " + display
        : widget.dataset.alert === "true" ? "Time is up · " + phases[phase].start
        : "Open timer (right-click to quit)";
      lastSeconds = seconds;
    }
    const ratio = Math.min(1, Math.max(0, remaining / phaseLength));
    const angle = ratio * 2 * Math.PI;
    ring.setAttribute("stroke-dasharray", (ratio * 100).toFixed(3) + " 100");
    marker.setAttribute("cx", (140 + Math.sin(angle) * 121).toFixed(3));
    marker.setAttribute("cy", (140 - Math.cos(angle) * 121).toFixed(3));
  }

  function render() {
    widget.dataset.phase = phase;
    widget.dataset.state = state;
    const candleStatus = state === "running" ? `, ${phases[phase].label.toLowerCase()} in progress`
      : state === "paused" ? ", timer paused"
      : widget.dataset.alert === "true" ? ", previous session complete" : "";
    candle.setAttribute("aria-label", "Open timer" + candleStatus);
    phaseLabel.textContent = phases[phase].label;
    note.textContent = state === "paused" ? "Timer paused"
      : phase === "focus" ? `Session ${rounds + 1} of 4`
      : phase === "long" ? "Four sessions done. Rest up!" : "Stretch and grab some water";
    action.textContent = state === "running" ? "Pause"
      : state === "paused" ? "Resume" : phases[phase].start;
    playIcon.hidden = state === "running";
    pauseIcon.hidden = state !== "running";
    reset.disabled = state === "ready";
    marks.forEach((mark, index) => {
      mark.classList.toggle("done", index < rounds);
      mark.classList.toggle("current", phase === "focus" && index === rounds);
    });
    progressCount.textContent = rounds + " / 4";
    progressCount.setAttribute("aria-label", `${rounds} of 4 focus sessions complete`);
    if (state === "paused") document.title = "Paused · " + baseTitle;
    if (state === "ready") document.title = baseTitle;
    lastSeconds = -1;
    renderTime();
  }

  function stopTicker() {
    if (ticker !== null) window.clearInterval(ticker);
    ticker = null;
  }

  function complete() {
    stopTicker();
    if (phase === "focus") {
      rounds += 1;
      phase = rounds === 4 ? "long" : "short";
      announcement.textContent = rounds === 4 ? "Four focus sessions complete. A 15-minute break is ready." : `Focus complete. A ${preferences.rest}-minute break is ready.`;
    } else {
      if (phase === "long") rounds = 0;
      phase = "focus";
      announcement.textContent = "Break over. Start your next focus session when ready.";
    }
    state = "ready";
    phaseLength = nextLength();
    remaining = phaseLength;
    if (card.hidden) widget.dataset.alert = "true";
    chime();
    render();
  }

  function tick() {
    if (state !== "running") return;
    remaining = Math.max(0, endAt - Date.now());
    if (remaining === 0) complete();
    else renderTime();
  }

  function toggle() {
    if (state === "running") {
      tick();
      if (state !== "running") return;
      stopTicker();
      state = "paused";
      announcement.textContent = "Timer paused.";
      render();
      return;
    }
    unlockAudio();
    endAt = Date.now() + remaining;
    state = "running";
    announcement.textContent = `${phases[phase].label} timer started.`;
    ticker = window.setInterval(tick, 120);
    render();
  }

  function resetTimer() {
    stopTicker();
    phaseLength = nextLength();
    remaining = phaseLength;
    state = "ready";
    announcement.textContent = "Timer reset.";
    if (document.activeElement === reset) primary.focus({ preventScroll: true });
    render();
  }

  primary.addEventListener("click", toggle);
  reset.addEventListener("click", resetTimer);
  candle.addEventListener("click", () => changeView("timer"));
  collapse.addEventListener("click", () => changeView("candle"));
  settingsToggle.addEventListener("click", () => changeView(settings.hidden ? "settings" : "timer"));
  window.yikeWindow.onCollapse(() => {
    viewRevision += 1;
    applyView("candle");
  });
  settings.addEventListener("submit", event => {
    event.preventDefault();
    const work = workInput.valueAsNumber;
    const rest = breakInput.valueAsNumber;
    if (!validMinutes(work) || !validMinutes(rest)) return;
    savePreferences(work, rest);
    changeView("timer");
    announcement.textContent = `Settings saved. ${work}-minute focus, ${rest}-minute short break.`;
  });
  restore.addEventListener("click", () => {
    workInput.value = defaults.work;
    breakInput.value = defaults.rest;
    savePreferences(defaults.work, defaults.rest);
    settingsFeedback.textContent = state === "ready" ? "Default durations restored." : "Defaults restored for the next session.";
  });
  document.addEventListener("visibilitychange", tick);
  window.addEventListener("focus", tick);
  window.addEventListener("pageshow", tick);
  document.addEventListener("keydown", event => {
    if (card.hidden || event.defaultPrevented || event.repeat) return;
    if (event.key === "Escape") {
      changeView(settings.hidden ? "candle" : "timer");
      event.preventDefault();
      return;
    }
    if (!settings.hidden || event.code !== "Space" ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        event.target?.closest?.("button, a, input, textarea, select, [contenteditable], [role=button]")) return;
    event.preventDefault();
    toggle();
  });
  render();
})();
