import { googleDueDate } from "./dates";
import { sql } from "./db";
import type { SettingsRow } from "./types";

const TASKS_SCOPE = "https://www.googleapis.com/auth/tasks.readonly";
const EMAIL_SCOPE = "openid email";

export function googleConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim(),
  );
}

export function redirectUri(request: Request): string {
  const configured = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (configured) return configured;
  const url = new URL(request.url);
  return `${url.origin}/api/google/callback`;
}

export function publicOrigin(request: Request): string {
  const configured = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (configured) return new URL(configured).origin;
  return new URL(request.url).origin;
}

export function googleAuthUrl(request: Request, state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
    redirect_uri: redirectUri(request),
    response_type: "code",
    scope: `${TASKS_SCOPE} ${EMAIL_SCOPE}`,
    access_type: "offline",
    prompt: "consent",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
};

async function exchangeToken(body: URLSearchParams): Promise<TokenResponse> {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  const payload = (await response.json()) as TokenResponse;
  if (!response.ok || !payload.access_token) {
    throw new Error(payload.error_description || payload.error || "Google token exchange failed");
  }
  return payload;
}

export async function saveGoogleConnection(code: string, request: Request): Promise<string> {
  const token = await exchangeToken(
    new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
      client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
      redirect_uri: redirectUri(request),
      grant_type: "authorization_code",
    }),
  );
  const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { authorization: `Bearer ${token.access_token}` },
  });
  const profile = (await profileResponse.json()) as { email?: string };
  const email = profile.email ?? "Google account";
  const expiresAt = new Date(Date.now() + (token.expires_in ?? 3500) * 1000).toISOString();
  await sql(
    `update settings set
      source = 'google',
      google_email = $1,
      refresh_token = coalesce($2, refresh_token),
      access_token = $3,
      access_token_expires_at = $4,
      last_sync_error = null
     where id = 1`,
    [email, token.refresh_token ?? null, token.access_token, expiresAt],
  );
  return email;
}

export async function disconnectGoogle(): Promise<void> {
  await sql(
    `update settings set
      source = 'sample',
      google_email = null,
      refresh_token = null,
      access_token = null,
      access_token_expires_at = null
     where id = 1`,
  );
}

async function accessToken(settings: SettingsRow): Promise<string> {
  const expires = settings.access_token_expires_at
    ? new Date(settings.access_token_expires_at).getTime()
    : 0;
  if (settings.access_token && expires - Date.now() > 60_000) {
    return settings.access_token;
  }
  if (!settings.refresh_token) {
    throw new Error("Google Tasks is not connected");
  }
  const token = await exchangeToken(
    new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
      client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
      refresh_token: settings.refresh_token,
      grant_type: "refresh_token",
    }),
  );
  const expiresAt = new Date(Date.now() + (token.expires_in ?? 3500) * 1000).toISOString();
  await sql(
    `update settings set access_token = $1, access_token_expires_at = $2 where id = 1`,
    [token.access_token, expiresAt],
  );
  return token.access_token!;
}

type GoogleTask = {
  id?: string;
  title?: string;
  notes?: string;
  status?: string;
  due?: string;
  completed?: string;
  updated?: string;
  hidden?: boolean;
  deleted?: boolean;
};

type GoogleList = { id?: string; title?: string };

async function googleGet<T>(url: string, token: string): Promise<T> {
  const response = await fetch(url, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Google Tasks request failed (${response.status}): ${text.slice(0, 180)}`);
  }
  return (await response.json()) as T;
}

async function listAll<T>(baseUrl: string, token: string): Promise<T[]> {
  const items: T[] = [];
  let pageToken = "";
  do {
    const url = new URL(baseUrl);
    url.searchParams.set("maxResults", "100");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const page = await googleGet<{ items?: T[]; nextPageToken?: string }>(url.toString(), token);
    items.push(...(page.items ?? []));
    pageToken = page.nextPageToken ?? "";
  } while (pageToken);
  return items;
}

export async function syncGoogle(settings: SettingsRow): Promise<number> {
  if (!googleConfigured()) {
    throw new Error("Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET before syncing Google Tasks");
  }
  const token = await accessToken(settings);
  const lists = await listAll<GoogleList>(
    "https://tasks.googleapis.com/tasks/v1/users/@me/lists",
    token,
  );
  const seen = new Set<string>();
  const now = new Date().toISOString();
  let count = 0;

  for (const list of lists) {
    if (!list.id) continue;
    const listTitle = list.title?.trim() || "Untitled list";
    await sql(
      `insert into task_lists (id, title, source, updated_at)
       values ($1, $2, 'google', $3)
       on conflict (id) do update set title = excluded.title, updated_at = excluded.updated_at`,
      [list.id, listTitle, now],
    );

    const tasksUrl = new URL(
      `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(list.id)}/tasks`,
    );
    tasksUrl.searchParams.set("showCompleted", "true");
    tasksUrl.searchParams.set("showHidden", "true");
    tasksUrl.searchParams.set("showDeleted", "true");
    const tasks = await listAll<GoogleTask>(tasksUrl.toString(), token);

    for (const task of tasks) {
      if (!task.id) continue;
      seen.add(task.id);
      count += 1;
      const title = task.title?.trim() || "Untitled task";
      const status = task.status === "completed" ? "completed" : "needsAction";
      const deleted = Boolean(task.deleted);
      await sql(
        `insert into tasks (
          id, list_id, list_title, title, notes, status, due_date, completed_at,
          google_updated_at, hidden, deleted, first_seen_at, last_seen_at, vanished_at, source
        ) values (
          $1, $2, $3, $4, $5, $6, $7, $8,
          $9, $10, $11, $12, $12, $13, 'google'
        )
        on conflict (id) do update set
          list_id = excluded.list_id,
          list_title = excluded.list_title,
          title = case when excluded.title = 'Untitled task' then tasks.title else excluded.title end,
          notes = coalesce(excluded.notes, tasks.notes),
          status = excluded.status,
          due_date = excluded.due_date,
          completed_at = excluded.completed_at,
          google_updated_at = excluded.google_updated_at,
          hidden = excluded.hidden,
          deleted = excluded.deleted,
          last_seen_at = excluded.last_seen_at,
          vanished_at = case when excluded.deleted then coalesce(tasks.vanished_at, excluded.last_seen_at) else null end,
          source = 'google'`,
        [
          task.id,
          list.id,
          listTitle,
          title,
          task.notes ?? null,
          status,
          googleDueDate(task.due),
          task.completed ?? null,
          task.updated ?? null,
          Boolean(task.hidden),
          deleted,
          now,
          deleted ? now : null,
        ],
      );
    }
  }

  const known = await sql<{ id: string }>(
    "select id from tasks where source = 'google' and vanished_at is null",
  );
  for (const row of known) {
    if (!seen.has(row.id)) {
      await sql(
        `update tasks
         set vanished_at = $2, deleted = true, last_seen_at = $2
         where id = $1 and source = 'google'`,
        [row.id, now],
      );
    }
  }

  return count;
}
