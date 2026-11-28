import { runtime } from "../runtime.js";

runtime.readForm = function readForm() {
  return {
    examDate: runtime.byId('exam-date').value,
    hoursText: runtime.byId('daily-hours').value,
    topicsText: runtime.byId('topics').value
  };
}

runtime.fillForm = function fillForm() {
  runtime.byId('exam-date').value = runtime.state.input.examDate || '';
  runtime.byId('daily-hours').value = runtime.state.input.hoursText || '2';
  runtime.byId('topics').value = runtime.state.input.topicsText || '';
}

runtime.alertIcon = function alertIcon() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M12 4l9 16H3L12 4z');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.6');
  svg.appendChild(path);
  return svg;
}

runtime.setField = function setField(id, inputId, message) {
  const node = runtime.byId(id);
  const input = runtime.byId(inputId);
  runtime.clear(node);
  node.hidden = !message;
  if (message) {
    node.appendChild(runtime.alertIcon());
    node.appendChild(document.createTextNode(message));
    input.setAttribute('aria-invalid', 'true');
  } else {
    input.removeAttribute('aria-invalid');
  }
}

runtime.showErrors = function showErrors(errors) {
  runtime.setField('exam-error', 'exam-date', errors.exam);
  runtime.setField('hours-error', 'daily-hours', errors.hours);
  runtime.setField('topics-error', 'topics', errors.topics);
  const id = errors.exam ? 'exam-date' : errors.hours ? 'daily-hours' : 'topics';
  if (errors.exam || errors.hours || errors.topics) runtime.byId(id).focus();
}

runtime.clearErrors = function clearErrors() {
  runtime.setField('exam-error', 'exam-date', '');
  runtime.setField('hours-error', 'daily-hours', '');
  runtime.setField('topics-error', 'topics', '');
}

runtime.countTopics = function countTopics() {
  const lines = runtime.byId('topics').value.split('\n').filter(function (line) { return line.trim(); });
  runtime.setText('topic-count', lines.length + (lines.length === 1 ? ' topic' : ' topics'));
}

runtime.applyPlan = function applyPlan(fromDate, success) {
  const form = runtime.readForm();
  const checked = runtime.C.validateForm(form.examDate, form.hoursText, form.topicsText, runtime.todayDate());
  if (!checked.ok) {
    runtime.showErrors(checked.errors);
    runtime.update({ input: form });
    return false;
  }
  runtime.clearErrors();
  let plan;
  const same = runtime.state.plan && runtime.state.plan.examDate === runtime.C.formatISODate(checked.examDate);
  if (same) {
    const seed = JSON.parse(JSON.stringify(runtime.state.plan));
    seed.topics = checked.topics;
    seed.dailyHours = checked.dailyHours;
    seed.examDate = runtime.C.formatISODate(checked.examDate);
    seed.days.forEach(function (day) {
      day.tasks.forEach(function (task) { task.done = !!(runtime.state.done && runtime.state.done[task.id]); });
    });
    plan = runtime.C.replan(seed, fromDate, runtime.todayDate(), runtime.state.done);
  } else {
    plan = runtime.C.buildPlan({
      examDate: runtime.C.formatISODate(checked.examDate),
      dailyHours: checked.dailyHours,
      topics: checked.topics
    }, fromDate);
  }
  if (!plan || plan.unchanged || !plan.days.length) {
    runtime.showStatus((plan && plan.message) || 'There are no study days left before this exam. Your current plan is unchanged.');
    runtime.update({ input: form });
    return false;
  }
  const stats = runtime.ensureStats();
  if (!stats.firstPlanOn) stats.firstPlanOn = runtime.todayIso();
  runtime.update({ input: form, plan: plan, settings: { selectedDate: '' }, stats: stats });
  runtime.showStatus(success);
  return true;
}

runtime.onGenerate = function onGenerate(spoken) {
  const said = runtime.asSpoken(spoken);
  const had = !!runtime.state.plan;
  const ok = runtime.applyPlan(runtime.todayDate(), had ? runtime.say('updated') : runtime.say('generated'));
  if (said) runtime.reply(ok ? (had ? runtime.say('updated') : runtime.say('generated')) : (runtime.byId('action-status').textContent || runtime.say('noPlan')), said);
}

runtime.onSample = function onSample() {
  const exam = runtime.C.formatISODate(runtime.C.addDays(runtime.todayDate(), 21));
  const topics = [
    'Thermodynamics - 2', 'Organic Chemistry - 4', 'Cell Biology - 3',
    'Human Physiology - 2', 'Optics - 3'
  ].join('\n');
  runtime.state = Object.assign({}, runtime.state, { input: { examDate: exam, hoursText: '2', topicsText: topics } });
  runtime.fillForm();
  runtime.update({ input: runtime.state.input });
}

runtime.onReset = function onReset() {
  const dirty = runtime.state.plan || runtime.state.input.topicsText || runtime.state.input.examDate;
  const button = runtime.byId('reset-btn');
  if (dirty && !runtime.resetArmed) {
    runtime.armReset(button);
    runtime.showStatus('This clears your setup, plan and progress. Tap Reset again within 5 seconds to confirm.');
    return;
  }
  clearInterval(runtime.resetTimer);
  runtime.resetArmed = false;
  runtime.paintReset(button);
  const settings = {
    theme: runtime.state.settings.theme,
    readAloud: runtime.state.settings.readAloud === true,
    readAloudChosen: runtime.state.settings.readAloudChosen === true,
    micNoteSeen: runtime.state.settings.micNoteSeen === true,
    voiceLang: runtime.state.settings.voiceLang || 'auto',
    welcomeDismissed: runtime.state.settings.welcomeDismissed === true,
    selectedDate: ''
  };
  runtime.state = runtime.blank();
  runtime.state.settings = settings;
  runtime.fillForm();
  runtime.clearErrors();
  runtime.update({ settings: settings, input: runtime.state.input, plan: null, done: {} });
  runtime.showStatus(dirty ? 'Everything was cleared.' : '');
}

runtime.paintReset = function paintReset(button) {
  const node = button || runtime.byId('reset-btn');
  node.classList.toggle('is-armed', runtime.resetArmed);
  runtime.setText('reset-label', runtime.resetArmed ? 'Tap again to erase (' + runtime.resetLeft + 's)' : 'Reset');
}

runtime.armReset = function armReset(button) {
  runtime.resetArmed = true;
  runtime.resetLeft = 5;
  runtime.paintReset(button);
  clearInterval(runtime.resetTimer);
  runtime.resetTimer = setInterval(function () {
    runtime.resetLeft -= 1;
    if (runtime.resetLeft <= 0) {
      runtime.resetArmed = false;
      clearInterval(runtime.resetTimer);
    }
    runtime.paintReset(button);
  }, 1000);
}

runtime.stepHours = function stepHours(delta) {
  const input = runtime.byId('daily-hours');
  let next = parseInt(input.value, 10);
  if (!isFinite(next)) next = 2;
  next = Math.min(runtime.C.CONFIG.hoursMax, Math.max(runtime.C.CONFIG.hoursMin, next + delta));
  input.value = String(next);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

