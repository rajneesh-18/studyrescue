import { CONFIG } from "./config.js";
import { addDays, asDate, formatISODate, parseLocalDate, startOfDay } from "./dates.js";
import { clampConfidence, cleanName, isValidHours, normalizeTopics, parseHours, parseTopics } from "./topics.js";
import { compareTasks, createPlan, emptyPlan, makeTask, serialOf } from "./planner-tasks.js";

export { CONFIG } from "./config.js";
export { sumMinutes } from "./planner-tasks.js";

/**
 * The page keeps the snapshot. This returns it when Undo is spoken.
 * @param {object|null} snapshot
 * @returns {object|null}
 */
export function undo(snapshot) {
  if (!snapshot || typeof snapshot !== "object") return null;
  return snapshot;
}

/**
 * @param {object} input
 * @param {string|Date} today
 * @returns {object}
 */
export function buildPlan(input, today) {
  const spec = input || {};
  const start = asDate(today) || startOfDay(new Date());
  const exam = asDate(spec.examDate);
  let hours = isValidHours(spec.dailyHours) ? spec.dailyHours : parseHours(spec.dailyHours).hours;
  if (!isValidHours(hours)) return emptyPlan("Daily hours must be a whole number from 1 to 12.", 0);
  if (!exam) return emptyPlan("That exam date does not look valid.", hours);
  let topics = normalizeTopics(spec.topics);
  if (!topics.length && typeof spec.topicsText === "string") {
    const parsed = parseTopics(spec.topicsText);
    if (!parsed.ok) return emptyPlan(parsed.errors[0] || "Add at least one topic. Put one topic on each line.", hours);
    topics = parsed.topics;
  }
  return createPlan(topics, exam, hours, start, null);
}

function topicsFromDays(source) {
  const topics = [];
  const seen = Object.create(null);
  source.days.forEach(function (day) {
    (day.tasks || []).forEach(function (task) {
      if (!task || task.type === "mock" || seen[task.topic]) return;
      seen[task.topic] = true;
      topics.push({ name: task.topic, confidence: clampConfidence(task.confidence) });
    });
  });
  return topics;
}

function splitDay(day, fromIso, doneMap, bags) {
  const tasks = Array.isArray(day.tasks) ? day.tasks : [];
  const finished = [];
  const open = [];
  tasks.forEach(function (task) {
    if (!task) return;
    const done = task.done === true || !!(doneMap && doneMap[task.id]);
    if (done) finished.push(Object.assign({}, task, { done: true }));
    else open.push(Object.assign({}, task, { done: false }));
  });
  if (day.date < fromIso) {
    bags.history.push({
      date: day.date,
      revisionOnly: day.revisionOnly === true,
      missed: open.length > 0 && tasks.length > 0,
      tasks: finished
    });
    open.forEach(function (task) { bags.floating.push(task); });
  } else {
    finished.forEach(function (task) { bags.keep.push({ date: day.date, task: task }); });
  }
  finished.forEach(function (task) { bags.remember(task); });
}

/**
 * Move unfinished work before fromDate into a new plan. Finished tasks stay put.
 * @param {object} plan
 * @param {string|Date} fromDate
 * @param {string|Date} today
 * @param {Object<string, boolean>} [doneMap]
 * @returns {object}
 */
export function replan(plan, fromDate, today, doneMap) {
  const unchanged = "There are no study days left before this exam. Your current plan is unchanged.";
  const source = plan && typeof plan === "object" ? JSON.parse(JSON.stringify(plan)) : null;
  if (!source || !Array.isArray(source.days)) return emptyPlan(unchanged, 0);
  const exam = parseLocalDate(source.examDate);
  let from = asDate(fromDate);
  const todayDate = asDate(today) || from;
  function keepPlan() {
    source.message = unchanged;
    source.unchanged = true;
    return source;
  }
  if (!exam || !from || !isValidHours(source.dailyHours)) return keepPlan();
  if (from.getTime() < todayDate.getTime()) from = todayDate;
  if (from.getTime() >= exam.getTime()) return keepPlan();
  const topics = normalizeTopics(source.topics);
  const bags = carryBags(source, formatISODate(from), doneMap, topics.length ? topics : topicsFromDays(source));
  const fresh = createPlan(bags.topics, exam, source.dailyHours, from, bags);
  if (!fresh.days.length) return keepPlan();
  fresh.topics = bags.topics;
  return fresh;
}

function carryBags(source, fromIso, doneMap, topics) {
  const bags = {
    history: [], keep: [], floating: [], topics: topics,
    credit: Object.create(null), nextSerial: Object.create(null),
    remember: function (task) {
      if (!task || task.type !== "study") return;
      bags.credit[task.topic] = (bags.credit[task.topic] || 0) + (Number(task.minutes) || 0);
      bags.nextSerial[task.topic] = Math.max(bags.nextSerial[task.topic] || 1, serialOf(task.id) + 1);
    }
  };
  source.days.forEach(function (day) { splitDay(day, fromIso, doneMap, bags); });
  bags.floating.forEach(bags.remember);
  return bags;
}

/**
 * Update confidence. A hard rating (1 or 2) adds a 15-minute revision two days later.
 * @param {object} plan
 * @param {string} topic
 * @param {number} score
 * @param {string|Date} fromDate
 * @returns {object|null}
 */
export function applyFeel(plan, topic, score, fromDate) {
  if (!plan || !Array.isArray(plan.days)) return null;
  const name = cleanName(topic);
  if (!name) return null;
  const rating = clampConfidence(score);
  const copy = JSON.parse(JSON.stringify(plan));
  if (Array.isArray(copy.topics)) {
    copy.topics.forEach(function (item) {
      if (item && item.name === name) item.confidence = rating;
    });
  }
  copy.days.forEach(function (day) {
    (day.tasks || []).forEach(function (task) {
      if (task && task.topic === name) task.confidence = rating;
    });
  });
  if (rating <= 2) addHardRevision(copy, name, rating, fromDate);
  return copy;
}

function addHardRevision(copy, name, rating, fromDate) {
  const when = formatISODate(addDays(asDate(fromDate), 2));
  let host = null;
  copy.days.forEach(function (day) { if (day.date === when) host = day; });
  const revision = makeTask({ name: name, confidence: rating }, "revision", CONFIG.revisionMinutes, 2);
  if (host && !host.tasks.some(function (task) { return task.id === revision.id; })) {
    host.tasks.push(revision);
    host.tasks.sort(compareTasks);
  }
}
