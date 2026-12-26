// Sadralon local store — the entire workspace lives on this computer.
// document.json (atomic writes) + revision history + daily backups.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const HISTORY_LIMIT = 100;
const SCHEMA = 1;
const pbkdf2 = (password, salt) =>
  new Promise((resolve, reject) =>
    crypto.pbkdf2(password, salt, 600000, 32, "sha256", (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  );

function atomicWrite(file, content) {
  const temporary = file + ".tmp";
  fs.writeFileSync(temporary, content);
  fs.renameSync(temporary, file);
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

class Store {
  constructor(directory) {
    this.directory = directory;
    fs.mkdirSync(directory, { recursive: true });
    fs.mkdirSync(path.join(directory, "history"), { recursive: true });
    fs.mkdirSync(path.join(directory, "backups"), { recursive: true });
    this.meta = readJson(path.join(directory, "document.json"), null);
    // No app password → the workspace opens right away.
    this.unlocked = !this.defaultProfile().credential;
  }

  defaultProfile() {
    const file = path.join(this.directory, "profile.json");
    let profile = readJson(file, null);
    if (!profile) {
      // Default display name for this installation (دفتر اهواز).
      profile = { name: "خانم زنگنه — دفتر اهواز", photo: null, credential: null };
      atomicWrite(file, JSON.stringify(profile));
    }
    return profile;
  }

  validate(document) {
    if (!document || document.schema !== SCHEMA) throw new Error("Unsupported backup schema");
    if (!Array.isArray(document.projects) || !Array.isArray(document.tasks))
      throw new Error("Missing projects or tasks");
    if (document.projects.length > 10000 || document.tasks.length > 100000)
      throw new Error("Workspace limit exceeded");
    const ids = new Set();
    for (const project of document.projects) {
      if (!project.id || ids.has(project.id) || !String(project.name || "").trim())
        throw new Error("Invalid or duplicate project");
      ids.add(project.id);
    }
    for (const task of document.tasks) {
      if (!task.id || ids.has(task.id) || !String(task.title || "").trim())
        throw new Error("Invalid or duplicate task");
      ids.add(task.id);
      if (!document.projects.some((p) => p.id === task.projectId))
        throw new Error("Task refers to missing project");
    }
    if (Buffer.byteLength(JSON.stringify(document), "utf8") > 32 * 1024 * 1024)
      throw new Error("Backup larger than 32 MB");
  }

  snapshot() {
    const meta = this.meta;
    return {
      revision: meta ? meta.revision : 0,
      document: meta ? meta.document : null,
      directory: this.directory,
    };
  }

  peekSettings() {
    return this.meta && this.meta.document ? this.meta.document.settings : null;
  }

  load() {
    if (!this.unlocked) throw new Error("locked");
    return this.snapshot();
  }

  write(document, expectedRevision) {
    if (!this.unlocked) throw new Error("locked");
    this.validate(document);
    const current = this.meta ? this.meta.revision : 0;
    if (current !== expectedRevision)
      throw new Error("Workspace changed. Restart to reload before saving.");
    if (this.meta) {
      atomicWrite(
        path.join(this.directory, "history", `rev-${current}.json`),
        JSON.stringify({ revision: current, document: this.meta.document, savedAt: this.meta.updatedAt }),
      );
    }
    const next = current + 1;
    const updatedAt = new Date().toISOString();
    const payload = { revision: next, document, updatedAt };
    atomicWrite(path.join(this.directory, "document.json"), JSON.stringify(payload));
    this.meta = payload;
    const backup = path.join(this.directory, "backups", `workspace-${updatedAt.slice(0, 10)}.json`);
    try {
      if (!fs.existsSync(backup)) atomicWrite(backup, JSON.stringify(document, null, 2));
    } catch {
      // daily backup is best-effort
    }
    const revisions = fs
      .readdirSync(path.join(this.directory, "history"))
      .map((name) => Number(name.replace(/^rev-|\.json$/g, "")))
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
    while (revisions.length > HISTORY_LIMIT) {
      const victim = revisions.shift();
      if (victim !== undefined)
        fs.rmSync(path.join(this.directory, "history", `rev-${victim}.json`), { force: true });
    }
    return next;
  }

  history() {
    if (!this.unlocked) throw new Error("locked");
    const entries = [];
    for (const name of fs.readdirSync(path.join(this.directory, "history"))) {
      const revision = Number(name.replace(/^rev-|\.json$/g, ""));
      if (!Number.isFinite(revision)) continue;
      const meta = readJson(path.join(this.directory, "history", name), null);
      if (meta) entries.push({ revision, date: meta.savedAt || "" });
    }
    return entries.sort((a, b) => b.revision - a.revision).slice(0, 20);
  }

  loadRevision(revision) {
    if (!this.unlocked) throw new Error("locked");
    const meta = readJson(path.join(this.directory, "history", `rev-${revision}.json`), null);
    if (!meta) throw new Error("Revision not found");
    return meta.document;
  }

  profile() {
    const saved = this.defaultProfile();
    if (saved.credential && !this.unlocked) return null; // locked
    return {
      name: saved.name || "",
      photo: saved.photo || null,
      hasPassword: !!saved.credential,
    };
  }

  async unlock(password) {
    const saved = this.defaultProfile();
    if (saved.credential) {
      const digest = await pbkdf2(password, Buffer.from(saved.credential.salt));
      const known = Buffer.from(saved.credential.digest);
      if (
        digest.length !== known.length ||
        !crypto.timingSafeEqual(digest, known)
      )
        throw new Error("wrong_password");
    }
    this.unlocked = true;
    return this.profile();
  }

  async saveProfile(update) {
    if (!this.unlocked) throw new Error("locked");
    const saved = this.defaultProfile();
    let credential = saved.credential;
    const name = String(update.name || "").trim();
    if (name.length > 100) throw new Error("Invalid profile name");
    if (update.photo && !/^data:image\/jpeg;base64,/.test(update.photo))
      throw new Error("Invalid profile photo");
    if (update.photo && update.photo.length > 150000)
      throw new Error("Invalid profile photo");
    if (update.newPassword) {
      if (saved.credential) {
        const digest = await pbkdf2(update.currentPassword || "", Buffer.from(saved.credential.salt));
        const known = Buffer.from(saved.credential.digest);
        if (digest.length !== known.length || !crypto.timingSafeEqual(digest, known))
          throw new Error("wrong_password");
      }
      const salt = crypto.randomBytes(16);
      const digest = await pbkdf2(update.newPassword, salt);
      credential = { salt: Array.from(salt), digest: Array.from(digest) };
    }
    const next = { name, photo: update.photo || null, credential };
    atomicWrite(path.join(this.directory, "profile.json"), JSON.stringify(next));
    return { name, photo: next.photo, hasPassword: !!credential };
  }
}

module.exports = { Store };
