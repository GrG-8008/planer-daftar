import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCheck,
  Clock,
  Copy,
  Download,
  Flag,
  Hourglass,
  Layers,
  Moon,
  Pencil,
  Pin,
  Play,
  Plus,
  Pause,
  RotateCcw,
  Search,
  Settings as SettingsIcon,
  Sun,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import type { Task, Workspace } from "./domain";
import * as D from "./domain";
import { formatDay } from "./domain";
import {
  CalendarGrid,
  CheckBox,
  Field,
  IconButton,
  Modal,
  Progress,
  Segments,
} from "./components";
import type { LucideIcon } from "lucide-react";
import { ProjectEditor, TaskEditor } from "./editors";
import { SettingsPanel } from "./SettingsPanel";
import { ProfileAvatar } from "./Profile";
import type { Profile } from "./storage";
import * as storage from "./storage";
import { translator } from "./i18n";

type Dialog =
  | { type: "project"; project?: D.Project }
  | { type: "task"; task?: D.Task; project?: string; date?: string }
  | { type: "settings" }
  | { type: "bin" }
  | { type: "templates" }
  | { type: "search" }
  | { type: "templateName"; project: D.Project };

type View = "projects" | "tasks" | "calendar" | "statistics";
const typeIcon = { feature: "🎯", bug: "⚠️", idea: "💡", maintenance: "🔧" };
let saveCounter = 0;

