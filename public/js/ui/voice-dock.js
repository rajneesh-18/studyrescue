import { runtime } from "../runtime.js";

runtime.runCommand = function runCommand(text) {
  runtime.voice.phase = runtime.C.voiceReducer(runtime.voice.phase, 'result');
  runtime.paintAsk();
  if (!runtime.rememberHeard('ask', text)) {
    runtime.voice.phase = runtime.C.voiceReducer(runtime.voice.phase, 'end');
    runtime.paintAsk();
    return;
  }
  const names = runtime.topicRoster().map(function (topic) { return topic.name; });
  const command = runtime.C.parseCommand(text, names, runtime.todayDate());
  runtime.bumpCommand(command.type || 'unknown');
  if (command.type === 'feel') return runtime.onFeel(command.score, text);
  if (command.type === 'today') return runtime.reply(runtime.describeToday(), text);
  if (command.type === 'next') return runtime.reply(runtime.describeNext(), text);
  if (command.type === 'tomorrow') return runtime.reply(runtime.describeTomorrow(), text);
  if (command.type === 'undo') return runtime.onUndo(text);
  if (command.type === 'generate') return runtime.onGenerate(text);
  if (command.type === 'hours') {
    if (command.error) return runtime.reply(command.error, text);
    runtime.byId('daily-hours').value = String(command.hours);
    runtime.update({ input: runtime.readForm() });
    if (runtime.state.plan) return runtime.onGenerate(text);
    return runtime.reply(runtime.say('hoursSet', { hours: command.hours }), text);
  }
  if (command.type === 'exam') {
    if (command.error) return runtime.reply(command.error, text);
    runtime.byId('exam-date').value = command.examDate;
    runtime.update({ input: runtime.readForm() });
    return runtime.reply(runtime.say('examSet', { date: runtime.C.formatLong(command.examDate, runtime.locale()) }), text);
  }
  if (command.type === 'missed') return runtime.onMissed(text);
  if (command.type === 'catchup') return runtime.onCatchUp(text);
  if (command.type === 'progress') {
    if (!runtime.state.plan) return runtime.reply(runtime.say('noPlan'), text);
    const stats = runtime.C.progress(runtime.state.plan, runtime.todayIso());
    const countdown = runtime.C.countdownText(stats.daysToExam, runtime.activeLang());
    return runtime.reply(runtime.say('progress', { countdown: countdown, streak: stats.streak, percent: stats.percent }), text);
  }
  if (command.type === 'done') return runtime.reply(runtime.markSpoken(command.topic), text);
  runtime.reply(runtime.C.asideAnswer(text, {
    topics: runtime.topicRoster(),
    days: (runtime.state.plan && runtime.state.plan.days) || [],
    today: runtime.todayIso()
  }, runtime.activeLang()), text);
}

runtime.topicRoster = function topicRoster() {
  const plan = runtime.state.plan;
  if (plan && Array.isArray(plan.topics) && plan.topics.length) return plan.topics;
  const parsed = runtime.C.parseTopics((runtime.state.input && runtime.state.input.topicsText) || '');
  return parsed.topics || [];
}

runtime.reply = function reply(text, you) {
  if (you) runtime.showExchange(you, text);
  else if (text && text !== runtime.exchange.reply) runtime.setText('command-reply', text);
  runtime.voice.lastReply = text || '';
  runtime.voice.askMessage = '';
  runtime.voice.phase = runtime.C.voiceReducer(runtime.voice.phase, 'reply');
  runtime.paintAsk();
  runtime.speak(text);
}

runtime.showExchange = function showExchange(you, answer) {
  const said = 'You said: ' + String(you || '').trim();
  if (said === runtime.exchange.you && answer === runtime.exchange.reply) return;
  runtime.exchange = { you: said, reply: answer };
  runtime.setText('heard-ask', said);
  runtime.setText('command-reply', answer);
  runtime.byId('chat').hidden = false;
}

runtime.describeToday = function describeToday() {
  if (!runtime.state.plan) return runtime.say('noPlan');
  const tasks = (runtime.dayByIso(runtime.todayIso()) || { tasks: [] }).tasks;
  if (!tasks.length) return runtime.say('todayEmpty');
  const minutes = tasks.reduce(function (sum, task) { return sum + (Number(task.minutes) || 0); }, 0);
  const about = minutes >= 90
    ? runtime.say('aboutHours', { hours: Math.round(minutes / runtime.C.CONFIG.minutesPerHour) })
    : runtime.say('aboutMinutes', { minutes: minutes });
  return runtime.say('todayBody', {
    count: tasks.length,
    noun: tasks.length === 1 ? runtime.say('nounOne') : runtime.say('nounMany'),
    about: about,
    bits: runtime.taskBits(tasks)
  });
}

