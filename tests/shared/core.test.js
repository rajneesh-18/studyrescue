
import test from "node:test";
import assert from "node:assert/strict";
import * as C from "../../shared/index.js";

const today = C.parseLocalDate("2026-11-14");

function iso(date) {
  return C.formatISODate(date);
}
function examIn(days) {
  return iso(C.addDays(today, days));
}
function planFor(days, hours, topics) {
  return C.buildPlan({ examDate: examIn(days), dailyHours: hours, topics: topics }, today);
}
function studyMinutes(plan, name) {
  return plan.days.reduce((sum, day) => {
    return sum + day.tasks.filter((task) => task.topic === name && task.type === "study")
      .reduce((inner, task) => inner + task.minutes, 0);
  }, 0);
}
function mocks(plan) {
  return plan.days.flatMap((day) => day.tasks.filter((task) => task.type === "mock"));
}
function firstStudy(plan, name) {
  return plan.days.findIndex((day) => day.tasks.some((task) => task.topic === name && task.type === "study"));
}

test("spoken topics: examples, number words, clamp, bare topics, ignored confidence", () => {
  assert.equal(C.parseSpokenTopics("algebra confidence two"), "Algebra - 2");
  assert.equal(C.parseSpokenTopics("cells confidence nine"), "Cells - 5");
  assert.equal(C.parseSpokenTopics("algebra confidence zero"), "Algebra - 1");
  assert.equal(C.parseSpokenTopics("algebra confidence oh"), "Algebra - 1");
  assert.equal(C.parseSpokenTopics("algebra confidence to"), "Algebra - 2");
  assert.equal(C.parseSpokenTopics("algebra confidence too"), "Algebra - 2");
  assert.equal(C.parseSpokenTopics("algebra confidence for"), "Algebra - 4");
  assert.equal(C.parseSpokenTopics("algebra confidence 2"), "Algebra - 2");
  assert.equal(C.parseSpokenTopics("algebra confidence ten"), "Algebra - 5");
  assert.equal(C.parseSpokenTopics("photosynthesis"), "Photosynthesis - 3");
  assert.equal(C.parseSpokenTopics("confidence nine"), "");
  assert.equal(C.parseSpokenTopics(""), "");
  assert.equal(C.parseSpokenTopics(null), "");
  assert.equal(
    C.parseSpokenTopics("algebra confidence two and cells, optics confidence five"),
    "Algebra - 2\nCells - 3\nOptics - 5"
  );
  assert.equal(
    C.parseSpokenTopics("thermodynamics confidence two, organic chemistry confidence four"),
    "Thermodynamics - 2\nOrganic Chemistry - 4"
  );
  assert.equal(C.parseSpokenTopics("laws of motion confidence one"), "Laws of Motion - 1");
});

test("append skips a line identical to the current last line and never wipes the box", () => {
  assert.equal(C.appendTopicLines("Algebra - 2", "Cells - 3"), "Algebra - 2\nCells - 3");
  assert.equal(C.appendTopicLines("Algebra - 2", "Algebra - 2"), "Algebra - 2");
  assert.equal(C.appendTopicLines("Algebra - 2", ""), "Algebra - 2");
  assert.equal(C.appendTopicLines("", "Optics - 5"), "Optics - 5");
});

test("topic lines accept the three syntaxes and default to 3", () => {
  assert.deepEqual(C.parseTopics("Algebra - 2").topics[0], { name: "Algebra", confidence: 2 });
  assert.equal(C.parseTopics("Optics: 1").topics[0].confidence, 1);
  assert.equal(C.parseTopics("Waves 4/5").topics[0].confidence, 4);
  assert.equal(C.parseTopics("Mitosis").topics[0].confidence, 3);
  assert.equal(C.parseTopics("Chapter 3").topics[0].name, "Chapter 3");
  assert.equal(C.parseTopics("Chapter 3").topics[0].confidence, 3);
});

