/* Applies the saved theme before first paint so the page does not flash. */
(function () {
  'use strict';
  let dark = false;
  try {
    const raw = localStorage.getItem('studyrescue.v1');
    const data = raw ? JSON.parse(raw) : null;
    const choice = data && data.settings ? data.settings.theme : data && data.theme;
    dark = choice === 'dark' ||
      (choice !== 'light' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  } catch (err) {
    dark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  }
  if (dark) document.documentElement.classList.add('dark');
})();
