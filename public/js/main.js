import { runtime } from "./runtime.js";
import "./dom.js";
import "./storage.js";
import "./api.js";
import "./store.js";
import "./ui/toast.js";
import "./ui/setup.js";
import "./ui/dialogs.js";
import "./ui/today.js";
import "./ui/timetable.js";
import "./ui/heatmap.js";
import "./ui/progress.js";
import "./voice/recognizer.js";
import "./voice/speaker.js";
import "./ui/voice-dock.js";
import "./ui/review-topics.js";
import "./ui/install.js";

runtime.refreshToday = function refreshToday() {
  const next = runtime.todayIso();
  if (next === runtime.todayKey) return;
  runtime.todayKey = next;
  runtime.render();
}

runtime.bind = function bind() {
  runtime.byId('generate-btn').addEventListener('click', runtime.onGenerate);
  runtime.byId('sample-btn').addEventListener('click', runtime.onSample);
  runtime.byId('missed-btn').addEventListener('click', runtime.onMissed);
  runtime.byId('catchup-btn').addEventListener('click', runtime.onCatchUp);
  runtime.byId('reset-btn').addEventListener('click', runtime.onReset);
  runtime.byId('backup-btn').addEventListener('click', runtime.onBackup);
  runtime.byId('restore-btn').addEventListener('click', function () { runtime.byId('restore-file').click(); });
  runtime.byId('restore-file').addEventListener('change', runtime.onRestore);
  runtime.byId('theme-toggle').addEventListener('click', function () {
    const dark = document.documentElement.classList.contains('dark');
    runtime.update({ settings: { theme: dark ? 'light' : 'dark' } });
  });
  runtime.byId('read-aloud').addEventListener('click', function () {
    if (runtime.state.settings.readAloud && window.speechSynthesis) window.speechSynthesis.cancel();
    runtime.voice.suppressUntil = 0;
    runtime.update({ settings: { readAloud: !runtime.state.settings.readAloud, readAloudChosen: true } });
  });
  runtime.byId('task-list').addEventListener('change', runtime.onToggleTask);
  runtime.byId('day-strip').addEventListener('click', runtime.onPickDay);
  runtime.byId('back-today').addEventListener('click', function () { runtime.update({ settings: { selectedDate: '' } }); });
  ['exam-date', 'daily-hours', 'topics'].forEach(function (id) {
    runtime.byId(id).addEventListener('input', function (event) {
      runtime.update({ input: runtime.readForm() }, { debounce: event.target.id === 'topics' });
    });
  });
  runtime.byId('hours-down').addEventListener('click', function () { runtime.stepHours(-1); });
  runtime.byId('hours-up').addEventListener('click', function () { runtime.stepHours(1); });
  runtime.byId('review-add').addEventListener('click', runtime.addReview);
  runtime.byId('review-discard').addEventListener('click', function () {
    runtime.review = [];
    runtime.renderReview();
  });
  runtime.byId('voice-review-list').addEventListener('input', function (event) {
    const input = event.target;
    if (!input || input.getAttribute('data-index') == null) return;
    runtime.review[Number(input.getAttribute('data-index'))] = input.value;
  });
  runtime.byId('voice-review-list').addEventListener('click', function (event) {
    const button = event.target.closest && event.target.closest('[data-index]');
    if (!button) return;
    runtime.review.splice(Number(button.getAttribute('data-index')), 1);
    runtime.renderReview();
  });
  runtime.byId('phrase-row').addEventListener('click', function (event) {
    const button = event.target.closest && event.target.closest('[data-command]');
    if (!button) return;
    runtime.runCommand(button.getAttribute('data-command'));
  });
  runtime.byId('mic-btn').addEventListener('click', function () {
    if (runtime.voice.mode === 'topic') runtime.stopVoice();
    else runtime.startVoice('topic');
  });
  runtime.byId('mic-privacy-dismiss').addEventListener('click', function () {
    runtime.byId('mic-privacy').hidden = true;
    runtime.update({ settings: { micNoteSeen: true } });
  });
  runtime.byId('type-instead').addEventListener('click', function () {
    runtime.byId('command-form').hidden = false;
    runtime.byId('command-input').focus();
  });
  runtime.byId('command-form').addEventListener('submit', function (event) {
    event.preventDefault();
    const text = runtime.byId('command-input').value;
    if (!text.trim()) return;
    runtime.byId('command-input').value = '';
    runtime.runCommand(text);
  });
  runtime.byId('feel-row').addEventListener('click', function (event) {
    const button = event.target.closest && event.target.closest('[data-feel]');
    if (!button) return;
    runtime.onFeel(parseInt(button.getAttribute('data-feel'), 10), '');
  });
  runtime.byId('pilot-btn').addEventListener('click', runtime.onPilot);
  runtime.byId('share-btn').addEventListener('click', runtime.onShare);
  runtime.byId('calendar-btn').addEventListener('click', runtime.onCalendar);
  runtime.byId('ask-btn').addEventListener('click', function () {
    if (runtime.voice.mode === 'ask') runtime.stopVoice();
    else runtime.startVoice('ask');
  });
  runtime.byId('voice-lang').addEventListener('change', function (event) {
    runtime.update({ settings: { voiceLang: event.target.value } });
  });
  runtime.byId('welcome-dismiss').addEventListener('click', function () {
    runtime.update({ settings: { welcomeDismissed: true } });
  });
  document.addEventListener('keydown', function (event) {
    if (event.key !== 'm' && event.key !== 'M') return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (document.activeElement && document.activeElement.isContentEditable) return;
    event.preventDefault();
    if (runtime.voice.mode === 'ask') runtime.stopVoice();
    else runtime.startVoice('ask');
  });
  window.addEventListener('pagehide', runtime.stopVoice);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') runtime.refreshToday();
  });
  window.addEventListener('error', runtime.crash);
  window.addEventListener('unhandledrejection', runtime.crash);
  setInterval(runtime.refreshToday, runtime.CLOCK_MS);
}

runtime.init = function init() {
  runtime.state = runtime.blank();
  const loaded = runtime.storage.load();
  if (loaded && loaded.state) runtime.state = loaded.state;
  if (loaded && loaded.corrupt) runtime.state.corrupt = true;
  runtime.todayKey = runtime.todayIso();
  runtime.fillForm();
  runtime.setupVoice();
  runtime.bind();
  runtime.render();
  runtime.setupInstall();
  runtime.setupWorker();
  runtime.maybeDemo();
}

runtime.maybeDemo = function maybeDemo() {
  let demo = false;
  try { demo = new URLSearchParams(window.location.search).get('demo') === '1'; } catch (err) { demo = false; }
  if (!demo) return;
  const saved = !!(runtime.state.plan || runtime.state.input.topicsText || runtime.state.input.examDate);
  if (saved && !window.confirm('Replace your saved plan with the demo?')) return;
  runtime.onSample();
  runtime.onGenerate();
}

runtime.rememberUndo = function rememberUndo() {
  runtime.undoSnap = {
    plan: runtime.state.plan ? JSON.parse(JSON.stringify(runtime.state.plan)) : null,
    done: JSON.parse(JSON.stringify(runtime.state.done || {})),
    input: JSON.parse(JSON.stringify(runtime.state.input))
  };
}

runtime.init();

