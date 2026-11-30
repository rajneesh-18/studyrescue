import { runtime } from "../runtime.js";

runtime.speak = function speak(text) {
  if (!runtime.state.settings.readAloud || !text || !window.speechSynthesis) return;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    runtime.voice.suppressUntil = Date.now() + 20000;
    if (runtime.voice.rec && runtime.voice.mode) {
      runtime.voice.stopRequested = true;
      try { runtime.voice.rec.stop(); } catch (err) { /* already stopped */ }
    }
    const utter = new window.SpeechSynthesisUtterance(text);
    utter.rate = 1;
    const locale = runtime.C.speechLocale(runtime.state.settings.voiceLang || 'auto', navigator.language);
    utter.lang = locale;
    const wanted = locale.toLowerCase();
    const voices = synth.getVoices();
    const match = voices.filter(function (item) {
      return item.lang && item.lang.toLowerCase() === wanted;
    })[0] || voices.filter(function (item) {
      return item.lang && item.lang.toLowerCase().slice(0, 2) === wanted.slice(0, 2);
    })[0];
    if (match) utter.voice = match;
    const release = function () { runtime.voice.suppressUntil = Date.now() + 1200; };
    utter.onend = release;
    utter.onerror = release;
    synth.speak(utter);
  } catch (err) { /* The reply is already on screen. */ }
}

