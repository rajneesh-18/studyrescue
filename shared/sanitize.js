import { BLOCKED_KEYS, CONFIG, PILOT_COMMANDS, TASK_TYPES } from "./config.js";
import { parseLocalDate } from "./dates.js";
import { clampConfidence, cleanName, isValidHours, normalizeTopics } from "./topics.js";
import { taskId } from "./planner-tasks.js";

/**
 * @param {number} bytes
 * @returns {boolean}
 */
export function isBackupTooLarge(bytes) {
  return !(typeof bytes === "number" && isFinite(bytes)) || bytes > CONFIG.maxBackupBytes;
}

function safeKey(key) {
  return typeof key === "string" && !BLOCKED_KEYS[key];
}

function pick(data, key) {
  if (!data || typeof data !== "object" || !safeKey(key)) return undefined;
  if (!Object.prototype.hasOwnProperty.call(data, key)) return undefined;
  return data[key];
}

function sanitizeTask(task) {
  if (!task || typeof task !== "object") return null;
  if (!Object.prototype.hasOwnProperty.call(TASK_TYPES, task.type)) return null;
  const topic = cleanName(task.topic).slice(0, CONFIG.maxTopicName);
  if (!topic) return null;
  let minutes = Number(task.minutes);
  if (!isFinite(minutes) || minutes < 0) minutes = 0;
  const doneOn = typeof task.doneOn === "string" && parseLocalDate(task.doneOn) ? task.doneOn : "";
  return {
    id: typeof task.id === "string" && task.id ? task.id.slice(0, CONFIG.idLimit) : taskId(topic, task.type, 1),
    topic: topic,
    type: task.type,
    confidence: clampConfidence(task.confidence),
    minutes: Math.round(minutes),
    done: task.done === true,
    doneOn: doneOn,
    catchup: task.catchup === true
  };
}

function sanitizePlan(plan) {
  if (!plan || typeof plan !== "object" || Array.isArray(plan) || !Array.isArray(plan.days)) return null;
  const days = [];
  const cap = CONFIG.maxHorizon + CONFIG.revisionLong * CONFIG.heavyStreak;
  plan.days.slice(0, cap).forEach(function (day) {
    if (!day || !parseLocalDate(day.date)) return;
    const tasks = [];
    (Array.isArray(day.tasks) ? day.tasks.slice(0, CONFIG.maxDayTasks) : []).forEach(function (task) {
      const clean = sanitizeTask(task);
      if (clean) tasks.push(clean);
    });
    days.push({ date: day.date, revisionOnly: day.revisionOnly === true, missed: day.missed === true, tasks: tasks });
  });
  let hours = Number(plan.dailyHours);
  if (!isValidHours(hours)) hours = 2;
  return {
    days: days,
    topics: normalizeTopics(plan.topics),
    dailyHours: hours,
    availableMinutes: hours * CONFIG.minutesPerHour,
    examDate: parseLocalDate(plan.examDate) ? plan.examDate : "",
    startDate: parseLocalDate(plan.startDate) ? plan.startDate : "",
    message: typeof plan.message === "string" ? plan.message.slice(0, CONFIG.messageLimit) : "",
    warning: typeof plan.warning === "string" ? plan.warning.slice(0, CONFIG.messageLimit) : "",
    unchanged: plan.unchanged === true
  };
}

function clampCount(value) {
  const n = Number(value);
  if (!isFinite(n) || n < 0) return 0;
  return Math.min(1000000, Math.floor(n));
}

function sanitizeStats(value) {
  const src = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const commands = Object.create(null);
  const raw = pick(src, "commands");
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    Object.keys(raw).forEach(function (key) {
      if (!safeKey(key) || !PILOT_COMMANDS[key]) return;
      commands[key] = clampCount(raw[key]);
    });
  }
  const first = pick(src, "firstPlanOn");
  return {
    firstPlanOn: typeof first === "string" && parseLocalDate(first) ? first : "",
    missed: clampCount(pick(src, "missed")),
    catchups: clampCount(pick(src, "catchups")),
    commands: commands
  };
}

function doneMapFrom(value, plan) {
  const done = Object.create(null);
  if (value && typeof value === "object" && !Array.isArray(value)) {
    Object.keys(value).forEach(function (key) {
      if (!safeKey(key) || value[key] !== true) return;
      done[key.slice(0, CONFIG.idLimit)] = true;
    });
  }
  if (plan && Array.isArray(plan.days)) {
    plan.days.forEach(function (day) {
      day.tasks.forEach(function (task) {
        if (task.done) done[task.id] = true;
      });
    });
  }
  return done;
}

function settingsFrom(data) {
  const settingsIn = pick(data, "settings");
  const settings = settingsIn && typeof settingsIn === "object" ? settingsIn : data;
  const themeValue = pick(settings, "theme");
  const voiceValue = pick(settings, "voiceLang");
  const selected = pick(settings, "selectedDate");
  return {
    theme: themeValue === "dark" || themeValue === "light" ? themeValue : "",
    readAloud: pick(settings, "readAloud") === true,
    readAloudChosen: pick(settings, "readAloudChosen") === true,
    micNoteSeen: pick(settings, "micNoteSeen") === true,
    voiceLang: voiceValue === "en-IN" || voiceValue === "hi-IN" ? voiceValue : "auto",
    welcomeDismissed: pick(settings, "welcomeDismissed") === true,
    selectedDate: typeof selected === "string" && parseLocalDate(selected) ? selected : ""
  };
}

function inputFrom(data) {
  const inputIn = pick(data, "input");
  const source = inputIn && typeof inputIn === "object" ? inputIn : data;
  let hoursText = typeof pick(source, "hoursText") === "string" ? pick(source, "hoursText").slice(0, CONFIG.hoursTextLimit) : "";
  if (!hoursText && isValidHours(Number(pick(source, "dailyHours")))) hoursText = String(pick(source, "dailyHours"));
  if (!hoursText) hoursText = "2";
  const exam = pick(source, "examDate");
  const topics = pick(source, "topicsText");
  return {
    examDate: typeof exam === "string" && parseLocalDate(exam) ? exam : "",
    hoursText: hoursText,
    topicsText: typeof topics === "string" ? topics.slice(0, CONFIG.maxTopicsText) : ""
  };
}

/**
 * Drop hostile fields and clamp strings, dates and task types.
 * @param {object} data
 * @returns {object|null}
 */
export function sanitizeState(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const plan = sanitizePlan(pick(data, "plan"));
  const updated = pick(data, "updatedAt");
  return {
    version: 1,
    settings: settingsFrom(data),
    input: inputFrom(data),
    plan: plan,
    done: doneMapFrom(pick(data, "done"), plan),
    stats: sanitizeStats(pick(data, "stats")),
    updatedAt: typeof updated === "string" ? updated.slice(0, CONFIG.updatedAtLimit) : ""
  };
}

/**
 * Upgrade older saves to version 1. Unknown shapes become null.
 * @param {object} data
 * @returns {object|null}
 */
export function migrate(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  if (pick(data, "version") === 1 && pick(data, "input")) return sanitizeState(data);
  return sanitizeState({
    version: 1,
    settings: {
      theme: pick(data, "theme"),
      readAloud: pick(data, "readAloud"),
      selectedDate: pick(data, "selectedDate")
    },
    input: {
      examDate: pick(data, "examDate"),
      hoursText: pick(data, "hoursText"),
      topicsText: pick(data, "topicsText")
    },
    plan: pick(data, "plan"),
    done: pick(data, "done"),
    updatedAt: pick(data, "updatedAt")
  });
}
