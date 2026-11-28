import { CONFIG, HOUR_WORDS } from "./config.js";
import { MONTHS, addDays, asDate, daysBetween, formatISODate, startOfDay } from "./dates.js";
import { normalizeTranscript } from "./speech-parse.js";

function normalizeCommand(text) {
  return String(text || "").toLowerCase().replace(/[’‘]/g, "'").replace(/[?.!,]+/g, " ").replace(/\s+/g, " ").trim().replace(/'/g, "");
}

function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > CONFIG.fuzzyDistance) return CONFIG.fuzzyDistance + CONFIG.fuzzyDistance;
  let prev = [];
  let j;
  for (j = 0; j <= b.length; j += 1) prev[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    let rowMin = i;
    for (j = 1; j <= b.length; j += 1) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      const value = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      cur[j] = value;
      if (value < rowMin) rowMin = value;
    }
    if (rowMin > CONFIG.fuzzyDistance) return CONFIG.fuzzyDistance + CONFIG.fuzzyDistance;
    prev = cur;
  }
  return prev[b.length];
}

function squash(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function rememberNear(near, name, distance) {
  if (distance < near.distance) {
    near.name = name;
    near.distance = distance;
    near.count = 1;
  } else if (distance === near.distance) near.count += 1;
}

function fuzzyTopic(phrase, names) {
  const spoken = String(phrase || "").toLowerCase().replace(/\s+/g, " ").trim();
  const compact = squash(spoken);
  if (!spoken || !names || !names.length) return null;
  let exact = null;
  let prefix = null;
  let prefixCount = 0;
  const near = { name: null, distance: 99, count: 0 };
  names.forEach(function (name) {
    const lower = String(name || "").toLowerCase();
    const folded = squash(name);
    if (!lower) return;
    if (lower === spoken || (compact && folded === compact)) exact = name;
    if (lower.indexOf(spoken) === 0 || (compact && folded.indexOf(compact) === 0)) {
      prefixCount += 1;
      if (!prefix || name.length < prefix.length) prefix = name;
    }
    const distance = Math.min(editDistance(spoken, lower), editDistance(compact, folded));
    if (distance <= CONFIG.fuzzyDistance) rememberNear(near, name, distance);
  });
  if (exact) return exact;
  if (prefix && prefixCount === 1) return prefix;
  if (near.name && near.count === 1 && near.distance > 0) return near.name;
  return null;
}

function hourToken(token) {
  const cleaned = String(token || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!cleaned) return null;
  if (/^\d+$/.test(cleaned)) return parseInt(cleaned, 10);
  if (Object.prototype.hasOwnProperty.call(HOUR_WORDS, cleaned)) return HOUR_WORDS[cleaned];
  return null;
}

function hoursResult(token) {
  const hours = hourToken(token);
  const error = "Daily hours must be a whole number from 1 to 12.";
  if (hours === null || hours < CONFIG.hoursMin || hours > CONFIG.hoursMax) return { type: "hours", error: error };
  return { type: "hours", hours: hours };
}

function examResult(date, today) {
  if (!date) return { type: "exam", error: "That exam date does not look valid." };
  if (date.getTime() < today.getTime()) {
    return { type: "exam", error: "That exam date is in the past. Pick today or a later day." };
  }
  if (daysBetween(today, date) > CONFIG.maxHorizon) {
    return { type: "exam", error: "That is more than a year away. Pick a date within " + CONFIG.maxHorizon + " days." };
  }
  return { type: "exam", examDate: formatISODate(date) };
}

function calendarDate(day, monthIndex, year) {
  if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return null;
  const date = new Date(year, monthIndex, day);
  if (date.getFullYear() !== year || date.getMonth() !== monthIndex || date.getDate() !== day) return null;
  return date;
}

function resolveSpokenDate(day, monthIndex, year, today) {
  if (year) return examResult(calendarDate(day, monthIndex, year), today);
  let date = calendarDate(day, monthIndex, today.getFullYear());
  if (!date) return examResult(null, today);
  if (date.getTime() < today.getTime()) date = calendarDate(day, monthIndex, today.getFullYear() + 1);
  return examResult(date, today);
}

function parseDatePhrase(phrase, today) {
  const slash = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(phrase);
  if (slash) return resolveSpokenDate(+slash[1], +slash[2] - 1, slash[3] ? +slash[3] : 0, today);
  const named = /^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)(?:\s+(\d{4}))?$/.exec(phrase);
  if (!named) return { type: "exam", error: "That exam date does not look valid." };
  let monthIndex = -1;
  MONTHS.forEach(function (month, index) {
    if (month.toLowerCase() === named[2]) monthIndex = index;
  });
  if (monthIndex < 0) return { type: "exam", error: "That exam date does not look valid." };
  return resolveSpokenDate(+named[1], monthIndex, named[3] ? +named[3] : 0, today);
}

