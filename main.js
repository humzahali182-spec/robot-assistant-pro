/* ============================================================
   🤖 مساعد الروبوت — Electron Main Process
   Splash + Auto-Updater + أوامر النظام + تشفير API + لوحة التحكم
   ============================================================ */

const { app, BrowserWindow, ipcMain, shell, dialog, Notification, safeStorage } = require("electron");
const path = require("path");
const { exec } = require("child_process");
const os = require("os");
const fs = require("fs");

const { autoUpdater } = require("electron-updater");
autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = true;

let mainWindow = null;
let splashWindow = null;
let dashboardWindow = null;
const isDev = process.argv.includes("--dev");

/* ============================================================
   🎨 شاشة الإقلاع
   ============================================================ */
function createSplash() {
  splashWindow = new BrowserWindow({
    width: 400,
    height: 450,
    frame: false,
    transparent: true,
    resizable: false,
    center: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    backgroundColor: "#00000000",
    webPreferences: { nodeIntegration: false, contextIsolation: true },
  });
  splashWindow.loadFile(path.join(__dirname, "web", "splash.html"));
  splashWindow.on("closed", () => (splashWindow = null));
}

/* ============================================================
   🪟 النافذة الرئيسية
   ============================================================ */
function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 760,
    height: 920,
    minWidth: 480,
    minHeight: 640,
    title: "🤖 مساعد الروبوت الذكي",
    backgroundColor: "#0f172a",
    icon: path.join(__dirname, "build", "icon.png"),
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, "web", "index.html"));
  if (isDev) mainWindow.webContents.openDevTools();

  mainWindow.once("ready-to-show", () => {
    setTimeout(() => {
      if (splashWindow) { splashWindow.close(); splashWindow = null; }
      mainWindow.show();
      mainWindow.focus();
    }, 1200);
  });

  mainWindow.on("closed", () => (mainWindow = null));
}

/* ============================================================
   🚀 بدء التطبيق
   ============================================================ */
app.whenReady().then(() => {
  createSplash();
  createMainWindow();
  if (!isDev) setTimeout(() => checkForUpdates(), 3000);
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createSplash();
    createMainWindow();
  }
});

/* ============================================================
   🔄 التحديث التلقائي
   ============================================================ */
function checkForUpdates() {
  if (isDev) { console.log("⏭️ تخطي التحديث في وضع التطوير"); return; }
  autoUpdater.checkForUpdates().catch((err) => console.warn("⚠️ فشل فحص التحديثات:", err.message));
}

autoUpdater.on("checking-for-update", () => sendUpdateStatus("checking", "جارٍ فحص التحديثات..."));
autoUpdater.on("update-available", (info) => {
  sendUpdateStatus("available", `التحديث ${info.version} متاح!`);
  if (Notification.isSupported()) {
    const notif = new Notification({
      title: "🔄 تحديث جديد متاح",
      body: `الإصدار ${info.version} جاهز للتنزيل.`,
    });
    notif.on("click", () => { if (mainWindow) mainWindow.webContents.send("update-available", info); });
    notif.show();
  }
  dialog.showMessageBox(mainWindow, {
    type: "info",
    title: "🔄 تحديث متاح",
    message: `يوجد إصدار جديد (${info.version})`,
    detail: `الإصدار الحالي: ${app.getVersion()}\n\nهل تريد تنزيل التحديث الآن؟`,
    buttons: ["نعم، نزّل", "لاحقاً"],
    defaultId: 0, cancelId: 1,
  }).then((r) => { if (r.response === 0) autoUpdater.downloadUpdate(); });
});
autoUpdater.on("update-not-available", () => sendUpdateStatus("up-to-date", "أنت تستخدم أحدث إصدار"));
autoUpdater.on("error", (err) => sendUpdateStatus("error", `فشل التحديث: ${err.message}`));
autoUpdater.on("download-progress", (p) => {
  sendUpdateStatus("downloading", `${p.percent.toFixed(0)}%`);
  if (mainWindow) mainWindow.setProgressBar(p.percent / 100);
});
autoUpdater.on("update-downloaded", () => {
  sendUpdateStatus("downloaded", "التحديث جاهز للتثبيت");
  if (mainWindow) mainWindow.setProgressBar(-1);
  dialog.showMessageBox(mainWindow, {
    type: "info", title: "✅ التحديث جاهز",
    message: "تم تنزيل التحديث بنجاح",
    detail: "سيتم تثبيت التحديث عند إعادة تشغيل التطبيق.",
    buttons: ["إعادة التشغيل الآن", "لاحقاً"],
    defaultId: 0, cancelId: 1,
  }).then((r) => { if (r.response === 0) autoUpdater.quitAndInstall(); });
});

