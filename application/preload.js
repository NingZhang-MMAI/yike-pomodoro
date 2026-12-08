"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("yikeWindow", {
  setMode: mode => ipcRenderer.invoke("widget:set-mode", mode),
  onCollapse: callback => {
    ipcRenderer.on("widget:collapse", () => callback());
  }
});
