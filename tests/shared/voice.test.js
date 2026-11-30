
import test from "node:test";
import assert from "node:assert/strict";
import * as C from "../../shared/index.js";

const today = C.parseLocalDate("2026-11-28");
const names = ["Thermodynamics", "Organic Chemistry", "Optics"];

test("voice setup sets a future exam date and rejects past or far dates", () => {
  assert.equal(C.parseCommand("My exam is on 15 December", names, today).examDate, "2026-12-15");
  assert.equal(C.parseCommand("exam on 15/12", names, today).examDate, "2026-12-15");
  assert.equal(C.parseCommand("exam in 20 days", names, today).examDate, "2026-12-18");
  assert.equal(C.parseCommand("exam on 15/6/2027", names, today).examDate, "2027-06-15");
  const past = C.parseCommand("exam on 1 January 2020", names, today);
  assert.equal(past.type, "exam");
  assert.match(past.error, /in the past/);
  const far = C.parseCommand("exam in 400 days", names, today);
  assert.equal(far.type, "exam");
  assert.match(far.error, /365/);
  const rolled = C.parseCommand("exam on 1 January", names, today);
  assert.equal(rolled.examDate, "2027-01-01");
});

test("voice setup sets daily hours from digits and Hindi", () => {
  assert.equal(C.parseCommand("I can study 3 hours a day", names, today).hours, 3);
  assert.equal(C.parseCommand("teen ghante", names, today).hours, 3);
  assert.equal(C.parseCommand("barah ghante", names, today).hours, 12);
  const bad = C.parseCommand("I can study 13 hours a day", names, today);
  assert.equal(bad.type, "hours");
  assert.match(bad.error, /1 to 12/);
});

test("voice commands cover generate, next, tomorrow, undo and Hinglish", () => {
  assert.equal(C.parseCommand("Generate my plan", names).type, "generate");
  assert.equal(C.parseCommand("plan banao", names).type, "generate");
  assert.equal(C.parseCommand("What's next?", names).type, "next");
  assert.equal(C.parseCommand("aage kya hai", names).type, "next");
  assert.equal(C.parseCommand("What about tomorrow?", names).type, "tomorrow");
  assert.equal(C.parseCommand("kal kya hai", names).type, "tomorrow");
  assert.equal(C.parseCommand("Undo", names).type, "undo");
  assert.equal(C.parseCommand("wapas karo", names).type, "undo");
  assert.equal(C.parseCommand("aaj kya padhna hai", names).type, "today");
  assert.equal(C.parseCommand("ek din chhut gaya", names).type, "missed");
  assert.equal(C.parseCommand("main kaisa kar raha hoon", names).type, "progress");
  assert.equal(C.parseCommand("kaisa chal raha hai", names).type, "progress");
  assert.equal(C.parseCommand("thermodynamics khatam", names).topic, "Thermodynamics");
  assert.equal(C.parseCommand("optics ho gaya", names).topic, "Optics");
});

test("confidence words, Hindi numbers and rating synonyms", () => {
  assert.equal(C.parseSpokenTopics("algebra confidence weak"), "Algebra - 1");
  assert.equal(C.parseSpokenTopics("algebra confidence shaky"), "Algebra - 2");
  assert.equal(C.parseSpokenTopics("algebra confidence okay"), "Algebra - 3");
  assert.equal(C.parseSpokenTopics("algebra confidence ok"), "Algebra - 3");
  assert.equal(C.parseSpokenTopics("algebra confidence good"), "Algebra - 4");
  assert.equal(C.parseSpokenTopics("algebra confidence strong"), "Algebra - 5");
  assert.equal(C.parseSpokenTopics("algebra confidence solid"), "Algebra - 5");
  assert.equal(C.parseSpokenTopics("algebra level ek"), "Algebra - 1");
  assert.equal(C.parseSpokenTopics("algebra rating do"), "Algebra - 2");
  assert.equal(C.parseSpokenTopics("algebra score teen"), "Algebra - 3");
  assert.equal(C.parseSpokenTopics("algebra confidence char"), "Algebra - 4");
  assert.equal(C.parseSpokenTopics("algebra confidence paanch"), "Algebra - 5");
  assert.equal(C.parseSpokenTopics("algebra confidence of two"), "Algebra - 2");
});

