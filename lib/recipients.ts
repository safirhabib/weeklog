import { sql } from "./db";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MAX_REPORT_RECIPIENTS = 20;

export function normalizeEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  if (email.length === 0 || email.length > 254) return null;
  if (email.includes("\n") || email.includes("\r") || email.includes(",")) return null;
  if (!EMAIL_PATTERN.test(email)) return null;
  return email;
}

export async function listRecipients(): Promise<string[]> {
  const rows = await sql<{ email: string }>(
    "select email from report_recipients order by email",
  );
  return rows.map((row) => row.email);
}

export async function addRecipient(email: string): Promise<void> {
  const existing = await listRecipients();
  if (existing.includes(email)) return;
  if (existing.length >= MAX_REPORT_RECIPIENTS) {
    throw new Error(`Weeklog can send weekly reports to at most ${MAX_REPORT_RECIPIENTS} addresses`);
  }
  await sql(
    "insert into report_recipients (email) values ($1) on conflict (email) do nothing",
    [email],
  );
}

export async function removeRecipient(email: string): Promise<void> {
  await sql("delete from report_recipients where email = $1", [email]);
}
