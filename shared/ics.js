import { CONFIG } from "./config.js";
import { parseLocalDate } from "./dates.js";
import { sumMinutes } from "./planner-tasks.js";

function icsEscape(value) {
  return String(value || "").replace(/\\/g, "\\\\").replace(/\r\n|\n|\r/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

function pad2(value) {
  const text = String(value);
  return text.length < 2 ? "0" + text : text;
}

function eventLines(day, atHour, atMinute) {
  const tasks = day && Array.isArray(day.tasks) ? day.tasks : [];
  if (!tasks.length || !parseLocalDate(day.date)) return [];
  const minutes = sumMinutes(day);
  const load = minutes >= 60 ? Math.round(minutes / CONFIG.minutesPerHour) + " h" : minutes + " m";
  const summary = "StudyRescue: " + tasks.length + (tasks.length === 1 ? " task, " : " tasks, ") + load;
  const description = tasks.map(function (task) {
    return task.topic + " (" + task.minutes + " min)";
  }).join("\n");
  const stamp = day.date.replace(/-/g, "") + "T" + pad2(atHour) + pad2(atMinute) + "00";
  return [
    "BEGIN:VEVENT",
    "UID:" + day.date + "@studyrescue",
    "DTSTART:" + stamp,
    "DURATION:PT" + minutes + "M",
    "SUMMARY:" + icsEscape(summary),
    "DESCRIPTION:" + icsEscape(description),
    "END:VEVENT"
  ];
}

/**
 * One timed event per study day. Floating local time, CRLF lines.
 * @param {object} plan
 * @param {number} [hour]
 * @param {number} [minute]
 * @returns {string}
 */
export function buildIcs(plan, hour, minute) {
  const atHour = isFinite(Number(hour)) ? Math.max(0, Math.min(23, Math.floor(Number(hour)))) : 18;
  const atMinute = isFinite(Number(minute)) ? Math.max(0, Math.min(59, Math.floor(Number(minute)))) : 0;
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//StudyRescue//EN", "CALSCALE:GREGORIAN"];
  const days = plan && Array.isArray(plan.days) ? plan.days : [];
  days.forEach(function (day) { eventLines(day, atHour, atMinute).forEach(function (line) { lines.push(line); }); });
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
