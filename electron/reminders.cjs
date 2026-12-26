// Reminder engine — checks the workspace every few seconds and fires native
// Windows notifications for due tasks (offsets × repeats), with dedupe log.
const fs = require("fs");
const path = require("path");

const WINDOW_SECONDS = 120;

// Offset (minutes) of a IANA zone at a given instant, via Intl.
function zoneOffsetMinutes(zone, utcSeconds) {
  try {
    const dtf = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    const parts = {};
    for (const part of dtf.formatToParts(new Date(utcSeconds * 1000)))
      parts[part.type] = part.value;
    const asUTC =
      Date.UTC(
        Number(parts.year),
        Number(parts.month) - 1,
        Number(parts.day),
        Number(parts.hour) % 24,
        Number(parts.minute),
        Number(parts.second),
      ) / 1000;
    return (asUTC - utcSeconds) / 60;
  } catch {
    return 210; // fallback: UTC+03:30
  }
}

// Wall-clock date/time inside `zone` → UTC epoch seconds (two-pass for DST edges).
function wallToEpoch(zone, day, time) {
  const guess = Date.parse(`${day}T${time}:00Z`) / 1000;
  if (!Number.isFinite(guess)) return NaN;
  const first = guess - zoneOffsetMinutes(zone, guess) * 60;
  return guess - zoneOffsetMinutes(zone, first) * 60;
}

// minutes offsets × repeats, matching the task's due date/time in its zone.
function reminderTicks(document, nowSeconds) {
  const items = [];
  const tasks = Array.isArray(document?.tasks) ? document.tasks : [];
  const projects = Array.isArray(document?.projects) ? document.projects : [];
  const zone = document?.settings?.timeZone || "Asia/Tehran";
  for (const task of tasks) {
    if (task.done || task.deletedAt) continue;
    const project = projects.find((p) => p.id === task.projectId);
    if (!project || project.deletedAt || project.status === "archived") continue;
    const reminder =
      task.reminder && task.reminder.enabled !== undefined
        ? task.reminder
        : document?.settings?.reminder;
    if (!reminder || reminder.enabled !== true) continue;
    const day = typeof task.dueDate === "string" ? task.dueDate : "";
    const time = typeof task.dueTime === "string" && task.dueTime ? task.dueTime : "09:00";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(time)) continue;
    const due = wallToEpoch(zone, day, time);
    if (!Number.isFinite(due)) continue;
    const repeats = Math.min(Math.max(Number(reminder.repeats) || 1, 1), 20);
    const interval = Math.min(Math.max(Number(reminder.interval) || 15, 1), 10080) * 60;
    const offsets = Array.isArray(reminder.offsets) ? reminder.offsets.slice(0, 20) : [];
    for (const raw of offsets) {
      const offset = Number(raw);
      if (!Number.isFinite(offset) || offset < 0 || offset > 525600) continue;
      for (let i = 0; i < repeats; i++) {
        const scheduled = due - offset * 60 + i * interval;
        if (scheduled <= nowSeconds && scheduled > nowSeconds - WINDOW_SECONDS)
          items.push({
            key: `${task.id}:${day}:${time}:${offset}:${i}`,
            title: String(task.title || "صدرالون"),
            body: `${project.name || "صدرالون"} · ${day} ${time}`,
            sound: reminder.sound || "chime",
          });
      }
    }
  }
  return items;
}

class ReminderLog {
  constructor(directory) {
    this.file = path.join(directory, "notification-log.json");
    this.map = fs.existsSync(this.file) ? readMap(this.file) : {};
  }
  seen(key) {
    return this.map[key] !== undefined;
  }
  mark(key, when) {
    this.map[key] = when;
    const entries = Object.entries(this.map);
    if (entries.length > 4000) {
      entries.sort((a, b) => a[1] - b[1]);
      this.map = Object.fromEntries(entries.slice(-2000));
    }
    try {
      fs.writeFileSync(this.file, JSON.stringify(this.map));
    } catch {
      // dedupe persistence is best-effort
    }
  }
}

function readMap(file) {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

module.exports = { reminderTicks, ReminderLog, zoneOffsetMinutes, wallToEpoch };
