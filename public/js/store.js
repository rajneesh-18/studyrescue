import { runtime } from "./runtime.js";

const subscribers = [];

/**
 * Apply a patch, save, then tell subscribers. type "patch" is the only action.
 * @param {{type: string, patch?: object, options?: object}} action
 * @returns {object|null}
 */
export function dispatch(action) {
  if (!action || action.type !== "patch") return runtime.state;
  runtime.update(action.patch, action.options);
  subscribers.forEach(function (fn) { fn(runtime.state); });
  return runtime.state;
}

/**
 * @param {(state: object) => void} fn
 * @returns {() => void}
 */
export function subscribe(fn) {
  subscribers.push(fn);
  return function () {
    const index = subscribers.indexOf(fn);
    if (index >= 0) subscribers.splice(index, 1);
  };
}

runtime.blank = function blank() {
  return {
    version: 1,
    settings: {
      theme: '', readAloud: false, readAloudChosen: false, micNoteSeen: false,
      voiceLang: 'auto', welcomeDismissed: false, selectedDate: ''
    },
    input: { examDate: '', hoursText: '2', topicsText: '' },
    plan: null,
    done: {},
    stats: { firstPlanOn: '', missed: 0, catchups: 0, commands: {} },
    updatedAt: ''
  };
}

runtime.ensureStats = function ensureStats() {
  if (!runtime.state.stats || typeof runtime.state.stats !== 'object') {
    runtime.state.stats = { firstPlanOn: '', missed: 0, catchups: 0, commands: {} };
  }
  if (!runtime.state.stats.commands) runtime.state.stats.commands = {};
  return runtime.state.stats;
}

runtime.bumpCommand = function bumpCommand(type) {
  const stats = runtime.ensureStats();
  const commands = Object.assign({}, stats.commands);
  commands[type] = (commands[type] || 0) + 1;
  stats.commands = commands;
  runtime.storage.save(runtime.state);
}

runtime.activeLang = function activeLang() {
  return runtime.C.replyLanguage(runtime.state.settings.voiceLang || 'auto', navigator.language);
}

runtime.say = function say(key, data) {
  return runtime.C.replyText(key, runtime.activeLang(), data || {});
}

runtime.todayDate = function todayDate() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

runtime.todayIso = function todayIso() {
  return runtime.C.formatISODate(runtime.todayDate());
}

runtime.update = function update(patch, options) {
  const next = Object.assign({}, runtime.state, patch || {});
  if (patch && patch.settings) next.settings = Object.assign({}, runtime.state.settings, patch.settings);
  if (patch && patch.input) next.input = Object.assign({}, runtime.state.input, patch.input);
  if (patch && patch.done) next.done = patch.done;
  next.updatedAt = new Date().toISOString();
  runtime.state = next;
  runtime.render();
  if (options && options.skipSave) return;
  if (options && options.debounce) {
    clearTimeout(runtime.saveTimer);
    runtime.saveTimer = setTimeout(function () { runtime.storage.save(runtime.state); }, runtime.SAVE_DELAY);
    return;
  }
  runtime.storage.save(runtime.state);
}

runtime.isDone = function isDone(task) {
  return !!(task && (task.done || (runtime.state.done && runtime.state.done[task.id])));
}

