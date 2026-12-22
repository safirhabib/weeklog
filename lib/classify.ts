import { addDays, calendarDate, compareDates } from "./dates";
import type { StoredTask } from "./types";

export const UNDATED_GRACE_DAYS = 2;

export function completedOn(task: StoredTask, timeZone: string): string | null {
  if (!task.completed_at) return null;
  return calendarDate(new Date(task.completed_at), timeZone);
}

export function firstSeenOn(task: StoredTask, timeZone: string): string {
  return calendarDate(new Date(task.first_seen_at), timeZone);
}

export function vanishedOn(task: StoredTask, timeZone: string): string | null {
  if (!task.vanished_at && !task.deleted) return null;
  const stamp = task.vanished_at ?? task.last_seen_at;
  return calendarDate(new Date(stamp), timeZone);
}

export function isGoneFromGoogle(task: StoredTask): boolean {
  return Boolean(task.vanished_at) || task.deleted;
}

export function obligationDate(task: StoredTask, timeZone: string): string {
  if (task.due_date) return task.due_date.slice(0, 10);
  return addDays(firstSeenOn(task, timeZone), UNDATED_GRACE_DAYS);
}

export function missDate(
  task: StoredTask,
  timeZone: string,
  today: string,
): string | null {
  const doneOn = completedOn(task, timeZone);
  const obligation = obligationDate(task, timeZone);
  const goneOn = vanishedOn(task, timeZone);
  const unfinishedWhenGone =
    isGoneFromGoogle(task) && (doneOn === null || (goneOn !== null && compareDates(doneOn, goneOn) > 0));

  if (unfinishedWhenGone && goneOn) {
    const missedOn = compareDates(obligation, goneOn) < 0 ? obligation : goneOn;
    if (compareDates(missedOn, today) < 0 || compareDates(goneOn, today) <= 0) {
      if (doneOn === null || compareDates(doneOn, missedOn) > 0) {
        return missedOn;
      }
    }
  }

  if (compareDates(obligation, today) >= 0) return null;
  if (doneOn !== null && compareDates(doneOn, obligation) <= 0) return null;
  return obligation;
}

export function isOpenNow(task: StoredTask): boolean {
  return task.status === "needsAction" && !isGoneFromGoogle(task);
}

export function completedLate(task: StoredTask, timeZone: string, today: string): boolean {
  const missed = missDate(task, timeZone, today);
  const doneOn = completedOn(task, timeZone);
  return missed !== null && doneOn !== null && compareDates(doneOn, missed) > 0;
}

export function missReason(task: StoredTask, timeZone: string, today: string): string {
  const missed = missDate(task, timeZone, today);
  if (!missed) return "";
  const doneOn = completedOn(task, timeZone);
  if (isGoneFromGoogle(task) && doneOn === null) {
    return "Left unfinished, then removed from Google Tasks";
  }
  if (doneOn && compareDates(doneOn, missed) > 0) {
    return `Finished late on ${doneOn}`;
  }
  if (task.due_date) {
    return `Still open after the due day, ${task.due_date.slice(0, 10)}`;
  }
  return "Still open two days after it first appeared";
}
