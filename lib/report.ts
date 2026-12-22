import {
  completedLate,
  completedOn,
  missDate,
  missReason,
} from "./classify";
import { addDays, calendarDate, formatDayLabel, startOfWeek } from "./dates";
import { sql } from "./db";
import { mailStatus, sendMail } from "./mail";
import { listRecipients } from "./recipients";
import { getSettings } from "./settings";
import { ensureReady } from "./sync";
import type { StoredTask } from "./types";

export type WeekReport = {
  weekStart: string;
  weekEnd: string;
  weekLabel: string;
  source: "sample" | "google";
  completed: { title: string; listTitle: string; day: string; late: boolean }[];
  missed: { title: string; listTitle: string; day: string; reason: string }[];
  completedCount: number;
  missedCount: number;
  onTimeRate: number | null;
};

function normalizeTask(row: StoredTask): StoredTask {
  return {
    ...row,
    due_date: row.due_date ? String(row.due_date).slice(0, 10) : null,
    hidden: Boolean(row.hidden),
    deleted: Boolean(row.deleted),
    status: row.status === "completed" ? "completed" : "needsAction",
  };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export async function loadWeekReport(weekStart: string): Promise<WeekReport> {
  await ensureReady();
  const settings = await getSettings();
  const timeZone = settings.timezone;
  const today = calendarDate(new Date(), timeZone);
  const weekEnd = addDays(weekStart, 6);
  const asOf = today < weekEnd ? today : weekEnd < today ? today : weekEnd;

  const rows = await sql<StoredTask>(
    `select id, list_id, list_title, title, notes, status, due_date::text, completed_at::text,
            google_updated_at::text, hidden, deleted, first_seen_at::text, last_seen_at::text,
            vanished_at::text, source
     from tasks
     where source = $1
     order by title`,
    [settings.source],
  );
  const tasks = rows.map(normalizeTask);

  const completed = tasks
    .map((task) => ({ task, day: completedOn(task, timeZone) }))
    .filter(
      (entry): entry is { task: StoredTask; day: string } =>
        entry.day !== null && entry.day >= weekStart && entry.day <= weekEnd && entry.day <= asOf,
    )
    .map((entry) => ({
      title: entry.task.title,
      listTitle: entry.task.list_title,
      day: entry.day,
      late: completedLate(entry.task, timeZone, asOf),
    }));

  const missed = tasks
    .map((task) => ({ task, day: missDate(task, timeZone, asOf) }))
    .filter(
      (entry): entry is { task: StoredTask; day: string } =>
        entry.day !== null && entry.day >= weekStart && entry.day <= weekEnd,
    )
    .map((entry) => ({
      title: entry.task.title,
      listTitle: entry.task.list_title,
      day: entry.day,
      reason: missReason(entry.task, timeZone, asOf),
    }));

  const onTime = completed.filter((task) => !task.late).length;
  const scored = onTime + missed.length;

  return {
    weekStart,
    weekEnd,
    weekLabel: `${formatDayLabel(weekStart, timeZone)} – ${formatDayLabel(weekEnd, timeZone)}`,
    source: settings.source,
    completed,
    missed,
    completedCount: completed.length,
    missedCount: missed.length,
    onTimeRate: scored === 0 ? null : Math.round((onTime / scored) * 100),
  };
}

export function renderWeekReport(report: WeekReport): {
  subject: string;
  text: string;
  html: string;
} {
  const sourceLabel = report.source === "google" ? "Google Tasks" : "Sample week";
  const rate = report.onTimeRate === null ? "no scored tasks" : `${report.onTimeRate}%`;
  const subject = `Weeklog: ${report.weekLabel}`;

  const completedLines =
    report.completed.length === 0
      ? ["None recorded."]
      : report.completed.map(
          (task) =>
            `- ${task.title} (${task.listTitle}, ${task.day}${task.late ? ", finished late" : ""})`,
        );
  const missedLines =
    report.missed.length === 0
      ? ["None recorded."]
      : report.missed.map(
          (task) => `- ${task.title} (${task.listTitle}, missed ${task.day}): ${task.reason}`,
        );

  const text = [
    `Weeklog report for ${report.weekLabel}`,
    sourceLabel,
    "",
    `Completed: ${report.completedCount}`,
    `Missed: ${report.missedCount}`,
    `On-time rate: ${rate}`,
    "",
    "Completed",
    ...completedLines,
    "",
    "Missed",
    ...missedLines,
  ].join("\n");

  const list = (items: string[]) =>
    `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;

  const html = `<!doctype html>
<html>
  <body>
    <h1>Weeklog report</h1>
    <p>${escapeHtml(report.weekLabel)} · ${escapeHtml(sourceLabel)}</p>
    <p>Completed: ${report.completedCount}<br>Missed: ${report.missedCount}<br>On-time rate: ${escapeHtml(rate)}</p>
    <h2>Completed</h2>
    ${
      report.completed.length === 0
        ? "<p>None recorded.</p>"
        : list(
            report.completed.map(
              (task) =>
                `${task.title} (${task.listTitle}, ${task.day}${task.late ? ", finished late" : ""})`,
            ),
          )
    }
    <h2>Missed</h2>
    ${
      report.missed.length === 0
        ? "<p>None recorded.</p>"
        : list(
            report.missed.map(
              (task) => `${task.title} (${task.listTitle}, missed ${task.day}): ${task.reason}`,
            ),
          )
    }
  </body>
</html>`;

  return { subject, text, html };
}

async function alreadySent(weekStart: string, email: string): Promise<boolean> {
  const rows = await sql<{ email: string }>(
    `select email from report_sends
     where week_start = $1 and email = $2 and kind = 'weekly' and ok = true
     limit 1`,
    [weekStart, email],
  );
  return rows.length > 0;
}

async function recordSend(
  weekStart: string,
  email: string,
  kind: "weekly" | "manual",
  ok: boolean,
  error: string | null,
): Promise<void> {
  await sql(
    `insert into report_sends (week_start, email, kind, ok, error)
     values ($1, $2, $3, $4, $5)`,
    [weekStart, email, kind, ok, error],
  );
}

export async function sendWeekReport(
  weekStart: string,
  kind: "weekly" | "manual",
): Promise<{ sent: number; failed: number }> {
  const status = await mailStatus();
  if (!status.configured) throw new Error(status.detail);

  const recipients = await listRecipients();
  if (recipients.length === 0) {
    throw new Error("Add at least one email address before sending a report");
  }

  const report = await loadWeekReport(weekStart);
  const message = renderWeekReport(report);
  let sent = 0;
  let failed = 0;

  for (const email of recipients) {
    if (kind === "weekly" && (await alreadySent(weekStart, email))) continue;
    try {
      await sendMail({ to: email, ...message });
      await recordSend(weekStart, email, kind, true, null);
      sent += 1;
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Could not send the report";
      await recordSend(weekStart, email, kind, false, detail.slice(0, 300));
      failed += 1;
    }
  }

  if (sent === 0 && failed === 0) return { sent, failed };
  if (sent === 0) throw new Error("The weekly report could not be sent");
  return { sent, failed };
}

export async function latestReportStatus(): Promise<{
  label: string | null;
  error: string | null;
}> {
  const rows = await sql<{
    ok: boolean;
    error: string | null;
    sent_at: string;
    kind: string;
  }>(
    `select ok, error, sent_at::text, kind
     from report_sends
     order by sent_at desc
     limit 1`,
  );
  const row = rows[0];
  if (!row) return { label: null, error: null };
  const settings = await getSettings();
  const when = new Intl.DateTimeFormat("en-CA", {
    timeZone: settings.timezone,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(row.sent_at));
  if (!row.ok) {
    return {
      label: `Last report attempt ${when} failed.`,
      error: row.error,
    };
  }
  return {
    label: `Last report sent ${when}.`,
    error: null,
  };
}

export function previousWeekStart(today: string): string {
  return addDays(startOfWeek(today), -7);
}
