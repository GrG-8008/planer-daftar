import { useState } from "react";
import {
  ChevronLeft,
  Download,
  FolderOpen,
  Globe,
  Bell,
  ContactRound,
  Info,
  Palette,
  History,
  Upload,
} from "lucide-react";
import type { Settings, Workspace } from "./domain";
import { countries, demo } from "./domain";
import { Field, Modal, ReminderFields, Segments } from "./components";
import * as storage from "./storage";
import { ProfileSettings } from "./Profile";
import type { Profile } from "./storage";
import type { T } from "./i18n";

export function SettingsPanel({
  workspace,
  profile,
  onProfileChange,
  update,
  onClose,
  t,
  toast,
  onBin,
  onTemplates,
  confirm,
}: {
  workspace: Workspace;
  profile: Profile;
  onProfileChange: (profile: Profile) => void;
  update: (workspace: Workspace) => void;
  onClose: () => void;
  t: T;
  toast: (message: string) => void;
  onBin: () => void;
  onTemplates: () => void;
  confirm: (text: string, action: () => void) => void;
}) {
  const [section, setSection] = useState("display");
  const [history, setHistory] = useState<{ revision: number; date: string }[] | null>(null);
  const s = workspace.settings;
  const change = (patch: Partial<Settings>) =>
    update({ ...workspace, settings: { ...s, ...patch } });

  const exportBackup = async () => {
    if (
      await storage.exportFile(
        JSON.stringify(workspace, null, 2),
        "sadralon-backup-" + new Date().toISOString().slice(0, 10) + ".json",
      )
    )
      toast(t("exported"));
  };
  const importBackup = async () => {
    try {
      const next = await storage.importFile();
      if (next)
        confirm(t("importConfirm"), () => {
          update(next);
          toast(t("imported"));
        });
    } catch (error) {
      toast(String(error));
    }
  };

  const menus = [
    ["display", t("display"), Palette],
    ["profile", t("profile"), ContactRound],
    ["region", t("region"), Globe],
    ["notifications", t("notifications"), Bell],
    ["data", t("yourData"), FolderOpen],
    ["about", t("about"), Info],
  ] as const;

  return (
    <Modal
      title={t("settings")}
      wide
      onClose={onClose}
      footer={
        <button className="button primary" onClick={onClose}>
          {t("done")}
        </button>
      }
    >
      <div className="settings-tabs">
        {menus.map(([id, label, Icon]) => (
          <button
            type="button"
            key={id}
            className={section === id ? "active" : ""}
            onClick={() => setSection(id)}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>
      {section === "profile" && (
        <ProfileSettings profile={profile} onChange={onProfileChange} t={t} />
      )}
      {section === "display" && (
        <>
          <h3 className="section-label">{t("display")}</h3>
          <div className="settings-group">
            <div className="setting-row">
              <span>{t("theme")}</span>
              <Segments
                value={s.theme}
                onChange={(theme) => change({ theme: theme as Settings["theme"] })}
                options={(["system", "dark", "light"] as const).map((value) => ({
                  value,
                  label: t(value),
                }))}
              />
            </div>
            <label className="setting-row">
              <span>{t("showUsage")}</span>
              <input
                type="checkbox"
                checked={s.showUsage}
                onChange={(event) => change({ showUsage: event.target.checked })}
              />
            </label>
            <div className="setting-row">
              <span>{t("language")}</span>
              <Segments
                value={s.language}
                onChange={(language) => change({ language: language as Settings["language"] })}
                options={[
                  { value: "fa", label: "فارسی" },
                  { value: "en", label: "English" },
                ]}
              />
            </div>
          </div>
          <h3 className="section-label">{t("yourProjects")}</h3>
          <div className="settings-group">
            <button className="setting-row clickable" onClick={onTemplates}>
              <span>{t("templates")}</span>
              <ChevronLeft />
            </button>
            <button className="setting-row clickable" onClick={onBin}>
              <span>{t("bin")}</span>
              <ChevronLeft />
            </button>
            <button className="setting-row clickable" onClick={() => setSection("about")}>
              <span>{t("help")}</span>
              <ChevronLeft />
            </button>
          </div>
          <h3 className="section-label">{t("fonts")}</h3>
          <div className="settings-group">
            <Field label={t("fontFa")}>
              <select
                value={s.fontFa}
                onChange={(event) => change({ fontFa: event.target.value })}
              >
                {["Vazirmatn", "Noto Sans Arabic", "Noto Naskh Arabic"].map((font) => (
                  <option key={font}>{font}</option>
                ))}
              </select>
            </Field>
            <Field label={t("fontEn")}>
              <select
                value={s.fontEn}
                onChange={(event) => change({ fontEn: event.target.value })}
              >
                {["Inter", "Vazirmatn"].map((font) => (
                  <option key={font}>{font}</option>
                ))}
              </select>
            </Field>
            <p className="font-preview">
              صدرالون، همراه کارهای روزانهٔ دفتر شما
              <br />
              <span style={{ fontFamily: `'${s.fontEn} Variable'` }}>
                Sadralon, a little clarity for every day.
              </span>
            </p>
          </div>
        </>
      )}
      {section === "region" && (
        <>
          <h3 className="section-label">{t("region")}</h3>
          <div className="settings-group">
            <Field label={t("country")}>
              <select
                value={s.country}
                onChange={(event) => {
                  const country = countries.find((c) => c.code === event.target.value)!;
                  change({ country: country.code, timeZone: country.zone });
                }}
              >
                {countries.map((country) => (
                  <option key={country.code} value={country.code}>
                    {s.language === "fa" ? country.fa : country.en}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("timeZone")}>
              <select
                value={s.timeZone}
                onChange={(event) => change({ timeZone: event.target.value })}
              >
                {[...new Set([s.timeZone, "Asia/Tehran", ...Intl.supportedValuesOf("timeZone"), "UTC"])]
                  .sort()
                  .map((zone) => (
                    <option key={zone}>{zone}</option>
                  ))}
              </select>
            </Field>
            <Field label={t("calendarSystem")}>
              <select
                value={s.calendar}
                onChange={(event) =>
                  change({ calendar: event.target.value as Settings["calendar"] })
                }
              >
                <option value="auto">{t("automatic")}</option>
                <option value="persian">{t("persian")}</option>
                <option value="gregory">{t("gregorian")}</option>
              </select>
            </Field>
            <Field label={t("weekStart")}>
              <select
                value={s.weekStart}
                onChange={(event) =>
                  change({ weekStart: event.target.value as Settings["weekStart"] })
                }
              >
                {(["auto", "saturday", "sunday", "monday"] as const).map((key) => (
                  <option key={key} value={key}>
                    {t(key === "auto" ? "automatic" : key)}
                  </option>
                ))}
              </select>
            </Field>
            <p className="muted">
              {new Intl.DateTimeFormat(s.language === "fa" ? "fa-IR" : "en-US", {
                dateStyle: "full",
                timeStyle: "long",
                timeZone: s.timeZone,
                calendar:
                  s.calendar === "auto"
                    ? s.language === "fa"
                      ? "persian"
                      : "gregory"
                    : s.calendar,
              }).format(new Date())}
            </p>
          </div>
        </>
      )}
      {section === "notifications" && (
        <>
          <h3 className="section-label">{t("notifications")}</h3>
          <div className="settings-group">
            <ReminderFields value={s.reminder} onChange={(reminder) => change({ reminder })} t={t} />
            <label className="setting-row">
              <span>{t("closeToTray")}</span>
              <input
                type="checkbox"
                checked={s.closeToTray}
                onChange={(event) => change({ closeToTray: event.target.checked })}
              />
            </label>
            <button
              className="button secondary"
              onClick={async () => {
                await storage.notify(t("notificationTitle"), t("notificationBody"), s.reminder.sound);
                toast(t("notificationSent"));
              }}
            >
              <Bell size={17} />
              {t("testNotification")}
            </button>
            <p className="muted">{t("reminderHelp")}</p>
          </div>
        </>
      )}
      {section === "data" && (
        <>
          <h3 className="section-label">{t("yourData")}</h3>
          <div className="settings-group">
            <button
              className="setting-row clickable"
              onClick={() => void storage.openDataFolder()}
            >
              <span>
                <FolderOpen size={17} />
                {t("openFolder")}
              </span>
              <ChevronLeft />
            </button>
            <button className="setting-row clickable" onClick={() => void exportBackup()}>
              <span>
                <Download size={17} />
                {t("exportBackup")}
              </span>
              <ChevronLeft />
            </button>
            <button className="setting-row clickable" onClick={() => void importBackup()}>
              <span>
                <Upload size={17} />
                {t("importBackup")}
              </span>
              <ChevronLeft />
            </button>
            <button
              className="setting-row clickable"
              onClick={async () => setHistory(await storage.recoverHistory())}
            >
              <span>
                <History size={17} />
                {t("recovery")}
              </span>
              <ChevronLeft />
            </button>
          </div>
          <small dir="ltr" className="data-directory">
            {storage.dataDirectory}
          </small>
          {history && (
            <div className="history-list">
              {history.map((item) => (
                <button
                  key={item.revision}
                  className="setting-row"
                  onClick={() =>
                    confirm(t("restoreVersion"), async () => {
                      const document = await storage.loadRevision(item.revision);
                      update(document);
                      setHistory(null);
                      toast(t("restored"));
                    })
                  }
                >
                  <span>
                    #{item.revision} ·{" "}
                    {new Date(item.date).toLocaleString(s.language === "fa" ? "fa-IR" : "en-US")}
                  </span>
                  <History size={16} />
                </button>
              ))}
            </div>
          )}
          <h3 className="section-label">{t("demo")}</h3>
          <div className="settings-group">
            <button
              className="setting-row clickable"
              onClick={() => confirm(t("demoConfirm"), () => update(demo(s.language)))}
            >
              {t("demo")}
              <ChevronLeft />
            </button>
            <button
              className="setting-row clickable danger"
              onClick={() =>
                confirm(
                  t("emptyConfirm"),
                  () =>
                    update({
                      ...workspace,
                      projects: workspace.projects.map((p) => ({
                        ...p,
                        deletedAt: new Date().toISOString(),
                      })),
                      tasks: workspace.tasks.map((task) => ({
                        ...task,
                        deletedAt: new Date().toISOString(),
                      })),
                    }),
                )
              }
            >
              {t("emptyWorkspace")}
            </button>
          </div>
          <p className="muted small">{t("dataHelp")}</p>
        </>
      )}
      {section === "about" && (
        <div className="about">
          <img className="about-logo" src="./logo.png" alt="" />
          <h2>{t("brand")}</h2>
          <p>{t("office")}</p>
          <p>
            {t("appVersion")} {storage.appVersion}
          </p>
          <div className="settings-group help-box">
            <h3>{t("help")}</h3>
            <p>{t("helpText")}</p>
            <p dir="ltr">{t("shortcutHelp")}</p>
          </div>
        </div>
      )}
    </Modal>
  );
}
