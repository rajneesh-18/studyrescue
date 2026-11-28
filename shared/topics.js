import { CONFIG, SMALL_WORDS } from "./config.js";
import { asDate, daysBetween, parseLocalDate, startOfDay } from "./dates.js";

/**
 * Collapse whitespace.
 * @param {string} value
 * @returns {string}
 */
export function cleanName(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

/**
 * Title-case Latin words. Devanagari and other scripts stay as written.
 * @param {string} name
 * @returns {string}
 */
export function titleCaseTopic(name) {
  return String(name || "").split(" ").filter(Boolean).map(function (word, index) {
    if (!/[a-z]/i.test(word)) return word;
    const lower = word.toLowerCase();
    if (index > 0 && SMALL_WORDS[lower]) return lower;
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }).join(" ");
}

/**
 * Confidence is an integer from 1 to 5. Anything else becomes 3, then clamped.
 * @param {number} value
 * @returns {number}
 */
export function clampConfidence(value) {
  const n = Math.round(Number(value));
  if (!isFinite(n)) return CONFIG.defaultConfidence;
  if (n < CONFIG.confidenceMin) return CONFIG.confidenceMin;
  if (n > CONFIG.confidenceMax) return CONFIG.confidenceMax;
  return n;
}

/**
 * @param {number} value
 * @returns {boolean}
 */
export function isValidHours(value) {
  return typeof value === "number" && isFinite(value) && Math.floor(value) === value &&
    value >= CONFIG.hoursMin && value <= CONFIG.hoursMax;
}

/**
 * @param {string|number} value
 * @returns {{ok: boolean, hours?: number, error?: string}}
 */
export function parseHours(value) {
  const text = String(value === undefined || value === null ? "" : value).trim();
  const error = "Daily hours must be a whole number from 1 to 12.";
  if (!/^\d+$/.test(text)) return { ok: false, error: error };
  const hours = parseInt(text, 10);
  if (hours < CONFIG.hoursMin || hours > CONFIG.hoursMax) return { ok: false, error: error };
  return { ok: true, hours: hours };
}

/**
 * @param {string} line
 * @returns {{ok: boolean, name?: string, confidence?: number, error?: string}}
 */
export function parseTopicLine(line) {
  const text = String(line || "").trim().replace(/[.,;:!?]+$/g, "");
  const ranged = /^(.*?)(?:\s*[-–—:]\s*|\s+(?=\d+\s*\/\s*5\s*$))(\d+)(?:\s*\/\s*5)?\s*$/.exec(text);
  let name;
  let confidence = CONFIG.defaultConfidence;
  if (ranged && /[-–—:]|\//.test(text)) {
    name = cleanName(ranged[1]);
    const rating = parseInt(ranged[2], 10);
    if (!name) return { ok: false, error: "add the topic name before the rating." };
    if (rating < 1 || rating > 5) return { ok: false, error: "confidence must be from 1 to 5." };
    confidence = rating;
  } else {
    name = cleanName(text);
    if (!name) return { ok: false, error: "add the topic name before the rating." };
  }
  if (name.length > CONFIG.maxTopicName) {
    return { ok: false, error: "keep the topic name under " + CONFIG.maxTopicName + " characters." };
  }
  return { ok: true, name: name, confidence: confidence };
}

/**
 * @param {string} text
 * @returns {{ok: boolean, topics: object[], errors: string[]}}
 */
export function parseTopics(text) {
  const raw = String(text || "");
  if (raw.length > CONFIG.maxTopicsText) return { ok: false, topics: [], errors: ["The topic list is too long."] };
  const topics = [];
  const errors = [];
  const seen = Object.create(null);
  let any = false;
  raw.split(/\n/).forEach(function (rawLine, index) {
    const line = rawLine.trim();
    if (!line) return;
    any = true;
    const parsed = parseTopicLine(line);
    if (!parsed.ok) {
      errors.push("Line " + (index + 1) + ": " + parsed.error);
      return;
    }
    const key = parsed.name.toLowerCase();
    if (seen[key]) {
      errors.push("Line " + (index + 1) + ': "' + parsed.name + '" is already on the list. Remove the duplicate.');
      return;
    }
    seen[key] = true;
    topics.push({ name: parsed.name, confidence: parsed.confidence });
  });
  if (!any) errors.push("Add at least one topic. Put one topic on each line.");
  if (topics.length > CONFIG.maxTopics) {
    errors.push("That is " + topics.length + " topics. StudyRescue handles up to " + CONFIG.maxTopics + ", so group related ones.");
  }
  const shown = errors.length > CONFIG.maxErrors
    ? errors.slice(0, CONFIG.maxErrors).concat("Check the other lines too.")
    : errors;
  return { ok: shown.length === 0, topics: topics, errors: shown };
}

/**
 * Drop empty names and duplicate topics. Clamp confidence.
 * @param {object[]} raw
 * @returns {object[]}
 */
export function normalizeTopics(raw) {
  const out = [];
  const seen = Object.create(null);
  if (!Array.isArray(raw)) return out;
  raw.forEach(function (item) {
    if (!item) return;
    const name = cleanName(item.name);
    if (!name) return;
    const key = name.toLowerCase();
    if (seen[key]) return;
    seen[key] = true;
    out.push({ name: name.slice(0, CONFIG.maxTopicName), confidence: clampConfidence(item.confidence) });
  });
  return out;
}

/**
 * Check the exam date, hours and topic list. Messages stay the same as before.
 * @param {string} examStr
 * @param {string} hoursStr
 * @param {string} topicsText
 * @param {Date} today
 * @returns {object}
 */
export function validateForm(examStr, hoursStr, topicsText, today) {
  const errors = { exam: "", hours: "", topics: "" };
  const examDate = parseLocalDate(examStr);
  const todayDate = asDate(today) || startOfDay(new Date());
  if (!String(examStr || "").trim()) errors.exam = "Choose your exam date.";
  else if (!examDate) errors.exam = "That exam date does not look valid.";
  else if (examDate.getTime() < todayDate.getTime()) errors.exam = "That exam date is in the past. Pick today or a later day.";
  else if (daysBetween(todayDate, examDate) > CONFIG.maxHorizon) {
    errors.exam = "That is more than a year away. Pick a date within " + CONFIG.maxHorizon + " days.";
  }
  const hours = parseHours(hoursStr);
  if (!hours.ok) errors.hours = hours.error;
  const topics = parseTopics(topicsText);
  if (!topics.ok) errors.topics = topics.errors.join(" ");
  return {
    ok: !errors.exam && !errors.hours && !errors.topics,
    errors: errors,
    topics: topics.topics,
    examDate: examDate,
    dailyHours: hours.ok ? hours.hours : 0
  };
}

/**
 * Same checks as parseTopics, for a list of {name, confidence} objects.
 * @param {object[]} raw
 * @returns {{ok: boolean, topics: object[], errors: string[]}}
 */
export function validateTopics(raw) {
  return parseTopics(normalizeTopics(raw).map(function (topic) {
    return topic.name + " - " + topic.confidence;
  }).join("\n"));
}
