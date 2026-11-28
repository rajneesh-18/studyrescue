import { runtime } from "../runtime.js";

runtime.render = function render() {
  runtime.applyTheme();
  runtime.applyRead();
  runtime.renderTasks(runtime.state.plan);
  runtime.renderMeter(runtime.state.plan);
  runtime.renderOverdue(runtime.state.plan);
  runtime.renderProgress(runtime.state.plan);
  runtime.countTopics();
  const planned = !!(runtime.state.plan && runtime.state.plan.days && runtime.state.plan.days.length);
  runtime.byId('main').classList.toggle('has-plan', planned);
  const welcome = runtime.byId('welcome');
  const hasSaved = !!(runtime.state.plan || (runtime.state.input && (runtime.state.input.topicsText || runtime.state.input.examDate)));
  if (welcome) welcome.hidden = !!(runtime.state.settings.welcomeDismissed || hasSaved);
  const lang = runtime.byId('voice-lang');
  if (lang && document.activeElement !== lang) lang.value = runtime.state.settings.voiceLang || 'auto';
  runtime.setText('app-version', runtime.VERSION);
  const note = runtime.byId('storage-note');
  if (runtime.state.corrupt && note) {
    note.textContent = 'Saved data could not be read, so StudyRescue started fresh.';
    note.hidden = false;
  }
}

runtime.renderTasks = function renderTasks(plan) {
  const list = runtime.byId('task-list');
  const today = runtime.todayIso();
  runtime.clear(list);
  const view = plan && plan.days.length ? runtime.viewDay(plan) : null;
  const back = runtime.byId('back-today');
  const empty = runtime.byId('empty-today');
  if (!view) {
    runtime.setText('today-heading', 'Today');
    runtime.setText('today-date', runtime.C.formatLong(today, runtime.locale()));
    runtime.setText('today-summary', '');
    runtime.setText('plan-message', plan && plan.message ? plan.message : 'Add your topics and press Generate plan.');
    runtime.byId('day-progress').hidden = true;
    back.hidden = true;
    empty.hidden = false;
    runtime.renderStrip(plan, null);
    return;
  }
  empty.hidden = true;
  const date = runtime.C.parseLocalDate(view.date);
  runtime.setText('today-heading', view.date === today ? 'Today' : runtime.C.WEEKDAYS[date.getDay()]);
  runtime.setText('today-date', runtime.C.formatLong(view.date, runtime.locale()));
  const minutes = runtime.C.sumMinutes(view);
  const countLabel = view.tasks.length + (view.tasks.length === 1 ? ' task' : ' tasks');
  runtime.setText('today-summary', countLabel + ' · ' + runtime.C.formatMinutes(minutes));
  runtime.setText('plan-message', view.tasks.length ? countLabel : 'Nothing is scheduled.');
  back.hidden = view.date === today;
  runtime.renderStrip(plan, view);
  const done = view.tasks.filter(runtime.isDone).length;
  const progress = runtime.byId('day-progress');
  progress.hidden = !view.tasks.length;
  progress.textContent = view.tasks.length ? done + ' of ' + view.tasks.length + ' finished' : '';
  view.tasks.forEach(function (task) { list.appendChild(runtime.renderTask(task)); });
}

runtime.viewDay = function viewDay(plan) {
  const today = runtime.todayIso();
  const days = plan.days.filter(function (day) { return day.date >= today; });
  if (!days.length) return null;
  const picked = days.filter(function (day) { return day.date === runtime.state.settings.selectedDate; })[0];
  return picked || days.filter(function (day) { return day.date === today; })[0] || days[0];
}

runtime.renderOverdue = function renderOverdue(plan) {
  const banner = runtime.byId('overdue-banner');
  const found = runtime.C.findOverdue(plan, runtime.todayIso());
  if (!plan || !found.tasks) {
    banner.hidden = true;
    runtime.setText('overdue-text', '');
    return;
  }
  const noun = found.tasks === 1 ? 'task is' : 'tasks are';
  runtime.setText('overdue-text', found.tasks + ' ' + noun + ' overdue.');
  banner.hidden = false;
}

