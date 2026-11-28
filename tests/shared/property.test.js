
import test from "node:test";
import assert from "node:assert/strict";
import * as C from "../../shared/index.js";

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function studyTasks(plan, name) {
  const found = [];
  plan.days.forEach((day) => {
    day.tasks.forEach((task) => {
      if (task.topic === name && task.type === "study") found.push(Object.assign({ date: day.date }, task));
    });
  });
  return found;
}

function targetMinutes(confidence) {
  const unit = C.CONFIG.studyUnit[confidence];
  return unit * (C.CONFIG.sessionFactor - confidence);
}

function remainingStudy(plan) {
  let total = 0;
  (plan.days || []).forEach((day) => {
    day.tasks.forEach((task) => {
      if (task.type === "study" && !task.done) total += task.minutes;
    });
  });
  return total;
}

function finishedMap(plan) {
  const map = new Map();
  (plan.days || []).forEach((day) => {
    day.tasks.forEach((task) => {
      if (task.done) map.set(task.id, day.date);
    });
  });
  return map;
}

function assertUniqueIds(plan) {
  const ids = [];
  plan.days.forEach((day) => day.tasks.forEach((task) => ids.push(task.id)));
  assert.equal(ids.length, new Set(ids).size);
}

function revisionGapsOk(plan, topics) {
  const warned = /(\d+) revision/.exec(plan.warning || "");
  const dropped = warned ? Number(warned[1]) : 0;
  let missing = 0;
  const lastDate = plan.days.length ? plan.days[plan.days.length - 1].date : "";
  topics.forEach((topic) => {
    const studies = studyTasks(plan, topic.name);
    if (!studies.length) return;
    const last = studies[studies.length - 1].date;
    C.CONFIG.revisionOffsets.forEach((gap) => {
      const ideal = C.formatISODate(C.addDays(last, gap));
      let placed = null;
      plan.days.forEach((day) => {
        day.tasks.forEach((task) => {
          if (task.topic === topic.name && task.type === "revision" && task.id.endsWith("-" + gap)) placed = day.date;
        });
      });
      if (!placed) missing += 1;
      else if (placed !== ideal) assert.equal(placed, lastDate);
    });
  });
  assert.equal(missing, dropped);
}

test("random plans keep the planner invariants", () => {
  const rand = mulberry32(0x5eed);
  const origin = C.parseLocalDate("2026-11-28");
  for (let n = 0; n < 300; n += 1) {
    const count = 1 + Math.floor(rand() * 100);
    const days = Math.floor(rand() * 366);
    const hours = 1 + Math.floor(rand() * 12);
    const topics = [];
    for (let i = 0; i < count; i += 1) {
      topics.push({ name: "Topic " + i, confidence: 1 + Math.floor(rand() * 5) });
    }
    let plan;
    assert.doesNotThrow(() => {
      plan = C.buildPlan({
        examDate: C.formatISODate(C.addDays(origin, days)),
        dailyHours: hours,
        topics: topics
      }, origin);
    });
    const exam = C.formatISODate(C.addDays(origin, days));
    const start = C.formatISODate(origin);
    if (days === 0) {
      assert.equal(plan.days.length, 0);
      continue;
    }
    assert.equal(plan.days.length, days);
    const seen = new Set();
    plan.days.forEach((day) => {
      assert.ok(day.date >= start);
      assert.ok(day.date < exam);
      day.tasks.forEach((task) => {
        if (task.type !== "mock") seen.add(task.topic);
      });
    });
    topics.forEach((topic) => {
      assert.ok(seen.has(topic.name), topic.name);
      const chunks = studyTasks(plan, topic.name);
      const total = chunks.reduce((sum, task) => sum + task.minutes, 0);
      const expected = targetMinutes(topic.confidence);
      assert.equal(total, expected);
      chunks.forEach((task) => {
        if (expected > C.CONFIG.minChunk) assert.ok(task.minutes >= C.CONFIG.minChunk);
        else assert.equal(task.minutes, expected);
      });
    });
    revisionGapsOk(plan, topics);
    const mocks = plan.days.flatMap((day) => day.tasks.filter((task) => task.type === "mock"));
    const expectedMocks = days >= 18 ? 2 : days >= 8 ? 1 : 0;
    assert.equal(mocks.length, expectedMocks);
    mocks.forEach((task) => assert.equal(task.minutes, Math.min(hours * 60, C.CONFIG.mockMinutes)));
    assertUniqueIds(plan);
  }
});

test("random done, missed, catchup and undo keep finished work and study minutes", () => {
  const rand = mulberry32(0x0c0ffee);
  const origin = C.parseLocalDate("2026-11-28");
  for (let n = 0; n < 100; n += 1) {
    const count = 1 + Math.floor(rand() * 8);
    const days = 5 + Math.floor(rand() * 40);
    const hours = 1 + Math.floor(rand() * 6);
    const topics = [];
    for (let i = 0; i < count; i += 1) {
      topics.push({ name: "Item " + i, confidence: 1 + Math.floor(rand() * 5) });
    }
    let plan = C.buildPlan({
      examDate: C.formatISODate(C.addDays(origin, days)),
      dailyHours: hours,
      topics: topics
    }, origin);
    let undo = null;
    for (let step = 0; step < 6; step += 1) {
      const roll = rand();
      const beforeFinished = finishedMap(plan);
      const beforeRemaining = remainingStudy(plan);
      const snapshot = JSON.parse(JSON.stringify(plan));
      if (roll < 0.4) {
        const open = [];
        plan.days.forEach((day) => day.tasks.forEach((task) => { if (!task.done) open.push(task); }));
        if (open.length) open[Math.floor(rand() * open.length)].done = true;
        undo = snapshot;
      } else if (roll < 0.6) {
        const next = C.replan(plan, C.addDays(origin, 1), origin);
        plan = next.unchanged ? plan : next;
        undo = snapshot;
      } else if (roll < 0.8) {
        const next = C.replan(plan, origin, origin);
        plan = next.unchanged ? plan : next;
        undo = snapshot;
      } else if (undo) {
        const expected = undo;
        plan = JSON.parse(JSON.stringify(undo));
        undo = null;
        assert.equal(JSON.stringify(plan), JSON.stringify(expected));
        assert.equal(remainingStudy(plan), remainingStudy(expected));
      }
      assertUniqueIds(plan);
      const after = finishedMap(plan);
      if (roll < 0.8) {
        beforeFinished.forEach((date, id) => assert.equal(after.get(id), date));
        if (roll >= 0.4) assert.equal(remainingStudy(plan), beforeRemaining);
      }
      topics.forEach((topic) => {
        const total = studyTasks(plan, topic.name).reduce((sum, task) => sum + task.minutes, 0);
        assert.equal(total, targetMinutes(topic.confidence));
      });
    }
  }
});

test("planning 100 topics across 365 days stays under 100 ms", () => {
  const origin = C.parseLocalDate("2026-11-28");
  const topics = [];
  for (let i = 0; i < 100; i += 1) topics.push({ name: "Topic " + i, confidence: (i % 5) + 1 });
  const start = Date.now();
  const plan = C.buildPlan({
    examDate: C.formatISODate(C.addDays(origin, 365)),
    dailyHours: 4,
    topics: topics
  }, origin);
  assert.ok(Date.now() - start < 100);
  assert.equal(plan.days.length, 365);
  assert.equal(plan.topics.length, 100);
});
