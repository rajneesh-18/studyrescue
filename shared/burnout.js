import { CONFIG } from "./config.js";
import { formatHours, formatLong, formatMinutes } from "./dates.js";
import { isValidHours } from "./topics.js";
import { sumMinutes } from "./planner-tasks.js";

function idleBurnout(cap) {
  return {
    level: "idle", percent: 0, label: "Planned hours will show up here.",
    advice: [], overloadedDays: 0, heavyStreak: 0, peakDate: "", peakMinutes: 0, available: cap
  };
}

function scanDays(days, cap) {
  let heaviest = null;
  let overloaded = 0;
  let streak = 0;
  let longest = 0;
  days.forEach(function (day) {
    const minutes = sumMinutes(day);
    if (minutes > cap) overloaded += 1;
    if (!heaviest || minutes > heaviest.minutes) heaviest = { date: day.date, minutes: minutes };
    if (minutes / cap > CONFIG.heavyRatio) {
      streak += 1;
      if (streak > longest) longest = streak;
    } else streak = 0;
  });
  return { heaviest: heaviest, overloaded: overloaded, longest: longest };
}

function burnoutAdvice(level, longest, daily) {
  const advice = [];
  if (level === "over") {
    advice.push("Raise your daily hours, drop or lower topics you already know well, or move the exam date if you can.");
    advice.push("Add a rest day so the heavy days are not back to back.");
  } else if (level === "watch") {
    advice.push("The heaviest day is close to your limit. Lower a topic you know well, or add a little time.");
    if (longest >= 5) advice.push("You have " + longest + " near-full days in a row. Add a rest day.");
  }
  if (daily > CONFIG.sustainHours) advice.push("More than 8 focused hours a day is hard to sustain.");
  return advice;
}

/**
 * @param {object} plan
 * @param {number} hours
 * @returns {object}
 */
export function burnout(plan, hours) {
  const daily = isValidHours(hours) ? hours : (plan && isValidHours(plan.dailyHours) ? plan.dailyHours : 0);
  const cap = daily * CONFIG.minutesPerHour;
  const days = plan && Array.isArray(plan.days) ? plan.days : [];
  if (!days.length || cap <= 0) return idleBurnout(cap);
  const scan = scanDays(days, cap);
  const ratio = scan.heaviest.minutes / cap;
  const level = ratio > 1 ? "over" : (ratio > CONFIG.watchRatio || scan.longest >= CONFIG.heavyStreak) ? "watch" : "ok";
  const status = level === "over" ? "Overloaded" : level === "watch" ? "Watch" : "On track";
  const label = status + " · " + formatLong(scan.heaviest.date) + " · " + formatMinutes(scan.heaviest.minutes) + " planned / " + formatHours(daily) + " available";
  return {
    level: level,
    percent: Math.max(0, Math.min(100, Math.round(ratio * 100))),
    label: label,
    advice: burnoutAdvice(level, scan.longest, daily),
    overloadedDays: scan.overloaded,
    heavyStreak: scan.longest,
    peakDate: scan.heaviest.date,
    peakMinutes: scan.heaviest.minutes,
    available: cap
  };
}