test("topic validation: missing name, range, duplicates, length, count, and the three-error cap", () => {
  assert.equal(C.parseTopics("   ").ok, false);
  assert.match(C.parseTopics("").errors.join(" "), /Add at least one topic/);
  assert.equal(C.parseTopics("Algebra - 9").ok, false);
  assert.match(C.parseTopics("Algebra - 0").errors[0], /Line 1/);
  assert.match(C.parseTopics(" - 2").errors[0], /Line 1/);
  assert.match(C.parseTopics("Algebra - 2\nalgebra - 5").errors[0], /Line 2/);
  assert.match(C.parseTopics("x".repeat(81)).errors[0], /80/);
  const many = Array.from({ length: 61 }, (_, i) => "Topic " + i + " - 3").join("\n");
  assert.equal(C.parseTopics(many).ok, false);
  const bad = [" - 1", "Nope - 9", "Algebra - 2", "algebra - 3", "y".repeat(90)].join("\n");
  const errors = C.parseTopics(bad).errors;
  assert.equal(errors.length, 4);
  assert.equal(errors[3], "Check the other lines too.");
  assert.match(errors[0], /^Line /);
});

test("form validation uses the exact messages", () => {
  assert.equal(C.validateForm("", "2", "Algebra - 2", today).errors.exam, "Choose your exam date.");
  assert.equal(C.validateForm("2026-02-31", "2", "Algebra - 2", today).errors.exam, "That exam date does not look valid.");
  assert.equal(C.validateForm("2026-11-13", "2", "Algebra - 2", today).errors.exam, "That exam date is in the past. Pick today or a later day.");
  assert.equal(C.validateForm("2028-01-01", "2", "Algebra - 2", today).errors.exam, "That is more than a year away. Pick a date within 365 days.");
  assert.equal(C.validateForm("2026-11-20", "", "Algebra - 2", today).errors.hours, "Daily hours must be a whole number from 1 to 12.");
  assert.equal(C.validateForm("2026-11-20", "1.5", "Algebra - 2", today).errors.hours, "Daily hours must be a whole number from 1 to 12.");
  assert.equal(C.validateForm("2026-11-20", "13", "Algebra - 2", today).errors.hours, "Daily hours must be a whole number from 1 to 12.");
  assert.equal(C.validateForm("2026-11-20", "2", " \n ", today).errors.topics, "Add at least one topic. Put one topic on each line.");
  assert.equal(C.validateForm("2026-11-20", "2", "Algebra - 2", today).ok, true);
});

test("local dates survive month ends and reject impossible days", () => {
  assert.equal(iso(C.addDays(C.parseLocalDate("2026-01-31"), 1)), "2026-02-01");
  assert.equal(iso(C.addDays(C.parseLocalDate("2024-02-28"), 1)), "2024-02-29");
  assert.equal(iso(C.addDays(C.parseLocalDate("2024-02-29"), 1)), "2024-03-01");
  assert.equal(C.parseLocalDate("2026-02-29"), null);
  assert.equal(C.parseLocalDate("2026-11-31"), null);
  assert.equal(C.daysBetween("2026-01-31", "2026-03-01"), 29);
  assert.equal(C.daysBetween("2026-11-14", "2026-11-14"), 0);
});

test("study minutes match unit × (6 − confidence) and weak topics start sooner", () => {
  const plan = planFor(20, 4, [
    { name: "Strong", confidence: 5 },
    { name: "Mid", confidence: 3 },
    { name: "Weak", confidence: 1 }
  ]);
  assert.equal(studyMinutes(plan, "Weak"), 300);
  assert.equal(studyMinutes(plan, "Mid"), 120);
  assert.equal(studyMinutes(plan, "Strong"), 25);
  assert.equal(studyMinutes(planFor(20, 3, [{ name: "B", confidence: 2 }]), "B"), 200);
  assert.equal(studyMinutes(planFor(20, 3, [{ name: "D", confidence: 4 }]), "D"), 60);
  assert.ok(firstStudy(plan, "Weak") < firstStudy(plan, "Strong"));
  assert.equal(plan.days.length, 20);
  assert.equal(plan.days[18].revisionOnly, true);
  assert.equal(plan.days[19].revisionOnly, true);
  assert.equal(plan.days[17].revisionOnly, false);
  assert.ok(plan.days[18].tasks.every((task) => task.type !== "study"));
});

test("revisions land 1, 3 and 7 days after the last study chunk", () => {
  const plan = planFor(30, 3, [{ name: "Weak", confidence: 1 }, { name: "Strong", confidence: 5 }]);
  const indexes = plan.days.map((day, index) => (
    day.tasks.some((task) => task.topic === "Weak" && task.type === "study") ? index : -1
  )).filter((index) => index >= 0);
  const last = indexes[indexes.length - 1];
  [1, 3, 7].forEach((gap) => {
    assert.ok(plan.days[last + gap].tasks.some((task) => task.topic === "Weak" && task.type === "revision" && task.minutes === 15));
  });
  assert.equal(plan.days.filter((day) => day.date >= examIn(30)).length, 0);
});

