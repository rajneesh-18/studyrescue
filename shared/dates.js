import { CONFIG } from "./config.js";

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/**
 * Parse YYYY-MM-DD as a local calendar day. Never use new Date("YYYY-MM-DD").
 * @param {string} value
 * @returns {Date|null}
 */
export function parseLocalDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || "").trim());
  if (!match) return null;
  const year = +match[1];
  const month = +match[2];
  const day = +match[3];
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

/**
 * Midnight on the same local day.
 * @param {Date} date
 * @returns {Date|null}
 */
export function startOfDay(date) {
  if (!date || isNaN(date.getTime())) return null;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * Accept a Date or an ISO day string.
 * @param {Date|string} value
 * @returns {Date|null}
 */
export function asDate(value) {
  if (value instanceof Date) return startOfDay(value);
  if (typeof value === "string") return parseLocalDate(value);
  return null;
}

/**
 * @param {Date} date
 * @returns {string}
 */
export function formatISODate(date) {
  if (!date || isNaN(date.getTime())) return "";
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return date.getFullYear() + "-" + (month < 10 ? "0" : "") + month + "-" + (day < 10 ? "0" : "") + day;
}

/**
 * @param {Date|string} date
 * @param {number} amount
 * @returns {Date}
 */
export function addDays(date, amount) {
  const base = asDate(date) || startOfDay(date);
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + amount);
}

/**
 * Whole days from start to end. The caller passes both dates.
 * @param {Date|string} start
 * @param {Date|string} end
 * @returns {number}
 */
export function daysBetween(start, end) {
  const a = asDate(start);
  const b = asDate(end);
  if (!a || !b) return NaN;
  return Math.round((b.getTime() - a.getTime()) / CONFIG.msPerDay);
}

/**
 * Format a stored date for the student's language.
 * @param {string} iso
 * @param {string} [locale]
 * @returns {string}
 */
export function formatLong(iso, locale) {
  const date = parseLocalDate(iso);
  if (!date) return iso || "";
  const loc = locale || "en-GB";
  try {
    return new Intl.DateTimeFormat(loc, { weekday: "long", day: "numeric", month: "long" }).format(date);
  } catch (err) {
    return WEEKDAYS[date.getDay()] + " " + date.getDate() + " " + MONTHS[date.getMonth()];
  }
}

/**
 * @param {number} mins
 * @returns {string}
 */
export function formatMinutes(mins) {
  const safe = Math.max(0, Math.round(Number(mins) || 0));
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  if (hours === 0) return minutes + " min";
  if (minutes === 0) return hours + (hours === 1 ? " hour" : " hours");
  return hours + " h " + minutes + " min";
}

/**
 * @param {number} hours
 * @returns {string}
 */
export function formatHours(hours) {
  const n = Number(hours) || 0;
  return n + (n === 1 ? " hour" : " hours");
}
