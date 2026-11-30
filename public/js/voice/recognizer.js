import { runtime } from "../runtime.js";

runtime.speechCtor = function speechCtor() {
  try { return window.SpeechRecognition || window.webkitSpeechRecognition || null; }
  catch (err) { return null; }
}

runtime.startVoice = function startVoice(mode) {
  const Ctor = runtime.speechCtor();
  if (!Ctor) return runtime.showUnsupported();
  try {
    if (!runtime.voice.rec) {
      runtime.voice.rec = new Ctor();
      runtime.voice.rec.interimResults = true;
      runtime.voice.rec.lang = runtime.C.speechLocale(runtime.state.settings.voiceLang || 'auto', navigator.language);
      runtime.voice.rec.onresult = runtime.onResult;
      runtime.voice.rec.onerror = runtime.onError;
      runtime.voice.rec.onend = runtime.onEnd;
    }
    if (runtime.voice.mode && runtime.voice.mode !== mode) {
      runtime.voice.stopRequested = true;
      try { runtime.voice.rec.stop(); } catch (err) { runtime.voice.mode = ''; }
    }
    runtime.voice.mode = mode;
    if (mode === 'ask' && !runtime.state.settings.readAloudChosen && runtime.state.settings.readAloud !== true) {
      runtime.update({ settings: { readAloud: true } });
    }
    runtime.showMicNote(mode === 'ask' ? 'ask' : 'topic');
    runtime.voice.phase = runtime.C.voiceReducer('idle', 'start');
    runtime.voice.stopRequested = false;
    runtime.voice.locked = false;
    runtime.voice.restarts = 0;
    runtime.voice.rec.lang = runtime.C.speechLocale(runtime.state.settings.voiceLang || 'auto', navigator.language);
    runtime.voice.rec.interimResults = true;
    runtime.voice.rec.continuous = mode === 'topic';
    runtime.paintMics();
    if (mode === 'topic') runtime.setVoiceStatus('voice-status', 'Listening…', false);
    runtime.voice.rec.start();
  } catch (err) {
    runtime.voice.mode = '';
    runtime.paintMics();
    runtime.setVoiceStatus(mode === 'topic' ? 'voice-status' : 'ask-status', 'Voice input did not work. Please type your topics.', true);
  }
}

runtime.stopVoice = function stopVoice() {
  runtime.voice.stopRequested = true;
  runtime.voice.mode = '';
  runtime.paintMics();
  try { if (runtime.voice.rec) runtime.voice.rec.stop(); } catch (err) { /* already stopped */ }
  try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (err) { /* quiet */ }
  runtime.showInterim('', '');
}

runtime.onResult = function onResult(event) {
  if (Date.now() < runtime.voice.suppressUntil) return;
  try {
    let text = '';
    let interim = '';
    const start = typeof event.resultIndex === 'number' ? event.resultIndex : 0;
    for (let i = start; i < event.results.length; i += 1) {
      const result = event.results[i];
      const piece = result && result[0] ? result[0].transcript || '' : '';
      if (result && result.isFinal) text += piece;
      else interim += piece;
    }
    if (interim.trim()) runtime.showInterim(runtime.voice.mode, interim.trim());
    if (!text.trim()) return;
    runtime.showInterim('', '');
    if (runtime.voice.mode === 'topic') runtime.takeTopics(text);
    else runtime.runCommand(text);
  } catch (err) {
    runtime.setVoiceStatus(runtime.voice.mode === 'ask' ? 'ask-status' : 'voice-status', 'Voice input did not work. Please type your topics.', true);
  }
}

runtime.onError = function onError(event) {
  const code = event && event.error;
  if (code === 'aborted' && runtime.voice.stopRequested) return;
  const message = runtime.voiceError(code);
  runtime.voice.locked = true;
  runtime.voice.phase = runtime.C.voiceReducer(runtime.voice.phase, 'error');
  if (runtime.voice.mode === 'ask') runtime.voice.askMessage = message;
  runtime.voice.mode = '';
  runtime.paintMics();
  runtime.setVoiceStatus('voice-status', message, code !== 'aborted');
}

