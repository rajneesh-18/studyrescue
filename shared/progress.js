import { CONFIG, PILOT_COMMANDS } from "./config.js";
import { asDate, daysBetween, formatISODate, parseLocalDate, startOfDay } from "./dates.js";
import { clampConfidence } from "./topics.js";

/**
 * @param {number|null} daysToExam
 * @param {string} [lang]
 * @returns {string}
 */
export function countdownText(daysToExam, lang) {
  if (lang === "hi") {
    if (daysToExam === 0) return "परीक्षा आज है। शुभकामनाएँ!";
    if (daysToExam === 1) return "परीक्षा कल है";
    if (typeof daysToExam === "number" && daysToExam > 1) return "परीक्षा में " + daysToExam + " दिन";
    return "";
  }
  if (daysToExam === 0) return "Your exam is today. Good luck!";
  if (daysToExam === 1) return "Your exam is tomorrow";
  if (typeof daysToExam === "number" && daysToExam > 1) return daysToExam + " days to your exam";
  return "";
}

function tallyTasks(plan, out, topics, order) {
  plan.days.forEach(function (day) {
    (day.tasks || []).forEach(function (task) {
      const minutes = Number(task.minutes) || 0;
      out.tasksTotal += 1;
      out.minutesTotal += minutes;
      if (task.done) {
        out.tasksDone += 1;
        out.minutesDone += minutes;
      }
      if (task.type === "mock") return;
      if (!topics[task.topic]) {
        topics[task.topic] = { name: task.topic, confidence: clampConfidence(task.confidence), total: 0, done: 0 };
        order.push(task.topic);
      }
      topics[task.topic].total += 1;
      if (task.done) topics[task.topic].done += 1;
    });
  });
}

function streakEnding(plan, todayIso) {
  let streak = 0;
  const days = plan.days.filter(function (day) { return day.date <= todayIso; });
  for (let i = days.length - 1; i >= 0; i -= 1) {
    const day = days[i];
    if (!day.tasks || !day.tasks.length) continue;
    if (day.tasks.every(function (task) { return !!task.done; })) streak += 1;
    else if (day.date === todayIso) continue;
    else break;
  }
  return streak;
}

/**
 * @param {object} plan
 * @param {string|Date} today
 * @returns {object}
 */
export function progress(plan, today) {
  const todayDate = asDate(today) || startOfDay(new Date());
  const todayIso = formatISODate(todayDate);
  const out = {
    daysToExam: null, streak: 0, percent: 0, tasksDone: 0, tasksTotal: 0,
    minutesDone: 0, minutesTotal: 0, topics: []
  };
  if (!plan || !Array.isArray(plan.days)) return out;
  const topics = Object.create(null);
  const order = [];
  tallyTasks(plan, out, topics, order);
  out.percent = out.minutesTotal ? Math.floor((out.minutesDone * CONFIG.percent) / out.minutesTotal) : 0;
  out.topics = order.map(function (name) { return topics[name]; }).sort(function (a, b) {
    return a.confidence - b.confidence || a.name.localeCompare(b.name);
  });
  out.streak = streakEnding(plan, todayIso);
  const exam = parseLocalDate(plan.examDate);
  if (exam) out.daysToExam = daysBetween(todayDate, exam);
  out.countdown = countdownText(out.daysToExam);
  return out;
}

/**
 * @param {object} plan
 * @param {string|Date} today
 * @returns {{tasks: number, days: number, minutes: number}}
 */
export function findOverdue(plan, today) {
  const todayIso = formatISODate(asDate(today) || startOfDay(new Date()));
  const out = { tasks: 0, days: 0, minutes: 0 };
  if (!plan || !Array.isArray(plan.days)) return out;
  plan.days.forEach(function (day) {
    if (!day || day.date >= todayIso) return;
    let missed = 0;
    (day.tasks || []).forEach(function (task) {
      if (task.done) return;
      missed += 1;
      out.minutes += Number(task.minutes) || 0;
    });
    if (missed) {
      out.days += 1;
      out.tasks += missed;
    }
  });
  return out;
}

function clampCount(value) {
  const n = Number(value);
  if (!isFinite(n) || n < 0) return 0;
  return Math.min(1000000, Math.floor(n));
}

/**
 * Anonymous counts. No topic names, dates, or free text.
 * @param {object} state
 * @param {string|Date} today
 * @param {string} version
 * @returns {string}
 */
export function pilotSummary(state, today, version) {
  const clock = asDate(today) || startOfDay(new Date());
  const source = state && typeof state === "object" ? state : {};
  const plan = source.plan;
  const stats = source.stats || {};
  const report = progress(plan, clock);
  let since = 0;
  if (stats.firstPlanOn && parseLocalDate(stats.firstPlanOn)) since = Math.max(0, daysBetween(stats.firstPlanOn, clock));
  let studyDays = 0;
  if (plan && Array.isArray(plan.days)) {
    plan.days.forEach(function (day) {
      if ((day.tasks || []).some(function (task) { return task.type === "study"; })) studyDays += 1;
    });
  }
  const voice = Object.keys(stats.commands || {}).filter(function (key) {
    return PILOT_COMMANDS[key];
  }).sort().map(function (key) {
    return key + " " + clampCount(stats.commands[key]);
  }).join(", ");
  return [
    "StudyRescue " + String(version || "").replace(/[^\d.]/g, ""),
    "days since first plan: " + since,
    "study days: " + studyDays,
    "minutes done: " + report.percent + "%",
    "tasks done: " + report.tasksDone,
    "missed-day replans: " + clampCount(stats.missed),
    "catch-ups: " + clampCount(stats.catchups),
    "voice commands: " + (voice || "none"),
    "streak: " + report.streak
  ].join("\n");
}
