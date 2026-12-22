import assert from "node:assert/strict";
import test from "node:test";
import { missDate } from "./classify";
import type { StoredTask } from "./types";

function task(overrides: Partial<StoredTask>): StoredTask {
  return {
    id: "t1",
    list_id: "l1",
    list_title: "School",
    title: "Problem set",
    notes: null,
    status: "needsAction",
    due_date: "2026-12-21",
    completed_at: null,
    google_updated_at: null,
    hidden: false,
    deleted: false,
    first_seen_at: "2026-12-20T15:00:00.000Z",
    last_seen_at: "2026-12-22T15:00:00.000Z",
    vanished_at: null,
    source: "sample",
    ...overrides,
  };
}

const zone = "America/Edmonton";
const today = "2026-12-22";

test("a task due today stays open instead of missed", () => {
  assert.equal(missDate(task({ due_date: today }), zone, today), null);
});

test("a task still open after its due day is missed on that day", () => {
  assert.equal(missDate(task({ due_date: "2026-12-21" }), zone, today), "2026-12-21");
});

test("finishing on the due day is not a miss", () => {
  assert.equal(
    missDate(
      task({
        status: "completed",
        completed_at: "2026-12-21T20:00:00.000-07:00",
      }),
      zone,
      today,
    ),
    null,
  );
});

test("finishing the next day still counts as missed on the due day", () => {
  assert.equal(
    missDate(
      task({
        status: "completed",
        completed_at: "2026-12-22T18:00:00.000Z",
      }),
      zone,
      today,
    ),
    "2026-12-21",
  );
});

test("an undated task is missed two days after it was first seen", () => {
  assert.equal(
    missDate(
      task({
        due_date: null,
        first_seen_at: "2026-12-19T16:00:00.000Z",
      }),
      zone,
      today,
    ),
    "2026-12-21",
  );
});

test("an unfinished task that vanished from Google is kept as missed", () => {
  assert.equal(
    missDate(
      task({
        due_date: "2026-12-21",
        deleted: true,
        vanished_at: "2026-12-22T06:00:00.000Z",
      }),
      zone,
      today,
    ),
    "2026-12-21",
  );
});
