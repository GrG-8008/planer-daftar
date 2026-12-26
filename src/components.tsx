import { useEffect } from "react";
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { Settings } from "./domain";
import {
  activeCalendar,
  addDays,
  calendarParts,
  monthGrid,
  weekdayNames,
} from "./domain";
import type { Sound } from "./domain";
import type { T } from "./i18n";

// ---------- modal ----------
export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className={"modal " + (wide ? "modal-wide" : "")} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-header">
          <h2>{title}</h2>
          <button className="icon-button" onClick={onClose} aria-label="close" type="button">
            <X size={20} />
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </div>
    </div>
  );
}

// ---------- form primitives ----------
export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="field">
      <span className="field-label">
        {label}
        {hint && <em className="field-hint">{hint}</em>}
      </span>
      {children}
    </label>
  );
}

export function Segments<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  label?: string;
}) {
  return (
    <div className="segments" role="tablist" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={value === option.value}
          className={value === option.value ? "active" : ""}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Progress({ percent }: { percent: number }) {
  return (
    <div
      className="progress"
      role="progressbar"
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span style={{ width: `${percent}%` }} />
    </div>
  );
}

export function CheckBox({
  checked,
  onChange,
  label,
  priority,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  priority?: string;
}) {
  return (
    <button
      type="button"
      className={
        "checkbox " + (checked ? "checked" : "") + (priority ? " priority-" + priority : "")
      }
      onClick={onChange}
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
    >
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path
          d="M3 8.5 6.5 12 13 4.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

export function IconButton({
  label,
  children,
  onClick,
  className = "",
  ariaPressed,
  disabled,
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  className?: string;
  ariaPressed?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={"icon-button " + className}
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={ariaPressed}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

// ---------- reminder fields ----------
export function ReminderFields({
  value,
  onChange,
  t,
}: {
  value: {
    enabled: boolean;
    offsets: number[];
    repeats: number;
    interval: number;
    sound: Sound;
  };
  onChange: (value: {
    enabled: boolean;
    offsets: number[];
    repeats: number;
    interval: number;
    sound: Sound;
  }) => void;
  t: T;
}) {
  return (
    <>
      <label className="setting-row">
        <span>{t("enableReminders")}</span>
        <input
          type="checkbox"
          checked={value.enabled}
          onChange={(event) => onChange({ ...value, enabled: event.target.checked })}
        />
      </label>
      <Field label={t("offsets")} hint={t("offsetsHelp")}>
        <input
          dir="ltr"
          value={value.offsets.join(", ")}
          onChange={(event) =>
            onChange({
              ...value,
              offsets: event.target.value
                .split(",")
                .map((part) => Number(part.trim()))
                .filter((number) => Number.isFinite(number) && number >= 0),
            })
          }
        />
      </Field>
      <div className="form-grid">
        <Field label={t("reminderCount")}>
          <input
            type="number"
            min={1}
            max={20}
            dir="ltr"
            value={value.repeats}
            onChange={(event) =>
              onChange({
                ...value,
                repeats: Math.min(20, Math.max(1, Number(event.target.value) || 1)),
              })
            }
          />
        </Field>
        <Field label={t("reminderInterval")}>
          <input
            type="number"
            min={1}
            max={10080}
            dir="ltr"
            value={value.interval}
            onChange={(event) =>
              onChange({
                ...value,
                interval: Math.min(10080, Math.max(1, Number(event.target.value) || 15)),
              })
            }
          />
        </Field>
        <Field label={t("sound")}>
          <select
            value={value.sound}
            onChange={(event) =>
              onChange({ ...value, sound: event.target.value as Sound })
            }
          >
            {(["chime", "bell", "soft", "none"] as const).map((sound) => (
              <option key={sound} value={sound}>
                {t(sound)}
              </option>
            ))}
          </select>
        </Field>
      </div>
    </>
  );
}

// ---------- calendar ----------
function shiftMonth(cursor: string, direction: number, calendar: "persian" | "gregory"): string {
  const pivot = calendarParts(cursor, calendar);
  let year = pivot.year;
  let month = pivot.month + direction;
  if (month < 1) {
    month += 12;
    year -= 1;
  }
  if (month > 12) {
    month -= 12;
    year += 1;
  }
  let day = cursor;
  for (let guard = 0; guard < 400; guard++) {
    const parts = calendarParts(day, calendar);
    if (parts.year === year && parts.month === month) return day;
    day = addDays(day, direction > 0 ? 3 : -3);
  }
  return cursor;
}

export function CalendarGrid({
  cursor,
  onCursor,
  selected,
  onSelect,
  settings,
  counts,
  t,
  today,
}: {
  cursor: string;
  onCursor: (day: string) => void;
  selected: string;
  onSelect: (day: string) => void;
  settings: Settings;
  counts: Record<string, { total: number; done: number; colors: string[] }>;
  t: T;
  today: string;
}) {
  const language = settings.language;
  const calendar = activeCalendar(language, settings.calendar);
  const grid = monthGrid(cursor, calendar, settings.weekStart, language);
  return (
    <div className="calendar">
      <div className="calendar-head">
        <button
          className="icon-button"
          onClick={() => onCursor(shiftMonth(cursor, -1, calendar))}
          aria-label={t("previousMonth")}
          type="button"
        >
          <ChevronLeft size={20} />
        </button>
        <strong>{grid.title}</strong>
        <button
          className="icon-button"
          onClick={() => onCursor(shiftMonth(cursor, 1, calendar))}
          aria-label={t("nextMonth")}
          type="button"
        >
          <ChevronRight size={20} />
        </button>
      </div>
      <div className="calendar-weekdays">
        {weekdayNames(language, settings.weekStart).map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className="calendar-cells">
        {grid.weeks.flat().map((day) => {
          const outside = calendarParts(day, calendar).month !== grid.month;
          const info = counts[day];
          return (
            <button
              key={day}
              type="button"
              className={
                "calendar-cell" +
                (outside ? " outside" : "") +
                (day === today ? " today" : "") +
                (day === selected ? " selected" : "")
              }
              onClick={() => onSelect(day)}
            >
              <span className="cell-day">{calendarParts(day, calendar).day}</span>
              {info && (
                <span className="cell-count" title={`${info.done}/${info.total}`}>
                  {info.colors.slice(0, 3).map((color, index) => (
                    <i key={index} style={{ background: color }} />
                  ))}
                  <b>{info.total - info.done}</b>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
