import { sql } from "./db";
import type { SettingsRow, TaskSource } from "./types";

export async function getSettings(): Promise<SettingsRow> {
  const rows = await sql<SettingsRow>(
    `select timezone, source, google_email, refresh_token, access_token,
            access_token_expires_at::text, last_sync_at::text, last_sync_status,
            last_sync_error, sample_seeded_at::text
     from settings where id = 1`,
  );
  const row = rows[0];
  if (!row) {
    throw new Error("Settings row is missing");
  }
  return {
    ...row,
    source: row.source === "google" ? "google" : "sample",
  };
}

export async function setTimezone(timezone: string): Promise<void> {
  await sql("update settings set timezone = $1 where id = 1", [timezone]);
}

export async function markSync(
  source: TaskSource,
  ok: boolean,
  taskCount: number,
  error: string | null,
): Promise<void> {
  await sql(
    `insert into sync_runs (source, ok, task_count, error, finished_at)
     values ($1, $2, $3, $4, now())`,
    [source, ok, taskCount, error],
  );
  await sql(
    `update settings set
      last_sync_at = now(),
      last_sync_status = $1,
      last_sync_error = $2
     where id = 1`,
    [ok ? "ok" : "error", error],
  );
}
