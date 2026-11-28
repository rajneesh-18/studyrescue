
import test from "node:test";
import assert from "node:assert/strict";
import * as C from "../../shared/index.js";

const today = C.parseLocalDate("2026-11-28");

test("pilot summary has counts and no topic names or dates", () => {
  const secret = "ThermodynamicsSecret";
  const plan = C.buildPlan({
    examDate: "2026-12-19",
    dailyHours: 2,
    topics: [{ name: secret, confidence: 2 }]
  }, today);
  plan.days[0].tasks[0].done = true;
  const summary = C.pilotSummary({
    plan: plan,
    stats: {
      firstPlanOn: "2026-11-01",
      missed: 2,
      catchups: 1,
      commands: { today: 4, done: 1, heard: "secret phrase" }
    }
  }, today, "2.0.0");
  assert.match(summary, /StudyRescue 2\.0\.0/);
  assert.match(summary, /days since first plan: 27/);
  assert.match(summary, /minutes done:/);
  assert.match(summary, /tasks done:/);
  assert.match(summary, /missed-day replans: 2/);
  assert.match(summary, /catch-ups: 1/);
  assert.match(summary, /today 4/);
  assert.match(summary, /streak:/);
  assert.equal(summary.includes(secret), false);
  assert.equal(summary.includes("2026"), false);
  assert.equal(summary.includes("secret phrase"), false);
});

test("calendar export uses CRLF and escapes reserved characters", () => {
  const plan = {
    days: [{
      date: "2026-11-28",
      tasks: [{ topic: "Acids, bases; and \\salts", type: "study", minutes: 120 }]
    }]
  };
  const ics = C.buildIcs(plan, 18, 0);
  assert.equal(ics.includes("\r\n"), true);
  assert.equal(/(^|[^\r])\n/.test(ics), false);
  assert.match(ics, /DTSTART:20261128T180000/);
  assert.match(ics, /SUMMARY:StudyRescue: 1 task\\, 2 h/);
  assert.match(ics, /Acids\\, bases\\; and \\\\salts/);
  assert.match(ics, /END:VCALENDAR\r\n$/);
});

test("a hard rating updates confidence and adds a revision two days later", () => {
  const plan = C.buildPlan({
    examDate: "2026-12-19",
    dailyHours: 3,
    topics: [{ name: "Optics", confidence: 4 }]
  }, today);
  const hard = C.applyFeel(plan, "Optics", 2, today);
  assert.equal(hard.topics[0].confidence, 2);
  assert.ok(hard.days[0].tasks.every((task) => task.topic !== "Optics" || task.confidence === 2));
  const host = hard.days.find((day) => day.date === "2026-11-30");
  const added = host.tasks.find((task) => task.type === "revision" && task.minutes === 15);
  assert.ok(added);
  const easy = C.applyFeel(plan, "Optics", 5, today);
  assert.equal(easy.topics[0].confidence, 5);
  const later = easy.days.find((day) => day.date === "2026-11-30");
  assert.equal(later.tasks.some((task) => task.id.endsWith("-revision-2")), false);
  assert.equal(C.parseCommand("that was hard", ["Optics"]).score, 2);
  assert.equal(C.parseCommand("that was easy", ["Optics"]).score, 5);
});