function sendUpdateStatus(status, message) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("update-status", { status, message });
  }
}

ipcMain.handle("updater:check", () => {
  if (isDev) return { success: false, error: "غير متاح في وضع التطوير" };
  checkForUpdates();
  return { success: true };
});
ipcMain.handle("updater:currentVersion", () => app.getVersion());

/* ============================================================
   🖥️ أوامر النظام
   ============================================================ */
ipcMain.handle("system:execute", async (_event, command) => {
  const cmd = command.toLowerCase().trim();

  if (/(بحث|ابحث|search)\s+(عن\s+)?/.test(cmd)) {
    const query = command.replace(/^(بحث|ابحث|search)\s*(عن\s+)?/i, "").trim();
    shell.openExternal(`https://www.google.com/search?q=${encodeURIComponent(query)}`);
    return { success: true, action: "search", query };
  }
  if (/(افتح\s+موقع|افتح\s+رابط|open\s+url)/.test(cmd)) {
    const url = command.match(/https?:\/\/[^\s]+/)?.[0];
    if (url) { shell.openExternal(url); return { success: true, action: "url", url }; }
    return { success: false, error: "لم أجد رابطاً" };
  }
  if (/(افتح\s+مجلد|المستندات|التنزيلات|الصور|سطح\s+المكتب)/.test(cmd)) {
    let folder = os.homedir();
    if (cmd.includes("المستندات")) folder = path.join(os.homedir(), "Documents");
    else if (cmd.includes("التنزيلات")) folder = path.join(os.homedir(), "Downloads");
    else if (cmd.includes("الصور")) folder = path.join(os.homedir(), "Pictures");
    else if (cmd.includes("سطح المكتب") || cmd.includes("desktop")) folder = path.join(os.homedir(), "Desktop");
    shell.openPath(folder);
    return { success: true, action: "folder", folder };
  }
  if (/(احسب|calculate|كم\s+يساوي)/.test(cmd)) {
    const expr = command.replace(/^(احسب|calculate|كم\s+يساوي)/i, "").trim();
    try {
      if (!/^[0-9+\-*/().%\s]+$/.test(expr)) throw new Error("تعبير غير آمن");
      const result = Function(`"use strict"; return (${expr})`)();
      return { success: true, action: "calc", expression: expr, result };
    } catch (e) { return { success: false, error: e.message }; }
  }
  if (/(كم\s+الساعة|الوقت|التاريخ|اليوم\s+كم)/.test(cmd)) {
    return {
      success: true, action: "time",
      time: new Date().toLocaleTimeString("ar"),
      date: new Date().toLocaleDateString("ar", { weekday: "long", year: "numeric", month: "long", day: "numeric" }),
    };
  }
  if (/(شغل\s+الموسيقى|play\s+music)/.test(cmd)) return await mediaControl("play");
  if (/(أوقف\s+الموسيقى|pause)/.test(cmd)) return await mediaControl("pause");
  if (/(التالي|next\s+track)/.test(cmd)) return await mediaControl("next");
  if (/(السابق|previous\s+track)/.test(cmd)) return await mediaControl("prev");
  if (/(ارفع\s+الصوت|زد\s+الصوت)/.test(cmd)) return await adjustVolume("up");
  if (/(اخفض\s+الصوت|قلل\s+الصوت|وطي\s+الصوت)/.test(cmd)) return await adjustVolume("down");
  if (/(اكتم|كتم\s+الصوت|mute)/.test(cmd)) return await toggleMute();

  if (/(افتح|open|شغل)/.test(cmd)) {
    const apps = {
      "آلة حاسبة": { win: "calc", mac: "open -a Calculator", linux: "gnome-calculator" },
      "حاسبة": { win: "calc", mac: "open -a Calculator", linux: "gnome-calculator" },
      "المفكرة": { win: "notepad", mac: "open -a TextEdit", linux: "gedit" },
      "المستكشف": { win: "explorer", mac: "open -a Finder", linux: "nautilus" },
      "الطرفية": { win: "start cmd", mac: "open -a Terminal", linux: "gnome-terminal" },
      "المتصفح": { win: "start chrome", mac: "open -a 'Google Chrome'", linux: "google-chrome" },
      "spotify": { win: "start spotify", mac: "open -a Spotify", linux: "spotify" },
      "vs code": { win: "code", mac: "open -a 'Visual Studio Code'", linux: "code" },
    };
    for (const [name, cmds] of Object.entries(apps)) {
      if (cmd.includes(name)) {
        const commandStr = cmds[process.platform] || cmds.linux;
        exec(commandStr, (err) => { if (err) console.warn(`فشل فتح ${name}:`, err.message); });
        return { success: true, action: "openApp", app: name };
      }
    }
  }
  shell.openExternal(`https://www.google.com/search?q=${encodeURIComponent(command)}`);
  return { success: true, action: "default_search", query: command };
});

