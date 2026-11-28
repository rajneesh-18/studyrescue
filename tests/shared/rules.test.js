import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as C from "../../shared/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const today = C.parseLocalDate('2026-11-14');

function iso(date) {
  return C.formatISODate(date);
}
function planFor(days, hours, topics) {
  return C.buildPlan({
    examDate: iso(C.addDays(today, days)),
    dailyHours: hours,
    topics: topics
  }, today);
}
function studyIndexes(plan, name) {
  return plan.days.map((day, index) => (
    day.tasks.some((task) => task.topic === name && task.type === 'study') ? index : -1
  )).filter((index) => index >= 0);
}

test('minimum chunk is 25 minutes and a 25 minute topic stays whole', () => {
  const plan = planFor(20, 4, [
    { name: 'Weak', confidence: 1 },
    { name: 'Strong', confidence: 5 }
  ]);
  const weak = plan.days.flatMap((day) => day.tasks).filter((task) => task.topic === 'Weak' && task.type === 'study');
  const strong = plan.days.flatMap((day) => day.tasks).filter((task) => task.topic === 'Strong' && task.type === 'study');
  assert.ok(weak.every((task) => task.minutes >= C.CONFIG.minChunk));
  assert.equal(strong.length, 1);
  assert.equal(strong[0].minutes, 25);
  const gaps = studyIndexes(plan, 'Weak');
  gaps.slice(1).forEach((index, i) => assert.ok(index - gaps[i] <= 1));
});

test('tasks in a day are catch-up, then study, then revision, then mock', () => {
  const plan = planFor(20, 3, [{ name: 'Calculus', confidence: 1 }, { name: 'Optics', confidence: 4 }]);
  const later = plan.days[2].tasks.find((task) => task.type === 'study');
  later.done = true;
  const next = C.replan(plan, C.addDays(today, 1), today);
  next.days.forEach((day) => {
    const ranks = day.tasks.map((task) => (task.catchup ? 0 : task.type === 'study' ? 1 : task.type === 'revision' ? 2 : 3));
    const sorted = ranks.slice().sort((a, b) => a - b);
    assert.deepEqual(ranks, sorted);
  });
  assert.ok(next.days.some((day) => day.tasks.some((task) => task.catchup)));
});

test('revision-only window is 0, 1, then 2 days', () => {
  [1, 3, 4, 10].forEach((days) => {
    const plan = planFor(days, 2, [{ name: 'A', confidence: 3 }]);
    const count = plan.days.filter((day) => day.revisionOnly).length;
    const expected = days >= 4 ? 2 : days >= 2 ? 1 : 0;
    assert.equal(count, expected, 'days ' + days);
  });
});

test('over-cap days are named in the warning', () => {
  const plan = planFor(3, 1, [{ name: 'Huge', confidence: 1 }]);
  assert.match(plan.warning, /is heavier than your daily hours/);
  assert.match(plan.warning, /November/);
});

test('task ids stay stable when a finished task is replanned', () => {
  const plan = planFor(12, 3, [{ name: 'Calculus', confidence: 1 }]);
  const task = plan.days.flatMap((day) => day.tasks).find((item) => item.type === 'study');
  assert.match(task.id, /^t-calculus-study-\d+$/);
  const originalDate = plan.days.find((day) => day.tasks.some((item) => item.id === task.id)).date;
  task.done = true;
  const next = C.replan(plan, C.addDays(today, 1), today);
  const kept = next.days.flatMap((day) => day.tasks.map((item) => Object.assign({ date: day.date }, item)))
    .find((item) => item.id === task.id);
  assert.equal(kept.done, true);
  assert.equal(kept.date, originalDate);
});

test('midnight rollover keeps the same plan and reveals overdue work', () => {
  const plan = planFor(10, 3, [{ name: 'A', confidence: 3 }]);
  const snapshot = JSON.stringify(plan);
  const later = iso(C.addDays(today, 1));
  const overdue = C.findOverdue(plan, later);
  assert.equal(JSON.stringify(plan), snapshot);
  assert.ok(overdue.tasks > 0);
  assert.equal(C.findOverdue(plan, iso(today)).tasks, 0);
});

test('progress percent uses minutes and the countdown uses the exact words', () => {
  const plan = planFor(12, 3, [{ name: 'A', confidence: 5 }]);
  const task = plan.days[0].tasks[0];
  const before = C.progress(plan, today);
  assert.equal(before.percent, 0);
  assert.equal(before.countdown, '12 days to your exam');
  task.done = true;
  const after = C.progress(plan, today);
  const expected = Math.floor((task.minutes * 100) / after.minutesTotal);
  assert.equal(after.percent, expected);
  assert.equal(C.progress(plan, C.addDays(today, 11)).countdown, 'Your exam is tomorrow');
  assert.equal(C.progress(plan, C.addDays(today, 12)).countdown, 'Your exam is today. Good luck!');
});