test("mock tests: none under 8 days, one from 8 to 17, two from 18, inside the revision window", () => {
  [7, 8, 17, 18].forEach((days) => {
    const plan = planFor(days, 2, [{ name: "A", confidence: 3 }]);
    const found = mocks(plan);
    const expected = days >= 18 ? 2 : days >= 8 ? 1 : 0;
    assert.equal(found.length, expected, "days " + days);
    found.forEach((task) => {
      assert.equal(task.minutes, 120);
      const host = plan.days.find((day) => day.tasks.includes(task));
      assert.equal(host.revisionOnly, true);
    });
  });
  const short = planFor(3, 2, [{ name: "A", confidence: 2 }]);
  assert.equal(short.days[2].revisionOnly, true);
  assert.equal(short.days[0].revisionOnly, false);
  assert.equal(mocks(short).length, 0);
});

test("edge cases do not throw and never drop a topic", () => {
  const none = planFor(0, 2, [{ name: "Solo", confidence: 3 }]);
  assert.equal(none.days.length, 0);
  assert.match(none.message, /no study days/i);
  const one = planFor(1, 2, [{ name: "Solo", confidence: 2 }]);
  assert.equal(one.days.length, 1);
  assert.equal(studyMinutes(one, "Solo"), 200);
  const crowded = planFor(3, 1, Array.from({ length: 6 }, (_, i) => ({ name: "Item " + (i + 1), confidence: 4 })));
  assert.equal(new Set(crowded.days.flatMap((day) => day.tasks.map((task) => task.topic))).size, 6);
  const hundred = Array.from({ length: 100 }, (_, i) => ({ name: "Topic " + (i + 1), confidence: (i % 5) + 1 }));
  const packed = C.buildPlan({ examDate: examIn(3), dailyHours: 1, topics: hundred }, today);
  assert.equal(packed.days.length, 3);
  assert.equal(new Set(packed.days.flatMap((day) => day.tasks.map((task) => task.topic))).size, 100);
  assert.ok(packed.warning);
  assert.equal(planFor(12, 3, [{ name: "Easy", confidence: 5 }]).warning, "");
});

test("replan keeps finished tasks and still hits the study target", () => {
  const topics = [{ name: "Calculus", confidence: 1 }, { name: "Optics", confidence: 3 }];
  const plan = planFor(14, 3, topics);
  const host = plan.days.find((day) => day.tasks.length >= 2 && day.tasks.some((task) => task.topic === "Calculus" && task.type === "study"));
  const done = host.tasks.find((task) => task.topic === "Calculus" && task.type === "study");
  done.done = true;
  const next = C.replan(plan, C.addDays(today, 1), today);
  assert.ok(next.days.some((day) => day.tasks.some((task) => task.id === done.id && task.done)));
  assert.equal(studyMinutes(next, "Calculus"), 300);
  assert.equal(studyMinutes(next, "Optics"), 120);
  assert.ok(next.days.some((day) => day.missed));
});

test("a replan with no days left keeps the current plan", () => {
  const plan = planFor(5, 2, [{ name: "A", confidence: 3 }]);
  const out = C.replan(plan, C.addDays(today, 5), today);
  assert.equal(out.unchanged, true);
  assert.match(out.message, /Your current plan is unchanged/);
  assert.equal(out.days.length, plan.days.length);
});

test("burnout levels: ok, watch, over, and the long-day warning", () => {
  const ok = C.burnout({
    days: [{ date: "2026-11-16", tasks: [{ minutes: 60, type: "study" }] }],
    dailyHours: 3
  }, 3);
  assert.equal(ok.level, "ok");
  assert.match(ok.label, /Monday 16 November/);
  assert.match(ok.label, /1 hour planned \/ 3 hours available/);

  const watch = C.burnout({
    days: [{ date: "2026-11-12", tasks: [{ minutes: 150 }] }]
  }, 3);
  assert.equal(watch.level, "watch");
  assert.ok(watch.advice.length > 0);

  const streak = C.burnout({
    days: Array.from({ length: 5 }, (_, i) => ({
      date: iso(C.addDays(today, i)),
      tasks: [{ minutes: 160 }]
    }))
  }, 3);
  assert.equal(streak.level, "watch");
  assert.equal(streak.heavyStreak, 5);

  const over = C.burnout({
    days: [{ date: "2026-11-12", tasks: [{ minutes: 200 }] }]
  }, 3);
  assert.equal(over.level, "over");
  assert.equal(over.overloadedDays, 1);
  assert.match(over.advice.join(" "), /Raise your daily hours/);

  const longDay = C.burnout({ days: [{ date: "2026-11-12", tasks: [{ minutes: 60 }] }] }, 9);
  assert.match(longDay.advice.join(" "), /hard to sustain/);
  assert.equal(C.burnout({ days: [] }, 2).level, "idle");
});