async function mediaControl(action) {
  return new Promise((resolve) => {
    let cmd;
    if (process.platform === "win32") {
      const keys = {
        play: "$wshell = New-Object -ComObject wscript.shell; $wshell.SendKeys([char]179)",
        pause: "$wshell = New-Object -ComObject wscript.shell; $wshell.SendKeys([char]179)",
        next: "$wshell = New-Object -ComObject wscript.shell; $wshell.SendKeys([char]176)",
        prev: "$wshell = New-Object -ComObject wscript.shell; $wshell.SendKeys([char]177)",
      };
      cmd = `powershell -NoProfile -Command "${keys[action] || keys.play}"`;
    } else if (process.platform === "darwin") {
      const scripts = {
        play: `osascript -e 'tell application "Spotify" to play'`,
        pause: `osascript -e 'tell application "Spotify" to pause'`,
        next: `osascript -e 'tell application "Spotify" to next track'`,
        prev: `osascript -e 'tell application "Spotify" to previous track'`,
      };
      cmd = scripts[action] || scripts.play;
    } else {
      const pctl = { play: "playerctl play", pause: "playerctl pause", next: "playerctl next", prev: "playerctl previous" };
      cmd = pctl[action] || pctl.play;
    }
    exec(cmd, (err) => { resolve(err ? { success: false, error: err.message } : { success: true, action }); });
  });
}

async function adjustVolume(direction) {
  return new Promise((resolve) => {
    let cmd;
    if (process.platform === "win32") {
      cmd = direction === "up"
        ? `powershell -NoProfile -Command "(New-Object -ComObject WScript.Shell).SendKeys([char]175)"`
        : `powershell -NoProfile -Command "(New-Object -ComObject WScript.Shell).SendKeys([char]174)"`;
    } else if (process.platform === "darwin") {
      cmd = direction === "up"
        ? "osascript -e 'set volume output volume ((output volume of (get volume settings)) + 10)'"
        : "osascript -e 'set volume output volume ((output volume of (get volume settings)) - 10)'";
    } else {
      cmd = direction === "up" ? "amixer -D pulse sset Master 10%+" : "amixer -D pulse sset Master 10%-";
    }
    exec(cmd, (err) => { resolve(err ? { success: false, error: err.message } : { success: true, action: "volume", direction }); });
  });
}

async function toggleMute() {
  return new Promise((resolve) => {
    let cmd;
    if (process.platform === "win32") {
      cmd = `powershell -NoProfile -Command "(New-Object -ComObject WScript.Shell).SendKeys([char]173)"`;
    } else if (process.platform === "darwin") {
      cmd = "osascript -e 'set volume output muted not (output muted of (get volume settings))'";
    } else {
      cmd = "amixer -D pulse sset Master toggle";
    }
    exec(cmd, (err) => { resolve(err ? { success: false, error: err.message } : { success: true, action: "mute" }); });
  });
}

ipcMain.handle("system:info", async () => ({
  platform: process.platform, arch: process.arch,
  hostname: os.hostname(), username: os.userInfo().username,
  memTotal: Math.round(os.totalmem() / 1024 / 1024 / 1024) + " GB",
  memFree: Math.round(os.freemem() / 1024 / 1024 / 1024) + " GB",
  cpuCount: os.cpus().length, cpuModel: os.cpus()[0]?.model || "unknown",
  uptime: Math.round(os.uptime() / 3600) + " ساعة",
  electronVersion: process.versions.electron, nodeVersion: process.versions.node,
  appVersion: app.getVersion(),
}));

ipcMain.handle("system:notify", async (_event, { title, body }) => {
  if (Notification.isSupported()) { new Notification({ title, body }).show(); return { success: true }; }
  return { success: false, error: "الإشعارات غير مدعومة" };
});

