// Sadralon domain model — pure logic, no UI or platform dependencies.

export type Language = "fa" | "en";
export type Theme = "dark" | "light" | "system";
export type Priority = "high" | "medium" | "low";
export type Kind = "task" | "event" | "appointment" | "occasion";
export type TaskType = "feature" | "bug" | "idea" | "maintenance";
export type Repeat = "none" | "daily" | "weekly" | "monthly" | "yearly";
export type ProjectStatus = "active" | "pending" | "finished" | "archived";
export type Sound = "chime" | "bell" | "soft" | "none";

export type Reminder = {
  enabled: boolean;
  offsets: number[];
  repeats: number;
  interval: number;
  sound: Sound;
};

export type Subtask = {
  id: string;
  title: string;
  done: boolean;
  dueDate?: string;
  notes?: string;
};

export type Task = {
  id: string;
  projectId: string;
  title: string;
  notes: string;
  subtasks: Subtask[];
  tags: string[];
  priority: Priority;
  kind: Kind;
  type: TaskType;
  dueDate: string;
  dueTime: string;
  endTime: string;
  repeat: Repeat;
  reminder: Reminder | null;
  done: boolean;
  completedAt: string;
  order: number;
  createdAt: string;
  deletedAt: string;
};

export type Project = {
  id: string;
  name: string;
  description: string;
  emoji: string;
  color: string;
  status: ProjectStatus;
  pendingReason: string;
  pinned: boolean;
  order: number;
  createdAt: string;
  deletedAt: string;
};

export type Template = {
  id: string;
  name: string;
  description: string;
  emoji: string;
  color: string;
  tasks: {
    title: string;
    notes: string;
    priority: Priority;
    kind: Kind;
    type: TaskType;
  }[];
};

export type Settings = {
  language: Language;
  theme: Theme;
  country: string;
  timeZone: string;
  calendar: "auto" | "persian" | "gregory";
  fontFa: string;
  fontEn: string;
  showUsage: boolean;
  reminder: Reminder;
  closeToTray: boolean;
  weekStart: "auto" | "saturday" | "sunday" | "monday";
};

export type Workspace = {
  schema: 1;
  projects: Project[];
  tasks: Task[];
  templates: Template[];
  settings: Settings;
  focusMinutes: number;
  updatedAt: string;
};

export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

export const defaultReminder: Reminder = {
  enabled: true,
  offsets: [0, 60],
  repeats: 1,
  interval: 15,
  sound: "chime",
};

export const defaults: Settings = {
  language: "fa",
  theme: "dark",
  country: "IR",
  timeZone: "Asia/Tehran",
  calendar: "auto",
  fontFa: "Vazirmatn",
  fontEn: "Inter",
  showUsage: true,
  reminder: defaultReminder,
  closeToTray: true,
  weekStart: "auto",
};

export const countries = [
  { code: "IR", fa: "ایران", en: "Iran", zone: "Asia/Tehran" },
  { code: "AF", fa: "افغانستان", en: "Afghanistan", zone: "Asia/Kabul" },
  { code: "AE", fa: "امارات", en: "United Arab Emirates", zone: "Asia/Dubai" },
  { code: "TR", fa: "ترکیه", en: "Türkiye", zone: "Europe/Istanbul" },
  { code: "SA", fa: "عربستان", en: "Saudi Arabia", zone: "Asia/Riyadh" },
  { code: "IQ", fa: "عراق", en: "Iraq", zone: "Asia/Baghdad" },
  { code: "US", fa: "آمریکا", en: "United States", zone: "America/New_York" },
  { code: "GB", fa: "بریتانیا", en: "United Kingdom", zone: "Europe/London" },
  { code: "DE", fa: "آلمان", en: "Germany", zone: "Europe/Berlin" },
  { code: "CA", fa: "کانادا", en: "Canada", zone: "America/Toronto" },
  { code: "AU", fa: "استرالیا", en: "Australia", zone: "Australia/Sydney" },
];

