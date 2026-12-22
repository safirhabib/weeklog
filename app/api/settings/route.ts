import { isValidTimeZone } from "@/lib/dates";
import { rejectCrossSiteMutation } from "@/lib/request-guard";
import { seedSampleWeek } from "@/lib/sample";
import { getSettings, setTimezone } from "@/lib/settings";

export async function POST(request: Request) {
  const blocked = rejectCrossSiteMutation(request);
  if (blocked) return blocked;
  const body = (await request.json().catch(() => null)) as { timezone?: string } | null;
  const timezone = body?.timezone?.trim() ?? "";
  if (!isValidTimeZone(timezone)) {
    return Response.json({ error: "Choose a valid time zone" }, { status: 400 });
  }
  await setTimezone(timezone);
  const settings = await getSettings();
  if (settings.source === "sample") {
    await seedSampleWeek(timezone, true);
  }
  return Response.json({ timezone });
}
