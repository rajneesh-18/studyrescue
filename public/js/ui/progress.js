import { runtime } from "../runtime.js";

runtime.renderProgress = function renderProgress(plan) {
  const stats = runtime.byId('progress-stats');
  const how = runtime.byId('how-it-works');
  if (!plan || !plan.days.length) {
    stats.hidden = true;
    how.hidden = false;
    return;
  }
  how.hidden = true;
  stats.hidden = false;
  const report = runtime.C.progress(plan, runtime.todayIso());
  const daysLeft = report.daysToExam === null || report.daysToExam === undefined ? '–' : String(report.daysToExam);
  runtime.setText('stat-days', daysLeft);
  runtime.setText('stat-countdown', report.countdown || '–');
  runtime.setText('stat-streak', report.streak + (report.streak === 1 ? ' day' : ' days'));
  runtime.setText('stat-minutes', report.percent + '%');
  runtime.setText('progress-percent', report.percent + '%');
  runtime.byId('progress-track').setAttribute('aria-valuenow', String(report.percent));
  runtime.byId('progress-fill').className = 'bar-fill ' + runtime.widthClass(report.percent);
  const minutes = Object.create(null);
  plan.days.forEach(function (day) {
    (day.tasks || []).forEach(function (task) {
      if (!task || task.type === 'mock') return;
      if (!minutes[task.topic]) minutes[task.topic] = { done: 0, total: 0 };
      minutes[task.topic].total += Number(task.minutes) || 0;
      if (runtime.isDone(task)) minutes[task.topic].done += Number(task.minutes) || 0;
    });
  });
  const list = runtime.byId('topic-progress');
  runtime.clear(list);
  report.topics.forEach(function (topic) {
    const item = runtime.el('li');
    const bag = minutes[topic.name] || { done: 0, total: 0 };
    const pct = bag.total ? Math.floor((bag.done * runtime.C.CONFIG.percent) / bag.total) : 0;
    const meta = runtime.el('div', 'topic-meta');
    meta.appendChild(runtime.el('span', '', topic.name));
    meta.appendChild(runtime.el('span', 'nums', bag.done + ' / ' + bag.total + ' min'));
    item.appendChild(meta);
    const bar = runtime.el('div', 'bar');
    bar.appendChild(runtime.el('div', 'bar-fill ' + runtime.widthClass(pct)));
    item.appendChild(bar);
    list.appendChild(item);
  });
}

runtime.renderMeter = function renderMeter(plan) {
  const ready = plan && plan.days && plan.days.length;
  runtime.byId('burnout-empty').hidden = !!ready;
  runtime.byId('burnout-live').hidden = !ready;
  if (!ready) return;
  const days = plan.days.filter(function (day) { return day.date >= runtime.todayIso(); });
  const report = runtime.C.burnout({ days: days, dailyHours: plan.dailyHours }, plan.dailyHours);
  const word = runtime.levelWord(report.level);
  const level = runtime.byId('burnout-level');
  level.textContent = word;
  level.setAttribute('data-level', report.level === 'idle' ? 'ok' : report.level);
  const track = runtime.byId('burnout-track');
  track.setAttribute('data-level', report.level);
  track.setAttribute('aria-valuenow', String(report.percent));
  track.setAttribute('aria-valuetext', word + '. ' + report.label);
  runtime.byId('burnout-fill').className = 'meter-fill ' + runtime.widthClass(report.percent);
  runtime.setText('burnout-label', report.label);
  const warning = runtime.byId('burnout-warning');
  const text = report.level === 'over'
    ? 'This plan is overloaded. ' + report.overloadedDays + ' days are heavier than the hours you set.'
    : (plan.warning || '');
  warning.textContent = text;
  warning.hidden = !text;
  const advice = runtime.byId('burnout-advice');
  runtime.clear(advice);
  report.advice.forEach(function (line) { advice.appendChild(runtime.el('li', '', line)); });
  advice.hidden = report.advice.length === 0;
}

runtime.levelWord = function levelWord(level) {
  if (level === 'over') return 'Over';
  if (level === 'watch') return 'Watch';
  return 'OK';
}

