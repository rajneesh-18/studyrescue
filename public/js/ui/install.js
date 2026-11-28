import { runtime } from "../runtime.js";

runtime.setupInstall = function setupInstall() {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.navigator.standalone === true ||
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  try {
    if (ios && !standalone && !localStorage.getItem('studyrescue.iosHint')) {
      runtime.byId('ios-hint').hidden = false;
      localStorage.setItem('studyrescue.iosHint', '1');
    }
  } catch (err) { /* hint is optional */ }
  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    runtime.deferredPrompt = event;
    runtime.byId('install-btn').hidden = false;
  });
  runtime.byId('install-btn').addEventListener('click', function () {
    if (!runtime.deferredPrompt) return;
    runtime.deferredPrompt.prompt();
    runtime.deferredPrompt.userChoice.then(function () {
      runtime.deferredPrompt = null;
      runtime.byId('install-btn').hidden = true;
    });
  });
}

runtime.setupWorker = function setupWorker() {
  if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
  if (!('serviceWorker' in navigator)) return;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });
  navigator.serviceWorker.register('./sw.js').then(function (reg) {
    function wake(worker) {
      if (!worker) return;
      if (navigator.serviceWorker.controller) runtime.byId('update-toast').hidden = false;
      else worker.postMessage({ type: 'SKIP_WAITING' });
    }
    if (reg.waiting) wake(reg.waiting);
    reg.addEventListener('updatefound', function () {
      const worker = reg.installing;
      if (!worker) return;
      worker.addEventListener('statechange', function () {
        if (worker.state === 'installed') wake(worker);
      });
    });
  }).catch(function () { /* opening the file still works */ });
  runtime.byId('update-reload').addEventListener('click', function () {
    navigator.serviceWorker.getRegistration().then(function (reg) {
      if (reg && reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
    });
  });
}

