import assert from "node:assert/strict";
import test from "node:test";
import { normalizeEmail } from "./recipients";
import { previousWeekStart, renderWeekReport } from "./report";

test("email addresses are trimmed and lowercased", () => {
  assert.equal(normalizeEmail("  Person@Example.COM "), "person@example.com");
});

test("invalid email addresses are rejected", () => {
  assert.equal(normalizeEmail("not-an-email"), null);
  assert.equal(normalizeEmail("a@b"), null);
  assert.equal(normalizeEmail("one@example.com, two@example.com"), null);
});

test("the previous week starts seven days before this Monday", () => {
  assert.equal(previousWeekStart("2026-12-22"), "2026-12-14");
});

test("the report lists completed and missed tasks", () => {
  const rendered = renderWeekReport({
    weekStart: "2026-12-14",
    weekEnd: "2026-12-20",
    weekLabel: "Mon, Dec 14 – Sun, Dec 20",
    source: "google",
    completed: [
      { title: "Submit notes", listTitle: "School", day: "2026-12-16", late: false },
    ],
    missed: [
      {
        title: "Renew the form",
        listTitle: "Personal",
        day: "2026-12-18",
        reason: "Still open after the due day, 2026-12-18",
      },
    ],
    completedCount: 1,
    missedCount: 1,
    onTimeRate: 50,
  });

  assert.match(rendered.subject, /Dec 14/);
  assert.match(rendered.text, /Submit notes/);
  assert.match(rendered.text, /Renew the form/);
  assert.match(rendered.html, /Renew the form/);
});