function phraseCommand(t) {
  if (t === "catch up" || t === "catch up from today" || t.indexOf("catch up") === 0) return { type: "catchup" };
  if (t === "replan" || t.indexOf("i missed") === 0 || t.indexOf("missed a day") !== -1 || t === "ek din chhut gaya") {
    return { type: "missed" };
  }
  if (t === "progress" || t === "how am i doing" || t === "how many days left" || t === "main kaisa kar raha hoon" || t === "kaisa chal raha hai") {
    return { type: "progress" };
  }
  if (t === "what should i study today" || t === "whats today" || t === "todays plan" || t === "aaj kya padhna hai" || t.indexOf("what should i study") === 0) {
    return { type: "today" };
  }
  if (t === "whats next" || t === "what next" || t === "whats next up" || t === "aage kya hai") return { type: "next" };
  if (t === "what about tomorrow" || t === "whats tomorrow" || t === "tomorrow" || t === "kal kya hai") return { type: "tomorrow" };
  if (t === "undo" || t === "undo that" || t === "wapas karo") return { type: "undo" };
  if (t === "that was hard" || t === "hard") return { type: "feel", score: 2 };
  if (t === "that was easy" || t === "easy") return { type: "feel", score: 5 };
  const felt = /^that was\s+([1-5])$/.exec(t);
  if (felt) return { type: "feel", score: parseInt(felt[1], 10) };
  if (t === "generate my plan" || t === "generate plan" || t === "generate the plan" || t === "plan banao") return { type: "generate" };
  return null;
}

function doneTopic(t, names) {
  const mark = /^(?:please\s+)?(?:mark|check)\s+(.+?)\s+done$/.exec(t);
  const finished = /^(?:i\s+)?finished\s+(.+)$/.exec(t);
  const hoGaya = /^(.+?)\s+ho gaya$/.exec(t);
  const khatam = /^(.+?)\s+khatam$/.exec(t);
  const doneWith = /^done with\s+(.+)$/.exec(t);
  const bareDone = /^(.+?)\s+done$/.exec(t);
  const topicPhrase = (mark || finished || hoGaya || khatam || doneWith || bareDone || [])[1] || "";
  if (!topicPhrase) return null;
  return { type: "done", topic: fuzzyTopic(topicPhrase, names), heard: topicPhrase };
}

/**
 * @param {string} text
 * @param {string[]} topicNames
 * @param {string|Date} [today]
 * @returns {{type: string, topic?: string, hours?: number, examDate?: string, error?: string, heard?: string, score?: number}}
 */
export function parseCommand(text, topicNames, today) {
  const heard = normalizeTranscript(String(text || "")).replace(/\s+/g, " ").trim();
  const t = normalizeCommand(heard);
  const names = Array.isArray(topicNames) ? topicNames : [];
  const clock = asDate(today) || startOfDay(new Date());
  if (!t) return { type: "unknown", heard: heard };
  const phrase = phraseCommand(t);
  if (phrase) return phrase;
  const hoursSaid = /^(?:i can study|study)\s+([a-z0-9]+)\s+hours?(?:\s+a\s+day)?$/.exec(t);
  const ghante = /^([a-z0-9]+)\s+ghante$/.exec(t);
  if (hoursSaid) return hoursResult(hoursSaid[1]);
  if (ghante) return hoursResult(ghante[1]);
  const inDays = /^(?:my\s+)?exam(?:\s+date)?(?:\s+is)?\s+in\s+(\d+)\s+days?$/.exec(t);
  if (inDays) return examResult(addDays(clock, parseInt(inDays[1], 10)), clock);
  const onDate = /^(?:my\s+)?exam(?:\s+date)?(?:\s+is)?\s+on\s+(.+)$/.exec(t);
  if (onDate) return parseDatePhrase(onDate[1], clock);
  return doneTopic(t, names) || { type: "unknown", heard: heard };
}