runtime.onEnd = function onEnd() {
  const mode = runtime.voice.mode;
  if (mode === 'topic' && !runtime.voice.stopRequested && !runtime.voice.locked && runtime.voice.restarts < runtime.MAX_RESTARTS) {
    runtime.voice.restarts += 1;
    try { runtime.voice.rec.start(); return; }
    catch (err) { /* fall through to idle */ }
  }
  const stopped = runtime.voice.stopRequested;
  runtime.voice.mode = '';
  runtime.voice.phase = runtime.C.voiceReducer(runtime.voice.phase, 'end');
  runtime.voice.stopRequested = false;
  if (mode === 'ask' && (!runtime.voice.askMessage || runtime.voice.askMessage === 'Listening…')) runtime.voice.askMessage = runtime.voice.lastReply || '';
  runtime.paintMics();
  if (runtime.voice.locked) { runtime.voice.locked = false; return; }
  if (mode === 'topic') {
    const message = stopped
      ? 'Listening stopped. You can type your topics.'
      : 'Listening stopped. Tap Speak to continue, or type your topics.';
    runtime.setVoiceStatus('voice-status', message, false);
  }
}

runtime.showUnsupported = function showUnsupported() {
  runtime.byId('mic-btn').hidden = true;
  runtime.byId('ask-btn').hidden = true;
  const note = runtime.byId('voice-unsupported');
  note.hidden = false;
  note.textContent = 'Voice input not supported in this browser, please type your topics.';
  runtime.byId('type-instead').hidden = true;
  runtime.byId('command-form').hidden = false;
}

runtime.setupVoice = function setupVoice() {
  if (!runtime.speechCtor()) return runtime.showUnsupported();
  runtime.byId('mic-btn').hidden = false;
  runtime.byId('ask-btn').hidden = false;
  runtime.byId('voice-unsupported').hidden = true;
}

runtime.paintMics = function paintMics() {
  const topic = runtime.voice.mode === 'topic';
  const speak = runtime.byId('mic-btn');
  speak.classList.toggle('is-listening', topic);
  speak.setAttribute('aria-pressed', topic ? 'true' : 'false');
  runtime.setText('mic-label', topic ? 'Stop' : 'Speak topics');
  runtime.paintAsk();
}

runtime.paintAsk = function paintAsk() {
  const askBtn = runtime.byId('ask-btn');
  const listening = runtime.voice.mode === 'ask';
  askBtn.classList.toggle('is-listening', listening);
  askBtn.setAttribute('aria-pressed', listening ? 'true' : 'false');
  askBtn.setAttribute('aria-label', listening ? 'Stop' : 'Ask StudyRescue');
  const status = runtime.byId('ask-status');
  if (listening) status.textContent = 'Listening…';
  else if (runtime.voice.phase === 'thinking') status.textContent = 'Thinking…';
  else status.textContent = runtime.voice.askMessage || 'Tap the mic and ask…';
}

runtime.setVoiceStatus = function setVoiceStatus(id, message, isError) {
  const node = runtime.byId(id);
  node.textContent = message || '';
  node.hidden = !message;
  node.classList.toggle('error', !!isError);
}

runtime.voiceError = function voiceError(code) {
  if (code === 'not-allowed' || code === 'service-not-allowed') {
    return 'Microphone permission was blocked. Allow the mic in the browser settings, or type your topics.';
  }
  if (code === 'no-speech') return 'No speech was detected. Try again, or type your topics.';
  if (code === 'network') return 'Voice recognition needs a network connection. Please type your topics.';
  if (code === 'audio-capture') return 'No microphone was found. Please type your topics.';
  if (code === 'aborted') return 'Voice input was stopped. You can type your topics.';
  return 'Voice input did not work. Please type your topics.';
}

runtime.showInterim = function showInterim(mode, text) {
  const topic = runtime.byId('interim-topic');
  const ask = runtime.byId('interim-ask');
  if (topic) topic.textContent = mode === 'topic' ? (text || '') : '';
  if (ask) ask.textContent = mode === 'ask' ? (text || '') : '';
}

runtime.rememberHeard = function rememberHeard(mode, text) {
  const now = Date.now();
  const previous = mode === 'topic' ? runtime.heard.topic : runtime.heard.ask;
  const at = mode === 'topic' ? runtime.heard.topicAt : runtime.heard.askAt;
  if (runtime.C.isDuplicateTranscript(previous, text, at, now)) return false;
  if (mode === 'topic') { runtime.heard.topic = text; runtime.heard.topicAt = now; }
  else { runtime.heard.ask = text; runtime.heard.askAt = now; }
  runtime.setText(mode === 'topic' ? 'heard-topic' : 'heard-ask', 'Heard: ' + text.trim());
  return true;
}

runtime.showMicNote = function showMicNote(mode) {
  if (runtime.state.settings.micNoteSeen) return;
  const note = runtime.byId('mic-privacy');
  const anchor = runtime.byId(mode === 'ask' ? 'interim-ask' : 'mic-btn');
  if (note && anchor && anchor.parentNode) anchor.parentNode.insertBefore(note, anchor.nextSibling);
  if (note) note.hidden = false;
}

