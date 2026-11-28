import { runtime } from "../runtime.js";

runtime.renderStrip = function renderStrip(plan, view) {
  const strip = runtime.byId('day-strip');
  const today = runtime.todayIso();
  const days = plan ? plan.days.filter(function (day) { return day.date >= today; }) : [];
  runtime.clear(strip);
  strip.hidden = days.length === 0;
  const cap = plan ? plan.dailyHours * runtime.C.CONFIG.minutesPerHour : 0;
  days.forEach(function (day) {
    const date = runtime.C.parseLocalDate(day.date);
    const chip = runtime.el('button', 'day-pill');
    chip.type = 'button';
    chip.setAttribute('data-date', day.date);
    if (day.date === today) chip.setAttribute('data-today', 'true');
    chip.setAttribute('aria-pressed', view && view.date === day.date ? 'true' : 'false');
    const minutes = runtime.C.sumMinutes(day);
    const ratio = cap ? minutes / cap : 0;
    const level = !minutes ? 'rest' : ratio > 1 ? 'over' : ratio > runtime.C.CONFIG.watchRatio ? 'watch' : 'ok';
    chip.setAttribute('data-level', level);
    const dow = day.date === today ? 'Today' : runtime.C.WEEKDAYS[date.getDay()].slice(0, 3);
    chip.setAttribute('aria-label', dow + ' ' + date.getDate() + '. ' + runtime.C.formatLong(day.date, runtime.locale()));
    chip.appendChild(runtime.el('span', 'pill-dow', dow));
    chip.appendChild(runtime.el('span', 'pill-num nums', String(date.getDate())));
    chip.appendChild(runtime.el('span', 'dot'));
    strip.appendChild(chip);
  });
  const selected = strip.querySelector('[aria-pressed="true"]');
  if (selected) {
    const within = selected.getBoundingClientRect().left - strip.getBoundingClientRect().left + strip.scrollLeft;
    strip.scrollLeft = Math.max(0, within - 8);
  }
}

runtime.onPickDay = function onPickDay(event) {
  const button = event.target.closest && event.target.closest('[data-date]');
  if (!button) return;
  runtime.update({ settings: { selectedDate: button.getAttribute('data-date') } });
}