runtime.describeNext = function describeNext() {
  if (!runtime.state.plan) return runtime.say('noPlan');
  const tasks = (runtime.dayByIso(runtime.todayIso()) || { tasks: [] }).tasks;
  const task = tasks.filter(function (item) { return !runtime.isDone(item); })[0];
  if (!task) return runtime.say('nextNone');
  return runtime.say('nextOne', { task: runtime.say('taskBit', { topic: task.topic, minutes: task.minutes }) });
}

runtime.describeTomorrow = function describeTomorrow() {
  if (!runtime.state.plan) return runtime.say('noPlan');
  const iso = runtime.C.formatISODate(runtime.C.addDays(runtime.todayDate(), 1));
  const tasks = (runtime.dayByIso(iso) || { tasks: [] }).tasks;
  if (!tasks.length) return runtime.say('tomorrowEmpty');
  const bits = tasks.map(function (task) {
    return runtime.say('taskBit', { topic: task.topic, minutes: task.minutes });
  });
  return runtime.say('tomorrowBody', { tasks: bits.join('; ') });
}

runtime.taskBits = function taskBits(tasks) {
  return tasks.map(function (task, index) {
    const data = { topic: task.topic, minutes: task.minutes };
    const first = index === 0;
    if (task.type === 'revision') return runtime.say(first ? 'firstRevise' : 'thenRevise', data);
    if (task.type === 'mock') return runtime.say(first ? 'firstMock' : 'thenMock', data);
    return runtime.say(first ? 'firstStudy' : 'thenStudy', data);
  }).join(' ');
}

runtime.dayByIso = function dayByIso(iso) {
  return runtime.state.plan && runtime.state.plan.days.filter(function (item) { return item.date === iso; })[0];
}

runtime.markSpoken = function markSpoken(name) {
  const day = runtime.dayByIso(runtime.todayIso());
  const tasks = day ? day.tasks.filter(function (task) { return task.topic === name && !runtime.isDone(task); }) : [];
  if (!name) {
    const list = runtime.topicRoster().map(function (topic) { return topic.name; });
    return runtime.say('noMatch', { list: list.join(', ') || 'nothing yet' });
  }
  if (!tasks.length) {
    const known = runtime.topicRoster().some(function (topic) { return topic.name === name; });
    const finishedToday = day && day.tasks.some(function (task) { return task.topic === name && runtime.isDone(task); });
    if (known && finishedToday) return runtime.say('already', { topic: name });
    if (known) {
      const today = runtime.todayIso();
      let nextDate = '';
      (runtime.state.plan && runtime.state.plan.days || []).forEach(function (item) {
        if (nextDate || !item || item.date <= today) return;
        if ((item.tasks || []).some(function (task) { return task.topic === name && !runtime.isDone(task); })) nextDate = item.date;
      });
      if (nextDate) {
        return runtime.say('notToday', { topic: name, date: runtime.C.formatLong(nextDate, runtime.locale()) });
      }
      return runtime.say('notScheduled', { topic: name });
    }
    const list = runtime.topicRoster().map(function (topic) { return topic.name; });
    return runtime.say('noMatch', { list: list.join(', ') || 'nothing yet' });
  }
  runtime.rememberUndo();
  const done = Object.assign({}, runtime.state.done);
  const plan = JSON.parse(JSON.stringify(runtime.state.plan));
  tasks.forEach(function (task) { done[task.id] = true; });
  plan.days.forEach(function (item) {
    item.tasks.forEach(function (task) { if (done[task.id]) task.done = true; });
  });
  runtime.update({ plan: plan, done: done });
  if (tasks.some(function (task) { return task.type === 'study'; })) runtime.showFeel(name);
  return runtime.say('marked', { topic: name });
}

runtime.onUndo = function onUndo(spoken) {
  const said = runtime.asSpoken(spoken);
  if (!runtime.undoSnap) {
    const message = runtime.say('undoNone');
    runtime.showStatus(message);
    runtime.reply(message, said || 'Undo');
    return;
  }
  const snap = runtime.undoSnap;
  runtime.undoSnap = null;
  runtime.state = Object.assign({}, runtime.state, { plan: snap.plan, done: snap.done, input: snap.input });
  runtime.fillForm();
  runtime.update({ plan: snap.plan, done: snap.done, input: snap.input });
  const message = runtime.say('undoOk');
  runtime.showStatus(message);
  runtime.reply(message, said || 'Undo');
}

runtime.asSpoken = function asSpoken(value) {
  return typeof value === 'string' ? value : '';
}

