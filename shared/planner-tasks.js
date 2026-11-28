import { CONFIG } from "./config.js";
import { addDays, daysBetween, formatISODate, formatLong } from "./dates.js";

/**
 * @param {string} name
 * @returns {string}
 */
export function slug(name) {
  const text = String(name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return text || "topic";
}

/**
 * @param {string} name
 * @param {string} kind
 * @param {number} n
 * @returns {string}
 */
export function taskId(name, kind, n) {
  return "t-" + slug(name) + "-" + kind + "-" + n;
}

/**
 * @param {string} id
 * @returns {number}
 */
export function serialOf(id) {
  const match = /-(\d+)$/.exec(String(id || ""));
  return match ? parseInt(match[1], 10) : 0;
}

/**
 * @param {object} topic
 * @param {string} type
 * @param {number} minutes
 * @param {number} n
 * @param {object} [flags]
 * @returns {object}
 */
export function makeTask(topic, type, minutes, n, flags) {
  const task = {
    id: taskId(topic.name, type, n),
    topic: topic.name,
    type: type,
    confidence: topic.confidence,
    minutes: minutes,
    done: false
  };
  if (flags && flags.catchup) task.catchup = true;
  if (flags && flags.done) task.done = true;
  return task;
}

/**
 * @param {{tasks?: object[]}} day
 * @returns {number}
 */
export function sumMinutes(day) {
  if (!day || !Array.isArray(day.tasks)) return 0;
  return day.tasks.reduce(function (total, task) {
    const minutes = Number(task.minutes);
    return total + (isFinite(minutes) && minutes > 0 ? minutes : 0);
  }, 0);
}

function taskRank(task) {
  if (task && task.catchup) return 0;
  if (task && task.type === "study") return 1;
  if (task && task.type === "revision") return 2;
  return 3;
}

/**
 * @param {object} a
 * @param {object} b
 * @returns {number}
 */
export function compareTasks(a, b) {
  const rank = taskRank(a) - taskRank(b);
  if (rank) return rank;
  if (a.confidence !== b.confidence) return a.confidence - b.confidence;
  return String(a.topic).localeCompare(String(b.topic));
}

/**
 * @param {string} message
 * @param {number} hours
 * @returns {object}
 */
export function emptyPlan(message, hours) {
  const daily = typeof hours === "number" && hours >= CONFIG.hoursMin && hours <= CONFIG.hoursMax &&
    Math.floor(hours) === hours ? hours : 0;
  return {
    days: [], topics: [], dailyHours: daily, availableMinutes: daily * CONFIG.minutesPerHour,
    examDate: "", startDate: "", message: message, warning: "", unchanged: false
  };
}

function pushUnique(day, task) {
  if (day.tasks.some(function (item) { return item.id === task.id; })) {
    task.id = task.id + "|" + (day.tasks.length + 1);
  }
  day.tasks.push(task);
}

function studyTarget(topic) {
  const unit = CONFIG.studyUnit[topic.confidence] || CONFIG.studyUnit[CONFIG.defaultConfidence];
  return unit * (CONFIG.sessionFactor - topic.confidence);
}

function chunkSizes(total) {
  if (total <= 0) return [];
  if (total <= CONFIG.minChunk) return [total];
  const count = Math.floor(total / CONFIG.minChunk);
  const base = Math.floor(total / count);
  let extra = total - base * count;
  const sizes = [];
  for (let i = 0; i < count; i += 1) {
    const bump = extra > 0 ? 1 : 0;
    if (extra > 0) extra -= 1;
    sizes.push(base + bump);
  }
  return sizes;
}

function revisionSpan(daysLeft) {
  if (daysLeft >= CONFIG.revisionLongFrom) return CONFIG.revisionLong;
  if (daysLeft >= CONFIG.revisionShortFrom) return CONFIG.revisionShort;
  return 0;
}

function hasTaskId(groups, id) {
  return groups.some(function (day) {
    return day.tasks.some(function (task) { return task.id === id; });
  });
}

function guardWindow(topics, examDate, dailyHours, startDate) {
  const daysLeft = daysBetween(startDate, examDate);
  if (!isFinite(daysLeft) || daysLeft < 0) return emptyPlan("That exam date is in the past. Pick today or a later day.", dailyHours);
  if (daysLeft === 0) return emptyPlan("There are no study days left before this exam.", dailyHours);
  if (daysLeft > CONFIG.maxHorizon) {
    return emptyPlan("That is more than a year away. Pick a date within " + CONFIG.maxHorizon + " days.", dailyHours);
  }
  if (!topics.length) return emptyPlan("Add at least one topic. Put one topic on each line.", dailyHours);
  return { daysLeft: daysLeft };
}

function openDays(startDate, daysLeft) {
  const days = [];
  const byDate = Object.create(null);
  for (let i = 0; i < daysLeft; i += 1) {
    const iso = formatISODate(addDays(startDate, i));
    const day = { date: iso, revisionOnly: false, missed: false, tasks: [] };
    days.push(day);
    byDate[iso] = day;
  }
  const revisionCount = revisionSpan(daysLeft);
  const learning = [];
  for (let i = 0; i < daysLeft - revisionCount; i += 1) learning.push(i);
  for (let i = daysLeft - revisionCount; i < daysLeft; i += 1) days[i].revisionOnly = true;
  return { days: days, byDate: byDate, learning: learning, revisionCount: revisionCount };
}

function placeCarry(days, learning, extras) {
  const byDate = Object.create(null);
  days.forEach(function (day) { byDate[day.date] = day; });
  (extras.keep || []).forEach(function (entry) {
    const day = entry && byDate[entry.date];
    if (!day || !entry.task) return;
    pushUnique(day, Object.assign({}, entry.task, { done: true, catchup: false }));
  });
  (extras.floating || []).forEach(function (task) {
    const host = learning.length ? days[learning[0]] : days[0];
    if (!host || hasTaskId([host], task.id)) return;
    pushUnique(host, Object.assign({}, task, { catchup: true, done: false }));
  });
}

function placeStudy(days, learning, topics, extras) {
  const sorted = topics.slice().sort(function (a, b) { return a.confidence - b.confidence; });
  sorted.forEach(function (topic, topicIndex) {
    const credit = Math.max(0, Number(extras.credit && extras.credit[topic.name]) || 0);
    const remaining = Math.max(0, studyTarget(topic) - credit);
    if (!remaining || !learning.length) return;
    const sizes = chunkSizes(remaining);
    const start = Math.min(topicIndex, learning.length - 1);
    let serial = (extras.nextSerial && extras.nextSerial[topic.name]) || 1;
    sizes.forEach(function (minutes, offset) {
      const slot = Math.min(start + offset, learning.length - 1);
      pushUnique(days[learning[slot]], makeTask(topic, "study", minutes, serial));
      serial += 1;
    });
  });
  return sorted;
}

function placeRevisions(days, byDate, sorted, history, cap) {
  let dropped = 0;
  sorted.forEach(function (topic) {
    let last = "";
    history.concat(days).forEach(function (day) {
      day.tasks.forEach(function (task) {
        if (task.topic === topic.name && task.type === "study" && (!last || day.date > last)) last = day.date;
      });
    });
    if (!last) return;
    CONFIG.revisionOffsets.forEach(function (gap) {
      const id = taskId(topic.name, "revision", gap);
      if (hasTaskId(history.concat(days), id)) return;
      const when = formatISODate(addDays(last, gap));
      const day = byDate[when];
      const revision = makeTask(topic, "revision", CONFIG.revisionMinutes, gap);
      if (day) {
        pushUnique(day, revision);
        return;
      }
      const lastDay = days[days.length - 1];
      if (lastDay && sumMinutes(lastDay) + CONFIG.revisionMinutes <= cap) pushUnique(lastDay, revision);
      else dropped += 1;
    });
  });
  return dropped;
}

function placeMocks(days, daysLeft, revisionCount, history, cap) {
  let mockCount = daysLeft >= CONFIG.mockTwoFrom ? 2 : daysLeft >= CONFIG.mockOneFrom ? 1 : 0;
  const mockMinutes = Math.min(cap, CONFIG.mockMinutes);
  const mockTopic = { name: "Full mock test", confidence: CONFIG.defaultConfidence };
  let placedMocks = 0;
  history.concat(days).forEach(function (day) {
    day.tasks.forEach(function (task) { if (task.type === "mock") placedMocks += 1; });
  });
  mockCount = Math.max(0, mockCount - placedMocks);
  for (let m = 0; m < mockCount && revisionCount > 0; m += 1) {
    const index = daysLeft - 1 - m;
    if (index < 0 || !days[index]) continue;
    const n = placedMocks + m + 1;
    if (hasTaskId(days, taskId(mockTopic.name, "mock", n))) continue;
    pushUnique(days[index], makeTask(mockTopic, "mock", mockMinutes, n));
  }
}

function planWarning(days, cap, dropped) {
  const notes = [];
  days.forEach(function (day) {
    if (sumMinutes(day) > cap) notes.push(formatLong(day.date) + " is heavier than your daily hours.");
  });
  if (dropped) {
    notes.push(dropped + (dropped === 1 ? " revision was" : " revisions were") +
      " dropped because they would fall on or after the exam.");
  }
  return notes.join(" ");
}

/**
 * Study days are [start, exam). Weak topics go first. Revisions follow the last chunk.
 * @param {object[]} topics
 * @param {Date} examDate
 * @param {number} dailyHours
 * @param {Date} startDate
 * @param {object} [extras]
 * @returns {object}
 */
export function createPlan(topics, examDate, dailyHours, startDate, extras) {
  const extra = extras || {};
  const guard = guardWindow(topics, examDate, dailyHours, startDate);
  if (guard.days) return guard;
  const opened = openDays(startDate, guard.daysLeft);
  const cap = dailyHours * CONFIG.minutesPerHour;
  const history = extra.history || [];
  placeCarry(opened.days, opened.learning, extra);
  const sorted = placeStudy(opened.days, opened.learning, topics, extra);
  const dropped = placeRevisions(opened.days, opened.byDate, sorted, history, cap);
  placeMocks(opened.days, guard.daysLeft, opened.revisionCount, history, cap);
  opened.days.forEach(function (day) { day.tasks.sort(compareTasks); });
  return {
    days: history.concat(opened.days),
    topics: topics.map(function (topic) { return { name: topic.name, confidence: topic.confidence }; }),
    dailyHours: dailyHours,
    availableMinutes: cap,
    examDate: formatISODate(examDate),
    startDate: history.length ? history[0].date : formatISODate(startDate),
    message: "",
    warning: planWarning(opened.days, cap, dropped),
    unchanged: false
  };
}
