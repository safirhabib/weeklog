import { syncGoogle } from "./google";
import { seedSampleWeek, syncSample } from "./sample";
import { getSettings, markSync } from "./settings";
import type { TaskSource } from "./types";

let syncing: Promise<void> | null = null;

export async function ensureReady(): Promise<void> {
  const settings = await getSettings();
  if (settings.source === "sample") {
    await seedSampleWeek(settings.timezone);
  }
}

export async function runSync(reason: string): Promise<{ source: TaskSource; taskCount: number }> {
  if (syncing) {
    await syncing;
    const settings = await getSettings();
    return { source: settings.source, taskCount: 0 };
  }

  let result = { source: "sample" as TaskSource, taskCount: 0 };
  syncing = (async () => {
    const settings = await getSettings();
    const source = settings.source;
    try {
      const taskCount =
        source === "google"
          ? await syncGoogle(settings)
          : await syncSample(settings.timezone);
      await markSync(source, true, taskCount, null);
      result = { source, taskCount };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Sync failed";
      await markSync(source, false, 0, message);
      throw error;
    }
  })().finally(() => {
    syncing = null;
  });

  await syncing;
  void reason;
  return result;
}
