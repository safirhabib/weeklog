import { loadDashboard } from "@/lib/dashboard";
import { getSettings } from "@/lib/settings";
import { runSync } from "@/lib/sync";

export async function GET() {
  try {
    const settings = await getSettings();
    const stale =
      !settings.last_sync_at ||
      Date.now() - new Date(settings.last_sync_at).getTime() > 15 * 60 * 1000;
    if (stale) {
      try {
        await runSync("dashboard");
      } catch {
        // The dashboard still renders the last saved history and the sync error.
      }
    }
    const dashboard = await loadDashboard();
    return Response.json(dashboard, {
      headers: { "cache-control": "private, no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load the dashboard";
    return Response.json({ error: message }, { status: 500 });
  }
}
