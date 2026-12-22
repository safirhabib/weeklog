export type TaskSource = "sample" | "google";

export type StoredTask = {
  id: string;
  list_id: string;
  list_title: string;
  title: string;
  notes: string | null;
  status: "needsAction" | "completed";
  due_date: string | null;
  completed_at: string | null;
  google_updated_at: string | null;
  hidden: boolean;
  deleted: boolean;
  first_seen_at: string;
  last_seen_at: string;
  vanished_at: string | null;
  source: TaskSource;
};

export type SettingsRow = {
  timezone: string;
  source: TaskSource;
  google_email: string | null;
  refresh_token: string | null;
  access_token: string | null;
  access_token_expires_at: string | null;
  last_sync_at: string | null;
  last_sync_status: string | null;
  last_sync_error: string | null;
  sample_seeded_at: string | null;
};

export type TaskView = {
  id: string;
  title: string;
  listTitle: string;
  notes: string | null;
  dueDate: string | null;
  completedAt: string | null;
  completedLate: boolean;
  goneFromGoogle: boolean;
  stillInGoogle: boolean;
  reason: string;
};

export type DashboardPayload = {
  timezone: string;
  today: string;
  todayLabel: string;
  weekStart: string;
  weekEnd: string;
  weekLabel: string;
  source: TaskSource;
  googleConfigured: boolean;
  googleRedirectUri: string | null;
  googleEmail: string | null;
  reportRecipients: string[];
  mailConfigured: boolean;
  mailStatus: string;
  lastReportLabel: string | null;
  lastReportError: string | null;
  lastSyncAt: string | null;
  lastSyncLabel: string | null;
  lastSyncStatus: string | null;
  lastSyncError: string | null;
  stats: {
    completedToday: number;
    openNow: number;
    missedThisWeek: number;
    completedThisWeek: number;
    onTimeRate: number | null;
    goneFromGoogle: number;
    completedLate: number;
  };
  completedToday: TaskView[];
  openTasks: TaskView[];
  missedByDay: {
    date: string;
    label: string;
    tasks: TaskView[];
  }[];
  daily: {
    date: string;
    label: string;
    completed: number;
    missed: number;
    isToday: boolean;
  }[];
  byList: {
    list: string;
    missed: number;
    completed: number;
  }[];
  recentWeeks: {
    weekStart: string;
    label: string;
    completed: number;
    missed: number;
    onTimeRate: number | null;
  }[];
};
