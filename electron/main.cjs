// Sadralon — صدرالون | دفتر برنامه‌ریزی کارها
// Local desktop app: no server, all data stays on this computer.
const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  Notification,
  ipcMain,
  dialog,
  shell,
  nativeImage,
} = require("electron");
const path = require("path");
const fs = require("fs");
const { Store } = require("./store.cjs");
const { reminderTicks, ReminderLog } = require("./reminders.cjs");

const APP_ID = "ir.sadralon.daftar";
const TITLE = "صدرالون | Sadralon";

app.setName("Sadralon");
app.setAppUserModelId(APP_ID);

// Single instance — launching twice focuses the existing window.
if (!app.requestSingleInstanceLock()) {
  app.quit();
}

/** @type {BrowserWindow | null} */
let window = null;
/** @type {Tray | null} */
let tray = null;
let store = null;
let reminderLog = null;
let quitRequested = false;

const distFile = (...parts) => path.join(__dirname, "..", "dist", ...parts);

function createWindow() {
  window = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 880,
    minHeight: 620,
    title: TITLE,
    backgroundColor: "#10201b",
    icon: path.join(__dirname, "..", "assets", "icon.ico"),
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  if (process.env.VITE_DEV_SERVER_URL) {
    window.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    window.loadFile(distFile("index.html"));
  }
  window.once("ready-to-show", () => {
    window?.show();
    window?.focus();
  });
  window.on("close", (event) => {
    if (quitRequested) return;
    // Keep running beside the clock unless the user turned that off.
    const settings = store?.peekSettings();
    if (!settings || settings.closeToTray !== false) {
      event.preventDefault();
      window?.hide();
    }
  });
  window.on("closed", () => {
    window = null;
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
}

function showWindow() {
  if (!window) {
    createWindow();
    return;
  }
  window.show();
  window.unminimize();
  window.focus();
}

function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, "..", "assets", "icon-256.png"));
  tray = new Tray(icon.resize({ width: 32, height: 32 }));
  tray.setToolTip(TITLE);
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "باز کردن صدرالون | Open Sadralon", click: showWindow },
      { type: "separator" },
      {
        label: "خروج کامل | Quit",
        click: () => {
          quitRequested = true;
          app.quit();
        },
      },
    ]),
  );
  tray.on("double-click", showWindow);
}

function playSound(sound) {
  if (sound === "none") return;
  window?.webContents.send("play-sound", sound);
}

function fireReminder({ title, body, sound }) {
  try {
    const notification = new Notification({
      title,
      body,
      icon: path.join(__dirname, "..", "assets", "icon-256.png"),
      silent: true,
    });
    notification.on("click", showWindow);
    notification.show();
    playSound(sound);
  } catch {
    // notifications are best-effort
  }
}

function startReminders() {
  const timer = setInterval(() => {
    try {
      if (!store?.unlocked) return;
      const snapshot = store.snapshot();
      if (!snapshot.document) return;
      const now = Math.floor(Date.now() / 1000);
      for (const tick of reminderTicks(snapshot.document, now)) {
        if (reminderLog?.seen(tick.key)) continue;
        reminderLog?.mark(tick.key, now);
        fireReminder(tick);
      }
    } catch {
      // the reminder loop must never crash the app
    }
  }, 10000);
  timer.unref?.();
}

function registerIpc() {
  ipcMain.handle("profile:get", () => store.profile());
  ipcMain.handle("profile:unlock", (_event, password) => store.unlock(String(password)));
  ipcMain.handle("profile:save", (_event, update) => store.saveProfile(update));
  ipcMain.handle("workspace:load", () => store.load());
  ipcMain.handle("workspace:save", (_event, document, expectedRevision) =>
    store.write(document, Number(expectedRevision)),
  );
  ipcMain.handle("workspace:history", () => store.history());
  ipcMain.handle("workspace:revision", (_event, revision) => store.loadRevision(Number(revision)));
  ipcMain.handle("data:folder", async () => {
    await shell.openPath(store.directory);
    return store.directory;
  });
  ipcMain.handle(
    "file:export",
    async (_event, content, name, extensions) => {
      const result = await dialog.showSaveDialog(window, {
        defaultPath: name,
        filters: [
          { name: "صدرالون | Sadralon", extensions: extensions || ["json"] },
        ],
      });
      if (result.canceled || !result.filePath) return false;
      fs.writeFileSync(result.filePath, content, "utf8");
      return true;
    },
  );
  ipcMain.handle("file:import", async () => {
    const result = await dialog.showOpenDialog(window, {
      properties: ["openFile"],
      filters: [{ name: "پشتیبان صدرالون | Sadralon backup", extensions: ["json"] }],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    const file = result.filePaths[0];
    if (fs.statSync(file).size > 32 * 1024 * 1024) throw new Error("Backup larger than 32 MB");
    return JSON.parse(fs.readFileSync(file, "utf8"));
  });
  ipcMain.handle(
    "notify",
    (_event, title, body, sound) => {
      fireReminder({ title, body, sound });
    },
  ),
  ipcMain.handle("app:info", () => ({
    version: app.getVersion(),
    directory: store.directory,
  }));
  ipcMain.handle("app:quit", () => {
    quitRequested = true;
    app.quit();
  });
}

app.on("second-instance", showWindow);
app.on("before-quit", () => {
  quitRequested = true;
});
app.on("window-all-closed", () => {
  // Tray keeps the app alive; quit only when explicitly asked.
  if (quitRequested) app.quit();
});
app.on("activate", showWindow);

app.whenReady().then(() => {
  store = new Store(app.getPath("userData"));
  reminderLog = new ReminderLog(store.directory);
  registerIpc();
  createWindow();
  createTray();
  startReminders();
});
