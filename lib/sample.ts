import { addDays, calendarDate } from "./dates";
import { sql } from "./db";

type SampleSpec = {
  id: string;
  listId: string;
  listTitle: string;
  title: string;
  notes?: string;
  dueOffset: number | null;
  firstSeenOffset: number;
  completedOffset?: number;
  completedHour?: number;
  gone?: boolean;
};

const LISTS = [
  { id: "sample-school", title: "School" },
  { id: "sample-personal", title: "Personal" },
  { id: "sample-errands", title: "Errands" },
];

function specs(): SampleSpec[] {
  return [
    {
      id: "sample-lecture-notes",
      listId: "sample-school",
      listTitle: "School",
      title: "Review lecture notes",
      dueOffset: 0,
      firstSeenOffset: -1,
      completedOffset: 0,
      completedHour: 9,
    },
    {
      id: "sample-stretch",
      listId: "sample-personal",
      listTitle: "Personal",
      title: "Stretch for 10 minutes",
      dueOffset: 0,
      firstSeenOffset: 0,
      completedOffset: 0,
      completedHour: 7,
    },
    {
      id: "sample-lab-reflection",
      listId: "sample-school",
      listTitle: "School",
      title: "Submit lab reflection",
      notes: "Upload the PDF before the evening cutoff.",
      dueOffset: 0,
      firstSeenOffset: -1,
    },
    {
      id: "sample-weekly-update",
      listId: "sample-personal",
      listTitle: "Personal",
      title: "Draft weekly update",
      dueOffset: 0,
      firstSeenOffset: 0,
    },
    {
      id: "sample-oat-milk",
      listId: "sample-errands",
      listTitle: "Errands",
      title: "Buy oat milk",
      dueOffset: -1,
      firstSeenOffset: -2,
      completedOffset: -1,
      completedHour: 18,
    },
    {
      id: "sample-group-chat",
      listId: "sample-personal",
      listTitle: "Personal",
      title: "Reply to the project group chat",
      dueOffset: -1,
      firstSeenOffset: -1,
      completedOffset: -1,
      completedHour: 21,
    },
    {
      id: "sample-advisor",
      listId: "sample-school",
      listTitle: "School",
      title: "Email advisor about lab hours",
      dueOffset: -1,
      firstSeenOffset: -3,
      completedOffset: 0,
      completedHour: 11,
    },
    {
      id: "sample-thermo",
      listId: "sample-school",
      listTitle: "School",
      title: "Submit thermodynamics problem set",
      notes: "Problems 4 through 9.",
      dueOffset: -1,
      firstSeenOffset: -4,
      gone: true,
    },
    {
      id: "sample-dentist",
      listId: "sample-personal",
      listTitle: "Personal",
      title: "Call the dentist",
      dueOffset: null,
      firstSeenOffset: -3,
      gone: true,
    },
    {
      id: "sample-phone-bill",
      listId: "sample-personal",
      listTitle: "Personal",
      title: "Pay phone bill",
      dueOffset: -2,
      firstSeenOffset: -5,
      completedOffset: -2,
      completedHour: 16,
    },
    {
      id: "sample-library",
      listId: "sample-errands",
      listTitle: "Errands",
      title: "Return library book",
      dueOffset: -2,
      firstSeenOffset: -6,
      gone: true,
    },
    {
      id: "sample-chapter",
      listId: "sample-school",
      listTitle: "School",
      title: "Read chapter 4",
      dueOffset: 1,
      firstSeenOffset: 0,
    },
    {
      id: "sample-plants",
      listId: "sample-personal",
      listTitle: "Personal",
      title: "Water the plants",
      dueOffset: null,
      firstSeenOffset: 0,
    },
    {
      id: "sample-study-room",
      listId: "sample-school",
      listTitle: "School",
      title: "Book a study room",
      dueOffset: -8,
      firstSeenOffset: -10,
      completedOffset: -8,
      completedHour: 14,
    },
    {
      id: "sample-corrections",
      listId: "sample-school",
      listTitle: "School",
      title: "Finish problem set corrections",
      dueOffset: -9,
      firstSeenOffset: -11,
      gone: true,
    },
  ];
}

