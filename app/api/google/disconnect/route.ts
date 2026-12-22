import { disconnectGoogle } from "@/lib/google";
import { rejectCrossSiteMutation } from "@/lib/request-guard";
import { seedSampleWeek } from "@/lib/sample";
import { getSettings } from "@/lib/settings";

export async function POST(request: Request) {
  const blocked = rejectCrossSiteMutation(request);
  if (blocked) return blocked;
  await disconnectGoogle();
  const settings = await getSettings();
  await seedSampleWeek(settings.timezone);
  return Response.json({ ok: true });
}
