import { calendarDate, startOfWeek } from "@/lib/dates";
import { rejectCrossSiteMutation } from "@/lib/request-guard";
import { sendWeekReport } from "@/lib/report";
import { getSettings } from "@/lib/settings";
import { runSync } from "@/lib/sync";

export async function POST(request: Request) {
  const blocked = rejectCrossSiteMutation(request);
  if (blocked) return blocked;
  try {
    await runSync("report");
    const settings = await getSettings();
    const weekStart = startOfWeek(calendarDate(new Date(), settings.timezone));
    const result = await sendWeekReport(weekStart, "manual");
    return Response.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not send the report";
    return Response.json({ error: message }, { status: 502 });
  }
}
