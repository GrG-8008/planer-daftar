import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type {
  Kind,
  Priority,
  Project,
  Repeat,
  Task,
  TaskType,
  Workspace,
} from "./domain";
import {
  newProject,
  newTask,
  projectColors,
  toggleTask,
  uid,
} from "./domain";
import { Field, Modal, ReminderFields, Segments, CheckBox } from "./components";
import type { T } from "./i18n";

const emojis = [
  "📁","🏦","📋","📊","🤝","💼","📞","📝","💡","🎯","🚀","🛠️","🧾","💰","📅","⭐","🔔","🧩","🗂️","✅",
];

export function ProjectEditor({
  workspace,
  initial,
  onSave,
  onClose,
  t,
}: {
  workspace: Workspace;
  initial?: Project;
  onSave: (workspace: Workspace) => void;
  onClose: () => void;
  t: T;
}) {
  const [name, setName] = useState(initial?.name || "");
  const [description, setDescription] = useState(initial?.description || "");
  const [emoji, setEmoji] = useState(initial?.emoji || "📁");
  const [color, setColor] = useState(initial?.color || projectColors[0]);
  const [status, setStatus] = useState<Project["status"]>(initial?.status || "active");
  const [pendingReason, setPendingReason] = useState(initial?.pendingReason || "");
  const valid = name.trim().length > 0;
  const save = () => {
    const next = structuredClone(workspace);
    if (initial) {
      const found = next.projects.find((p) => p.id === initial.id)!;
      Object.assign(found, { name: name.trim(), description, emoji, color, status, pendingReason });
    } else {
      next.projects.push(
        newProject(name.trim(), {
          description,
          emoji,
          color,
          status,
          pendingReason,
          order: next.projects.filter((p) => !p.deletedAt).length,
        }),
      );
    }
    onSave(next);
    onClose();
  };
  return (
    <Modal
      title={initial ? t("editProject") : t("newProject")}
      onClose={onClose}
      footer={
        <button className="button primary" disabled={!valid} onClick={save}>
          {t("save")}
        </button>
      }
    >
      <Field label={t("projectName")}>
        <input
          autoFocus
          required
          maxLength={120}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      <Field label={t("description")}>
        <textarea
          rows={2}
          maxLength={500}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </Field>
      <Field label={t("emoji")}>
        <div className="emoji-picker">
          {emojis.map((option) => (
            <button
              key={option}
              type="button"
              className={emoji === option ? "active" : ""}
              onClick={() => setEmoji(option)}
            >
              {option}
            </button>
          ))}
        </div>
      </Field>
      <Field label={t("color")}>
        <div className="color-picker">
          {projectColors.map((option) => (
            <button
              key={option}
              type="button"
              className={color === option ? "active" : ""}
              style={{ background: option }}
              onClick={() => setColor(option)}
              aria-label={option}
            />
          ))}
        </div>
      </Field>
      <Field label={t("status")}>
        <Segments
          value={status}
          onChange={setStatus}
          options={(["active", "pending", "finished", "archived"] as const).map((value) => ({
            value,
            label: t(value),
          }))}
        />
      </Field>
      {status === "pending" && (
        <Field label={t("pendingReason")}>
          <input
            maxLength={200}
            value={pendingReason}
            onChange={(event) => setPendingReason(event.target.value)}
          />
        </Field>
      )}
    </Modal>
  );
}

const kinds: Kind[] = ["task", "event", "appointment", "occasion"];
const types: TaskType[] = ["feature", "bug", "idea", "maintenance"];
const priorities: Priority[] = ["high", "medium", "low"];
const repeats: Repeat[] = ["none", "daily", "weekly", "monthly", "yearly"];

