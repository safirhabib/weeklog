"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { DashboardPayload, TaskView } from "@/lib/types";

const TIMEZONES = [
  "America/Edmonton",
  "America/Vancouver",
  "America/Toronto",
  "America/New_York",
  "America/Chicago",
  "UTC",
  "Europe/London",
];

function TaskRow({ task }: { task: TaskView }) {
  return (
    <li className="flex flex-col gap-1 border-b border-border/70 py-3 last:border-b-0">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-medium text-foreground">{task.title}</p>
        <Badge variant="outline">{task.listTitle}</Badge>
        {task.goneFromGoogle ? <Badge variant="secondary">Gone from Google</Badge> : null}
        {task.completedLate ? <Badge variant="destructive">Finished late</Badge> : null}
      </div>
      <p className="text-sm text-muted-foreground">{task.reason}</p>
      {task.notes ? <p className="text-sm text-muted-foreground">{task.notes}</p> : null}
    </li>
  );
}

function EmptyNote({ children }: { children: string }) {
  return <p className="py-6 text-sm text-muted-foreground">{children}</p>;
}

export function Dashboard() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [email, setEmail] = useState("");

  const load = useCallback(async () => {
    const response = await fetch("/api/dashboard", { cache: "no-store" });
    const payload = (await response.json()) as DashboardPayload & { error?: string };
    if (!response.ok) {
      throw new Error(payload.error || "Could not load this week's record");
    }
    setData(payload);
    setError(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const google = params.get("google");
    if (google) window.history.replaceState({}, "", "/");

    fetch("/api/dashboard", { cache: "no-store" })
      .then(async (response) => {
        const payload = (await response.json()) as DashboardPayload & { error?: string };
        if (!response.ok) {
          throw new Error(payload.error || "Could not load this week's record");
        }
        if (cancelled) return;
        setData(payload);
        if (google === "connected") {
          setNotice("Google Tasks is connected. The first sync is saved.");
        } else if (google === "missing-credentials") {
          setNotice("Add Google OAuth credentials before connecting an account.");
        } else if (google === "denied" || google === "failed") {
          setNotice("Google sign-in did not finish. The sample week is still available.");
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Could not load this week's record");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const maxBar = useMemo(() => {
    if (!data) return 1;
    return Math.max(1, ...data.daily.map((day) => Math.max(day.completed, day.missed)));
  }, [data]);

  async function runAction(label: string, request: () => Promise<Response>) {
    setBusy(label);
    try {
      const response = await request();
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(payload.error || `${label} failed`);
      await load();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : `${label} failed`);
      return false;
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-4 py-10">
        <p className="text-sm text-muted-foreground">Loading today&apos;s tasks and this week&apos;s misses…</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-28 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-16">
        <Alert variant="destructive">
          <AlertTitle>The weekly record could not be loaded</AlertTitle>
          <AlertDescription>{error ?? "Try again in a moment."}</AlertDescription>
        </Alert>
        <Button onClick={() => window.location.reload()}>Try again</Button>
      </main>
    );
  }

  const missedDays = data.missedByDay.filter((day) => day.tasks.length > 0);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:py-10">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p className="text-sm font-medium tracking-wide text-primary uppercase">Weeklog</p>
          <h1 className="mt-1 font-heading text-3xl tracking-tight sm:text-4xl">
            What got done, and what slipped
          </h1>
          <p className="mt-2 text-muted-foreground">
            {data.todayLabel}. Weeklog copies completed and unfinished Google Tasks, then keeps
            the misses after those tasks disappear from Google.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() =>
              runAction("Sync", () => fetch("/api/sync", { method: "POST" }))
            }
            disabled={busy !== null}
          >
            {busy === "Sync" ? "Syncing…" : "Sync now"}
          </Button>
          {data.source === "google" ? (
            <Button
              variant="outline"
              disabled={busy !== null}
              onClick={() =>
                runAction("Disconnect", () =>
                  fetch("/api/google/disconnect", { method: "POST" }),
                )
              }
            >
              Disconnect Google
            </Button>
          ) : (
            <Button variant="outline" onClick={() => setConnectOpen(true)}>
              Connect Google Tasks
            </Button>
          )}
        </div>
      </header>

      {notice ? (
        <Alert>
          <AlertTitle>Google Tasks</AlertTitle>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Something went wrong</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {data.lastSyncStatus === "error" && data.lastSyncError ? (
        <Alert variant="destructive">
          <AlertTitle>The last sync failed</AlertTitle>
          <AlertDescription>
            {data.lastSyncError} The history below is the last copy Weeklog saved.
          </AlertDescription>
        </Alert>
      ) : null}

      {data.source === "sample" ? (
        <Alert>
          <AlertTitle>Showing a sample week</AlertTitle>
          <AlertDescription>
            This is local sample history so the stats are usable before Google is connected.
            Syncing the sample also drops unfinished tasks that are more than two days past
            their due day, the way a cleared Google list would, and Weeklog keeps those misses.
          </AlertDescription>
        </Alert>
      ) : (
        <p className="text-sm text-muted-foreground">
          Connected as {data.googleEmail}.{" "}
          {data.lastSyncLabel ? `Last sync ${data.lastSyncLabel}.` : "Waiting for the first sync."}
        </p>
      )}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Completed today" value={String(data.stats.completedToday)} hint="Finished since midnight" />
        <StatCard label="Still unfinished" value={String(data.stats.openNow)} hint="Open in Google Tasks, or the sample list" />
        <StatCard label="Missed this week" value={String(data.stats.missedThisWeek)} hint={`${data.stats.goneFromGoogle} already gone from the list`} />
        <StatCard
          label="On-time rate"
          value={data.stats.onTimeRate === null ? "—" : `${data.stats.onTimeRate}%`}
          hint={`${data.stats.completedThisWeek} completed this week, ${data.stats.completedLate} finished late`}
        />
      </section>

      <Tabs defaultValue="today">
        <TabsList className="w-full max-w-md">
          <TabsTrigger value="today">Today</TabsTrigger>
          <TabsTrigger value="missed">Missed this week</TabsTrigger>
          <TabsTrigger value="stats">Statistics</TabsTrigger>
        </TabsList>

        <TabsContent value="today" className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Completed today</CardTitle>
              <CardDescription>Tasks finished on {data.todayLabel}.</CardDescription>
            </CardHeader>
            <CardContent>
              {data.completedToday.length === 0 ? (
                <EmptyNote>Nothing has been marked complete yet today.</EmptyNote>
              ) : (
                <ul>
                  {data.completedToday.map((task) => (
                    <TaskRow key={task.id} task={task} />
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Not finished yet</CardTitle>
              <CardDescription>
                Open tasks Weeklog can still see. A task due today stays here until the day ends.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {data.openTasks.length === 0 ? (
                <EmptyNote>No open tasks are left on the current lists.</EmptyNote>
              ) : (
                <ul>
                  {data.openTasks.map((task) => (
                    <TaskRow key={task.id} task={task} />
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="missed" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Missed tasks, {data.weekLabel}</CardTitle>
              <CardDescription>
                A dated task is missed if it was still unfinished after its due day. An undated
                task is missed if it is still unfinished two days after Weeklog first saw it.
                If Google removes it sooner, the miss is saved anyway.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-6">
              {missedDays.length === 0 ? (
                <EmptyNote>No missed tasks so far this week.</EmptyNote>
              ) : (
                missedDays.map((day) => (
                  <section key={day.date}>
                    <h2 className="text-sm font-medium">{day.label}</h2>
                    <ul>
                      {day.tasks.map((task) => (
                        <TaskRow key={task.id} task={task} />
                      ))}
                    </ul>
                  </section>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="stats" className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>This week by day</CardTitle>
              <CardDescription>Completions and misses for each day of this week.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {data.daily.map((day) => (
                <div key={day.date} className="grid grid-cols-[7.5rem_1fr] items-center gap-3">
                  <p className={day.isToday ? "text-sm font-medium" : "text-sm text-muted-foreground"}>
                    {day.label}
                  </p>
                  <div className="flex flex-col gap-1">
                    <Bar value={day.completed} max={maxBar} tone="done" label={`${day.completed} done`} />
                    <Bar value={day.missed} max={maxBar} tone="missed" label={`${day.missed} missed`} />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>By list</CardTitle>
              <CardDescription>Where this week&apos;s misses and completions came from.</CardDescription>
            </CardHeader>
            <CardContent>
              {data.byList.length === 0 ? (
                <EmptyNote>No lists have been synced yet.</EmptyNote>
              ) : (
                <ul>
                  {data.byList.map((list) => (
                    <li key={list.list} className="flex items-center justify-between border-b border-border/70 py-3 last:border-b-0">
                      <span>{list.list}</span>
                      <span className="text-sm text-muted-foreground">
                        {list.completed} done · {list.missed} missed
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Last four weeks</CardTitle>
              <CardDescription>On-time rate counts tasks finished on the day they were due.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul>
                {data.recentWeeks.map((week) => (
                  <li key={week.weekStart} className="flex flex-col gap-1 border-b border-border/70 py-3 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
                    <span>{week.label}</span>
                    <span className="text-sm text-muted-foreground">
                      {week.completed} completed · {week.missed} missed ·{" "}
                      {week.onTimeRate === null ? "no scored tasks" : `${week.onTimeRate}% on time`}
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Card>
        <CardHeader>
          <CardTitle>Weekly report emails</CardTitle>
          <CardDescription>
            Monday at 8:00 a.m. in the app time zone, Weeklog emails last week&apos;s completed
            and missed tasks to these addresses. Automatic sends start after Google Tasks is
            connected.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <form
            className="flex flex-col gap-2 sm:flex-row sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              const next = email.trim();
              if (!next) return;
              void runAction("Add email", () =>
                fetch("/api/recipients", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ email: next }),
                }),
              ).then((saved) => {
                if (saved) setEmail("");
              });
            }}
          >
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Label htmlFor="report-email">Email address</Label>
              <Input
                id="report-email"
                type="email"
                autoComplete="email"
                placeholder="name@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <Button type="submit" disabled={busy !== null || email.trim() === ""}>
              {busy === "Add email" ? "Adding…" : "Add email"}
            </Button>
          </form>

          {data.reportRecipients.length === 0 ? (
            <p className="text-sm text-muted-foreground">No report emails yet.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {data.reportRecipients.map((recipient) => (
                <li
                  key={recipient}
                  className="flex flex-col gap-2 rounded-lg border border-border/70 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="break-all text-sm">{recipient}</span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy !== null}
                    onClick={() =>
                      runAction("Remove email", () =>
                        fetch("/api/recipients", {
                          method: "DELETE",
                          headers: { "content-type": "application/json" },
                          body: JSON.stringify({ email: recipient }),
                        }),
                      )
                    }
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Button
              variant="outline"
              disabled={busy !== null || data.reportRecipients.length === 0 || !data.mailConfigured}
              onClick={() =>
                runAction("Send report", () => fetch("/api/reports/send", { method: "POST" }))
              }
            >
              {busy === "Send report" ? "Sending…" : "Send this week now"}
            </Button>
            <p className="text-sm text-muted-foreground">{data.mailStatus}</p>
          </div>
          {data.lastReportLabel ? (
            <p className="text-sm text-muted-foreground">{data.lastReportLabel}</p>
          ) : null}
          {data.lastReportError ? (
            <Alert variant="destructive">
              <AlertTitle>The last report did not send</AlertTitle>
              <AlertDescription>{data.lastReportError}</AlertDescription>
            </Alert>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Day boundary</CardTitle>
          <CardDescription>
            Completions and misses use this time zone. Edmonton is the default.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Select
            value={data.timezone}
            onValueChange={(value) => {
              if (!value || value === data.timezone) return;
              void runAction("Time zone", () =>
                fetch("/api/settings", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ timezone: value }),
                }),
              );
            }}
          >
            <SelectTrigger className="w-full sm:w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[data.timezone, ...TIMEZONES.filter((zone) => zone !== data.timezone)].map((zone) => (
                <SelectItem key={zone} value={zone}>
                  {zone}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {data.source === "sample" ? (
            <Button
              variant="outline"
              disabled={busy !== null}
              onClick={() =>
                runAction("Reset", () => fetch("/api/sample/reset", { method: "POST" }))
              }
            >
              Restore sample week
            </Button>
          ) : null}
          <p className="text-sm text-muted-foreground">
            {data.lastSyncLabel ? `Last sync ${data.lastSyncLabel}.` : "No sync has finished yet."}{" "}
            Weeklog also syncs on its own every 15 minutes while the app is running.
          </p>
        </CardContent>
      </Card>

      <Dialog open={connectOpen} onOpenChange={setConnectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Connect Google Tasks</DialogTitle>
            <DialogDescription>
              Weeklog needs read-only access so it can copy completed and unfinished tasks
              before Google clears or deletes them.
            </DialogDescription>
          </DialogHeader>
          {data.googleConfigured ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-muted-foreground">
                You will sign in with Google and approve Tasks access. The refresh token stays
                on the server.
              </p>
              {data.googleRedirectUri ? (
                <p className="text-sm text-muted-foreground">
                  In the Google Cloud OAuth client, add this authorized redirect URI, then open
                  Weeklog at that same host:{" "}
                  <span className="break-all font-medium text-foreground">{data.googleRedirectUri}</span>
                </p>
              ) : null}
              <Button nativeButton={false} render={<a href="/api/google/connect" />}>
                Continue to Google
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-2 text-sm text-muted-foreground">
              <p>Google credentials are not set on this machine yet, so the sample week stays in place.</p>
              <p>
                Create an OAuth client, enable the Google Tasks API, and set
                GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET. The README has the redirect URI
                to register.
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </main>
  );
}

function StatCard({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-3xl">{value}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}

function Bar({
  value,
  max,
  tone,
  label,
}: {
  value: number;
  max: number;
  tone: "done" | "missed";
  label: string;
}) {
  const width = `${Math.max(value === 0 ? 0 : 8, (value / max) * 100)}%`;
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 flex-1 rounded-full bg-muted">
        <div
          className={tone === "done" ? "h-2 rounded-full bg-primary" : "h-2 rounded-full bg-destructive/80"}
          style={{ width }}
        />
      </div>
      <span className="w-20 text-xs text-muted-foreground">{label}</span>
    </div>
  );
}
