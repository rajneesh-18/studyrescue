# StudyRescue demo (2:50)

Speak the lines in quotes. Everything else is what you do.

## 0:00 Problem

On screen, one line: “One missed day breaks a handwritten timetable, and weak topics get left until last.”

## 0:15 Empty app

Open StudyRescue with an empty browser profile.

Speak four topics, one after another, or in one breath:

“Thermodynamics confidence two, organic chemistry confidence four, cell biology confidence three, optics confidence five.”

Wait for the review list. Remove one row with × if you want to show the edit, then press Add to list.

## 0:45 Dates, hours, plan

“My exam is on 19 December.”

“I can study 2 hours a day.”

“Generate my plan.”

## 1:05 Burnout meter

Point at the meter. With two hours and these topics it is red.

“I can study 8 hours a day.”

The plan rebuilds and the meter turns green.

## 1:30 Today, done, Hinglish

“What should I study today?”

Read aloud is on, so the answer is spoken. Wait until that voice finishes. The mic ignores the speaker, so the word thermodynamics in the answer is not a new command.

“Mark thermodynamics done.”

Then: “aaj kya padhna hai.”

## 2:00 Missed day

“I missed a day.”

Show that thermodynamics is still ticked.

## 2:20 Offline and install

In Chrome DevTools, set the network to Offline. Reload. The page still opens.

If the browser offers it, press Install app. On an iPhone, the hint is Share → Add to Home Screen.

## 2:35 Docker and close

In a terminal:

```bash
docker compose up
```

Open http://localhost:3000. Read the footer: “Your plan never leaves this device. When you use the mic, your browser's speech service processes the audio (in Chrome and Edge this is an online service).” Stop the demo.
