import { runtime } from "../runtime.js";

runtime.download = function download(filename, type, text) {
  const link = runtime.el('a');
  const url = URL.createObjectURL(new Blob([text], { type: type }));
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
}

runtime.onBackup = function onBackup() {
  const file = { app: 'studyrescue', version: 1, savedAt: new Date().toISOString(), data: runtime.state };
  runtime.download('studyrescue-backup-' + runtime.todayIso() + '.json', 'application/json', JSON.stringify(file, null, 2));
  runtime.showStatus('Backup downloaded. It stays on this device until you move the file.');
}

runtime.onRestore = function onRestore(event) {
  const file = event.target.files && event.target.files[0];
  event.target.value = '';
  if (!file) return;
  if (runtime.C.isBackupTooLarge(file.size)) {
    runtime.showStatus('That file is too large to be a StudyRescue backup.');
    return;
  }
  const reader = new FileReader();
  reader.onerror = function () { runtime.showStatus('That file could not be read.'); };
  reader.onload = function () {
    try {
      const json = JSON.parse(String(reader.result));
      const clean = runtime.C.sanitizeState(json && json.app === 'studyrescue' && json.data ? json.data : json);
      if (!clean || (!clean.plan && !clean.input.topicsText && !clean.input.examDate)) {
        runtime.showStatus('That does not look like a StudyRescue backup.');
        return;
      }
      runtime.state = clean;
      runtime.fillForm();
      runtime.clearErrors();
      runtime.update(clean);
      runtime.showStatus('Backup restored.');
    } catch (err) {
      runtime.showStatus('That file could not be read.');
    }
  };
  reader.readAsText(file);
}

runtime.onPilot = function onPilot() {
  const summary = runtime.C.pilotSummary(runtime.state, runtime.todayDate(), runtime.VERSION);
  const out = runtime.byId('pilot-out');
  out.textContent = summary;
  out.hidden = false;
  const done = function () { runtime.showStatus('Pilot stats copied.'); };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(summary).then(done).catch(function () { runtime.showStatus(summary); });
  } else {
    runtime.showStatus(summary);
  }
}

runtime.onCalendar = function onCalendar() {
  if (!runtime.state.plan) {
    runtime.showStatus('Generate a plan first.');
    return;
  }
  const value = runtime.byId('calendar-time').value || '18:00';
  const parts = value.split(':');
  const ics = runtime.C.buildIcs(runtime.state.plan, parseInt(parts[0], 10), parseInt(parts[1], 10));
  runtime.download('studyrescue.ics', 'text/calendar', ics);
  runtime.showStatus('Calendar file downloaded. Each study day is one event.');
}

runtime.onShare = function onShare() {
  const text = runtime.describeToday();
  if (navigator.share) {
    navigator.share({ title: 'StudyRescue', text: text }).catch(function () {
      window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
    });
    return;
  }
  window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
}

runtime.crash = function crash() {
  runtime.showStatus('Something went wrong. Your data is safe. Please reload.');
}

