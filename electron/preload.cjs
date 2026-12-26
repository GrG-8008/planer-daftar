// Bridge between the sandboxed renderer and the local desktop backend.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("sadralon", {
  getProfile: () => ipcRenderer.invoke("profile:get"),
  unlockProfile: (password) => ipcRenderer.invoke("profile:unlock", password),
  saveProfile: (update) => ipcRenderer.invoke("profile:save", update),
  loadWorkspace: () => ipcRenderer.invoke("workspace:load"),
  saveWorkspace: (document, expectedRevision) =>
    ipcRenderer.invoke("workspace:save", document, expectedRevision),
  history: () => ipcRenderer.invoke("workspace:history"),
  loadRevision: (revision) => ipcRenderer.invoke("workspace:revision", revision),
  openDataFolder: () => ipcRenderer.invoke("data:folder"),
  exportFile: (content, name, extensions) =>
    ipcRenderer.invoke("file:export", content, name, extensions),
  importFile: () => ipcRenderer.invoke("file:import"),
  appInfo: () => ipcRenderer.invoke("app:info"),
  notify: (title, body, sound) => ipcRenderer.invoke("notify", title, body, sound),
  playSound: (handler) => {
    const listener = (_event, sound) => handler(sound);
    ipcRenderer.on("play-sound", listener);
    return () => ipcRenderer.removeListener("play-sound", listener);
  },
});