export default function App({
  profile,
  onProfileChange,
}: {
  profile: Profile;
  onProfileChange: (profile: Profile) => void;
}) {
  const [w, setW] = useState<Workspace | null>(null);
  const [loadError, setLoadError] = useState("");
  const [view, setView] = useState<View>("projects");
  const [layout, setLayout] = useState("cards");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("order");
  const [taskSort, setTaskSort] = useState("date");
  const [projectId, setProjectId] = useState<string | null>(null);
  const [taskFilter, setTaskFilter] = useState("all");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState("");
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [saveError, setSaveError] = useState("");
  const [confirmState, setConfirm] = useState<{ text: string; action: () => void } | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selecting, setSelecting] = useState(false);
  const [calendarDay, setCalendarDay] = useState(D.dateKey());
  const [calendarCursor, setCalendarCursor] = useState(D.dateKey());
  const [query, setQuery] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [clock, setClock] = useState(new Date());
  const [focusSeconds, setFocusSeconds] = useState(25 * 60);
  const [focusing, setFocusing] = useState(false);
  const [showFocus, setShowFocus] = useState(false);
  const focusEnd = useRef<number | null>(null);
  const history = useRef<Workspace[]>([]);
  const stateRef = useRef(w);
  stateRef.current = w;
  const t = translator(w?.settings.language || "fa");
  const [welcomeBefore, welcomeAfter] = t("welcomeProfile").split("{name}");
  const fa = w?.settings.language !== "en";

  const toast = useCallback((message: string) => setNotice(message), []);
  const replace = useCallback((next: Workspace) => {
    setW((previous) => {
      if (previous) {
        history.current.push(structuredClone(previous));
        if (history.current.length > 30) history.current.shift();
      }
      return { ...next, updatedAt: new Date().toISOString() };
    });
  }, []);
  const mutate = (fn: (next: Workspace) => void) => {
    const next = structuredClone(stateRef.current!);
    fn(next);
    replace(next);
  };
  const confirm = (text: string, action: () => void) => setConfirm({ text, action });

  const initialize = useCallback(() => {
    setLoadError("");
    void storage
      .load()
      .then(setW)
      .catch((error) => setLoadError(String(error)));
  }, []);
  useEffect(initialize, [initialize]);

  // persistence
  useEffect(() => {
    if (!w) return;
    const counter = ++saveCounter;
    setSaveState("saving");
    void storage
      .persist(w)
      .then(() => {
        if (counter === saveCounter) {
          setSaveState("saved");
          setSaveError("");
        }
      })
      .catch((error) => {
        setSaveState("error");
        setSaveError(String(error));
      });
  }, [w]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // language, fonts, theme
  useEffect(() => {
    if (!w) return;
    document.documentElement.lang = w.settings.language;
    document.documentElement.dir = fa ? "rtl" : "ltr";
    localStorage.setItem("sadralon-language", w.settings.language);
    document.documentElement.style.setProperty(
      "--app-font",
      `'${fa ? w.settings.fontFa : w.settings.fontEn} Variable'`,
    );
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () =>
      (document.documentElement.dataset.theme =
        w.settings.theme === "system" ? (media.matches ? "dark" : "light") : w.settings.theme);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [w, fa]);

  // reminder sounds pushed from the backend
  useEffect(() => storage.onSound((sound) => storage.playSound(sound)), []);

  const undo = () => {
    const previous = history.current.pop();
    if (previous) {
      setW(previous);
      toast(t("undo"));
    }
  };

  function newTask(date?: string) {
    if (!stateRef.current) return;
    const projects = D.visibleProjects(stateRef.current);
    if (!projects.length) {
      if (date) {
        const project = D.newProject(fa ? "روزمره" : "Everyday");
        mutate((next) => next.projects.push(project));
        setDialog({ type: "task", project: project.id, date });
      } else {
        setDialog({ type: "project" });
      }
      return;
    }
    setDialog({ type: "task", project: projectId || projects[0].id, date });
  }

  function deleteProject(project: D.Project) {
    confirm(t("confirmDelete"), () => {
      mutate((next) => {
        next.projects.find((item) => item.id === project.id)!.deletedAt = new Date().toISOString();
      });
      if (projectId === project.id) setProjectId(null);
      toast(t("deleted"));
    });
  }
  function deleteTask(task: Task) {
    mutate((next) => {
      next.tasks.find((item) => item.id === task.id)!.deletedAt = new Date().toISOString();
    });
    toast(t("deleted"));
  }

  // keyboard shortcuts
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const input = (event.target as HTMLElement)?.closest("input,textarea,select");
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setDialog({ type: "search" });
      }
      if ((event.ctrlKey || event.metaKey) && event.key === ",") {
        event.preventDefault();
        setDialog({ type: "settings" });
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "n") {
        event.preventDefault();
        newTask();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && !input) {
        event.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, projectId]);

  // focus timer
  useEffect(() => {
    if (!focusing || !focusEnd.current) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((focusEnd.current! - Date.now()) / 1000));
      setFocusSeconds(remaining);
      if (!remaining) {
        setFocusing(false);
        focusEnd.current = null;
        mutate((next) => (next.focusMinutes += 25));
        void storage.notify(t("brand"), t("focusDone"), w?.settings.reminder.sound);
        toast(t("focusDone"));
      }
    }, 500);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusing]);

  if (!w)
    return (
      <main className="loading-screen">
        <img className="loading-logo" src="./logo.png" alt="" />
        <h1>{t("brand")}</h1>
        <p>{loadError || t("loading")}</p>
        {loadError && (
          <button className="button primary" onClick={initialize}>
            {t("retry")}
          </button>
        )}
      </main>
    );

  const s = w.settings;
  const today = D.dateKey(clock, s.timeZone);
  const tasks = D.activeTasks(w);
  const project = w.projects.find((p) => p.id === projectId && !p.deletedAt);
  const summary = D.progress(tasks);
  const outstanding = tasks.filter((task) => !task.done);
  const late = outstanding.filter((task) => task.dueDate && task.dueDate < today);
  const weekDone = tasks.filter(
    (task) => task.done && task.completedAt && task.completedAt >= D.addDays(today, -7),
  );
  const locale = fa ? "fa-IR" : "en-US";
  const listedProjects = w.projects.filter((p) => !p.deletedAt);
  const projects = listedProjects.filter((p) => filter === "all" || p.status === filter);
  const tasksByProject = new Map(projects.map((p) => [p.id, [] as Task[]]));
  for (const task of w.tasks) {
    if (!task.deletedAt) tasksByProject.get(task.projectId)?.push(task);
  }
  const projectProgress = new Map(
    projects.map((p) => [p.id, D.progress(tasksByProject.get(p.id)!).percent]),
  );
  projects.sort((a, b) => {
    if (sort === "name") return a.name.localeCompare(b.name, locale);
    if (sort === "progress")
      return (
        projectProgress.get(b.id)! - projectProgress.get(a.id)! || a.order - b.order
      );
    return a.order - b.order;
  });

  const num = (value: number) => value.toLocaleString(locale);
  const orderTasks = (list: Task[]) =>
    [...list].sort(
      (a, b) =>
        Number(a.done) - Number(b.done) ||
        (taskSort === "name"
          ? a.title.localeCompare(b.title)
          : taskSort === "priority"
            ? ["high", "medium", "low"].indexOf(a.priority) -
              ["high", "medium", "low"].indexOf(b.priority)
            : taskSort === "order"
              ? a.order - b.order
              : (a.dueDate || "9999").localeCompare(b.dueDate || "9999") ||
                ["high", "medium", "low"].indexOf(a.priority) -
                  ["high", "medium", "low"].indexOf(b.priority)),
    );

  const openProject = (id: string) => {
    setProjectId(id);
    setView("projects");
    setSelected(new Set());
    setSelecting(false);
    setTaskFilter("all");
  };
  const go = (next: View) => {
    setView(next);
    setProjectId(null);
    setSelected(new Set());
    setSelecting(false);
  };

  async function exportMd(p: D.Project) {
    if (await storage.exportFile(D.markdown(w!, p), `${p.name}.md`, "md"))
      toast(t("exported"));
  }
  async function exportCsv() {
    if (await storage.exportFile(D.csv(w!, tasks), "sadralon-tasks.csv", "csv"))
      toast(t("exported"));
  }

  function taskRow(task: Task, showProject = false) {
    const owner = w!.projects.find((x) => x.id === task.projectId)!;
    return (
      <div key={task.id} className={"task-row-wrap " + (task.done ? "is-done" : "")}>
        <div className="task-row">
          <CheckBox
            checked={task.done}
            label={t("markDone") + " " + task.title}
            priority={task.priority}
            onChange={() => replace(D.toggleTask(w!, task.id))}
          />
          <button className="task-title" onClick={() => setDialog({ type: "task", task })}>
            <span>{task.title}</span>
            {task.notes && <small>{task.notes.slice(0, 90)}</small>}
          </button>
          <div className="task-badges">
            {task.subtasks.length > 0 && (
              <span className="badge subcount">
                {num(task.subtasks.filter((x) => x.done).length)}/{num(task.subtasks.length)}
              </span>
            )}
            {!task.done && task.repeat !== "none" && (
              <span className="repeat-badge" title={t(task.repeat)}>
                <RotateCcw size={14} />
              </span>
            )}
            {task.kind !== "task" && <span className="badge kind">{t(task.kind)}</span>}
            <span className={"badge type " + task.type}>
              {typeIcon[task.type]} {t(task.type)}
            </span>
            {task.dueDate && (
              <span
                className={
                  "badge date " +
                  (!task.done && task.dueDate < today
                    ? "overdue"
                    : task.dueDate === today
                      ? "due-today"
                      : "")
                }
              >
                {formatDay(task.dueDate, s)}
                {task.dueTime && " · " + task.dueTime}
              </span>
            )}
            {showProject && (
              <button className="badge project-badge" onClick={() => openProject(owner.id)}>
                {owner.emoji} {owner.name}
              </button>
            )}
            {!showProject && (
              <span className={"badge priority " + task.priority}>{t(task.priority)}</span>
            )}
          </div>
          <div className="task-actions">
            <IconButton label={t("editTask")} onClick={() => setDialog({ type: "task", task })}>
              <Pencil size={17} />
            </IconButton>
            <IconButton label={t("delete")} className="delete-task" onClick={() => deleteTask(task)}>
              <Trash2 size={17} />
            </IconButton>
          </div>
        </div>
        {task.subtasks.length > 0 && !showProject && (
          <div className="subtasks-list">
            {task.subtasks.map((sub) => (
              <div key={sub.id} className={"subtask-row " + (sub.done ? "is-done" : "")}>
                <CheckBox
                  checked={sub.done}
                  priority="low"
                  label={sub.title}
                  onChange={() =>
                    mutate((next) => {
                      const found = next.tasks
                        .find((x) => x.id === task.id)!
                        .subtasks.find((x) => x.id === sub.id)!;
                      found.done = !found.done;
                      if (found.done) D.finishProjectIfComplete(next, task.projectId);
                    })
                  }
                />
                <span>{sub.title}</span>
                {sub.notes && <small>{sub.notes}</small>}
                {sub.dueDate && <small>{formatDay(sub.dueDate, s)}</small>}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  function projectCard(p: D.Project) {
    const list = tasksByProject.get(p.id)!;
    const pending = p.status === "archived" ? [] : orderTasks(list.filter((x) => !x.done));
    const lateCount = pending.filter((x) => x.dueDate && x.dueDate < today).length;
    return (
      <article
        key={p.id}
        className={"project-card " + (p.status === "pending" ? "is-pending" : "")}
        style={{ "--project-color": p.color } as React.CSSProperties}
      >
        <div className="project-card-header">
          <span className="project-emoji">{p.emoji}</span>
          <div className="project-heading">
            <button onClick={() => openProject(p.id)}>{p.name}</button>
            <p title={p.description}>{p.description}</p>
          </div>
          <div className="project-actions">
            <IconButton
              label={t(p.pinned ? "unpin" : "pin")}
              className={p.pinned ? "pinned" : ""}
              ariaPressed={p.pinned}
              onClick={() =>
                mutate((next) => {
                  next.projects.find((x) => x.id === p.id)!.pinned = !p.pinned;
                })
              }
            >
              <Pin size={18} />
            </IconButton>
            <IconButton
              label={t("editProject")}
              onClick={() => setDialog({ type: "project", project: p })}
            >
              <Pencil size={18} />
            </IconButton>
            <IconButton
              label={t(p.status === "archived" ? "unarchive" : "archive")}
              onClick={() =>
                mutate((next) => {
                  const found = next.projects.find((x) => x.id === p.id)!;
                  found.status = found.status === "archived" ? "active" : "archived";
                })
              }
            >
              <Hourglass size={18} />
            </IconButton>
            <IconButton label={t("delete")} onClick={() => deleteProject(p)}>
              <Trash2 size={18} />
            </IconButton>
          </div>
        </div>
        <div className="project-progress">
          <Progress percent={projectProgress.get(p.id)!} />
        </div>
        <div className="project-meta">
          <span className="mono">
            {num(list.filter((x) => x.done).length)} / {num(list.length)} {t("done")}
          </span>
          <select
            className={"status-select " + p.status}
            value={p.status}
            aria-label={t("status") + " " + p.name}
            onChange={(event) =>
              mutate((next) => {
                next.projects.find((x) => x.id === p.id)!.status = event.target
                  .value as D.Project["status"];
              })
            }
          >
            {(["active", "pending", "finished", "archived"] as const).map((key) => (
              <option key={key} value={key}>
                {t(key)}
              </option>
            ))}
          </select>
          {lateCount > 0 && (
            <span className="badge overdue">
              {num(lateCount)} {t("late")}
            </span>
          )}
        </div>
        {layout === "cards" ? (
          <>
            {pending.length > 0 && (
              <div className="project-preview">
                {pending.slice(0, 3).map((task) => (
                  <div className="preview-task" key={task.id}>
                    <CheckBox
                      checked={false}
                      label={t("markDone") + " " + task.title}
                      priority={task.priority}
                      onChange={() => replace(D.toggleTask(w!, task.id))}
                    />
                    <button onClick={() => setDialog({ type: "task", task })}>{task.title}</button>
                    {task.dueDate && (
                      <time
                        className={
                          task.dueDate < today
                            ? "overdue"
                            : task.dueDate === today
                              ? "due-today"
                              : ""
                        }
                      >
                        {formatDay(task.dueDate, s)}
                      </time>
                    )}
                  </div>
                ))}
              </div>
            )}
            <button className="open-project" onClick={() => openProject(p.id)}>
              {t("open")}
              {fa ? <ArrowLeft size={16} /> : <ArrowRight size={16} />}
            </button>
          </>
        ) : (
          <div className="list-extra">
            <span>
              {p.status === "pending" ? (
                <>
                  <b>{t("pendingReason")}</b> {p.pendingReason}
                </>
              ) : (
                p.description
              )}
            </span>
          </div>
        )}
      </article>
    );
  }

  const calendarCounts: Record<string, { total: number; done: number; colors: string[] }> = {};
  for (const task of tasks) {
    if (!task.dueDate) continue;
    const item =
      calendarCounts[task.dueDate] ||
      (calendarCounts[task.dueDate] = { total: 0, done: 0, colors: [] });
    item.total++;
    if (task.done) item.done++;
    item.colors.push(w.projects.find((p) => p.id === task.projectId)?.color || "#1e6b52");
  }

  const searched = query.trim().toLocaleLowerCase();
  const searchTasks = tasks.filter((task) =>
    (task.title + " " + task.notes + " " + task.tags.join(" "))
      .toLocaleLowerCase()
      .includes(searched),
  );
  const searchProjects = w.projects.filter(
    (p) =>
      !p.deletedAt &&
      (p.name + " " + p.description).toLocaleLowerCase().includes(searched),
  );
  const deletedProjects = w.projects.filter((p) => p.deletedAt);
  const deletedTasks = w.tasks.filter(
    (task) =>
      task.deletedAt && !w.projects.find((p) => p.id === task.projectId)?.deletedAt,
  );
  const visibleTaskList = orderTasks(
    (project ? D.activeTasks(w, project.id) : tasks).filter((task) =>
      taskFilter === "all" || taskFilter === "done"
        ? taskFilter === "all" || task.done
        : taskFilter === "pending"
          ? !task.done
          : !task.done && !!task.dueDate && task.dueDate < today,
    ),
  );

  return (
    <>
      <div className="app-shell">
        <header className="app-header">
          <div className="brand-block">
            <div className="brand-line">
              <img className="brand-logo" src="./logo.png" alt="" />
              <h1>{project ? project.name : t("brand")}</h1>
            </div>
            {!project && (
              <div className="global-summary">
                <div className="mini-progress">
                  <span style={{ width: `${summary.percent}%` }} />
                </div>
                <strong>{num(summary.percent)}%</strong>
                <span>
                  {num(listedProjects.length)} {t("projects")} ·{" "}
                  {num(outstanding.length)} {t("todo")} · {num(late.length)} {t("late")} ·{" "}
                  {num(weekDone.length)} {t("weekDone")}
                </span>
              </div>
            )}
          </div>
          <div className="header-actions">
            {(profile.name || profile.photo) && (
              <div className="header-profile">
                {profile.name && (
                  <span className="profile-welcome">
                    {welcomeBefore}
                    <bdi>{profile.name}</bdi>
                    {welcomeAfter}
                  </span>
                )}
                <ProfileAvatar photo={profile.photo} />
              </div>
            )}
            <IconButton
              label={t("searchTitle")}
              className="round search-button"
              onClick={() => setDialog({ type: "search" })}
            >
              <Search size={22} />
            </IconButton>
            <div className="header-pair">
              <IconButton
                label={t(s.theme === "dark" ? "light" : "dark")}
                onClick={() =>
                  mutate((next) => {
                    next.settings.theme = s.theme === "dark" ? "light" : "dark";
                  })
                }
              >
                {s.theme === "light" ? <Moon size={22} /> : <Sun size={22} />}
              </IconButton>
              <IconButton label={t("settings")} onClick={() => setDialog({ type: "settings" })}>
                <SettingsIcon size={22} />
              </IconButton>
            </div>
            <IconButton
              label={
                view === "calendar" ? t("addEntry") : project ? t("newTask") : t("add")
              }
              className="round primary-add"
              onClick={() =>
                view === "calendar"
                  ? newTask(calendarDay)
                  : project || view === "tasks"
                    ? newTask()
                    : setDialog({ type: "project" })
              }
            >
              <Plus size={26} />
            </IconButton>
          </div>
        </header>
        <nav className="main-toolbar">
          <Segments
            label={t("view")}
            value={view}
            onChange={(value) => go(value as View)}
            options={[
              { value: "projects", label: t("projects") },
              { value: "tasks", label: t("allTasks") },
              { value: "calendar", label: t("calendar") },
              { value: "statistics", label: t("statistics") },
            ]}
          />
          {view === "projects" && !project && (
            <>
              <Segments
                value={layout}
                onChange={setLayout}
                options={[
                  { value: "cards", label: t("cards") },
                  { value: "list", label: t("list") },
                ]}
              />
              <select aria-label={t("filter")} value={filter} onChange={(e) => setFilter(e.target.value)}>
                <option value="all">{t("allProjects")}</option>
                {(["active", "pending", "finished", "archived"] as const).map((key) => (
                  <option key={key} value={key}>
                    {t(key)} ({num(w.projects.filter((p) => !p.deletedAt && p.status === key).length)})
                  </option>
                ))}
              </select>
              <select aria-label={t("sort")} value={sort} onChange={(e) => setSort(e.target.value)}>
                {(["order", "name", "progress"] as const).map((key) => (
                  <option key={key} value={key}>
                    {t(key === "order" ? "myOrder" : key)}
                  </option>
                ))}
              </select>
            </>
          )}
          <div className="toolbar-spacer" />
          <button className="focus-chip" onClick={() => setShowFocus(!showFocus)}>
            <Clock size={16} />
            {focusing
              ? `${Math.floor(focusSeconds / 60)}:${String(focusSeconds % 60).padStart(2, "0")}`
              : t("focus")}
          </button>
        </nav>
        <main className={"main-content " + view}>
          {saveState === "error" && (
            <div className="save-error" role="alert">
              <p>{t("saveFailure")}</p>
              <small>{saveError}</small>
              <button
                onClick={() =>
                  void storage.exportFile(
                    JSON.stringify(w, null, 2),
                    "sadralon-emergency-backup.json",
                  )
                }
              >
                {t("exportBackup")}
              </button>
              <button onClick={() => replace(w)}>{t("retry")}</button>
            </div>
          )}
          {view === "projects" &&
            !project &&
            (projects.length ? (
              <div className={"projects-" + layout}>{projects.map(projectCard)}</div>
            ) : (
              <div className="empty-state">
                <div className="empty-icon">
                  <Layers size={44} />
                </div>
                <h2>{t("noProjects")}</h2>
                <p>{t("noProjectsHelp")}</p>
                <button className="button primary" onClick={() => setDialog({ type: "project" })}>
                  <Plus size={19} />
                  {t("newProject")}
                </button>
                {!w.projects.length && (
                  <button className="quiet-button" onClick={() => replace(D.demo(s.language))}>
                    {t("demo")}
                  </button>
                )}
              </div>
            ))}
          {view === "projects" && project && (
            <section className="project-detail">
              <Progress percent={D.progress(D.activeTasks(w, project.id)).percent} />
              <div className="detail-actions">
                <button className="button secondary back-button" onClick={() => setProjectId(null)}>
                  {fa ? <ArrowRight size={20} /> : <ArrowLeft size={20} />} {t("back")}
                </button>
                <button className="button secondary" onClick={() => void exportMd(project)}>
                  <Download size={17} />
                  {t("exportMarkdown")}
                </button>
                <button
                  className="button secondary"
                  onClick={() => {
                    setTemplateName(project.name);
                    setDialog({ type: "templateName", project });
                  }}
                >
                  <Copy size={17} />
                  {t("saveTemplate")}
                </button>
                <button className="button primary" onClick={() => newTask()}>
                  <Plus size={17} />
                  {t("newTask")}
                </button>
              </div>
              <div className="detail-heading">
                <span>{project.emoji}</span>
                <div>
                  <h2>{project.name}</h2>
                  <p>{project.description}</p>
                </div>
                <IconButton
                  label={t("editProject")}
                  onClick={() => setDialog({ type: "project", project })}
                >
                  <Pencil />
                </IconButton>
              </div>
              <div className="task-toolbar">
                <Segments
                  value={taskFilter}
                  onChange={setTaskFilter}
                  options={[
                    { value: "all", label: t("all") },
                    { value: "pending", label: t("outstanding") },
                    { value: "late", label: t("late") },
                    { value: "done", label: t("done") },
                  ]}
                />
                <div className="toolbar-spacer" />
                <button
                  className={"quiet-button " + (selecting ? "active" : "")}
                  onClick={() => {
                    setSelecting(!selecting);
                    setSelected(new Set());
                  }}
                >
                  {t("select")}
                </button>
                <select value={taskSort} onChange={(e) => setTaskSort(e.target.value)}>
                  {(["date", "priority", "name"] as const).map((key) => (
                    <option key={key} value={key}>
                      {t(key === "date" ? "dueDate" : key)}
                    </option>
                  ))}
                </select>
              </div>
              {selecting && selected.size > 0 && (
                <div className="bulk-toolbar">
                  <span>
                    {num(selected.size)} {t("selected")}
                  </span>
                  <button
                    className="quiet-button"
                    onClick={() => {
                      replace(
                        [...selected].reduce(
                          (next, id) =>
                            next.tasks.find((task) => task.id === id)?.done
                              ? next
                              : D.toggleTask(next, id),
                          w,
                        ),
                      );
                      setSelected(new Set());
                    }}
                  >
                    <CheckCheck size={17} />
                    {t("markDone")}
                  </button>
                  <select
                    aria-label={t("move")}
                    value=""
                    onChange={(event) => {
                      if (!event.target.value) return;
                      mutate((next) =>
                        next.tasks.forEach((task) => {
                          if (selected.has(task.id)) task.projectId = event.target.value;
                        }),
                      );
                      setSelected(new Set());
                    }}
                  >
                    <option value="">{t("move")}</option>
                    {D.visibleProjects(w).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.emoji} {p.name}
                      </option>
                    ))}
                  </select>
                  <IconButton
                    label={t("bulkDelete")}
                    onClick={() => {
                      mutate((next) =>
                        next.tasks.forEach((task) => {
                          if (selected.has(task.id))
                            task.deletedAt = new Date().toISOString();
                        }),
                      );
                      setSelected(new Set());
                    }}
                  >
                    <Trash2 size={18} />
                  </IconButton>
                </div>
              )}
              <div className="task-list">
                {visibleTaskList.length ? (
                  visibleTaskList.map((task) => taskRow(task))
                ) : (
                  <div className="empty-inline">
                    <CheckCheck size={30} />
                    <p>{t("noTasks")}</p>
                    <small>{t("noTasksHelp")}</small>
                  </div>
                )}
              </div>
            </section>
          )}
          {view === "tasks" && (
            <section className="all-tasks-view">
              <div className="page-heading">
                <div>
                  <h2>{t("allTasks")}</h2>
                  <p>
                    {num(outstanding.length)} {t("todo")} · {num(weekDone.length)} {t("weekDone")}
                  </p>
                </div>
                <div className="row">
                  <button className="button secondary" onClick={() => void exportCsv()}>
                    <Download size={16} />
                    {t("exportCsv")}
                  </button>
                  <button className="button primary" onClick={() => newTask()}>
                    <Plus size={17} />
                    {t("newTask")}
                  </button>
                </div>
              </div>
              {(["late", "today", "week", "later", "undated"] as const).map((group) => {
                const list = orderTasks(
                  outstanding.filter((task) => D.dueGroup(task, today) === group),
                );
                return list.length ? (
                  <section className={"due-section " + group} key={group}>
                    <div className="due-heading">
                      <h3>{t(group)}</h3>
                      <span className="count">{num(list.length)}</span>
                    </div>
                    <div className="task-list">
                      {list.map((task) => taskRow(task, true))}
                    </div>
                  </section>
                ) : null;
              })}
              {!outstanding.length && (
                <div className="empty-state">
                  <CheckCheck size={44} />
                  <h2>{t("caughtUp")}</h2>
                </div>
              )}
            </section>
          )}
          {view === "calendar" && (
            <section className="calendar-page">
              <div className="page-heading">
                <div>
                  <h2>{t("calendar")}</h2>
                  <p>{formatDay(today, s, true)}</p>
                </div>
                <button className="button primary" onClick={() => newTask(calendarDay)}>
                  <Plus size={18} />
                  {t("addEntry")}
                </button>
              </div>
              <div className="calendar-layout">
                <div className="calendar-panel">
                  <CalendarGrid
                    cursor={calendarCursor}
                    onCursor={setCalendarCursor}
                    selected={calendarDay}
                    onSelect={setCalendarDay}
                    settings={s}
                    counts={calendarCounts}
                    t={t}
                    today={today}
                  />
                </div>
                <aside className="day-panel">
                  <div className="day-panel-heading">
                    <span className="eyebrow">{t("dayPlan")}</span>
                    <h3>{formatDay(calendarDay, s, true)}</h3>
                    <button className="quiet-button" onClick={() => newTask(calendarDay)}>
                      <Plus size={17} />
                      {t("addEntry")}
                    </button>
                  </div>
                  {tasks
                    .filter((task) => task.dueDate === calendarDay)
                    .sort((a, b) => a.dueTime.localeCompare(b.dueTime))
                    .map((task) => (
                      <div
                        className={"day-entry " + (task.done ? "is-done" : "")}
                        key={task.id}
                        style={
                          {
                            "--project-color": w.projects.find(
                              (p) => p.id === task.projectId,
                            )?.color,
                          } as React.CSSProperties
                        }
                      >
                        <div className="row">
                          <CheckBox
                            checked={task.done}
                            label={task.title}
                            priority={task.priority}
                            onChange={() => replace(D.toggleTask(w!, task.id))}
                          />
                          <button onClick={() => setDialog({ type: "task", task })}>
                            {task.title}
                          </button>
                        </div>
                        <div className="day-entry-meta">
                          <span>
                            {task.dueTime || "09:00"}
                            {task.endTime ? " – " + task.endTime : ""}
                          </span>
                          <span>{t(task.kind)}</span>
                        </div>
                        <small>
                          {w.projects.find((p) => p.id === task.projectId)?.name}
                        </small>
                        {task.notes && <p>{task.notes}</p>}
                      </div>
                    ))}
                  {!tasks.some((task) => task.dueDate === calendarDay) && (
                    <div className="empty-inline">
                      <CalendarDays size={32} />
                      <p>{t("noEntries")}</p>
                    </div>
                  )}
                </aside>
              </div>
            </section>
          )}
          {view === "statistics" && (
            <section className="insights">
              <div className="page-heading">
                <div>
                  <h2>{t("statistics")}</h2>
                  <p>{formatDay(today, s, true)}</p>
                </div>
                <button className="button secondary" onClick={() => void exportCsv()}>
                  <Download size={16} />
                  {t("exportCsv")}
                </button>
              </div>
              <div className="stat-grid">
                {([
                  [t("total"), tasks.length, Layers],
                  [t("completion"), num(summary.percent) + "%", CheckCheck],
                  [t("late"), late.length, Flag],
                  [t("focusTotal"), num(w.focusMinutes) + " " + t("minutes"), Clock],
                ] as [string, string | number, LucideIcon][]).map(([label, value, Icon], index) => (
                  <div className={"stat-card stat-" + index} key={String(label)}>
                    <Icon size={24} />
                    <strong>{typeof value === "number" ? num(value) : String(value)}</strong>
                    <span>{String(label)}</span>
                  </div>
                ))}
              </div>
              <div className="insights-grid">
                <div className="settings-group">
                  <h3>{t("activity")}</h3>
                  {D.visibleProjects(w).map((p) => (
                    <div className="insight-project" key={p.id}>
                      <button onClick={() => openProject(p.id)}>
                        {p.emoji} {p.name}
                      </button>
                      <Progress percent={D.progress(D.activeTasks(w, p.id)).percent} />
                    </div>
                  ))}
                </div>
                <div className="settings-group">
                  <h3>{t("recent")}</h3>
                  {tasks
                    .filter((task) => task.done)
                    .sort((a, b) => (b.completedAt || "").localeCompare(a.completedAt || ""))
                    .slice(0, 7)
                    .map((task) => (
                      <div className="recent-task" key={task.id}>
                        <Check size={16} />
                        <span>{task.title}</span>
                        <small>
                          {task.completedAt
                            ? formatDay(D.dateKey(new Date(task.completedAt), s.timeZone), s)
                            : ""}
                        </small>
                      </div>
                    ))}
                </div>
              </div>
            </section>
          )}
        </main>
        <footer className="status-bar">
          <div>
            {s.showUsage && (
              <>
                <span>
                  {t("appVersion")} {storage.appVersion}
                </span>
                <span className={"save-status " + saveState}>
                  {t(saveState === "saved" ? "savedLocal" : saveState === "saving" ? "unsaved" : "error")}
                </span>
                <span className="footer-time">
                  {new Intl.DateTimeFormat(locale, {
                    timeZone: s.timeZone,
                    hour: "2-digit",
                    minute: "2-digit",
                  }).format(clock)}{" "}
                  · {s.timeZone}
                </span>
              </>
            )}
          </div>
          <div className="footer-author">
            <span>{t("office")}</span>
            <button onClick={() => setDialog({ type: "settings" })}>{t("about")}</button>
          </div>
        </footer>
      </div>
      {showFocus && (
        <div className="focus-panel">
          <div className="row">
            <h3>{t("focus")}</h3>
            <IconButton label={t("cancel")} onClick={() => setShowFocus(false)}>
              <X size={18} />
            </IconButton>
          </div>
          <strong className="timer-digits">
            {String(Math.floor(focusSeconds / 60)).padStart(2, "0")}:
            {String(focusSeconds % 60).padStart(2, "0")}
          </strong>
          <div className="row">
            <button
              className="button primary"
              onClick={() => {
                if (focusing) {
                  focusEnd.current = null;
                  setFocusing(false);
                } else {
                  focusEnd.current = Date.now() + focusSeconds * 1000;
                  setFocusing(true);
                }
              }}
            >
              {focusing ? <Pause size={17} /> : <Play size={17} />} {t(focusing ? "pause" : "start")}
            </button>
            <IconButton
              label={t("reset")}
              onClick={() => {
                setFocusing(false);
                focusEnd.current = null;
                setFocusSeconds(1500);
              }}
            >
              <RotateCcw />
            </IconButton>
          </div>
        </div>
      )}
      {dialog?.type === "project" && (
        <ProjectEditor
          workspace={w}
          initial={dialog.project}
          onSave={replace}
          onClose={() => setDialog(null)}
          t={t}
        />
      )}
      {dialog?.type === "task" && (
        <TaskEditor
          workspace={w}
          initial={dialog.task}
          initialProject={dialog.project}
          date={dialog.date}
          onSave={replace}
          onClose={() => setDialog(null)}
          t={t}
        />
      )}
      {dialog?.type === "settings" && (
        <SettingsPanel
          workspace={w}
          profile={profile}
          onProfileChange={onProfileChange}
          update={replace}
          onClose={() => setDialog(null)}
          t={t}
          toast={toast}
          onBin={() => setDialog({ type: "bin" })}
          onTemplates={() => setDialog({ type: "templates" })}
          confirm={confirm}
        />
      )}
      {dialog?.type === "search" && (
        <Modal
          title={t("searchTitle")}
          onClose={() => {
            setDialog(null);
            setQuery("");
          }}
          wide
        >
          <div className="search-input">
            <Search size={20} />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("search")}
              aria-label={t("search")}
            />
          </div>
          <div className="search-results">
            {searchProjects.slice(0, 6).map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  openProject(p.id);
                  setDialog(null);
                  setQuery("");
                }}
              >
                <span className="result-icon">{p.emoji}</span>
                <span>
                  {p.name}
                  <small>
                    {t("project")} · {p.description}
                  </small>
                </span>
              </button>
            ))}
            {searchTasks.slice(0, 30).map((task) => (
              <button key={task.id} onClick={() => setDialog({ type: "task", task })}>
                <span className="result-icon">{task.done ? "✅" : typeIcon[task.type]}</span>
                <span>
                  {task.title}
                  <small>
                    {w.projects.find((p) => p.id === task.projectId)?.name} ·{" "}
                    {task.dueDate && formatDay(task.dueDate, s)}
                  </small>
                </span>
              </button>
            ))}
            {!searchProjects.length && !searchTasks.length && (
              <p className="empty-inline">{t("noMatches")}</p>
            )}
          </div>
        </Modal>
      )}
      {dialog?.type === "templateName" && (
        <Modal
          title={t("saveTemplate")}
          onClose={() => setDialog(null)}
          footer={
            <button
              className="button primary"
              disabled={!templateName.trim()}
              onClick={() => {
                replace(D.saveTemplate(w, dialog.project, templateName.trim()));
                toast(t("templateSaved"));
                setDialog(null);
              }}
            >
              {t("save")}
            </button>
          }
        >
          <Field label={t("templateName")}>
            <input
              autoFocus
              value={templateName}
              onChange={(event) => setTemplateName(event.target.value)}
            />
          </Field>
        </Modal>
      )}
      {dialog?.type === "templates" && (
        <Modal title={t("templates")} onClose={() => setDialog(null)} wide>
          {w.templates.length ? (
            w.templates.map((template) => (
              <div className="template-row" key={template.id}>
                <span className="result-icon">{template.emoji}</span>
                <div>
                  <b>{template.name}</b>
                  <small>
                    {num(template.tasks.length)} {t("task")}
                  </small>
                </div>
                <button
                  className="button secondary"
                  onClick={() => {
                    replace(D.useTemplate(w, template, template.name));
                    setDialog(null);
                    go("projects");
                  }}
                >
                  {t("useTemplate")}
                </button>
                <IconButton
                  label={t("delete")}
                  onClick={() =>
                    confirm(
                      t("confirmPermanent"),
                      () =>
                        mutate(
                          (next) =>
                            (next.templates = next.templates.filter((x) => x.id !== template.id)),
                        ),
                    )
                  }
                >
                  <Trash2 size={17} />
                </IconButton>
              </div>
            ))
          ) : (
            <div className="empty-inline">
              <Copy size={32} />
              <p>{t("emptyTemplates")}</p>
            </div>
          )}
        </Modal>
      )}
      {dialog?.type === "bin" && (
        <Modal
          title={t("bin")}
          onClose={() => setDialog(null)}
          footer={
            deletedProjects.length + deletedTasks.length > 0 ? (
              <button
                className="button danger"
                onClick={() =>
                  confirm(t("confirmPermanent"), () => {
                    mutate((next) => {
                      const ids = next.projects.filter((p) => p.deletedAt).map((p) => p.id);
                      next.projects = next.projects.filter((p) => !p.deletedAt);
                      next.tasks = next.tasks.filter(
                        (task) => !task.deletedAt && !ids.includes(task.projectId),
                      );
                    });
                  })
                }
              >
                {t("deleteAll")}
              </button>
            ) : null
          }
        >
          {[
            ...deletedProjects.map((p) => ({
              id: p.id,
              title: p.emoji + " " + p.name,
              project: true,
            })),
            ...deletedTasks.map((task) => ({ id: task.id, title: task.title, project: false })),
          ].map((item) => (
            <div className="bin-row" key={item.id}>
              <span>{item.title}</span>
              <IconButton
                label={t("restore")}
                onClick={() => {
                  mutate((next) => {
                    const collection = item.project ? next.projects : next.tasks;
                    const found = collection.find((x) => x.id === item.id)!;
                    found.deletedAt = "";
                  });
                  toast(t("restored"));
                }}
              >
                <Undo2 size={18} />
              </IconButton>
              <IconButton
                label={t("permanentDelete")}
                onClick={() =>
                  confirm(
                    t("confirmPermanent"),
                    () =>
                      mutate((next) => {
                        if (item.project) {
                          next.projects = next.projects.filter((p) => p.id !== item.id);
                          next.tasks = next.tasks.filter((task) => task.projectId !== item.id);
                        } else {
                          next.tasks = next.tasks.filter((task) => task.id !== item.id);
                        }
                      }),
                  )
                }
              >
                <Trash2 size={18} />
              </IconButton>
            </div>
          ))}
          {!deletedProjects.length && !deletedTasks.length && (
            <div className="empty-inline">
              <Trash2 size={32} />
              <p>{t("emptyBin")}</p>
            </div>
          )}
        </Modal>
      )}
      {confirmState && (
        <Modal
          title={t("confirm")}
          onClose={() => setConfirm(null)}
          footer={
            <>
              <button className="button secondary" onClick={() => setConfirm(null)}>
                {t("cancel")}
              </button>
              <button
                className="button primary"
                onClick={() => {
                  confirmState.action();
                  setConfirm(null);
                }}
              >
                {t("confirm")}
              </button>
            </>
          }
        >
          <p className="confirm-text">{confirmState.text}</p>
        </Modal>
      )}
      {notice && (
        <div role="status" className="toast">
          <Check size={18} />
          <span>{notice}</span>
          {history.current.length > 0 && <button onClick={undo}>{t("undo")}</button>}
          <IconButton label={t("cancel")} onClick={() => setNotice("")}>
            <X size={16} />
          </IconButton>
        </div>
      )}
    </>
  );
}
