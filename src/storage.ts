// Bridge to the local desktop backend (Electron main process).
// Everything goes through window.sadralon — no network, no server.
import type { Workspace } from "./domain";
import { blank, parseWorkspace } from "./domain";

type SadralonApi = {
  getProfile(): Promise<{ name: string; photo: string | null; hasPassword: boolean }>;
  unlockProfile(password: string): Promise<{ name: string; photo: string | null; hasPassword: boolean }>;
  saveProfile(update: {
    name: string;
    photo: string | null;
    currentPassword: string;
    newPassword: string;
  }): Promise<{ name: string; photo: string | null; hasPassword: boolean }>;
  loadWorkspace(): Promise<{ revision: number; document: unknown; directory: string }>;
  saveWorkspace(document: Workspace, expectedRevision: number): Promise<number>;
  history(): Promise<{ revision: number; date: string }[]>;
  loadRevision(revision: number): Promise<unknown>;
  openDataFolder(): Promise<string>;
  exportFile(content: string, name: string, extensions?: string[]): Promise<boolean>;
  importFile(): Promise<unknown | null>;
  appInfo(): Promise<{ version: string; directory: string }>;
  notify(title: string, body: string, sound?: string): Promise<void>;
  playSound(handler: (sound: string) => void): () => void;
};

declare global {
  interface Window {
    sadralon?: SadralonApi;
  }
}

const api = window.sadralon!;
export const desktop = !!api;
export let dataDirectory = "…";
export let appVersion = "";

let revision = 0;
let queue: Promise<void> = Promise.resolve();

export async function init(): Promise<void> {
  const info = await api.appInfo();
  dataDirectory = info.directory;
  appVersion = info.version;
}

export async function load(): Promise<Workspace> {
  const result = await api.loadWorkspace();
  revision = result.revision;
  return result.document ? parseWorkspace(result.document) : blank();
}

export function persist(document: Workspace): Promise<void> {
  const snapshot = structuredClone(document);
  const work = queue.then(async () => {
    revision = await api.saveWorkspace(snapshot, revision);
  });
  queue = work.catch(() => {});
  return work;
}

export async function exportFile(content: string, name: string, extension = "json") {
  return api.exportFile(content, name, [extension]);
}

export async function importFile(): Promise<Workspace | null> {
  const value = await api.importFile();
  return value ? parseWorkspace(value) : null;
}

export async function notify(title: string, body: string, sound = "chime") {
  try {
    await api.notify(title, body, sound);
  } catch {
    playSound(sound);
  }
}

export function playSound(sound: string) {
  if (!sound || sound === "none") return;
  try {
    const audio = new Audio(`./sounds/${sound}.wav`);
    audio.volume = 0.65;
    void audio.play().catch(() => {});
  } catch {
    // sound is best-effort
  }
}

export function onSound(handler: (sound: string) => void) {
  return api.playSound(handler);
}

// ---------- profile ----------
export type Profile = { name: string; photo: string | null; hasPassword: boolean };

export const loadProfile = () => api.getProfile();
export const unlockProfile = (password: string) => api.unlockProfile(password);
export const saveProfile = (update: {
  name: string;
  photo: string | null;
  currentPassword: string;
  newPassword: string;
}) => api.saveProfile(update);

// ---------- recovery ----------
export const recoverHistory = () => api.history();
export const loadRevision = (revision: number) => api.loadRevision(revision) as Promise<Workspace>;

export function openDataFolder() {
  return api.openDataFolder();
}

export { api };