runtime.onToggleTask = function onToggleTask(event) {
  const box = event.target;
  if (!box || box.type !== 'checkbox' || !runtime.state.plan) return;
  const id = box.getAttribute('data-id');
  runtime.rememberUndo();
  const done = Object.assign({}, runtime.state.done);
  if (box.checked) done[id] = true;
  else delete done[id];
  const plan = JSON.parse(JSON.stringify(runtime.state.plan));
  plan.days.forEach(function (day) {
    day.tasks.forEach(function (task) { if (task.id === id) task.done = box.checked; });
  });
  let studyName = '';
  plan.days.forEach(function (day) {
    day.tasks.forEach(function (task) {
      if (task.id === id && task.type === 'study' && box.checked) studyName = task.topic;
    });
  });
  runtime.update({ plan: plan, done: done });
  if (studyName) runtime.showFeel(studyName);
}

runtime.showFeel = function showFeel(topic) {
  runtime.lastStudyTopic = topic;
  const row = runtime.byId('feel-row');
  if (!row) return;
  row.hidden = false;
  runtime.setText('feel-label', 'How did ' + topic + ' feel? 1–5');
}

runtime.onFeel = function onFeel(score, spoken) {
  if (!runtime.state.plan || !runtime.lastStudyTopic) {
    if (spoken) runtime.reply('Tick a study task first, then say how it felt.', spoken);
    return;
  }
  const plan = runtime.C.applyFeel(runtime.state.plan, runtime.lastStudyTopic, score, runtime.todayDate());
  if (!plan) return;
  const name = runtime.lastStudyTopic;
  runtime.update({ plan: plan });
  runtime.byId('feel-row').hidden = true;
  const message = name + ' is now confidence ' + score + (score <= 2 ? '. A short revision was added two days later.' : '.');
  runtime.showStatus(message);
  if (spoken) runtime.reply(message, spoken);
}

runtime.onMissed = function onMissed(spoken) {
  if (!runtime.state.plan) {
    const message = runtime.say('missedFirst');
    runtime.showStatus(message);
    if (runtime.asSpoken(spoken)) runtime.reply(message, runtime.asSpoken(spoken));
    return;
  }
  const previous = runtime.undoSnap;
  runtime.rememberUndo();
  const ok = runtime.applyPlan(runtime.C.addDays(runtime.todayDate(), 1), '');
  if (!ok) {
    runtime.undoSnap = previous;
    if (runtime.asSpoken(spoken)) runtime.reply(runtime.byId('action-status').textContent || runtime.say('noPlan'), runtime.asSpoken(spoken));
    return;
  }
  runtime.ensureStats().missed = (runtime.ensureStats().missed || 0) + 1;
  const marked = runtime.state.plan.days.some(function (day) { return day.date === runtime.todayIso() && day.missed; });
  const message = marked ? runtime.say('missedMarked') : runtime.say('missedKept');
  runtime.showStatus(message);
  runtime.reply(message, runtime.asSpoken(spoken));
}

runtime.onCatchUp = function onCatchUp(spoken) {
  const previous = runtime.undoSnap;
  runtime.rememberUndo();
  if (!runtime.applyPlan(runtime.todayDate(), '')) {
    runtime.undoSnap = previous;
    if (runtime.asSpoken(spoken)) runtime.reply(runtime.byId('action-status').textContent || runtime.say('noPlan'), runtime.asSpoken(spoken));
    return;
  }
  runtime.ensureStats().catchups = (runtime.ensureStats().catchups || 0) + 1;
  const message = runtime.say('catchup');
  runtime.showStatus(message);
  runtime.reply(message, runtime.asSpoken(spoken));
}

runtime.applyTheme = function applyTheme() {
  const dark = runtime.state.settings.theme === 'dark' ||
    (runtime.state.settings.theme !== 'light' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  const button = runtime.byId('theme-toggle');
  button.setAttribute('aria-pressed', dark ? 'true' : 'false');
  runtime.setText('theme-label', dark ? 'Light mode' : 'Dark mode');
}

runtime.applyRead = function applyRead() {
  const button = runtime.byId('read-aloud');
  button.setAttribute('aria-pressed', runtime.state.settings.readAloud ? 'true' : 'false');
  runtime.setText('read-state', runtime.state.settings.readAloud ? 'On' : 'Off');
}

