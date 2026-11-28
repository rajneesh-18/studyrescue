/**
 * Lay a day's tasks onto a clock. Five minutes between tasks.
 * A ten-minute break follows every 50 minutes of study.
 * @param {object[]} tasks
 * @param {number} [startHour]
 * @param {number} [startMinute]
 * @returns {{start: string, task: object}[]}
 */
export function scheduleDay(tasks, startHour, startMinute) {
  const hour = isFinite(Number(startHour)) ? Math.max(0, Math.min(23, Math.floor(Number(startHour)))) : 18;
  const minute = isFinite(Number(startMinute)) ? Math.max(0, Math.min(59, Math.floor(Number(startMinute)))) : 0;
  let cursor = hour * 60 + minute;
  let studied = 0;
  return (Array.isArray(tasks) ? tasks : []).map(function (task) {
    const start = clockLabel(cursor);
    const minutes = Math.max(0, Math.round(Number(task && task.minutes) || 0));
    cursor += minutes;
    if (task && task.type === "study") studied += minutes;
    if (studied >= 50) {
      cursor += 10;
      studied = 0;
    }
    cursor += 5;
    return { start: start, task: task };
  });
}

function clockLabel(total) {
  const day = ((total % (24 * 60)) + (24 * 60)) % (24 * 60);
  const hour = Math.floor(day / 60);
  const minute = day % 60;
  return (hour < 10 ? "0" : "") + hour + ":" + (minute < 10 ? "0" : "") + minute;
}