export const REPLIES = {
  en: {
    noPlan: "There is no plan yet. Add your topics, then press Generate plan.",
    todayEmpty: "Nothing is scheduled today. You can type a change, or press Generate plan.",
    todayBody: "Today you have {count} {noun}, {about}. {bits}",
    nounOne: "task",
    nounMany: "tasks",
    aboutHours: "about {hours} hours",
    aboutMinutes: "about {minutes} minutes",
    firstStudy: "First, {topic}, {minutes} minutes.",
    thenStudy: "Then {topic}, {minutes} minutes.",
    firstRevise: "First, revise {topic}, {minutes} minutes.",
    thenRevise: "Then revise {topic}, {minutes} minutes.",
    firstMock: "First, a mock test, {minutes} minutes.",
    thenMock: "Then a mock test, {minutes} minutes.",
    marked: "Marked {topic} done.",
    already: "{topic} is already done today.",
    noMatch: "I could not match that. Available today: {list}. You can type a topic instead.",
    progress: "{countdown}. Streak {streak} days. {percent} percent of the minutes are done.",
    missedKept: "Unfinished work was spread across the days left. Finished tasks were kept.",
    missedMarked: "Today is marked as missed. Unfinished work was spread across the days left.",
    catchup: "Caught up. Unfinished tasks were rescheduled from today.",
    unknown: "I heard “{heard}”. Try “What should I study today?”, “Mark thermodynamics done”, or “I missed a day”.",
    examSet: "Exam date set to {date}.",
    hoursSet: "Daily hours set to {hours}.",
    generated: "Plan ready. Your first tasks are under Today.",
    updated: "Plan updated. Finished tasks were kept.",
    missedFirst: "Generate a plan first, then use this if you miss a day. You can type your topics instead.",
    nextNone: "Nothing unfinished is left today.",
    nextOne: "Next: {task}.",
    tomorrowEmpty: "Nothing is scheduled tomorrow.",
    tomorrowBody: "Tomorrow: {tasks}.",
    undoOk: "Undone.",
    undoNone: "There is nothing to undo.",
    taskBit: "{topic}, {minutes} minutes"
  },
  hi: {
    noPlan: "अभी कोई प्लान नहीं है। विषय जोड़ें, फिर प्लान बनाएं।",
    todayEmpty: "आज कुछ तय नहीं है। आप टाइप भी कर सकते हैं।",
    todayBody: "आज {count} {noun} हैं, {about}। {bits}",
    nounOne: "काम",
    nounMany: "काम",
    aboutHours: "लगभग {hours} घंटे",
    aboutMinutes: "लगभग {minutes} मिनट",
    firstStudy: "पहले {topic}, {minutes} मिनट।",
    thenStudy: "फिर {topic}, {minutes} मिनट।",
    firstRevise: "पहले {topic} दोहराएँ, {minutes} मिनट।",
    thenRevise: "फिर {topic} दोहराएँ, {minutes} मिनट।",
    firstMock: "पहले एक मॉक टेस्ट, {minutes} मिनट।",
    thenMock: "फिर एक मॉक टेस्ट, {minutes} मिनट।",
    marked: "{topic} हो गया।",
    already: "{topic} आज हो चुका है।",
    noMatch: "यह विषय नहीं मिला। आज: {list}।",
    progress: "{countdown}। स्ट्रीक {streak} दिन। {percent} प्रतिशत हो चुका है।",
    missedKept: "बचा काम आगे के दिनों में रख दिया। जो हो चुका है वह टिका रहा।",
    missedMarked: "आज छूट गया। बचा काम आगे के दिनों में रख दिया।",
    catchup: "आज से फिर योजना बन गई। बचा काम आज से जुड़ गया।",
    unknown: "मैंने सुना “{heard}”। “आज क्या पढ़ना है”, “थर्मोडायनामिक्स हो गया”, या “एक दिन छूट गया” कहें।",
    examSet: "परीक्षा {date} को है।",
    hoursSet: "रोज़ {hours} घंटे।",
    generated: "प्लान तैयार है। आज का काम नीचे है।",
    updated: "प्लान बदल गया। जो हो चुका है वह रखा गया।",
    missedFirst: "पहले प्लान बनाएं, फिर यह कहें कि एक दिन छूट गया।",
    nextNone: "आज कुछ बचा नहीं है।",
    nextOne: "अगला: {task}।",
    tomorrowEmpty: "कल कुछ तय नहीं है।",
    tomorrowBody: "कल: {tasks}।",
    undoOk: "वापस कर दिया।",
    undoNone: "वापस करने के लिए कुछ नहीं है।",
    taskBit: "{topic}, {minutes} मिनट"
  }
};

function fillTemplate(template, data) {
  return String(template || "").replace(/\{([a-zA-Z]+)\}/g, function (_, key) {
    return data && data[key] != null ? String(data[key]) : "";
  });
}

/**
 * Spoken reply. lang is "en" or "hi". Missing Hindi keys fall back to English.
 * @param {string} key
 * @param {string} lang
 * @param {object} [data]
 * @returns {string}
 */
export function replyText(key, lang, data) {
  const table = lang === "hi" ? REPLIES.hi : REPLIES.en;
  const template = table[key] || REPLIES.en[key] || "";
  return fillTemplate(template, data || {});
}

/**
 * Auto follows navigator.language. en-IN and hi-IN are explicit.
 * @param {string} choice
 * @param {string} navigatorLanguage
 * @returns {string}
 */
export function speechLocale(choice, navigatorLanguage) {
  if (choice === "hi-IN" || choice === "en-IN") return choice;
  return navigatorLanguage || "en-IN";
}

/**
 * @param {string} choice
 * @param {string} navigatorLanguage
 * @returns {"en"|"hi"}
 */
export function replyLanguage(choice, navigatorLanguage) {
  const locale = speechLocale(choice, navigatorLanguage).toLowerCase();
  return locale.indexOf("hi") === 0 ? "hi" : "en";
}
