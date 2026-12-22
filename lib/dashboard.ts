import {
  completedLate,
  completedOn,
  isGoneFromGoogle,
  isOpenNow,
  missDate,
  missReason,
} from "./classify";
import {
  addDays,
  calendarDate,
  formatDayLabel,
  formatLongDay,
  formatSyncTime,
  startOfWeek,
} from "./dates";
import { sql } from "./db";
import { googleConfigured } from "./google";
import { mailStatus } from "./mail";
import { listRecipients } from "./recipients";
import { latestReportStatus } from "./report";
import { ensureReady } from "./sync";
import { getSettings } from "./settings";
import type { DashboardPayload, StoredTask, TaskView } from "./types";

function normalizeTask(row: StoredTask): StoredTask {
  return {
    ...row,
    due_date: row.due_date ? String(row.due_date).slice(0, 10) : null,
    hidden: Boolean(row.hidden),
    deleted: Boolean(row.deleted),
    status: row.status === "completed" ? "completed" : "needsAction",
  };
}

function toView(task: StoredTask, timeZone: string, today: string, reason: string): TaskView {
  return {
    id: task.id,
    title: task.title,
    listTitle: task.list_title,
    notes: task.notes,
    dueDate: task.due_date,
    completedAt: task.completed_at,
    completedLate: completedLate(task, timeZone, today),
    goneFromGoogle: isGoneFromGoogle(task),
    stillInGoogle: !isGoneFromGoogle(task),
    reason,
  };
}

function rate(onTime: number, missed: number): number | null {
  const total = onTime + missed;
  if (total === 0) return null;
  return Math.round((onTime / total) * 100);
}

export async function loadDashboard(): Promise<DashboardPayload> {
  await ensureReady();
  const settings = await getSettings();
  const mail = await mailStatus();
  const report = await latestReportStatus();
  const timeZone = settings.timezone;
  const today = calendarDate(new Date(), timeZone);
  const weekStart = startOfWeek(today);
  const weekEnd = addDays(weekStart, 6);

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

  const completedToday = tasks
    .filter((task) => completedOn(task, timeZone) === today)
    .map((task) =>
      toView(
        task,
        timeZone,
        today,
        completedLate(task, timeZone, today) ? "Completed after the day it was due" : "Completed today",
      ),
    );

  const openTasks = tasks
    .filter((task) => isOpenNow(task))
    .map((task) => {
      const missed = missDate(task, timeZone, today);
      const reason = missed
        ? missReason(task, timeZone, today)
        : task.due_date
          ? `Due ${task.due_date}`
          : "No due date yet";
      return toView(task, timeZone, today, reason);
    })
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));

  const missed = tasks
    .map((task) => ({ task, date: missDate(task, timeZone, today) }))
    .filter((entry): entry is { task: StoredTask; date: string } => entry.date !== null);

  const missedThisWeek = missed.filter(
    (entry) => entry.date >= weekStart && entry.date <= weekEnd,
  );

  const missedByDay = [];
  for (let offset = 0; offset < 7; offset += 1) {
    const date = addDays(weekStart, offset);
    if (date > today) break;
    missedByDay.push({
      date,
      label: formatDayLabel(date, timeZone),
      tasks: missedThisWeek
        .filter((entry) => entry.date === date)
        .map((entry) => toView(entry.task, timeZone, today, missReason(entry.task, timeZone, today))),
    });
  }

  const daily = [];
  for (let offset = 0; offset < 7; offset += 1) {
    const date = addDays(weekStart, offset);
    daily.push({
      date,
      label: formatDayLabel(date, timeZone),
      completed: tasks.filter((task) => completedOn(task, timeZone) === date).length,
      missed: missed.filter((entry) => entry.date === date).length,
      isToday: date === today,
    });
  }

  const listNames = [...new Set(tasks.map((task) => task.list_title))].sort();
  const byList = listNames.map((list) => ({
    list,
    missed: missedThisWeek.filter((entry) => entry.task.list_title === list).length,
    completed: tasks.filter(
      (task) =>
        task.list_title === list &&
        completedOn(task, timeZone) !== null &&
        completedOn(task, timeZone)! >= weekStart &&
        completedOn(task, timeZone)! <= today,
    ).length,
  }));

  const completedThisWeek = tasks.filter((task) => {
    const day = completedOn(task, timeZone);
    return day !== null && day >= weekStart && day <= today;
  }).length;

  const onTimeThisWeek = tasks.filter((task) => {
    const day = completedOn(task, timeZone);
    const missedOn = missDate(task, timeZone, today);
    if (!day || day < weekStart || day > today) return false;
    return missedOn === null;
  }).length;

  const recentWeeks = [];
  for (let weekOffset = 3; weekOffset >= 0; weekOffset -= 1) {
    const start = addDays(weekStart, -7 * weekOffset);
    const end = addDays(start, 6);
    const weekMissed = missed.filter((entry) => entry.date >= start && entry.date <= end).length;
    const weekCompleted = tasks.filter((task) => {
      const day = completedOn(task, timeZone);
      return day !== null && day >= start && day <= end;
    }).length;
    const weekOnTime = tasks.filter((task) => {
      const day = completedOn(task, timeZone);
      const missedOn = missDate(task, timeZone, today);
      return day !== null && day >= start && day <= end && missedOn === null;
    }).length;
    recentWeeks.push({
      weekStart: start,
      label: `${formatDayLabel(start, timeZone)} – ${formatDayLabel(end, timeZone)}`,
      completed: weekCompleted,
      missed: weekMissed,
      onTimeRate: rate(weekOnTime, weekMissed),
    });
  }

  return {
    timezone: timeZone,
    today,
    todayLabel: formatLongDay(today, timeZone),
    weekStart,
    weekEnd,
    weekLabel: `${formatDayLabel(weekStart, timeZone)} – ${formatDayLabel(weekEnd, timeZone)}`,
    source: settings.source,
    googleConfigured: googleConfigured(),
    googleRedirectUri: process.env.GOOGLE_REDIRECT_URI?.trim() || null,
    googleEmail: settings.google_email,
    reportRecipients: await listRecipients(),
    mailConfigured: mail.configured,
    mailStatus: mail.detail,
    lastReportLabel: report.label,
    lastReportError: report.error,
    lastSyncAt: settings.last_sync_at,
    lastSyncLabel: settings.last_sync_at
      ? formatSyncTime(settings.last_sync_at, timeZone)
      : null,
    lastSyncStatus: settings.last_sync_status,
    lastSyncError: settings.last_sync_error,
    stats: {
      completedToday: completedToday.length,
      openNow: openTasks.length,
      missedThisWeek: missedThisWeek.length,
      completedThisWeek,
      onTimeRate: rate(onTimeThisWeek, missedThisWeek.length),
      goneFromGoogle: missedThisWeek.filter((entry) => isGoneFromGoogle(entry.task)).length,
      completedLate: missedThisWeek.filter((entry) =>
        completedLate(entry.task, timeZone, today),
      ).length,
    },
    completedToday,
    openTasks,
    missedByDay,
    daily,
    byList,
    recentWeeks,
  };
}
