import * as C from "/shared/index.js";

/** Shared page state. UI modules attach their functions here. */
export const runtime = {
  C: C,
  VERSION: "2.0.0",
  SAVE_DELAY: 400,
  CLOCK_MS: 60000,
  MAX_RESTARTS: 3,
  state: null,
  saveTimer: 0,
  resetTimer: 0,
  resetArmed: false,
  resetLeft: 0,
  todayKey: "",
  heard: { topic: "", ask: "", topicAt: 0, askAt: 0 },
  voice: {
    rec: null, mode: "", phase: "idle", restarts: 0,
    stopRequested: false, locked: false, askMessage: "", lastReply: "",
    suppressUntil: 0
  },
  review: [],
  exchange: { you: "", reply: "" },
  undoSnap: null,
  deferredPrompt: null,
  lastStudyTopic: "",
  storage: null
};