test("progress: percent, per-topic bars, and a streak of fully finished days", () => {
  const plan = planFor(8, 3, [{ name: "A", confidence: 4 }, { name: "B", confidence: 2 }]);
  plan.days[0].tasks.forEach((task) => { task.done = true; });
  const stats = C.progress(plan, today);
  assert.equal(stats.streak, 1);
  assert.equal(stats.daysToExam, 8);
  assert.ok(stats.percent > 0 && stats.percent < 100);
  assert.equal(stats.topics.length, 2);
  plan.days[0].tasks[0].done = false;
  assert.equal(C.progress(plan, today).streak, 0);
});

test("parseCommand covers each type, Hinglish, and fuzzy topic matching", () => {
  const names = ["Thermodynamics", "Organic Chemistry", "Optics"];
  assert.equal(C.parseCommand("what should I study today", names).type, "today");
  assert.equal(C.parseCommand("what's today?", names).type, "today");
  assert.equal(C.parseCommand("today's plan", names).type, "today");
  assert.equal(C.parseCommand("aaj kya padhna hai", names).type, "today");
  assert.equal(C.parseCommand("I missed a day", names).type, "missed");
  assert.equal(C.parseCommand("I missed yesterday", names).type, "missed");
  assert.equal(C.parseCommand("replan", names).type, "missed");
  assert.equal(C.parseCommand("catch up", names).type, "catchup");
  assert.equal(C.parseCommand("catch up from today", names).type, "catchup");
  assert.equal(C.parseCommand("how am I doing", names).type, "progress");
  assert.equal(C.parseCommand("progress", names).type, "progress");
  assert.equal(C.parseCommand("how many days left", names).type, "progress");
  const done = C.parseCommand("mark thermodynamics done", names);
  assert.equal(done.type, "done");
  assert.equal(done.topic, "Thermodynamics");
  assert.equal(C.parseCommand("I finished organic chemistry", names).topic, "Organic Chemistry");
  assert.equal(C.parseCommand("thermodynamics ho gaya", names).topic, "Thermodynamics");
  assert.equal(C.parseCommand("mark thermo done", names).topic, "Thermodynamics");
  assert.equal(C.parseCommand("mark optcs done", names).topic, "Optics");
  assert.equal(C.parseCommand("mark zebra done", names).topic, null);
  const unknown = C.parseCommand("play some music", names);
  assert.equal(unknown.type, "unknown");
  assert.match(unknown.heard, /music/);
});

test("sanitizeState drops hostile shapes and keeps safe fields", () => {
  assert.equal(C.sanitizeState(null), null);
  assert.equal(C.sanitizeState([]), null);
  assert.equal(C.sanitizeState("nope"), null);
  const clean = C.sanitizeState({
    examDate: "2026-12-01",
    hoursText: "3",
    topicsText: "Algebra - 2",
    theme: "dark",
    readAloud: false,
    selectedDate: "bad",
    plan: {
      days: [
        { date: "nope", tasks: [] },
        {
          date: "2026-11-16",
          tasks: [
            { topic: "<img>", type: "study", minutes: -5, confidence: 99 },
            { topic: "x", type: "bogus", minutes: 10 },
            { topic: "Algebra", type: "study", minutes: 50, confidence: 2, done: true, doneOn: "2026-11-16" }
          ]
        }
      ],
      dailyHours: 3,
      examDate: "2026-12-01"
    }
  });
  assert.equal(clean.settings.theme, "dark");
  assert.equal(clean.settings.readAloud, false);
  assert.equal(clean.settings.selectedDate, "");
  assert.equal(clean.version, 1);
  assert.equal(clean.plan.days.length, 1);
  assert.equal(clean.plan.days[0].tasks.length, 2);
  assert.equal(clean.plan.days[0].tasks[0].minutes, 0);
  assert.equal(clean.plan.days[0].tasks[0].confidence, 5);
  assert.equal(clean.plan.days[0].tasks[1].done, true);
  assert.equal(clean.plan.days[0].tasks[1].topic, "Algebra");
});
