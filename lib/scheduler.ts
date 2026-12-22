import { calendarDate, startOfWeek, weekdayIndex, zonedHour } from "./dates";
import { previousWeekStart, sendWeekReport } from "./report";
import { listRecipients } from "./recipients";
import { getSettings } from "./settings";
import { runSync } from "./sync";

const globalScheduler = globalThis as unknown as { weeklogScheduler?: boolean };

async function maybeSendWeeklyReport() {
  const settings = await getSettings();
  if (settings.source !== "google") return;
  const recipients = await listRecipients();
  if (recipients.length === 0) return;

  const now = new Date();
  const today = calendarDate(now, settings.timezone);
  const weekStart = startOfWeek(today);
  const mondayMorning =
    weekdayIndex(today) === 1 ? zonedHour(now, settings.timezone) >= 8 : today > weekStart;
  if (!mondayMorning) return;

  await sendWeekReport(previousWeekStart(today), "weekly");
}

export function startScheduler() {
  if (globalScheduler.weeklogScheduler) return;
  globalScheduler.weeklogScheduler = true;

  const tick = () => {
    void runSync("schedule").catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Scheduled sync failed";
      console.error(message);
    });
    void maybeSendWeeklyReport().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Weekly report failed";
      console.error(message);
    });
  };

  setTimeout(tick, 5_000);
  setInterval(tick, 15 * 60 * 1000);
}
