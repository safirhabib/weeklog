import { runSync } from "./sync";

const globalScheduler = globalThis as unknown as { weeklogScheduler?: boolean };

export function startScheduler() {
  if (globalScheduler.weeklogScheduler) return;
  globalScheduler.weeklogScheduler = true;

  const tick = () => {
    void runSync("schedule").catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Scheduled sync failed";
      console.error(message);
    });
  };

  setTimeout(tick, 5_000);
  setInterval(tick, 15 * 60 * 1000);
}