test('empty days do not break a streak', () => {
  const plan = {
    examDate: '2026-11-20',
    days: [
      { date: '2026-11-12', tasks: [{ minutes: 30, done: true, type: 'study', topic: 'A', confidence: 3 }] },
      { date: '2026-11-13', tasks: [] },
      { date: '2026-11-14', tasks: [{ minutes: 30, done: false, type: 'study', topic: 'A', confidence: 3 }] }
    ]
  };
  assert.equal(C.progress(plan, '2026-11-14').streak, 1);
  plan.days[2].tasks[0].done = true;
  assert.equal(C.progress(plan, '2026-11-14').streak, 2);
});

test('duplicate transcripts are ignored only inside two seconds', () => {
  assert.equal(C.isDuplicateTranscript('Algebra', ' algebra ', 1000, 2500), true);
  assert.equal(C.isDuplicateTranscript('Algebra', 'Cells', 1000, 1500), false);
  assert.equal(C.isDuplicateTranscript('Algebra', 'algebra', 1000, 3001), false);
});

test('migrate and sanitize reject pollution, huge strings and bad types', () => {
  const hostile = JSON.parse(JSON.stringify({
    version: 1,
    settings: { theme: 'nope', readAloud: 'yes' },
    input: { topicsText: 'Z'.repeat(50000), examDate: '<script>', hoursText: '99' },
    plan: { days: 'nope' },
    done: { '__proto__': true, ok: true, bad: 'x' }
  }));
  hostile.__proto__ = { polluted: true };
  const clean = C.sanitizeState(hostile);
  assert.equal(clean.input.topicsText.length, C.CONFIG.maxTopicsText);
  assert.equal(clean.input.examDate, '');
  assert.equal(clean.settings.theme, '');
  assert.equal(clean.plan, null);
  assert.equal(clean.done.ok, true);
  assert.equal(clean.done.__proto__, undefined);
  assert.equal({}.polluted, undefined);
  const migrated = C.migrate({ examDate: '2026-12-01', hoursText: '3', topicsText: 'A - 2', theme: 'dark' });
  assert.equal(migrated.version, 1);
  assert.equal(migrated.settings.theme, 'dark');
  assert.equal(migrated.input.examDate, '2026-12-01');
  assert.equal(C.migrate([]), null);
  assert.equal(C.isBackupTooLarge(C.CONFIG.maxBackupBytes + 1), true);
  assert.equal(C.isBackupTooLarge(C.CONFIG.maxBackupBytes), false);
});

test('spoken filler, repeats and short names are cleaned before review', () => {
  assert.equal(C.parseSpokenTopics('Hello 123 Hello 123 Hello'), '');
  assert.equal(C.parseSpokenTopics('hello 123 hello 123 hello'), '');
  assert.equal(C.parseSpokenTopics('um please photosynthesis yeah'), 'Photosynthesis - 3');
  assert.equal(C.parseSpokenTopics('algebra confidence 2'), 'Algebra - 2');
  const odd = C.parseSpokenTopics('karo bolo fir usko');
  assert.equal(odd, 'Karo Bolo Fir Usko - 3');
  assert.match(odd, / - /);
  assert.equal(C.parseSpokenTopics('a'), '');
});

test('voice reducer returns to idle when recognition ends', () => {
  let phase = 'idle';
  phase = C.voiceReducer(phase, 'start');
  assert.equal(phase, 'listening');
  phase = C.voiceReducer(phase, 'result');
  assert.equal(phase, 'thinking');
  phase = C.voiceReducer(phase, 'reply');
  assert.equal(phase, 'replied');
  phase = C.voiceReducer(phase, 'end');
  assert.equal(phase, 'idle');
  phase = C.voiceReducer('listening', 'error');
  assert.equal(phase, 'error');
  phase = C.voiceReducer(phase, 'end');
  assert.equal(phase, 'idle');
  assert.notEqual(C.voiceReducer('listening', 'end'), 'listening');
});

test('fuzzy command matches a spaced topic name', () => {
  const names = ['Thermodynamics', 'Organic Chemistry'];
  assert.equal(C.parseCommand('thermo dynamics done', names).topic, 'Thermodynamics');
  assert.equal(C.parseCommand('mark organic done', names).topic, 'Organic Chemistry');
});

test('planning 100 topics across 365 days stays under 100 ms', () => {
  const topics = [];
  for (let i = 0; i < 100; i += 1) topics.push({ name: 'Topic ' + i, confidence: (i % 5) + 1 });
  const start = Date.now();
  const plan = C.buildPlan({
    examDate: iso(C.addDays(today, 365)),
    dailyHours: 4,
    topics: topics
  }, today);
  const elapsed = Date.now() - start;
  assert.ok(elapsed < 100, 'took ' + elapsed + ' ms');
  assert.equal(plan.days.length, 365);
  assert.equal(plan.topics.length, 100);
});

test('assertion total is printed', () => {
  const files = ['core.test.js', 'rules.test.js'];
  const total = files.reduce((sum, name) => {
    const source = fs.readFileSync(path.join(__dirname, name), 'utf8');
    return sum + (source.match(/\bassert\./g) || []).length;
  }, 0);
  console.log('Assertions: ' + total);
  assert.ok(total >= 60);
});
