# Claim audit

Source: the product description for this submission. Status is OK when the code already did it, FIXED when this pass changed the code so the sentence is true, REMOVED when the README had to drop a sentence.

| Claim | File + function | Test name | Status |
| --- | --- | --- | --- |
| Voice-first exam study planner: one page, no backend, no accounts; the plan stays in the browser | `index.html`; `app.js` `storage.save` | migrate and sanitize reject pollution, huge strings and bad types | OK |
| Exam date, daily hours 1–12, topics with confidence 1–5 | `core.js` `validateForm`, `parseTopics` | form validation uses the exact messages | OK |
| Weaker topics first, chunks of at least 25 minutes, study time scales with how shaky the topic is | `core.js` `createPlan`, `studyTarget`, `chunkSizes` | study minutes match unit × (6 − confidence) and weak topics start sooner | OK |
| Each topic is revised 1, 3 and 7 days after its last study chunk | `core.js` `createPlan` | revisions land 1, 3 and 7 days after the last study chunk | OK |
| The last days before the exam are revision-only | `core.js` `revisionSpan` | revision-only window is 0, 1, then 2 days | OK |
| One mock from 8 study days, two from 18 | `core.js` `createPlan` | mock tests: none under 8 days, one from 8 to 17, two from 18, inside the revision window | OK |
| Burnout meter turns amber, then red, when a day is heavier than the hours set | `core.js` `burnout`; `style.css` `[data-level="watch"]` and `[data-level="over"]` | burnout levels: ok, watch, over, and the long-day warning | OK |
| “I missed a day” and “Catch up from today” rebuild unfinished work and keep finished tasks ticked | `core.js` `replan`; `app.js` `onMissed`, `onCatchUp` | replan keeps finished tasks and still hits the study target | OK |
| Progress shows days left, streak, percent done and a bar per topic | `core.js` `progress`; `app.js` `renderProgress` | progress: percent, per-topic bars, and a streak of fully finished days | OK |
| Voice uses the browser speech API; spoken topics such as “algebra confidence two” are confirmed before they are added | `app.js` `takeTopics`, `addReview`; `core.js` `parseSpokenTopics` | spoken topics: examples, number words, clamp, bare topics, ignored confidence | OK |
| Ask “What should I study today?”, “Mark thermodynamics done”, “I missed a day”, “How am I doing?”, including Hinglish | `core.js` `parseCommand` | parseCommand covers each type, Hinglish, and fuzzy topic matching | OK |
| Without a mic you type and use the buttons | `app.js` `showUnsupported`; `index.html` buttons | voice reducer returns to idle when recognition ends | OK |
| Read-aloud and dark mode | `app.js` `speak`, `applyTheme`; `theme-init.js` | sanitizeState drops hostile shapes and keeps safe fields | OK |
| Data stays under localStorage key `studyrescue.v1`, with backup, restore and reset | `app.js` `storage`, `onBackup`, `onRestore`, `onReset` | migrate and sanitize reject pollution, huge strings and bad types | OK |
| A service worker caches the app so it opens offline, and it is installable (manifest + icons) | `sw.js`; `manifest.webmanifest`; `app.js` `setupWorker`, `setupInstall` | nginx and vercel use the same Content-Security-Policy | FIXED |
| Shipped as plain HTML, CSS and JS, no npm packages | `package.json`; `index.html` | assertion total is printed | OK |
| `core.js` has no page access and is tested with `node --test` | `core.js`; `tests/core.test.js`, `tests/rules.test.js` | edge cases do not throw and never drop a topic | OK |
| Docker and nginx on port 3000, Vercel config, GitHub Actions, an end-to-end script | `docker-compose.yml`, `nginx.conf`, `vercel.json`, `.github/workflows/ci.yml`, `scripts/e2e.sh` | nginx and vercel use the same Content-Security-Policy | FIXED |
| Pitch write-up and demo script in `docs/` | `docs/pitch-deck.html`, `docs/demo-script.md` | — | OK |
| Known limits: one browser, no reminders when the tab is closed, self-rated confidence, voice quality depends on the browser | `README.md` Known limits | — | OK |
| Your plan never leaves this device. Mic audio is processed by the browser speech service, online in Chrome and Edge | `index.html` footer; `app.js` mic note; `README.md` Privacy | — | FIXED |
| Setup by voice: exam date, hours, generate plan | `core.js` `parseCommand`; `app.js` `runCommand` | voice setup sets a future exam date and rejects past or far dates | FIXED |
| “What’s next?”, “What about tomorrow?”, “Undo” | `core.js` `parseCommand`; `app.js` `describeNext`, `describeTomorrow`, `onUndo` | voice commands cover generate, next, tomorrow, undo and Hinglish | FIXED |
| Confidence words, Hindi numbers, and level/rating/score | `core.js` `parseSpokenTopics`, `NUMBER_WORDS` | confidence words, Hindi numbers and rating synonyms | FIXED |
| English and Hindi reply templates | `core.js` `REPLIES`, `replyText` | reply templates exist in English and Hindi and follow the voice language | FIXED |
| Random plans keep dates, minutes, chunks, revisions, mocks and every topic | `core.js` `buildPlan` | random plans keep the planner invariants | OK |
| Replan, done, catch-up and undo keep finished tasks, remaining study minutes and unique ids | `core.js` `replan` | random done, missed, catchup and undo keep finished work and study minutes | OK |
| 100 topics across 365 days plans in under 100 ms | `core.js` `buildPlan` | planning 100 topics across 365 days stays under 100 ms | OK |
