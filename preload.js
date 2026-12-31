const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  // ============ أوامر النظام ============
  executeCommand: (cmd) => ipcRenderer.invoke("system:execute", cmd),
  mediaControl: (action) => ipcRenderer.invoke("system:execute", `وسائط ${action}`),
  setVolume: (delta) => ipcRenderer.invoke("system:execute", delta > 0 ? "ارفع الصوت" : "اخفض الصوت"),
  setMute: () => ipcRenderer.invoke("system:execute", "اكتم"),

  // ============ معلومات ============
  getSystemInfo: () => ipcRenderer.invoke("system:info"),
  notify: (title, body) => ipcRenderer.invoke("system:notify", { title, body }),

  // ============ ملفات ============
  saveFile: (content, defaultName) => ipcRenderer.invoke("file:save", { content, defaultName }),
  openFile: () => ipcRenderer.invoke("file:open"),

  // ============ تحديث ============
  checkForUpdates: () => ipcRenderer.invoke("updater:check"),
  getAppVersion: () => ipcRenderer.invoke("updater:currentVersion"),
  onUpdateStatus: (cb) => ipcRenderer.on("update-status", (_e, data) => cb(data)),
  onUpdateAvailable: (cb) => ipcRenderer.on("update-available", (_e, info) => cb(info)),

  // ============ تشفير ============
  secure: {
    isAvailable: () => ipcRenderer.invoke("secure:isAvailable"),
    encrypt: (text) => ipcRenderer.invoke("secure:encrypt", text),
    decrypt: (b64) => ipcRenderer.invoke("secure:decrypt", b64),
    saveKey: (name, value) => ipcRenderer.invoke("secure:saveKey", { keyName: name, value }),
    getKey: (name) => ipcRenderer.invoke("secure:getKey", name),
    clearAll: () => ipcRenderer.invoke("secure:clearAll"),
    listKeys: () => ipcRenderer.invoke("secure:listKeys"),
  },

  // ============ لوحة التحكم ============
  openDashboard: () => ipcRenderer.invoke("dashboard:open"),

  // ============ أحداث ============
  onSystemCommand: (cb) => ipcRenderer.on("system-command", (_e, cmd) => cb(cmd)),

  // ============ بيئة ============
  isElectron: true,
  platform: process.platform,
});