export function TaskEditor({
  workspace,
  initial,
  initialProject,
  date,
  onSave,
  onClose,
  t,
}: {
  workspace: Workspace;
  initial?: Task;
  initialProject?: string;
  date?: string;
  onSave: (workspace: Workspace) => void;
  onClose: () => void;
  t: T;
}) {
  const s = workspace.settings;
  const [title, setTitle] = useState(initial?.title || "");
  const [notes, setNotes] = useState(initial?.notes || "");
  const [projectIds, setProjectIds] = useState<string[]>(
    initial ? [initial.projectId] : [initialProject || workspace.projects.find((p) => !p.deletedAt)?.id || ""],
  );
  const [priority, setPriority] = useState<Priority>(initial?.priority || "medium");
  const [kind, setKind] = useState<Kind>(initial?.kind || "task");
  const [type, setType] = useState<TaskType>(initial?.type || "feature");
  const [dueDate, setDueDate] = useState(initial?.dueDate || date || "");
  const [dueTime, setDueTime] = useState(initial?.dueTime || "");
  const [endTime, setEndTime] = useState(initial?.endTime || "");
  const [repeat, setRepeat] = useState<Repeat>(initial?.repeat || "none");
  const [reminderEnabled, setReminderEnabled] = useState(
    initial?.reminder?.enabled ?? s.reminder.enabled,
  );
  const [reminder, setReminder] = useState(
    initial?.reminder || { ...s.reminder },
  );
  const [subtasks, setSubtasks] = useState(initial?.subtasks || []);
  const [tags, setTags] = useState(initial?.tags.join(", ") || "");
  const valid = title.trim().length > 0 && projectIds.every((id) => id);

  const buildTask = (projectId: string): Task => ({
    ...(initial || newTask(projectId)),
    projectId,
    title: title.trim(),
    notes,
    priority,
    kind,
    type,
    dueDate,
    dueTime,
    endTime,
    repeat,
    tags: tags
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean),
    subtasks,
    reminder: reminderEnabled ? reminder : null,
  });

  const save = () => {
    const next = structuredClone(workspace);
    if (initial) {
      const updated = buildTask(initial.projectId);
      updated.id = initial.id;
      updated.done = initial.done;
      updated.completedAt = initial.completedAt;
      updated.order = initial.order;
      updated.createdAt = initial.createdAt;
      updated.deletedAt = initial.deletedAt;
      const index = next.tasks.findIndex((task) => task.id === initial.id);
      next.tasks[index] = updated;
    } else {
      let order = next.tasks.reduce((max, task) => Math.max(max, task.order + 1), 0);
      for (const projectId of projectIds) {
        next.tasks.push(buildTask(projectId));
        next.tasks[next.tasks.length - 1].order = order++;
      }
    }
    onSave(next);
    onClose();
  };

  return (
    <Modal
      title={initial ? t("editTask") : t("newTask")}
      onClose={onClose}
      wide
      footer={
        <button className="button primary" disabled={!valid} onClick={save}>
          {t("save")}
        </button>
      }
    >
      <Field label={t("title")}>
        <input
          autoFocus
          required
          maxLength={300}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </Field>
      <Field label={t("whichProjects")} hint={t("independent")}>
        <div className="project-checks">
          {workspace.projects
            .filter((p) => !p.deletedAt)
            .map((project) => (
              <label key={project.id} className="project-check">
                <input
                  type="checkbox"
                  disabled={initial?.projectId === project.id}
                  checked={projectIds.includes(project.id)}
                  onChange={(event) =>
                    setProjectIds((current) =>
                      event.target.checked
                        ? [...current, project.id]
                        : current.filter((id) => id !== project.id),
                    )
                  }
                />
                <span>
                  {project.emoji} {project.name}
                </span>
              </label>
            ))}
        </div>
      </Field>
      <Field label={t("entryKind")}>
        <Segments
          value={kind}
          onChange={setKind}
          options={kinds.map((value) => ({ value, label: t(value) }))}
        />
      </Field>
      {kind === "task" && (
        <Field label={t("typePriority")}>
          <div className="row-gap">
            <Segments
              value={type}
              onChange={setType}
              options={types.map((value) => ({ value, label: t(value) }))}
            />
            <Segments
              value={priority}
              onChange={setPriority}
              options={priorities.map((value) => ({ value, label: t(value) }))}
            />
          </div>
        </Field>
      )}
      <div className="form-grid">
        <Field label={t("dueDate")}>
          <input
            type="date"
            dir="ltr"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
          />
        </Field>
        <Field label={t("dueTime")}>
          <input
            type="time"
            dir="ltr"
            value={dueTime}
            onChange={(event) => setDueTime(event.target.value)}
          />
        </Field>
        {kind !== "task" && (
          <Field label={t("endTime")}>
            <input
              type="time"
              dir="ltr"
              value={endTime}
              onChange={(event) => setEndTime(event.target.value)}
            />
          </Field>
        )}
        <Field label={t("repeat")}>
          <select value={repeat} onChange={(event) => setRepeat(event.target.value as Repeat)}>
            {repeats.map((value) => (
              <option key={value} value={value}>
                {t(value)}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="reminder-box">
        <label className="setting-row">
          <span>{t("remindMe")}</span>
          <input
            type="checkbox"
            checked={reminderEnabled}
            onChange={(event) => setReminderEnabled(event.target.checked)}
          />
        </label>
        {reminderEnabled && (
          <>
            <ReminderFields
              value={reminder}
              onChange={setReminder}
              t={t}
            />
            <small className="muted">{t("inheritReminder")}: {t("customReminder")}</small>
          </>
        )}
      </div>
      <Field label={t("subtasks")}>
        <div className="subtask-editor">
          {subtasks.map((sub) => (
            <div className="subtask-edit-row" key={sub.id}>
              <CheckBox
                checked={sub.done}
                label={sub.title}
                onChange={() =>
                  setSubtasks((current) =>
                    current.map((item) =>
                      item.id === sub.id ? { ...item, done: !item.done } : item,
                    ),
                  )
                }
              />
              <input
                value={sub.title}
                onChange={(event) =>
                  setSubtasks((current) =>
                    current.map((item) =>
                      item.id === sub.id ? { ...item, title: event.target.value } : item,
                    ),
                  )
                }
              />
              <button
                type="button"
                className="icon-button"
                aria-label={t("delete")}
                onClick={() => setSubtasks((current) => current.filter((item) => item.id !== sub.id))}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="button secondary"
            onClick={() => setSubtasks((current) => [...current, { id: uid(), title: "", done: false }])}
          >
            <Plus size={16} />
            {t("addSubtask")}
          </button>
        </div>
      </Field>
      <Field label={t("notes")}>
        <textarea
          rows={3}
          maxLength={2000}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />
      </Field>
      <Field label={t("tags")}>
        <input value={tags} onChange={(event) => setTags(event.target.value)} />
      </Field>
      {initial && (
        <p className="muted small">
          {t("done")}: {initial.done ? "✓" : "—"} ·{" "}
          <button type="button" className="quiet-button" onClick={() => onSave(toggleTask(workspace, initial.id))}>
            {t("markDone")}
          </button>
        </p>
      )}
    </Modal>
  );
}
