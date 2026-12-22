import { rejectCrossSiteMutation } from "@/lib/request-guard";
import { seedSampleWeek } from "@/lib/sample";
import { getSettings, markSync } from "@/lib/settings";

export async function POST(request: Request) {
  const blocked = rejectCrossSiteMutation(request);
  if (blocked) return blocked;
  const settings = await getSettings();
  if (settings.source !== "sample") {
    return Response.json(
      { error: "Disconnect Google Tasks before restoring the sample week" },
      { status: 409 },
    );
  }
  await seedSampleWeek(settings.timezone, true);
  await markSync("sample", true, 0, null);
  return Response.json({ ok: true });
}
