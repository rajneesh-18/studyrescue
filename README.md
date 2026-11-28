# StudyRescue

Speak your syllabus. Know exactly what to study today.

[![CI](https://github.com/rajneesh-18/studyrescue/actions/workflows/ci.yml/badge.svg)](https://github.com/rajneesh-18/studyrescue/actions/workflows/ci.yml)

Live app: https://studyrescueee.vercel.app

Pitch deck: [docs/pitch-deck.pdf](docs/pitch-deck.pdf)

Demo script: [docs/demo-script.md](docs/demo-script.md)

StudyRescue is a voice-first exam study planner: one page, no backend, no accounts. The plan stays in this browser.

## Quick start

```bash
git clone https://github.com/rajneesh-18/studyrescue
cd studyrescue
docker compose up
```

Open http://localhost:3000. You should see StudyRescue, not the nginx welcome page.

## Run without Docker

```bash
node server/server.js
```

Open http://localhost:3000. The page is ES modules, so it has to be served.

## Features

- Exam date, daily hours from 1 to 12, and topics with a confidence from 1 (weak) to 5 (solid).
- Weaker topics are scheduled first, in chunks of at least 25 minutes. Study time is longer when confidence is lower.
- Each topic is revised 1, 3 and 7 days after its last study chunk. The last days before the exam are revision-only.
- One mock test when the plan has at least 8 study days, two from 18.
- A burnout meter turns amber, then red, as a day fills and then passes the hours you set.
- “I missed a day” and “Catch up from today” rebuild unfinished work and keep finished tasks ticked. “Undo” reverts the last of those actions, one level.
- Progress shows days left, streak, percent done, and a bar per topic.
- Voice uses the browser speech API. Spoken topics are shown in a review list (edit, remove, Add to list, Discard) and are never added silently.
- Every spoken action has a button or a field. Without a mic, type and use the buttons.
- Read aloud and dark mode. Voice language: Auto, English (India), or Hindi.
- The plan stays on the device under the localStorage key `studyrescue.v1`, with download backup, restore, and reset. Your plan never leaves this device. When you use the mic, your browser's speech service processes the audio (in Chrome and Edge this is an online service).
- A service worker caches the app so it opens offline. Install from the browser when it offers “Install app”. On iPhone, use Share → Add to Home Screen.
- Press M, when you are not typing in a field, to toggle the command mic.

## Voice commands

| English | Hinglish | Button or field |
| --- | --- | --- |
| algebra confidence two | algebra confidence teen | Speak topics, then Add to list |
| My exam is on 15 December / exam on 15/12 / exam in 20 days | — | Exam date |
| I can study 3 hours a day | teen ghante | Daily hours |
| Generate my plan | plan banao | Generate plan |
| What should I study today? | aaj kya padhna hai | What should I study today? |
| What's next? | aage kya hai | What's next? |
| What about tomorrow? | kal kya hai | What about tomorrow? |
| Mark thermodynamics done | thermodynamics ho gaya / thermodynamics khatam | Mark … done, or the task checkbox |
| I missed a day | ek din chhut gaya | I missed a day |
| Catch up from today | — | Catch up from today |
| How am I doing? | main kaisa kar raha hoon / kaisa chal raha hai | How am I doing? |
| Undo | wapas karo | Undo |

Confidence can be a digit, a word from zero to ten, to/too for 2, for for 4, Hindi ek/do/teen/char/paanch, or weak, shaky, okay, good, strong, solid. “Level”, “rating”, and “score” mean the same as “confidence”.

## How the planner works

You give an exam date and how many hours you can study. Each topic gets study minutes from its confidence: a shakier topic gets a longer total, split into chunks of at least 25 minutes (a topic whose whole total is under 25 minutes stays in one shorter chunk). Weaker topics are placed first. After the last study chunk of a topic, revision sits 1, 3 and 7 days later. If a revision would land on or after the exam, it moves onto the last study day when that day still has room, otherwise it is dropped and named in the warning. The last day or two before the exam are for revision only (two days when the plan is at least four days long, one day when it is two or three). A full mock is added on those revision days: none under 8 study days, one from 8, two from 18. If a day’s tasks add up to more than your hours, the burnout meter goes red and the day is named.

## Architecture

```
public/index.html
    → public/js/main.js     UI, storage, speech
        → /shared/          planner and voice parsing (no page access)
        ↔ localStorage      key studyrescue.v1
public/sw.js                offline cache of the page
server/server.js            serves public/ and /shared/
```

## Testing

```bash
node --test
```

There are no npm packages to install. Planning code in `shared/` does not touch the page. Tests live in `tests/shared/`.

## Deploy

Docker, from the quick start above, serves the files with nginx on port 3000. The container runs as a non-root user and listens on 8080 inside the image. `node server/server.js` serves the same files when you are not using Docker.

GitHub Actions (`.github/workflows/ci.yml`) checks syntax, runs `node --test`, rejects unsafe DOM patterns, and runs `scripts/e2e.sh`.

## Dependencies and what happens if they fail

- The page is plain HTML, CSS and JavaScript. If JavaScript is off, a short note asks you to enable it.
- `localStorage`: if the browser blocks it, the plan still works until you close the tab, and the page points you to Download backup.
- Web Speech API: if it is missing, blocked, or offline, the app tells you to type. Planning, ticking and replanning keep working. Chrome and Edge send audio to the browser vendor’s speech service. Safari is partial. Firefox has no recognition, so the Speak and Ask buttons hide.
- There is no API key and no secret. `.env.example` only documents `PORT=3000`.

## Privacy

No login. No account. No server of our own. Plans live in `localStorage` under the key `studyrescue.v1`. A backup file stays on your machine until you move it. Your plan never leaves this device. When you use the mic, your browser's speech service processes the audio (in Chrome and Edge this is an online service).

## Known limits

- One browser holds the plan. A new device starts empty unless you restore a backup.
- There is no reminder when the tab is closed.
- Confidence is what you say it is.
- Voice quality depends on the browser and the accent it was trained on.

## License

MIT. See [LICENSE](LICENSE).