export const projectColors = [
  "#1e6b52",
  "#cdb17d",
  "#3f7fa6",
  "#b05c46",
  "#7d5ba6",
  "#4e8a3c",
  "#a6864e",
  "#5f6d7a",
];

export function blank(): Workspace {
  return {
    schema: 1,
    projects: [],
    tasks: [],
    templates: [],
    settings: structuredClone(defaults),
    focusMinutes: 0,
    updatedAt: new Date().toISOString(),
  };
}

// ---------- dates ----------
export function dateKey(date = new Date(), zone = "Asia/Tehran"): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  return parts; // en-CA yields YYYY-MM-DD
}

export function addDays(day: string, days: number): string {
  const date = new Date(day + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export type CalendarSystem = "persian" | "gregory";

export function activeCalendar(language: Language, calendar: Settings["calendar"]): CalendarSystem {
  if (calendar !== "auto") return calendar;
  return language === "fa" ? "persian" : "gregory";
}

type CalendarParts = { year: number; month: number; day: number; weekday: number };

function partsOf(day: string, calendar: CalendarSystem): CalendarParts {
  const formatter = new Intl.DateTimeFormat("en-US-u-nu-latn", {
    calendar,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    weekday: "short",
    timeZone: "UTC",
  });
  const fields: Record<string, string> = {};
  for (const part of formatter.formatToParts(new Date(day + "T12:00:00Z")))
    fields[part.type] = part.value;
  const weekdayIndex = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(
    fields.weekday,
  );
  return {
    year: Number(fields.year),
    month: Number(fields.month),
    day: Number(fields.day),
    weekday: weekdayIndex < 0 ? 0 : weekdayIndex,
  };
}

export function calendarParts(day: string, calendar: CalendarSystem) {
  const { year, month, day: d } = partsOf(day, calendar);
  return { year, month, day: d };
}

// Weeks (arrays of ISO days) covering the month that contains `cursor`.
export function monthGrid(
  cursor: string,
  calendar: CalendarSystem,
  weekStart: Settings["weekStart"],
  language: Language,
): { weeks: string[][]; title: string; month: number; year: number } {
  const start = weekStart === "auto" ? (language === "fa" ? "saturday" : "monday") : weekStart;
  const startOffset = start === "saturday" ? 6 : start === "sunday" ? 0 : 1; // index within Sunday-first week
  // Walk back to day 1 of the month.
  let day = cursor;
  for (let guard = 0; guard < 40 && partsOf(day, calendar).day > 1; guard++)
    day = addDays(day, -1);
  const month = partsOf(day, calendar).month;
  const year = partsOf(day, calendar).year;
  // Pad before the first day.
  const firstWeekday = partsOf(day, calendar).weekday; // 0 = Sunday
  const lead = (firstWeekday + 7 - startOffset) % 7;
  const cells: string[] = [];
  for (let i = lead; i > 0; i--) cells.push(addDays(day, -i));
  // Fill the month, then trailing padding to complete the last week.
  let cursorDay = day;
  for (let guard = 0; guard < 62; guard++) {
    const parts = partsOf(cursorDay, calendar);
    if (parts.month !== month) break;
    cells.push(cursorDay);
    cursorDay = addDays(cursorDay, 1);
  }
  while (cells.length % 7 !== 0) {
    cells.push(cursorDay);
    cursorDay = addDays(cursorDay, 1);
  }
  const weeks: string[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const title = new Intl.DateTimeFormat(language === "fa" ? "fa-IR" : "en-US", {
    calendar,
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(cursor + "T12:00:00Z"));
  return { weeks, title, month, year };
}

export function formatDay(day: string, s: Settings, long = false): string {
  if (!day) return "";
  const calendar = activeCalendar(s.language, s.calendar);
  return new Intl.DateTimeFormat(s.language === "fa" ? "fa-IR" : "en-US", {
    calendar,
    timeZone: "UTC",
    weekday: long ? "long" : undefined,
    year: "numeric",
    month: long ? "long" : "short",
    day: "numeric",
  }).format(new Date(day + "T12:00:00Z"));
}

export function weekdayNames(language: Language, weekStart: Settings["weekStart"]): string[] {
  const start = weekStart === "auto" ? (language === "fa" ? "saturday" : "monday") : weekStart;
  const index = start === "saturday" ? 6 : start === "sunday" ? 0 : 1;
  const formatter = new Intl.DateTimeFormat(language === "fa" ? "fa-IR" : "en-US", {
    weekday: "short",
    timeZone: "UTC",
  });
  const names = [0, 1, 2, 3, 4, 5, 6].map((weekday) =>
    formatter.format(new Date(Date.UTC(2025, 11, 7 + weekday))), // 2025-12-07 is a Sunday
  );
  return [...names.slice(index), ...names.slice(0, index)];
}

// ---------- queries ----------
export function visibleProjects(w: Workspace): Project[] {
  return w.projects
    .filter((p) => !p.deletedAt && p.status !== "archived")
    .sort((a, b) => a.order - b.order);
}

export function activeTasks(w: Workspace, projectId?: string): Task[] {
  return w.tasks.filter(
    (t) =>
      !t.deletedAt &&
      !w.projects.find((p) => p.id === t.projectId)?.deletedAt &&
      (!projectId || t.projectId === projectId),
  );
}

export function progress(tasks: Task[]): { done: number; total: number; percent: number } {
  let done = 0;
  let total = 0;
  for (const task of tasks) {
    if (task.subtasks.length) {
      total += task.subtasks.length;
      done += task.subtasks.filter((sub) => sub.done).length;
    } else {
      total += 1;
      if (task.done) done += 1;
    }
  }
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}

export function dueGroup(task: Task, today: string): "late" | "today" | "week" | "later" | "undated" {
  if (!task.dueDate) return "undated";
  if (task.dueDate < today) return "late";
  if (task.dueDate === today) return "today";
  if (task.dueDate <= addDays(today, 7)) return "week";
  return "later";
}

// ---------- mutations ----------
function nextOrder(tasks: Task[]): number {
  return tasks.reduce((max, t) => Math.max(max, t.order + 1), 0);
}

export function newProject(name: string, extra: Partial<Project> = {}): Project {
  return {
    id: uid(),
    name,
    description: "",
    emoji: "📁",
    color: projectColors[0],
    status: "active",
    pendingReason: "",
    pinned: false,
    order: 0,
    createdAt: new Date().toISOString(),
    deletedAt: "",
    ...extra,
  };
}

export function newTask(projectId: string, extra: Partial<Task> = {}): Task {
  return {
    id: uid(),
    projectId,
    title: "",
    notes: "",
    subtasks: [],
    tags: [],
    priority: "medium",
    kind: "task",
    type: "feature",
    dueDate: "",
    dueTime: "",
    endTime: "",
    repeat: "none",
    reminder: null,
    done: false,
    completedAt: "",
    order: 0,
    createdAt: new Date().toISOString(),
    deletedAt: "",
    ...extra,
  };
}

function advance(day: string, repeat: Repeat): string {
  if (!day) return "";
  const date = new Date(day + "T12:00:00Z");
  if (repeat === "daily") date.setUTCDate(date.getUTCDate() + 1);
  if (repeat === "weekly") date.setUTCDate(date.getUTCDate() + 7);
  if (repeat === "monthly") date.setUTCMonth(date.getUTCMonth() + 1);
  if (repeat === "yearly") date.setUTCFullYear(date.getUTCFullYear() + 1);
  return date.toISOString().slice(0, 10);
}

/** Toggle a task; recurring tasks spawn their next occurrence. */
export function toggleTask(w: Workspace, id: string): Workspace {
  const next = structuredClone(w);
  const task = next.tasks.find((t) => t.id === id);
  if (!task) return next;
  task.done = !task.done;
  task.completedAt = task.done ? new Date().toISOString() : "";
  if (task.done && task.repeat !== "none" && task.dueDate) {
    const clone = structuredClone(task);
    clone.id = uid();
    clone.done = false;
    clone.completedAt = "";
    clone.createdAt = new Date().toISOString();
    clone.dueDate = advance(task.dueDate, task.repeat);
    clone.subtasks = clone.subtasks.map((sub) => ({ ...sub, id: uid(), done: false }));
    clone.order = nextOrder(next.tasks);
    next.tasks.push(clone);
  }
  finishProjectIfComplete(next, task.projectId);
  return next;
}

export function finishProjectIfComplete(w: Workspace, projectId: string) {
  const project = w.projects.find((p) => p.id === projectId);
  if (!project || project.status !== "active") return;
  const tasks = activeTasks(w, projectId);
  if (tasks.length && tasks.every((t) => t.done)) project.status = "finished";
}

export function saveTemplate(w: Workspace, project: Project, name: string): Workspace {
  const next = structuredClone(w);
  const tasks = activeTasks(w, project.id).map((t) => ({
    title: t.title,
    notes: t.notes,
    priority: t.priority,
    kind: t.kind,
    type: t.type,
  }));
  next.templates.push({
    id: uid(),
    name,
    description: project.description,
    emoji: project.emoji,
    color: project.color,
    tasks,
  });
  return next;
}

export function useTemplate(w: Workspace, template: Template, name: string): Workspace {
  const next = structuredClone(w);
  const project = newProject(name, {
    description: template.description,
    emoji: template.emoji,
    color: template.color,
    order: next.projects.filter((p) => !p.deletedAt).length,
  });
  next.projects.push(project);
  template.tasks.forEach((item, index) =>
    next.tasks.push(
      newTask(project.id, {
        ...item,
        order: index,
        reminder: null,
        tags: [],
        subtasks: [],
      }),
    ),
  );
  return next;
}

// ---------- import validation ----------
export function parseWorkspace(value: unknown): Workspace {
  const raw = (value ?? {}) as Partial<Workspace>;
  if (raw.schema !== 1) throw new Error("Invalid Sadralon backup");
  if (!Array.isArray(raw.projects) || !Array.isArray(raw.tasks))
    throw new Error("Invalid Sadralon backup");
  const settings = { ...structuredClone(defaults), ...(raw.settings || {}) };
  if (!["fa", "en"].includes(settings.language)) throw new Error("Invalid settings");
  return {
    schema: 1,
    projects: raw.projects,
    tasks: raw.tasks,
    templates: Array.isArray(raw.templates) ? raw.templates : [],
    settings,
    focusMinutes: Number.isFinite(raw.focusMinutes) ? Number(raw.focusMinutes) : 0,
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}

// ---------- exports ----------
export function markdown(w: Workspace, project: Project): string {
  const tasks = activeTasks(w, project.id);
  const lines = [`# ${project.emoji} ${project.name}`, ""];
  if (project.description) lines.push(project.description, "");
  for (const task of [...tasks].sort((a, b) => Number(a.done) - Number(b.done))) {
    lines.push(
      `- [${task.done ? "x" : " "}] ${task.title}${task.dueDate ? ` (📅 ${task.dueDate}${task.dueTime ? " " + task.dueTime : ""})` : ""}`,
    );
    for (const sub of task.subtasks)
      lines.push(`  - [${sub.done ? "x" : " "}] ${sub.title}`);
    if (task.notes) lines.push(`  > ${task.notes}`);
  }
  return lines.join("\n");
}

export function csv(w: Workspace, tasks: Task[]): string {
  const cell = (value: string) =>
    '"' + (/^[=+@-]/.test(value) ? "'" : "") + value.replace(/"/g, '""') + '"';
  const lines = [
    ["Project", "Task", "Status", "Priority", "Kind", "Due date", "Time", "Notes"]
      .map(cell)
      .join(","),
    ...tasks.map((task) =>
      [
        w.projects.find((p) => p.id === task.projectId)?.name || "",
        task.title,
        task.done ? "Done" : "Pending",
        task.priority,
        task.kind,
        task.dueDate,
        task.dueTime,
        task.notes,
      ]
        .map(cell)
        .join(","),
    ),
  ];
  return "\ufeff" + lines.join("\r\n");
}

// ---------- demo workspace (دفتر اهواز flavour) ----------
export function demo(language: Language): Workspace {
  const w = blank();
  w.settings.language = language;
  const today = dateKey();
  const make = (emoji: string, name: string, description: string, color: string, order: number) =>
    newProject(name, { emoji, description, color, order });
  const projects = [
    make("🏦", language === "fa" ? "پیگیری وام‌ها" : "Loan follow-ups",
      language === "fa" ? "پیگیری پرونده‌های در جریان" : "Track open loan files", "#1e6b52", 0),
    make("📋", language === "fa" ? "کارهای روزانهٔ دفتر" : "Daily office routine",
      language === "fa" ? "کارهای تکراری هر روز" : "Recurring everyday work", "#cdb17d", 1),
    make("📊", language === "fa" ? "گزارش ماهانه" : "Monthly report",
      language === "fa" ? "تهیهٔ گزارش‌های دوره‌ای" : "Prepare periodic reports", "#3f7fa6", 2),
    make("🤝", language === "fa" ? "جلسات و قرارها" : "Meetings",
      language === "fa" ? "قرارهای مشتریان و همکاران" : "Client and team appointments", "#b05c46", 3),
  ];
  w.projects.push(...projects);
  const t = (
    projectId: string,
    title: string,
    extra: Partial<Task> = {},
    index = 0,
  ) => w.tasks.push(newTask(projectId, { title, order: index, ...extra }));
  const [loans, routine, report, meetings] = projects.map((p) => p.id);
  t(loans, language === "fa" ? "تماس با مشتری پروندهٔ ۱۴۲" : "Call client file 142",
    { dueDate: today, dueTime: "10:00", priority: "high", type: "feature", tags: ["پیگیری"] }, 0);
  t(loans, language === "fa" ? "تکمیل مدارک ضمانت" : "Collect guarantee documents",
    { dueDate: addDays(today, 2), dueTime: "12:00", priority: "medium", tags: ["مدارک"] }, 1);
  t(loans, language === "fa" ? "ثبت درخواست جدید" : "Register new application",
    { dueDate: addDays(today, -1), dueTime: "09:30", priority: "high", type: "bug", tags: ["فوری"] }, 2);
  t(routine, language === "fa" ? "بازکردن صندوق و کنترل موجودی" : "Open safe & check cash",
    { dueDate: today, dueTime: "08:30", repeat: "daily", priority: "medium", type: "maintenance" }, 0);
  t(routine, language === "fa" ? "پاسخ به نامه‌ها" : "Answer correspondence",
    { dueDate: today, dueTime: "14:00", repeat: "daily", type: "maintenance" }, 1);
  t(routine, language === "fa" ? "بایگانی پرونده‌های امروز" : "Archive today's files",
    { dueDate: today, dueTime: "17:00", repeat: "daily", type: "maintenance" }, 2);
  t(report, language === "fa" ? "جمع‌آوری آمار ماه" : "Collect monthly numbers",
    { dueDate: addDays(today, 5), dueTime: "11:00", priority: "medium" }, 0);
  t(report, language === "fa" ? "نوشتن خلاصهٔ مدیریتی" : "Write management summary",
    { dueDate: addDays(today, 7), dueTime: "16:00", priority: "low" }, 1);
  t(meetings, language === "fa" ? "جلسه با حسابدار" : "Meeting with the accountant",
    { kind: "appointment", dueDate: addDays(today, 1), dueTime: "15:00", endTime: "16:00", reminder: { enabled: true, offsets: [60], repeats: 1, interval: 15, sound: "bell" } }, 0);
  t(meetings, language === "fa" ? "قرار مشتری — پروندهٔ ۹۸" : "Client meeting — file 98",
    { kind: "appointment", dueDate: addDays(today, 3), dueTime: "10:30", priority: "high" }, 1);
  return w;
}