test("Devanagari digits, number words and loanwords parse as topics and commands", () => {
  assert.equal(C.parseSpokenTopics("थर्मोडायनामिक्स कॉन्फिडेंस दो"), "थर्मोडायनामिक्स - 2");
  assert.equal(C.parseSpokenTopics("बीजगणित कांफिडेंस २"), "बीजगणित - 2");
  assert.equal(C.parseSpokenTopics("optics लेवल तीन"), "Optics - 3");
  assert.equal(C.normalizeTranscript("१२"), "12");
  const names = ["थर्मोडायनामिक्स", "Optics"];
  assert.equal(C.parseCommand("आज क्या पढ़ना है", names).type, "today");
  assert.equal(C.parseCommand("आगे क्या है", names).type, "next");
  assert.equal(C.parseCommand("कल क्या है", names).type, "tomorrow");
  const done = C.parseCommand("थर्मोडायनामिक्स हो गया", names);
  assert.equal(done.type, "done");
  assert.equal(done.topic, "थर्मोडायनामिक्स");
  assert.equal(C.parseCommand("थर्मोडायनामिक्स खत्म", names).topic, "थर्मोडायनामिक्स");
  assert.equal(C.parseCommand("एक दिन छूट गया", names).type, "missed");
  assert.equal(C.parseCommand("मैं कैसा कर रहा हूँ", names).type, "progress");
  assert.equal(C.parseCommand("कैसा चल रहा है", names).type, "progress");
  assert.equal(C.parseCommand("प्लान बनाओ", names).type, "generate");
  assert.equal(C.parseCommand("वापस करो", names).type, "undo");
  assert.equal(C.parseCommand("तीन घंटे", names).hours, 3);
});

test("freeform ask uses the caller's topics and changes with the question", () => {
  const sample = [
    { name: "Thermodynamics", confidence: 2 },
    { name: "Organic Chemistry", confidence: 4 },
    { name: "Cell Biology", confidence: 3 },
    { name: "Human Physiology", confidence: 2 },
    { name: "Optics", confidence: 3 }
  ];
  const plan = {
    topics: sample,
    today: "2026-11-30",
    days: [{
      date: "2026-11-30",
      tasks: [{ topic: "Thermodynamics", minutes: 50, type: "study", done: false }]
    }, {
      date: "2026-12-02",
      tasks: [{ topic: "Optics", minutes: 40, type: "study", done: false }]
    }]
  };
  const thermo = C.asideAnswer("what about thermodynamics", plan, "en");
  const optics = C.asideAnswer("when should I study optics", plan, "en");
  const weather = C.asideAnswer("what's the weather", plan, "en");
  const music = C.asideAnswer("play some music", plan, "en");
  const outsider = C.asideAnswer("what is photosynthesis", plan, "en");
  const empty = C.asideAnswer("what about thermodynamics", { topics: [] }, "en");
  assert.match(thermo, /Thermodynamics/);
  assert.match(thermo, /confidence 2/);
  assert.match(thermo, /50 minutes/);
  assert.match(optics, /Optics/);
  assert.doesNotMatch(optics, /Thermodynamics/);
  assert.match(weather, /weather/i);
  assert.doesNotMatch(weather, /Thermodynamics|Organic Chemistry|Optics/);
  assert.match(music, /music/i);
  assert.notEqual(weather, music);
  assert.notEqual(thermo, weather);
  assert.match(outsider, /photosynthesis/i);
  assert.match(outsider, /not on your topic list/);
  assert.match(empty, /not on your topic list/);
  assert.match(C.asideAnswer("hello there", plan, "en"), /Hello/);
  assert.match(C.asideAnswer("explain organic chemistry", plan, "en"), /don't teach/);
  assert.match(C.asideAnswer("optics kab hai", plan, "hi"), /Optics/);
});

test("reply templates exist in English and Hindi and follow the voice language", () => {
  assert.match(C.replyText("generated", "en"), /Plan ready/);
  assert.match(C.replyText("generated", "hi"), /प्लान/);
  assert.equal(C.replyText("hoursSet", "hi", { hours: 3 }), "रोज़ 3 घंटे।");
  assert.equal(C.replyLanguage("auto", "hi-IN"), "hi");
  assert.equal(C.replyLanguage("auto", "en-GB"), "en");
  assert.equal(C.replyLanguage("en-IN", "hi-IN"), "en");
  assert.equal(C.speechLocale("auto", "en-IN"), "en-IN");
  assert.equal(C.speechLocale("hi-IN", "en-US"), "hi-IN");
  assert.match(C.countdownText(2, "hi"), /2/);
  assert.equal(C.countdownText(2), "2 days to your exam");
});