function zonedStamp(date: string, hour: number, timeZone: string): string {
  const target = `${date}T${String(hour).padStart(2, "0")}:15`;
  let utc = Date.parse(`${date}T${String(hour).padStart(2, "0")}:15:00.000Z`);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(utc));
    const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
    const shown = `${value("year")}-${value("month")}-${value("day")}T${value("hour")}:${value("minute")}`;
    const driftMinutes = (Date.parse(`${target}:00.000Z`) - Date.parse(`${shown}:00.000Z`)) / 60000;
    if (driftMinutes === 0) break;
    utc += driftMinutes * 60000;
  }
  return new Date(utc).toISOString();
}

export async function seedSampleWeek(timeZone: string, force = false): Promise<void> {
  const existing = await sql<{ count: string }>(
    "select count(*)::text as count from tasks where source = 'sample'",
  );
  if (!force && Number(existing[0]?.count ?? 0) > 0) return;

  if (force) {
    await sql("delete from tasks where source = 'sample'");
    await sql("delete from task_lists where source = 'sample'");
  }

  const today = calendarDate(new Date(), timeZone);
  const now = new Date().toISOString();

  for (const list of LISTS) {
    await sql(
      `insert into task_lists (id, title, source, updated_at)
       values ($1, $2, 'sample', $3)
       on conflict (id) do update set title = excluded.title, updated_at = excluded.updated_at`,
      [list.id, list.title, now],
    );
  }

  for (const spec of specs()) {
    const dueDate = spec.dueOffset === null ? null : addDays(today, spec.dueOffset);
    const firstSeenDate = addDays(today, spec.firstSeenOffset);
    const completedAt =
      spec.completedOffset === undefined
        ? null
        : zonedStamp(addDays(today, spec.completedOffset), spec.completedHour ?? 12, timeZone);
    const status = completedAt ? "completed" : "needsAction";
    const vanishOffset = spec.dueOffset ?? spec.firstSeenOffset + 2;
    const vanishedAt = spec.gone
      ? zonedStamp(addDays(today, Math.min(vanishOffset, -1)), 21, timeZone)
      : null;
    await sql(
      `insert into tasks (
        id, list_id, list_title, title, notes, status, due_date, completed_at,
        google_updated_at, hidden, deleted, first_seen_at, last_seen_at, vanished_at, source
      ) values (
        $1, $2, $3, $4, $5, $6, $7, $8,
        $9, $10, $11, $12, $13, $14, 'sample'
      )
      on conflict (id) do update set
        title = excluded.title,
        notes = excluded.notes,
        status = excluded.status,
        due_date = excluded.due_date,
        completed_at = excluded.completed_at,
        hidden = excluded.hidden,
        deleted = excluded.deleted,
        first_seen_at = excluded.first_seen_at,
        last_seen_at = excluded.last_seen_at,
        vanished_at = excluded.vanished_at`,
      [
        spec.id,
        spec.listId,
        spec.listTitle,
        spec.title,
        spec.notes ?? null,
        status,
        dueDate,
        completedAt,
        now,
        Boolean(spec.gone),
        Boolean(spec.gone),
        zonedStamp(firstSeenDate, 8, timeZone),
        vanishedAt ?? now,
        vanishedAt,
      ],
    );
  }

  await sql(
    "update settings set sample_seeded_at = $1, source = case when refresh_token is null then 'sample' else source end where id = 1",
    [now],
  );
}

export async function syncSample(timeZone: string): Promise<number> {
  await seedSampleWeek(timeZone);
  const today = calendarDate(new Date(), timeZone);
  const cutoff = addDays(today, -2);
  const now = new Date().toISOString();
  const stale = await sql<{ id: string; first_seen_at: string; due_date: string | null }>(
    `select id, first_seen_at::text, due_date::text
     from tasks
     where source = 'sample'
       and vanished_at is null
       and status = 'needsAction'`,
  );

  let dropped = 0;
  for (const task of stale) {
    const anchor = task.due_date?.slice(0, 10) ?? calendarDate(new Date(task.first_seen_at), timeZone);
    if (anchor <= cutoff) {
      await sql(
        `update tasks
         set vanished_at = $2, deleted = true, hidden = true, last_seen_at = $2
         where id = $1`,
        [task.id, now],
      );
      dropped += 1;
    }
  }

  const remaining = await sql<{ count: string }>(
    "select count(*)::text as count from tasks where source = 'sample'",
  );
  return Number(remaining[0]?.count ?? 0) + dropped * 0;
}