ipcMain.handle("file:save", async (_event, { content, defaultName }) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    defaultPath: defaultName || "robot-data.json",
    filters: [{ name: "JSON", extensions: ["json"] }],
  });
  if (result.canceled) return { success: false };
  try { fs.writeFileSync(result.filePath, content, "utf-8"); return { success: true, path: result.filePath }; }
  catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle("file:open", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ["openFile"], filters: [{ name: "JSON", extensions: ["json"] }],
  });
  if (result.canceled || !result.filePaths.length) return { success: false };
  try { const content = fs.readFileSync(result.filePaths[0], "utf-8"); return { success: true, content, path: result.filePaths[0] }; }
  catch (e) { return { success: false, error: e.message }; }
});

/* ============================================================
   🔐 تشفير مفاتيح API (safeStorage)
   ============================================================ */
const SECURE_KEYS_FILE = path.join(app.getPath("userData"), "secure-keys.enc");

ipcMain.handle("secure:isAvailable", () => {
  try {
    return {
      available: safeStorage.isEncryptionAvailable(),
      backend: process.platform === "win32" ? "DPAPI (Windows)" :
               process.platform === "darwin" ? "Keychain (macOS)" :
               "libsecret (Linux)",
    };
  } catch (e) { return { available: false, error: e.message }; }
});

ipcMain.handle("secure:encrypt", (_event, plaintext) => {
  try {
    if (!safeStorage.isEncryptionAvailable()) return { success: false, error: "التشفير غير متاح" };
    const buffer = safeStorage.encryptString(plaintext);
    return { success: true, encrypted: buffer.toString("base64") };
  } catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle("secure:decrypt", (_event, encryptedBase64) => {
  try {
    if (!safeStorage.isEncryptionAvailable()) return { success: false, error: "التشفير غير متاح" };
    const buffer = Buffer.from(encryptedBase64, "base64");
    return { success: true, plaintext: safeStorage.decryptString(buffer) };
  } catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle("secure:saveKey", async (_event, { keyName, value }) => {
  try {
    if (!safeStorage.isEncryptionAvailable()) return { success: false, error: "التشفير غير متاح" };
    let keys = {};
    if (fs.existsSync(SECURE_KEYS_FILE)) {
      try {
        const raw = fs.readFileSync(SECURE_KEYS_FILE, "utf-8");
        const decrypted = safeStorage.decryptString(Buffer.from(raw, "base64"));
        keys = JSON.parse(decrypted);
      } catch (e) { keys = {}; }
    }
    keys[keyName] = value;
    const encrypted = safeStorage.encryptString(JSON.stringify(keys));
    fs.writeFileSync(SECURE_KEYS_FILE, encrypted.toString("base64"), "utf-8");
    return { success: true };
  } catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle("secure:getKey", async (_event, keyName) => {
  try {
    if (!safeStorage.isEncryptionAvailable()) return { success: false, error: "التشفير غير متاح" };
    if (!fs.existsSync(SECURE_KEYS_FILE)) return { success: true, value: null };
    const raw = fs.readFileSync(SECURE_KEYS_FILE, "utf-8");
    const decrypted = safeStorage.decryptString(Buffer.from(raw, "base64"));
    const keys = JSON.parse(decrypted);
    return { success: true, value: keys[keyName] || null };
  } catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle("secure:clearAll", async () => {
  try {
    if (fs.existsSync(SECURE_KEYS_FILE)) fs.unlinkSync(SECURE_KEYS_FILE);
    return { success: true };
  } catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle("secure:listKeys", async () => {
  try {
    if (!fs.existsSync(SECURE_KEYS_FILE)) return { success: true, keys: [] };
    const raw = fs.readFileSync(SECURE_KEYS_FILE, "utf-8");
    const decrypted = safeStorage.decryptString(Buffer.from(raw, "base64"));
    return { success: true, keys: Object.keys(JSON.parse(decrypted)) };
  } catch (e) { return { success: false, error: e.message }; }
});

/* ============================================================
   📊 لوحة تحكم المطور
   ============================================================ */
ipcMain.handle("dashboard:open", () => {
  if (dashboardWindow && !dashboardWindow.isDestroyed()) {
    dashboardWindow.focus();
    return { success: true };
  }
  dashboardWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    title: "📊 لوحة تحكم المطور",
    backgroundColor: "#0f172a",
    icon: path.join(__dirname, "build", "icon.png"),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  dashboardWindow.loadFile(path.join(__dirname, "web", "analytics-ui.html"));
  dashboardWindow.on("closed", () => (dashboardWindow = null));
  return { success: true };
});

/* ============================================================
   🌐 روابط خارجية آمنة
   ============================================================ */
app.on("web-contents-created", (_event, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });
});